"""Tests for KALKI Cloud AI client, voice fallback, and local-key priority."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import http.server
import json
import threading
import unittest
from unittest import mock

ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
_sys.path.insert(0, _os.path.join(ROOT, "app"))

import cloud_ai  # noqa: E402
import config  # noqa: E402
import voice_turn  # noqa: E402


class _StubHandler(http.server.BaseHTTPRequestHandler):
    mode = "ok"

    def log_message(self, *_args):
        return

    def do_GET(self):
        if self.path.startswith("/api/desktop/ai/usage"):
            if self.mode == "down":
                self.send_response(503)
                self.end_headers()
                return
            raw = json.dumps({"ok": True, "configured": True}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        if self.path == "/api/desktop/ai/chat":
            if self.mode == "quota":
                raw = json.dumps({"error": "Daily limit reached", "code": "QUOTA_EXCEEDED"}).encode()
                self.send_response(429)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            if self.mode == "auth":
                raw = json.dumps({"error": "Not signed in."}).encode()
                self.send_response(401)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for chunk in (
                {"token": "Hello "},
                {"token": body.get("messages", [{}])[-1].get("content", "")},
                {"done": True, "model": "kalki-cloud"},
            ):
                self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
            return

        if self.path == "/api/desktop/ai/transcribe":
            if self.mode == "quota":
                raw = json.dumps({"error": "Voice limit reached", "code": "QUOTA_EXCEEDED"}).encode()
                self.send_response(429)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            raw = json.dumps({"ok": True, "text": "hello kalki", "engine": "kalki-cloud"}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return

        self.send_response(404)
        self.end_headers()


class CloudAiCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _StubHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def setUp(self):
        _StubHandler.mode = "ok"
        cloud_ai.clear_session()
        self.addCleanup(cloud_ai.clear_session)

    def test_session_route_sets_and_clears(self):
        route = cloud_ai.POST_ROUTES["/api/cloud/session"]
        payload, code = route({"url": f"http://127.0.0.1:{self.port}", "token": "tok_abc123"})
        self.assertEqual(code, 200)
        self.assertTrue(payload["configured"])
        self.assertTrue(cloud_ai.configured())

        payload, code = route({"url": "", "token": ""})
        self.assertEqual(code, 200)
        self.assertFalse(payload["configured"])
        self.assertFalse(cloud_ai.configured())

    def test_stream_chat_and_quota_error(self):
        cloud_ai.set_session(f"http://127.0.0.1:{self.port}", "tok_abc123")
        reply = cloud_ai.ask_chat([{"role": "user", "content": "world"}])
        self.assertEqual(reply, "Hello world")

        _StubHandler.mode = "quota"
        with self.assertRaises(cloud_ai.QuotaExceededError):
            cloud_ai.ask_chat([{"role": "user", "content": "world"}])

        _StubHandler.mode = "auth"
        with self.assertRaises(cloud_ai.CloudAuthError):
            cloud_ai.ask_chat([{"role": "user", "content": "world"}])

    def test_voice_transcribe_uses_cloud_only_when_no_own_keys(self):
        cloud_ai.set_session(f"http://127.0.0.1:{self.port}", "tok_abc123")
        wav = b"RIFF\x00\x00\x00\x00WAVEfmt "

        with mock.patch.object(config, "GROQ_API_KEY", ""), mock.patch.object(config, "OPENAI_API_KEY", "", create=True):
            res = voice_turn.transcribe(wav)
            self.assertTrue(res["ok"])
            self.assertEqual(res["engine"], "kalki-cloud")
            self.assertEqual(res["text"], "hello kalki")

            _StubHandler.mode = "quota"
            qres = voice_turn.transcribe(wav)
            self.assertFalse(qres["ok"])
            self.assertEqual(qres.get("code"), "QUOTA_EXCEEDED")

        with mock.patch.object(config, "GROQ_API_KEY", "gsk_own_user_key"), mock.patch.object(
            voice_turn, "_whisper", return_value="own key heard"
        ) as m_whisp, mock.patch.object(cloud_ai, "transcribe") as m_cloud:
            res = voice_turn.transcribe(wav)
            self.assertEqual(res["engine"], "groq-whisper")
            self.assertEqual(res["text"], "own key heard")
            m_whisp.assert_called_once()
            m_cloud.assert_not_called()

    def test_idle_snapshots_do_not_wake_cloud_or_retry_an_outage(self):
        cloud_ai.set_session(f"http://127.0.0.1:{self.port}", "idle_session")
        with mock.patch.object(cloud_ai.threading, "Thread") as worker:
            for ready in (True, False):
                cloud_ai.note_outcome(ready)
                with mock.patch("time.time", return_value=cloud_ai._health["checked"] + 7200):
                    for _ in range(60):
                        self.assertEqual(cloud_ai.health()["ready"], ready)
            worker.assert_not_called()
            with mock.patch("time.time", return_value=cloud_ai._health["checked"] + 7200):
                cloud_ai.health(foreground=True)
                cloud_ai.health(foreground=True)
                worker.assert_called_once()
        cloud_ai.clear_session()

    def test_old_health_result_does_not_cross_accounts(self):
        url = f"http://127.0.0.1:{self.port}"
        cloud_ai.set_session(url, "new_login")
        cloud_ai.note_outcome(False, "new session")
        cloud_ai._check_health((url, "previous_login"))
        self.assertEqual(cloud_ai.health(), {"ready": False, "detail": "new session"})

    def test_health_uses_lightweight_probe_and_fast_unhealthy_recovery(self):
        cloud_ai.set_session(f"http://127.0.0.1:{self.port}", "tok_abc123")
        _StubHandler.mode = "ok"
        cloud_ai._check_health()
        snap = cloud_ai.health()
        self.assertTrue(snap["ready"])

        # Quota or auth refusal must NOT flip global cloud status to unavailable.
        _StubHandler.mode = "quota"
        with self.assertRaises(cloud_ai.QuotaExceededError):
            cloud_ai.ask_chat([{"role": "user", "content": "hi"}])
        self.assertTrue(cloud_ai.health()["ready"])


if __name__ == "__main__":
    unittest.main()
