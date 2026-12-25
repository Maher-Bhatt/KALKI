"""Regression and integration tests for v2.0.0-beta.3 overhaul."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import json  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import media_mod  # noqa: E402
import orchestrator  # noqa: E402
import persona  # noqa: E402
import runtime_security  # noqa: E402
import screen_guide  # noqa: E402
import server  # noqa: E402
import settings_schema  # noqa: E402
import tool_policy  # noqa: E402
import workflows  # noqa: E402


TOKEN = runtime_security.get_api_token()
BASE_URL = f"http://127.0.0.1:{server.config.PORT}"
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


def make_client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


class TestAppLaunchAndOpenNormalization(unittest.TestCase):
    def test_open_the_youtube_opens_browser_without_launcher_stall(self):
        for phrase in ("open the youtube", "hey open the youtube"):
            with mock.patch.object(server.app_launcher, "launch") as lnch, \
                    mock.patch.object(server.webbrowser, "open") as wb:
                ok, msg = server.handle_local(phrase)
            self.assertTrue(ok)
            self.assertIn("youtube", msg.lower())
            lnch.assert_not_called()
            wb.assert_called_once_with(server.WEB_APPS["youtube"])

    def test_system_control_open_url_and_gated_open_app(self):
        tool_policy.reset()
        with mock.patch.object(server, "ask_native_permission") as ask, \
                mock.patch.object(server.webbrowser, "open") as wb:
            res_url = server.execute_tool_call("system_control", json.dumps({"action": "open_url", "target": "discord.com"}))
        ask.assert_not_called()
        self.assertIn("https://discord.com", res_url)
        wb.assert_called_once()

        with mock.patch.object(server, "ask_native_permission") as ask_app, \
                mock.patch.object(server.webbrowser, "open") as wb2:
            res_web = server.execute_tool_call("system_control", json.dumps({"action": "open_app", "target": "the youtube"}))
        ask_app.assert_not_called()
        self.assertIn("youtube", res_web.lower())
        wb2.assert_called_once()

        with mock.patch.object(server, "ask_native_permission", return_value=False) as ask_shell:
            res_shell = server.execute_tool_call("system_control", json.dumps({"action": "open_app", "target": "powershell"}))
        self.assertTrue(ask_shell.call_args.kwargs.get("always"))
        self.assertIn("blocked", res_shell.lower())


class TestFastLocalTTSAndPushDefault(unittest.TestCase):
    def test_defaults_are_neural_tts_and_push_to_talk(self):
        self.assertEqual(settings_schema.SCHEMA["TTS_PROVIDER"].default, "edge")
        self.assertEqual(settings_schema.SCHEMA["TTS_VOICE"].default, "en-US-AndrewNeural")
        self.assertEqual(settings_schema.SCHEMA["LISTEN_MODE"].default, "push")

    @unittest.skipUnless(os.name == "nt", "Windows COM SAPI check")
    def test_fast_sapi_synthesizes_valid_wav_quickly(self):
        # Warm once, then verify low-latency in-memory WAV output
        _ = server._build_fast_sapi_bytes("Warmup check.")
        t0 = time.perf_counter()
        wav_bytes = server._build_fast_sapi_bytes("Testing instant speech synthesis.")
        elapsed_ms = (time.perf_counter() - t0) * 1000
        self.assertTrue(wav_bytes.startswith(b"RIFF"))
        self.assertGreater(len(wav_bytes), 200)
        self.assertLess(elapsed_ms, 500.0)

    @unittest.skipUnless(os.name == "nt", "Windows COM SAPI check")
    def test_fast_sapi_does_not_speak_xml_tags_on_offline_alerts(self):
        import tts_service

        with mock.patch.object(server.config, "TTS_EMOTIONS", True, create=True), \
                mock.patch.object(server.config, "TTS_RATE", "+15%", create=True), \
                mock.patch.object(server.config, "AI_PERSONA", "savage", create=True):
            _ = server._build_fast_sapi_bytes("Warmup.")
            wav_bytes = server._build_fast_sapi_bytes("Internet connection lost.")
        # Plain "Internet connection lost." is ~80-115 KB; reading raw SSML tags inflates to ~900+ KB.
        self.assertTrue(wav_bytes.startswith(b"RIFF"))
        self.assertLess(len(wav_bytes), 220_000)
        cleaned = tts_service.clean_for_speech('<speak><prosody rate="+10%">Internet connection lost.</prosody></speak>')
        self.assertEqual(cleaned, "Internet connection lost.")


class TestMusicSearchAndPriority(unittest.TestCase):
    def test_now_json_prioritizes_active_kalki_music_over_paused_browser(self):
        client = make_client()
        orchestrator.play_builtin(video_id="gJLIiF15wjQ", title="Upbeat Mix", artist="KALKI Radio")
        try:
            with mock.patch.object(media_mod, "now_playing_json", return_value={
                "ok": True,
                "status": "Paused",
                "title": "Old YouTube Tab",
                "artist": "Chrome",
                "source": "YouTube in browser",
            }):
                res = client.get("/api/media/now_json", headers=AUTH_HEADERS)
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["status"], "Playing")
            self.assertEqual(body["title"], "Upbeat Mix")
            self.assertIn("queue", body)
        finally:
            orchestrator.control_builtin("pause")

    def test_music_search_endpoint_returns_tracks(self):
        client = make_client()
        with mock.patch.object(orchestrator, "search_youtube_tracks", return_value=[
            {"id": "yt-abc", "videoId": "dQw4w9WgXcQ", "title": "Track One", "artist": "Artist", "thumbnail": "x"}
        ]):
            res = client.post("/api/music/search", json={"query": "synthwave", "limit": 4}, headers=AUTH_HEADERS)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()["ok"])
        self.assertEqual(res.json()["tracks"][0]["title"], "Track One")


class TestModesSavageAndGuideRoutes(unittest.TestCase):
    def test_cgf_alias_maps_to_ctf_mode(self):
        self.assertEqual(workflows.find_mode("cgf mode"), "ctf mode")
        self.assertIn("play_music", [s[0] for s in workflows.MODES["study mode"]])
        self.assertIn("focus_start", [s[0] for s in workflows.MODES["developer mode"]])

    def test_savage_persona_keeps_slur_guard_and_edgy_reopen(self):
        self.assertIn("Personality: Savage", persona.PERSONAS["savage"]["prompt"])
        self.assertIn("Never use slurs", persona.PERSONAS["savage"]["prompt"])
        cfg = mock.Mock(PERSONA="savage", ROAST_MODE=False, OWNER_TITLE="boss")
        g = persona.startup_greeting(cfg, reason="reopen", hidden_sec=25)
        self.assertEqual(g["mood"], "savage")
        self.assertGreater(len(g["text"]), 10)

    def test_foreground_rect_and_guide_click_step_routes(self):
        client = make_client()
        with mock.patch.object(media_mod, "foreground_window_rect", return_value={"ok": True, "title": "Discord", "x": 100, "y": 50, "width": 800, "height": 600}):
            fg = client.get("/api/system/foreground_rect", headers=AUTH_HEADERS)
        self.assertEqual(fg.status_code, 200)
        self.assertEqual(fg.json()["title"], "Discord")

        with mock.patch.object(screen_guide.guide, "click_current_step", return_value={"ok": True, "clicked": "Next"}):
            ck = client.post("/api/guide/click_step", json={}, headers=AUTH_HEADERS)
        self.assertEqual(ck.status_code, 200)
        self.assertTrue(ck.json()["ok"])


if __name__ == "__main__":
    unittest.main()
