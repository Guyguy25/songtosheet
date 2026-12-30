import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
import preview_transfer as clips


class Bus:
    def __init__(self):
        self.items = {}

    def put(self, value, partition, partition_ttl, block):
        assert partition_ttl == 300 and not block
        self.items.setdefault(partition, []).append(value)

    def get(self, partition, block, timeout):
        items = self.items.get(partition)
        return items.pop(0) if items else None


class Transfer(unittest.TestCase):
    def setUp(self):
        self.job = dict(id="a"*24, youtube_id="abcdefghijk", smart_intro=True,
                        excerpt=dict(start_ms=0, end_ms=30000))
        self.bus = Bus()
        self.enterContext(patch.object(clips, "queue", self.bus))
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.file = self.folder / "section.m4a"
        self.file.write_bytes(b"clip")
        self.local = Mock(return_value=(self.file, (self.file, 90)))

    def receive(self):
        return clips.receive(self.job, self.folder, self.local)

    def test_prefetch_and_retry(self):
        with patch("track_link.download_youtube_section", return_value=(self.file, 123)) as fetch:
            clips.prefetch(self.bus, self.job)
            self.assertEqual(fetch.call_args.args[2:], (0, 45.5))
        for route in ["parallel", "reuse"]:
            audio, section = self.receive()
            self.assertEqual((audio.read_bytes(), section[1]), (b"clip", 123))
            self.assertEqual(self.job["audio_stats"]["route"], route)
        self.local.assert_not_called()

    def test_gpu_first(self):
        self.receive()
        with patch("track_link.download_youtube_section") as fetch:
            clips.prefetch(self.bus, self.job)
            fetch.assert_not_called()
        self.receive()
        self.local.assert_called_once()

    def test_custom_clip_and_failure(self):
        self.job["excerpt"] = dict(start_ms=70000, end_ms=90000)
        with patch("track_link.download_youtube_section", return_value=None) as fetch:
            clips.prefetch(self.bus, self.job)
            self.assertEqual(fetch.call_args.args[2:], (70, 90.5))
        self.receive()
        self.local.assert_called_once()
        self.assertEqual(self.job["audio_stats"]["route"], "fallback")

    def test_wrong_range(self):
        clips.put(self.bus, self.job, dict(blob=b"other", suffix=".m4a", duration=123, route="reuse"))
        self.job["excerpt"]["end_ms"] = 5000
        self.receive()
        self.local.assert_called_once()

    def test_broken_queue(self):
        with patch.object(self.bus, "get", side_effect=RuntimeError):
            self.receive()
        self.local.assert_called_once()

    def test_late_gpu_consumes_completed_clip_behind_stale_marker(self):
        clips.put(self.bus, self.job, dict(running=0))
        clips.put(self.bus, self.job, dict(blob=b"ready", suffix=".m4a", duration=90, route="parallel"))
        audio, section = self.receive()
        self.assertEqual((audio.read_bytes(), section[1]), (b"ready", 90))
        self.local.assert_not_called()

    def test_stalled_section(self):
        clips.put(self.bus, self.job, dict(miss=True, elapsed=22000))
        self.receive()
        self.assertTrue(self.job["skip_slow_section"])
