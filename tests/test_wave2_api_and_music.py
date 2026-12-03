"""Wave 2A tests: events signature, quiet focus guard, music 206 streaming, greeting startup, voice/integration telemetry, and ecosystem endpoints."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import base64  # noqa: E402
import json  # noqa: E402
import os  # noqa: E402
import sys  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402
from datetime import datetime, timedelta  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import analytics_mod  # noqa: E402
import api_app  # noqa: E402
import briefing  # noqa: E402
import cloud_ai  # noqa: E402
import config  # noqa: E402
import db  # noqa: E402
import events  # noqa: E402
import focus  # noqa: E402
import gcal  # noqa: E402
import integrations_hub  # noqa: E402
import mail as mailmod  # noqa: E402
import music_library  # noqa: E402
import music_taste  # noqa: E402
import orchestrator  # noqa: E402
import runtime_security  # noqa: E402
import server  # noqa: E402
import tasks as taskmod  # noqa: E402
import vault  # noqa: E402
import voice_turn  # noqa: E402

TOKEN = runtime_security.get_api_token()
PORT = server.config.PORT
BASE_URL = f"http://127.0.0.1:{PORT}"
def _headers():
    return {runtime_security.TOKEN_HEADER: runtime_security.get_api_token()}


def _client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


def _ensure_db() -> None:
    if not db.current_path():
        db.open_store(orchestrator._writable_data_dir())


class TestEventsSignatureAndQuietGuard(unittest.TestCase):
    def test_status_signature_ignores_ticking_focus_fields_only(self):
        base_focus = {
            "active": True,
            "paused": False,
            "endsAt": 1800001500.0,
            "label": "Deep work",
            "cycle": 1,
            "phase": "work",
            "mode": "pomodoro",
            "distractionsCount": 0,
            "deferredCount": 0,
            "remainingSec": 1200,
            "serverTime": 1800000300.0,
        }
        p1 = {"ok": True, "uptimeSec": 10, "timeFull": "10:00:00", "focus": dict(base_focus)}
        p2 = {
            "ok": True,
            "uptimeSec": 12,
            "timeFull": "10:00:02",
            "focus": {**base_focus, "remainingSec": 1198, "serverTime": 1800000302.0},
        }
        self.assertEqual(events._status_signature(p1), events._status_signature(p2))
        # Input payload must not be mutated
        self.assertIn("remainingSec", p1["focus"])
        self.assertIn("serverTime", p1["focus"])

        # Each meaningful transition field must invalidate the signature
        for key, new_val in (
            ("active", False),
            ("paused", True),
            ("endsAt", 1800001800.0),
            ("label", "Code review"),
            ("cycle", 2),
            ("phase", "break"),
            ("mode", "standard"),
            ("distractionsCount", 1),
            ("deferredCount", 2),
        ):
            changed = {"ok": True, "focus": {**base_focus, key: new_val}}
            self.assertNotEqual(events._status_signature(p1), events._status_signature(changed), f"{key} did not change sig")

    def test_is_quiet_now_respects_focus_mode_and_existing_checks(self):
        with mock.patch.object(orchestrator, "in_quiet_hours", return_value=False), \
                mock.patch.object(orchestrator, "is_windows_fullscreen_busy", return_value=False), \
                mock.patch.object(focus, "is_active", return_value=True):
            self.assertTrue(orchestrator.is_quiet_now())
            self.assertFalse(orchestrator.allow_proactive_sound(now_ts=1_800_000_000.0))

        # Focus error falls back cleanly without breaking quiet hours / fullscreen / cinema
        with mock.patch.object(orchestrator, "in_quiet_hours", return_value=False), \
                mock.patch.object(orchestrator, "is_windows_fullscreen_busy", return_value=True), \
                mock.patch.object(focus, "is_active", side_effect=RuntimeError("db closed")):
            self.assertTrue(orchestrator.is_quiet_now())

        with mock.patch.object(orchestrator, "in_quiet_hours", return_value=False), \
                mock.patch.object(orchestrator, "is_windows_fullscreen_busy", return_value=False), \
                mock.patch.object(config, "CINEMA_QUIET_ENABLED", False, create=True), \
                mock.patch.object(focus, "is_active", return_value=False):
            self.assertFalse(orchestrator.is_quiet_now())


class TestMusicStream206AndEcosystem(unittest.TestCase):
    def setUp(self):
        _ensure_db()
        with db.connect() as conn:
            conn.execute("DELETE FROM music_history")
            conn.execute("DELETE FROM music_taste_profile")

    def test_music_stream_local_full_and_206_partial_ranges(self):
        c = _client()
        resolved = music_library.resolve_local_track("local:intl-lofi-study")
        self.assertIsNotNone(resolved)
        local_path = resolved["localPath"]
        with open(local_path, "rb") as fh:
            raw_bytes = fh.read()
        total = len(raw_bytes)
        self.assertGreater(total, 200)

        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("must not hit remote URL")):
            full = c.get("/api/music/stream?trackId=local:intl-lofi-study", headers=_headers())
            self.assertEqual(full.status_code, 200)
            self.assertEqual(full.headers.get("accept-ranges"), "bytes")
            self.assertEqual(full.headers.get("content-length"), str(total))
            self.assertEqual(full.content, raw_bytes)

            part = c.get(
                "/api/music/stream?trackId=local:intl-lofi-study",
                headers={**_headers(), "Range": "bytes=0-99"},
            )
            self.assertEqual(part.status_code, 206)
            self.assertEqual(part.headers.get("accept-ranges"), "bytes")
            self.assertEqual(part.headers.get("content-range"), f"bytes 0-99/{total}")
            self.assertEqual(part.headers.get("content-length"), "100")
            self.assertEqual(part.content, raw_bytes[:100])

            suffix = c.get(
                "/api/music/stream?trackId=local:intl-lofi-study",
                headers={**_headers(), "Range": "bytes=-64"},
            )
            self.assertEqual(suffix.status_code, 206)
            self.assertEqual(suffix.headers.get("content-range"), f"bytes {total - 64}-{total - 1}/{total}")
            self.assertEqual(suffix.content, raw_bytes[-64:])

            bad = c.get(
                "/api/music/stream?trackId=local:intl-lofi-study",
                headers={**_headers(), "Range": f"bytes={total + 50}-"},
            )
            self.assertEqual(bad.status_code, 416)
            self.assertEqual(bad.headers.get("content-range"), f"bytes */{total}")

    def test_music_stream_missing_local_file_returns_404_without_radio_fallback(self):
        c = _client()
        with mock.patch.object(
            orchestrator,
            "resolve_audio_stream_info",
            return_value={"localPath": str(ROOT / "nonexistent_audio_file.mp3"), "mime": "audio/mpeg"},
        ), mock.patch("urllib.request.urlopen", side_effect=AssertionError("must not fall back to radio")):
            resp = c.get("/api/music/stream?trackId=local:missing", headers=_headers())
        self.assertEqual(resp.status_code, 404)

    def test_music_ecosystem_routes(self):
        c = _client()
        st = c.get("/api/music/stations?region=indian&offlineOnly=1", headers=_headers())
        self.assertEqual(st.status_code, 200)
        self.assertTrue(st.json()["ok"])
        self.assertGreaterEqual(len(st.json()["stations"]), 4)

        recs = c.get("/api/music/recommendations?mood=lofi&region=all&limit=5", headers=_headers())
        self.assertEqual(recs.status_code, 200)
        rdata = recs.json()
        self.assertTrue(rdata["ok"])
        self.assertIsInstance(rdata["tracks"], list)
        self.assertLessEqual(len(rdata["tracks"]), 5)

        fb = c.post(
            "/api/music/feedback",
            headers=_headers(),
            json={"trackId": "local:indian-raag-yaman", "feedback": 1, "title": "Raag Yaman", "region": "indian"},
        )
        self.assertEqual(fb.status_code, 200)
        self.assertTrue(fb.json()["ok"])
        self.assertEqual(fb.json()["feedback"], 1)

        ev = c.post(
            "/api/music/feedback",
            headers=_headers(),
            json={"trackId": "local:intl-lofi-study", "eventType": "complete", "playedSec": 45, "durationSec": 50},
        )
        self.assertEqual(ev.status_code, 200)
        self.assertTrue(ev.json()["ok"])

        packs = c.get("/api/music/packs", headers=_headers())
        self.assertEqual(packs.status_code, 200)
        self.assertTrue(packs.json()["ok"])
        self.assertIsInstance(packs.json()["packs"], list)

        with mock.patch.object(music_library, "download_pack", return_value={"ok": True, "packId": "indian-focus", "tracksInstalled": 3}):
            dl = c.post("/api/music/packs/download", headers=_headers(), json={"packId": "indian-focus"})
        self.assertEqual(dl.status_code, 200)
        self.assertEqual(dl.json()["tracksInstalled"], 3)


class TestGreetingStartupAndStatusHidden(unittest.TestCase):
    def setUp(self):
        _ensure_db()

    def test_greeting_startup_preserves_briefing_enriches_context_and_gates_quiet(self):
        c = _client()
        tid = taskmod.add_task("Finish Wave 2 tests")
        due_dt = datetime.now() - timedelta(minutes=5)
        rid = taskmod.add_reminder("Check build", due_dt)
        prev_events = server.STATE.get("cached_today_events")
        prev_weather = server.STATE.get("cached_weather")
        prev_weather_ts = server.STATE.get("cached_weather_ts")
        server.STATE["cached_today_events"] = [{"summary": "Architecture Sync", "when": "2:00 PM"}]
        server.STATE["cached_weather"] = "Clear, 24C"
        server.STATE["cached_weather_ts"] = time.time()

        captured_ctx = {}

        def fake_startup(cfg, reason, hidden_sec, *, context_hint="", ai_fn=None):
            captured_ctx["hint"] = context_hint
            return {"mood": "buddy", "text": "Hey, ready to roll.", "reason": reason}

        try:
            with mock.patch.object(briefing, "due_today", return_value=True), \
                    mock.patch.object(briefing, "mark_spoken", side_effect=AssertionError("mark_spoken must NOT be called")), \
                    mock.patch.object(orchestrator, "is_quiet_now", return_value=True), \
                    mock.patch("persona.startup_greeting", side_effect=fake_startup):
                res = c.post("/api/greeting/startup", headers=_headers(), json={"reason": "boot", "speak": True})

            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertTrue(body["ok"])
            self.assertFalse(body["shouldSpeak"])
            self.assertIn("First launch today", captured_ctx["hint"])
            self.assertIn("open task", captured_ctx["hint"])
            self.assertIn("due reminder", captured_ctx["hint"])
            self.assertIn("Architecture Sync", captured_ctx["hint"])
            self.assertIn("Clear, 24C", captured_ctx["hint"])
        finally:
            taskmod.delete_task(tid)
            taskmod.delete_reminder(rid)
            server.STATE["cached_today_events"] = prev_events or []
            server.STATE["cached_weather"] = prev_weather
            server.STATE["cached_weather_ts"] = prev_weather_ts or 0.0

    def test_greeting_startup_gemini_savage_and_openai_and_cloud_timeout(self):
        c = _client()
        seen_gem_payload = {}

        class _FakeResp:
            def __init__(self, obj):
                self._raw = json.dumps(obj).encode("utf-8")

            def read(self):
                return self._raw

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        def fake_urlopen(req, timeout=None):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            if "generativelanguage.googleapis.com" in url:
                seen_gem_payload["url"] = url
                seen_gem_payload["body"] = json.loads(req.data.decode("utf-8"))
                return _FakeResp({"candidates": [{"content": {"parts": [{"text": "Back already? Let us actually ship something."}]}}]})
            if "api.openai.com" in url:
                return _FakeResp({"choices": [{"message": {"content": "Morning! Ready to tackle your open tasks."}}]})
            raise AssertionError(f"Unexpected URL: {url}")

        # 1. Gemini 2.5 Flash + savage safetySettings
        with mock.patch.object(config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(config, "GEMINI_API_KEY", "gem-test-key", create=True), \
                mock.patch.object(config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(config, "PERSONA", "savage", create=True), \
                mock.patch.object(orchestrator, "is_quiet_now", return_value=False), \
                mock.patch("urllib.request.urlopen", side_effect=fake_urlopen):
            r_gem = c.post("/api/greeting/startup", headers=_headers(), json={"reason": "boot"})
        self.assertEqual(r_gem.status_code, 200)
        self.assertIn("gemini-2.5-flash:generateContent", seen_gem_payload["url"])
        cats = {s["category"]: s["threshold"] for s in seen_gem_payload["body"].get("safetySettings", [])}
        self.assertEqual(cats.get("HARM_CATEGORY_HARASSMENT"), "BLOCK_NONE")
        self.assertEqual(cats.get("HARM_CATEGORY_SEXUALLY_EXPLICIT"), "BLOCK_NONE")
        self.assertEqual(r_gem.json()["text"], "Back already? Let us actually ship something.")

        # 2. OpenAI fallback when Groq & Gemini unset
        with mock.patch.object(config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(config, "GEMINI_API_KEY", "", create=True), \
                mock.patch.object(config, "OPENAI_API_KEY", "sk-test-openai", create=True), \
                mock.patch.object(orchestrator, "is_quiet_now", return_value=False), \
                mock.patch("urllib.request.urlopen", side_effect=fake_urlopen):
            r_oai = c.post("/api/greeting/startup", headers=_headers(), json={"reason": "boot"})
        self.assertEqual(r_oai.status_code, 200)
        self.assertEqual(r_oai.json()["text"], "Morning! Ready to tackle your open tasks.")

        # 3. Cloud AI works fast when configured
        with mock.patch.object(config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(config, "GEMINI_API_KEY", "", create=True), \
                mock.patch.object(config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(cloud_ai, "configured", return_value=True), \
                mock.patch.object(cloud_ai, "ask_chat", return_value="Cloud greeting ready for launch."), \
                mock.patch.object(orchestrator, "is_quiet_now", return_value=False):
            r_cld = c.post("/api/greeting/startup", headers=_headers(), json={"reason": "boot"})
        self.assertEqual(r_cld.status_code, 200)
        self.assertEqual(r_cld.json()["text"], "Cloud greeting ready for launch.")

    def test_status_hidden_query_param_forwarding_and_preservation(self):
        c = _client()
        prev = server.STATE.get("frontend_hidden", False)
        try:
            r1 = c.get("/api/status?hidden=1", headers=_headers())
            self.assertEqual(r1.status_code, 200)
            self.assertTrue(server.STATE["frontend_hidden"])

            # Omitting ?hidden must preserve current frontend_hidden
            r_omit = c.get("/api/status", headers=_headers())
            self.assertEqual(r_omit.status_code, 200)
            self.assertTrue(server.STATE["frontend_hidden"])

            r0 = c.get("/api/status?hidden=0", headers=_headers())
            self.assertEqual(r0.status_code, 200)
            self.assertFalse(server.STATE["frontend_hidden"])
        finally:
            server.STATE["frontend_hidden"] = prev


class TestVoiceTelemetryFocusVaultEmailAndAnalytics(unittest.TestCase):
    def setUp(self):
        _ensure_db()

    def test_voice_transcribe_speak_and_speak_raw_record_telemetry(self):
        c = _client()
        wav_b64 = base64.b64encode(b"RIFF\x00\x00\x00\x00WAVEfmt ").decode("ascii")
        recorded = []

        def fake_record(category, name, detail=None, numeric_value=None, *, status="ok", duration_ms=0):
            recorded.append((category, name, numeric_value, status))
            return True

        with mock.patch.object(voice_turn, "transcribe", return_value={"ok": True, "text": "hello", "engine": "groq-whisper"}), \
                mock.patch.object(analytics_mod, "record_event", side_effect=fake_record):
            r_stt = c.post("/api/voice/transcribe", headers=_headers(), json={"audio": wav_b64})
        self.assertEqual(r_stt.status_code, 200)
        self.assertEqual(r_stt.json()["text"], "hello")

        with mock.patch.object(voice_turn, "speech_audio", return_value={"ok": True, "audio": "AA==", "mime": "audio/mpeg", "provider": "edge-tts"}), \
                mock.patch.object(analytics_mod, "record_event", side_effect=fake_record):
            r_tts = c.post("/api/voice/speak", headers=_headers(), json={"text": "hi there"})
        self.assertEqual(r_tts.status_code, 200)

        with mock.patch.object(voice_turn, "speech_audio_bytes", return_value=(b"ID3", "audio/mpeg", "edge-tts", "")), \
                mock.patch.object(analytics_mod, "record_event", side_effect=fake_record):
            r_raw = c.post("/api/voice/speak_raw", headers=_headers(), json={"text": "hi raw"})
        self.assertEqual(r_raw.status_code, 200)

        self.assertEqual(len(recorded), 3)
        self.assertEqual(recorded[0][0], "voice_stt")
        self.assertEqual(recorded[0][1], "groq-whisper")
        self.assertIsNotNone(recorded[0][2])
        self.assertEqual(recorded[1][0], "voice_tts")
        self.assertEqual(recorded[1][1], "edge-tts")
        self.assertEqual(recorded[2][0], "voice_tts")
        self.assertEqual(recorded[2][1], "edge-tts")

    def test_focus_pause_resume_extend_routes(self):
        c = _client()
        focus.stop()
        try:
            st = c.post("/api/focus/start", headers=_headers(), json={"minutes": 25, "label": "Wave2"})
            self.assertEqual(st.status_code, 200)
            self.assertTrue(st.json()["active"])

            pz = c.post("/api/focus/pause", headers=_headers(), json={})
            self.assertEqual(pz.status_code, 200)
            self.assertTrue(pz.json()["paused"])

            rs = c.post("/api/focus/resume", headers=_headers(), json={})
            self.assertEqual(rs.status_code, 200)
            self.assertFalse(rs.json()["paused"])

            ex = c.post("/api/focus/extend", headers=_headers(), json={"minutes": 10})
            self.assertEqual(ex.status_code, 200)
            self.assertEqual(ex.json()["minutes"], 35)
        finally:
            focus.stop()

    def test_vault_list_requires_auth_and_never_exposes_passwords(self):
        c = _client()
        self.assertEqual(c.get("/api/vault/list").status_code, 401)
        fake_entries = [
            {"label": "github", "username": "dev@example.com", "url": "https://github.com", "updatedAt": "2026-12-03", "hasPassword": True}
        ]
        with mock.patch.object(vault, "list_entries", return_value=fake_entries):
            resp = c.get("/api/vault/list", headers=_headers())
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertTrue(data["ok"])
        self.assertEqual(len(data["entries"]), 1)
        self.assertNotIn("password", data["entries"][0])
        self.assertTrue(data["entries"][0]["hasPassword"])

    def test_email_inbox_parity_email_test_smtp_and_integration_analytics(self):
        c = _client()
        sample_inbox = {"ok": True, "connected": True, "mode": "imap_smtp", "messages": [], "count": 0}
        with mock.patch.object(integrations_hub, "gmail_summary_payload", return_value=sample_inbox):
            g_resp = c.get("/api/gmail/inbox", headers=_headers())
            e_resp = c.get("/api/email/inbox", headers=_headers())
        self.assertEqual(g_resp.status_code, 200)
        self.assertEqual(e_resp.status_code, 200)
        self.assertEqual(g_resp.json(), e_resp.json())

        with mock.patch.object(mailmod, "test_connection", return_value={"ok": True, "imap": True, "smtp": False, "unread": 2, "error": ""}) as m_test:
            t_resp = c.post("/api/email/test", headers=_headers(), json={"smtp": False})
        self.assertEqual(t_resp.status_code, 200)
        m_test.assert_called_once_with(include_smtp=False)
        self.assertEqual(t_resp.json()["unread"], 2)

        integ_events = []

        def fake_record(category, name, detail=None, numeric_value=None, *, status="ok", duration_ms=0):
            integ_events.append((category, name, detail, status))
            return True

        with mock.patch.object(analytics_mod, "record_event", side_effect=fake_record), \
                mock.patch.object(integrations_hub, "test_integration", return_value={"ok": True, "connected": True}), \
                mock.patch.object(mailmod, "send_email", return_value="Email sent to a@b.com"), \
                mock.patch.object(gcal, "create_calendar_event", return_value="Event created: https://cal.google/2"):
            r1 = c.post("/api/integrations/test", headers=_headers(), json={"id": "github"})
            r2 = c.post("/api/gmail/send", headers=_headers(), json={"to": "a@b.com", "subject": "hi", "body": "yo", "confirmed": True})
            r3 = c.post("/api/calendar/create", headers=_headers(), json={"summary": "Sync", "startTime": "2026-12-03T10:00:00Z"})

        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r3.status_code, 200)
        self.assertEqual([e[0] for e in integ_events], ["integration", "integration", "integration"])
        self.assertEqual([e[1] for e in integ_events], ["github", "gmail", "calendar"])


if __name__ == "__main__":
    unittest.main()
