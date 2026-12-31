"""Lightweight tests for the watchdog; no Modal account or GPU needed."""
import io
import unittest
from contextlib import redirect_stdout
from unittest.mock import Mock, patch

import requests
from engine_cloud import site_call, watchdog_queue_has_job


def http_error(status):
    response = requests.Response()
    response.status_code = status
    return requests.exceptions.HTTPError("sensitive body", response=response)


class WatchdogTests(unittest.TestCase):
    def run_check(self, outcomes):
        call, sleep = Mock(side_effect=outcomes), Mock()
        log = io.StringIO()
        with redirect_stdout(log):
            result = watchdog_queue_has_job(call, sleep=sleep)
        return result, call, sleep, log.getvalue()

    def test_normal_peek_does_not_retry(self):
        result, call, sleep, _ = self.run_check([{"queued": False}])
        self.assertFalse(result)
        call.assert_called_once_with("peek")
        sleep.assert_not_called()

    def test_recovers_503_then_timeout(self):
        result, call, sleep, log = self.run_check([
            http_error(503), requests.exceptions.Timeout(), {"queued": True}])
        self.assertTrue(result)
        self.assertEqual(call.call_count, 3)
        self.assertTrue(all(c.args == ("peek",) for c in call.call_args_list))
        self.assertEqual([c.args[0] for c in sleep.call_args_list], [2, 5])
        self.assertIn("recovered attempt=3", log)
        self.assertNotIn("sensitive body", log)

    def test_persistent_failure_preserves_alert(self):
        call, sleep = Mock(side_effect=[http_error(503)] * 3), Mock()
        with self.assertRaises(requests.exceptions.HTTPError):
            watchdog_queue_has_job(call, sleep=sleep)
        self.assertEqual(call.call_count, 3)
        self.assertEqual(sleep.call_count, 2)

    def test_invalid_credentials_not_retried(self):
        call, sleep = Mock(side_effect=http_error(403)), Mock()
        with self.assertRaises(requests.exceptions.HTTPError):
            watchdog_queue_has_job(call, sleep=sleep)
        call.assert_called_once_with("peek")
        sleep.assert_not_called()

    def test_connection_error_recovers(self):
        result, call, sleep, _ = self.run_check([
            requests.exceptions.ConnectionError(), {"queued": False}])
        self.assertFalse(result)
        self.assertEqual(call.call_count, 2)
        sleep.assert_called_once_with(2)

    def test_timeout_override_does_not_change_default(self):
        with patch("requests.post") as post:
            post.return_value.json.return_value = {"queued": False}
            site_call("https://example.test", "token", timeout=(3, 10))("peek")
            self.assertEqual(post.call_args.kwargs["timeout"], (3, 10))
            site_call("https://example.test", "token")("claim")
            self.assertEqual(post.call_args.kwargs["timeout"], 30)


if __name__ == "__main__":
    unittest.main()
