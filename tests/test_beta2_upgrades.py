"""Tests for beta.2 upgrades: app launching, hardware controls, audio stream fallback,
mood greetings, iCal parsing, honest OAuth connect, and workflow upgrades."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import app_launcher  # noqa: E402
import commands_chat  # noqa: E402
import commands_media  # noqa: E402
import gcal  # noqa: E402
import media_mod  # noqa: E402
import orchestrator  # noqa: E402
import persona  # noqa: E402
import routes_calendar  # noqa: E402
import runtime_security  # noqa: E402
import server  # noqa: E402
import settings_schema  # noqa: E402
import workflows  # noqa: E402


TOKEN = runtime_security.get_api_token()
BASE_URL = f"http://127.0.0.1:{server.config.PORT}"
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


def make_client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


class TestAppLauncherAndHardware(unittest.TestCase):
    def test_store_app_and_lnk_resolution_and_launch(self):
        fake_map = {
            "apple music": ("Apple Music", "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"),
            "discord": ("Discord", "C:\\Users\\Test\\Discord.lnk"),
        }
        with mock.patch.object(app_launcher, "_cache", dict(fake_map)), \
                mock.patch.object(app_launcher, "_cached_at", 9_999_999_999.0), \
                mock.patch("app_launcher.os.path.exists", return_value=True), \
                mock.patch("app_launcher.subprocess.Popen") as popen_mock, \
                mock.patch.object(app_launcher.os, "startfile", create=True) as start_mock:
            self.assertEqual(app_launcher.launch("apple music"), "Apple Music")
            popen_mock.assert_called_once()
            self.assertIn("shell:AppsFolder", popen_mock.call_args[0][0][1])

            self.assertEqual(app_launcher.launch("discord"), "Discord")
            start_mock.assert_called_once_with("C:\\Users\\Test\\Discord.lnk")

    def test_volume_and_brightness_endpoints(self):
        client = make_client()
        self.assertEqual(client.get("/api/system/volume").status_code, 401)
        with mock.patch.object(server, "get_volume", return_value=64), \
                mock.patch.object(server, "get_mute", return_value=False), \
                mock.patch.object(server, "set_volume", return_value=True), \
                mock.patch.object(server, "get_brightness", return_value=55), \
                mock.patch.object(server, "set_brightness", return_value=(True, "Display brightness set to 72%.")):
            res = client.post("/api/system/volume", json={"level": 45}, headers=AUTH_HEADERS)
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.json()["ok"])

            b_get = client.get("/api/system/brightness", headers=AUTH_HEADERS)
            self.assertEqual(b_get.status_code, 200)
            self.assertEqual(b_get.json()["level"], 55)

            b_post = client.post("/api/system/brightness", json={"level": 72}, headers=AUTH_HEADERS)
            self.assertEqual(b_post.status_code, 200)
            self.assertTrue(b_post.json()["ok"])

    def test_enriched_telemetry_endpoint(self):
        client = make_client()
        with mock.patch.object(server, "get_volume", return_value=70), \
                mock.patch.object(server, "get_mute", return_value=False), \
                mock.patch.object(server, "get_brightness", return_value=80):
            res = client.get("/api/system/telemetry", headers=AUTH_HEADERS)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["ok"])
        self.assertIn("cpu_cores", body)
        self.assertIn("network", body)
        self.assertIn("volume", body)
        self.assertIn("brightness", body)

    def test_media_keys_map_playpause_correctly(self):
        with mock.patch("os.name", "nt"), mock.patch("ctypes.windll", create=True) as wd:
            self.assertTrue(media_mod._press_key("playpause"))
            self.assertTrue(wd.user32.keybd_event.called)
            first_vk = wd.user32.keybd_event.call_args_list[0][0][0]
            self.assertEqual(first_vk, 0xB3)


class TestMusicStreamAndFallback(unittest.TestCase):
    def test_audio_stream_fallback_and_auth(self):
        info = orchestrator.resolve_audio_stream_info("")
        self.assertIsNotNone(info)
        self.assertEqual(info["mime"], "audio/mpeg")
        self.assertTrue(info["url"].startswith("https://"))

        client = make_client()
        unauth = client.get("/api/music/stream?videoId=test123")
        self.assertEqual(unauth.status_code, 401)

    def test_apple_music_failure_falls_back_to_builtin(self):
        played = []

        def fake_builtin(query="", **kw):
            played.append(query)
            return {"title": "Groove Salad", "artist": "KALKI Radio", "videoId": "gs01"}

        ok, msg = commands_media.music_command("play music", {
            "spotify": mock.Mock(is_configured=lambda: False),
            "media": mock.Mock(now_playing_json=lambda: {}),
            "open_url": mock.Mock(),
            "set_volume": lambda v: True,
            "open_apple_music": lambda: None,
            "music_app": lambda: "apple_music",
            "apple_music": lambda q: "Opened Apple Music. It didn't start playing on its own, so press play there.",
            "play_builtin": fake_builtin,
        })
        self.assertTrue(ok)
        self.assertIn("KALKI Music", msg)
        self.assertTrue(played)


class TestMoodGreetingsAndPersona(unittest.TestCase):
    def test_startup_greetings_by_mood(self):
        cfg = mock.Mock(PERSONA="savage", ROAST_MODE=False, OWNER_TITLE="Alex")
        g_boot = persona.startup_greeting(cfg, reason="boot")
        self.assertEqual(g_boot["mood"], "savage")
        self.assertTrue(len(g_boot["text"]) > 10)

        g_reopen = persona.startup_greeting(cfg, reason="reopen", hidden_sec=30)
        self.assertEqual(g_reopen["mood"], "savage")
        self.assertEqual(g_reopen["reason"], "reopen")

        cfg_calm = mock.Mock(PERSONA="calm", ROAST_MODE=False, OWNER_TITLE="")
        self.assertEqual(persona.startup_greeting(cfg_calm, reason="boot")["mood"], "calm")

    def test_greeting_startup_endpoint(self):
        client = make_client()
        self.assertEqual(client.post("/api/greeting/startup", json={}).status_code, 401)
        with mock.patch.object(server.config, "WELCOME_BACK_GREETING", False, create=True):
            off = client.post("/api/greeting/startup", json={"reason": "reopen", "hiddenSec": 25}, headers=AUTH_HEADERS).json()
        self.assertFalse(off["enabled"])  # the welcome-back line is opt-in
        with mock.patch.object(server.config, "WELCOME_BACK_GREETING", True, create=True):
            res = client.post(
                "/api/greeting/startup",
                json={"reason": "reopen", "hiddenSec": 25},
                headers=AUTH_HEADERS,
            )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["ok"])
        self.assertIn("text", data)
        self.assertIn("mood", data)

    def test_smalltalk_keeps_greeting_prefix_contract(self):
        with mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "OWNER_TITLE", "boss", create=True):
            out = commands_chat.smalltalk_command("hello", hour=9)
            self.assertIsNotNone(out)
            self.assertTrue(out.startswith("Good morning, boss."))


class TestICalAndWorkflows(unittest.TestCase):
    def test_ical_parser_handles_folded_vevents(self):
        sample = (
            "BEGIN:VCALENDAR\r\n"
            "BEGIN:VEVENT\r\n"
            "UID:evt-1\r\n"
            "DTSTART:20261201T093000Z\r\n"
            "SUMMARY:Design Review &\r\n"
            "  Sprint Sync\r\n"
            "LOCATION:Room A\\, Floor 2\r\n"
            "END:VEVENT\r\n"
            "BEGIN:VEVENT\r\n"
            "UID:evt-2\r\n"
            "DTSTART;VALUE=DATE:20261202\r\n"
            "SUMMARY:Release Day\r\n"
            "END:VEVENT\r\n"
            "END:VCALENDAR\r\n"
        )
        events = gcal.parse_ics_text(sample)
        self.assertEqual(len(events), 2)
        self.assertEqual(events[0]["summary"], "Design Review & Sprint Sync")
        self.assertEqual(events[0]["location"], "Room A, Floor 2")
        self.assertEqual(events[1]["start"], {"date": "2026-12-02"})

    def test_ical_setting_schema_accepts_webcal_and_empty(self):
        self.assertEqual(settings_schema.validate("ICAL_FEED_URL", ""), "")
        self.assertEqual(
            settings_schema.validate("ICAL_FEED_URL", "webcal://example.com/cal.ics"),
            "https://example.com/cal.ics",
        )

    def test_calendar_connect_reports_honest_missing_oauth_and_rejects_private_ical(self):
        with mock.patch.object(routes_calendar.config, "GOOGLE_CLIENT_ID", "", create=True), \
                mock.patch.object(routes_calendar.config, "GOOGLE_CLIENT_SECRET", "", create=True), \
                mock.patch.object(gcal, "CRED_PATH", None):
            payload, code = routes_calendar.connect({})
            self.assertEqual(code, 200)
            self.assertFalse(payload["ok"])
            self.assertTrue(payload.get("needsConfig"))

        client = make_client()
        bad = client.post("/api/calendar/ical", json={"url": "http://127.0.0.1/private.ics"}, headers=AUTH_HEADERS)
        self.assertEqual(bad.status_code, 400)

    def test_workflow_uses_app_launcher_and_play_builtin(self):
        workflows.MODES["__test_beta2"] = [("open_app", "discord"), ("play_music", "lofi beats")]
        try:
            with mock.patch("workflows.app_is_open", return_value=False), \
                    mock.patch("app_launcher.launch", return_value=True) as lnch, \
                    mock.patch("orchestrator.play_builtin", return_value={"title": "LoFi Mix"}) as pb:
                out = workflows.run_mode("__test_beta2")
            self.assertTrue(out["ok"])
            lnch.assert_called_once_with("discord")
            pb.assert_called_once_with(query="lofi beats")
        finally:
            workflows.MODES.pop("__test_beta2", None)


if __name__ == "__main__":
    unittest.main()
