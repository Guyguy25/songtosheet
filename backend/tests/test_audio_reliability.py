import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
from subprocess import CompletedProcess, TimeoutExpired
import track_worker as worker
import track_link as link
import preview_transfer as clips


class Reliability(unittest.TestCase):
    def test_tail_keeps_offset(self):
        with patch.object(worker, "run", side_effect=["140", None]) as run:
            _, length = worker.prepare_preview(Path("input.opus"), Path("."), 30,
                dict(start_ms=119000, end_ms=149000), allow_short_tail=True)
            self.assertEqual(length, 21)
            command = run.call_args.args[0]
            self.assertEqual(float(command[command.index("-ss")+1]), 119)

    def test_past_end(self):
        with patch.object(worker, "run", return_value="119"):
            with self.assertRaises(ValueError):
                worker.prepare_preview(Path("input.opus"), Path("."), 30,
                    dict(start_ms=119000, end_ms=149000), allow_short_tail=True)

    def test_timeout_and_retry(self):
        steps = []
        with patch.dict(link.os.environ, TRACK_YTDLP_PROXY="enabled"), patch.object(
                link, "_download_youtube_once", side_effect=[link.TrackLinkError("failure"), "good"]):
            self.assertEqual(link.download_youtube("abcdefghijk", Path("."), True, steps), "good")
            self.assertEqual([s["error"] for s in steps], ["download", None])

    def test_categories(self):
        for msg, code in [(b"sign in to confirm", "auth"), (b"HTTP Error 403", "forbidden"),
                          (b"private video", "private"), (b"video unavailable", "unavailable")]:
            self.assertEqual(link.reason(CompletedProcess([], 1, b"", msg)), code)

    def test_attempts_on_error(self):
        call = Mock()
        worker.send_finish(call, {}, {"ok":False}, {"id":"a","youtube_id":"abcdefghijk",
                           "audio_trace":[{"method":"cpu","ms":2400,"error":"network"}]})
        self.assertEqual(call.call_args.kwargs["audio_trace"][0]["error"], "network")

    def test_subprocess_timeout(self):
        with patch.object(link.subprocess, "run", side_effect=TimeoutExpired("test", 2)), patch.dict(
                link.os.environ, TRACK_YTDLP_PROXY=""):
            steps = []
            with self.assertRaises(link.TrackLinkError):
                link.download_youtube("abcdefghijk", Path("."), True, steps)
            self.assertEqual(steps[0]["error"], "timeout")

    def test_grace(self):
        bus = Mock()
        job = dict(id="a"*24, youtube_id="abcdefghijk", prefetch_expected=True, fresh_audio=True)
        packet = dict(blob=b"sample", duration=100, suffix=".m4a", elapsed=1000, route="parallel",
                      trace=[dict(method="cpu",ms=1000,error=None)])
        bus.get.side_effect = [None, (clips.key(job), packet)]
        with patch.object(clips, "queue", bus), tempfile.TemporaryDirectory() as folder:
            audio, section = clips.receive(job, Path(folder), Mock(side_effect=AssertionError))
            self.assertEqual(audio.read_bytes(), b"sample")
            self.assertEqual(job["audio_trace"], packet["trace"])
            self.assertTrue(bus.get.call_args.kwargs["partition"].endswith("-retry"))
