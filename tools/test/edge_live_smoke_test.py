#!/usr/bin/env python3
"""Offline tests for the manual live Edge smoke client; no network is used."""
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import unittest
from unittest import mock
import urllib.error

PATH = Path(__file__).with_name("edge_live_smoke.py")
SPEC = importlib.util.spec_from_file_location("edge_live_smoke", PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

ACTIONS = ["ping", "farmers", "write-farmer", "write-entry", "write-payment"]


class Response:
    def __init__(self, status, payload):
        self.status = status
        self.payload = json.dumps(payload).encode()

    def read(self, _limit):
        return self.payload

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False


class SmokeTest(unittest.TestCase):
    def setUp(self):
        self.env = mock.patch.dict(os.environ, {
            "SUPABASE_URL": "https://example.supabase.co",
            "SUPABASE_ANON_KEY": "public-test-key",
            "EDGE_FUNCTIONS": "tw-api,smooth-function,smooth-responder",
        }, clear=False)
        self.env.start()
        self.requests = []

    def tearDown(self):
        self.env.stop()

    def fake_urlopen(self, request, timeout):
        self.requests.append((request, timeout))
        action = request.full_url.rsplit("action=", 1)[-1]
        if action == "ping":
            return Response(200, {"ok": True, "actions": ACTIONS})
        raise urllib.error.HTTPError(
            request.full_url, 403, "Forbidden", None, io.BytesIO(b'{"ok":false}')
        )

    def run_main(self, urlopen):
        output = io.StringIO()
        with mock.patch.object(MODULE.urllib.request, "urlopen", urlopen):
            with contextlib.redirect_stdout(output):
                result = MODULE.main()
        return result, output.getvalue()

    def test_all_three_use_empty_post_and_require_no_pin_rejection(self):
        result, output = self.run_main(self.fake_urlopen)
        self.assertEqual(result, 0, output)
        self.assertEqual(len(self.requests), 6)
        for request, timeout in self.requests:
            self.assertEqual(request.method, "POST")
            self.assertEqual(request.data, b"{}")
            self.assertEqual(timeout, 25)
            self.assertNotIn(b"pin", request.data.lower())
        self.assertIn("3/3 functions passed", output)

    def test_ping_without_new_action_contract_fails(self):
        def weak_ping(request, timeout):
            self.requests.append((request, timeout))
            return Response(200, {"ok": True, "actions": ["ping"]})
        result, _ = self.run_main(weak_ping)
        self.assertEqual(result, 1)

    def test_no_pin_data_response_fails_without_printing_data(self):
        def open_instead_of_deny(request, timeout):
            self.requests.append((request, timeout))
            action = request.full_url.rsplit("action=", 1)[-1]
            if action == "ping":
                return Response(200, {"ok": True, "actions": ACTIONS})
            return Response(200, {"ok": True, "farmers": [{"name": "PRIVATE-FIXTURE"}]})
        result, output = self.run_main(open_instead_of_deny)
        self.assertEqual(result, 1)
        self.assertNotIn("PRIVATE-FIXTURE", output)

    def test_invalid_url_and_unknown_slug_are_rejected_before_network(self):
        def must_not_call(*_args, **_kwargs):
            raise AssertionError("network should not be called")
        with mock.patch.dict(os.environ, {"SUPABASE_URL": "https://example.com"}):
            result, _ = self.run_main(must_not_call)
            self.assertEqual(result, 2)
        with mock.patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "EDGE_FUNCTIONS": "unknown"}):
            result, _ = self.run_main(must_not_call)
            self.assertEqual(result, 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
