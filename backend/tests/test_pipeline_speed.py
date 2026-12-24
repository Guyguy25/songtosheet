from unittest.mock import patch, Mock
from pathlib import Path
import unittest
import engine_cloud
import track_worker as worker


class PipelineTest(unittest.TestCase):
    def test_slow_section_goes_straight_to_full_stream(self):
        job = dict(id="test", youtube_id="abcdefghijk", preview_limit=30, smart_intro=True,
                   excerpt=dict(start_ms=0, end_ms=30000))
        with patch.object(worker, "download_youtube_section", return_value=None) as section, \
                patch.object(worker, "download_youtube", return_value="full"), \
                patch.object(worker.time, "monotonic", side_effect=[0, 0, 35, 40]):
            self.assertEqual(worker.fetch_audio(None, job, Path(".")), ("full", None))
            self.assertEqual(job["fetch_ms"], 40000)
            section.assert_called_once()

    def test_worker_starts_second_job_sooner(self):
        self.assertIsNone(engine_cloud.engine_busy({"state":"running", "since":1, "job_since":2}, 18))

    def test_wait_once(self):
        ready = Mock()
        pending = worker.PendingAudio(Mock(), ready)
        pending.wait_models()
        pending.wait_models()
        ready.assert_called_once()

    def test_transient_finish(self):
        call = Mock(side_effect=[worker.requests.Timeout(), {"ok":True}])
        with patch.object(worker.time, "sleep"):
            worker.send_finish(call, {}, {"ok":True}, {"id":"test"})
        self.assertEqual(call.call_count, 2)
