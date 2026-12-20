"""Regression tests for KALKI v2.0.0-beta.4 upgrades."""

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
import commands_media  # noqa: E402
import config  # noqa: E402
import media_mod  # noqa: E402
import runtime_security  # noqa: E402
import screen_guide  # noqa: E402
import semantic_memory  # noqa: E402
import server  # noqa: E402

_REAL_ASK_AI_STREAM = getattr(server, "_original_ask_ai_stream", server.ask_ai_stream)


TOKEN = runtime_security.get_api_token()
BASE_URL = f"http://127.0.0.1:{server.config.PORT}"
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


def make_client() -> TestClient:
    return TestClient(api_app.create_app(), base_url=BASE_URL)


class TestBeta4Fixes(unittest.TestCase):
    def test_get_threads_list_and_wifi_overview_do_not_404(self):
        client = make_client()
        rt = client.get("/api/threads/list", headers=AUTH_HEADERS)
        self.assertEqual(rt.status_code, 200)
        self.assertTrue(rt.json().get("ok"))
        self.assertIn("threads", rt.json())

        with mock.patch.object(server.wifi_security, "overview", return_value={"ok": True, "current": {"ssid": "LabWiFi"}}):
            rw = client.get("/api/wifi/overview", headers=AUTH_HEADERS)
            self.assertEqual(rw.status_code, 200)
            self.assertEqual(rw.json()["current"]["ssid"], "LabWiFi")

    def test_memory_search_route_finds_partial_and_bm25_hits(self):
        client = make_client()
        semantic_memory.memory.add_memory("Favorite late night coding snack is ramen", tags=["Preferences"], importance=6)
        res = client.post("/api/memory/search", json={"query": "ramen snack"}, headers=AUTH_HEADERS)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["ok"])
        self.assertTrue(any("ramen" in d["text"].lower() for d in body["memories"]))

    def test_play_some_music_on_apple_music_does_not_hijack_builtin(self):
        calls = []
        builtin_calls = []

        def fake_apple(q=None):
            calls.append(q)
            return "Opened Apple Music. Press Play on a song or playlist if it didn't start on its own."

        deps = {
            "spotify": mock.Mock(is_configured=lambda: False),
            "media": mock.Mock(now_playing_json=lambda: {}),
            "open_url": mock.Mock(),
            "set_volume": mock.Mock(),
            "open_apple_music": mock.Mock(),
            "music_app": lambda: "apple_music",
            "apple_music": fake_apple,
            "play_builtin": lambda query="": builtin_calls.append(query) or {"title": "Synth Pulse", "artist": "KALKI Radio"},
        }
        handled, reply = commands_media.music_command("play some music on apple music", deps)
        self.assertTrue(handled)
        self.assertEqual(calls, [None])
        self.assertEqual(builtin_calls, [])
        self.assertIn("Apple Music", reply)

    def test_pet_react_route_progressive_anger_and_hide(self):
        client = make_client()
        prev_persona = getattr(config, "PERSONA", "buddy")
        try:
            config.PERSONA = "savage"
            r1 = client.post("/api/pet/react", json={"hits": 1, "action": "hit"}, headers=AUTH_HEADERS)
            self.assertEqual(r1.status_code, 200)
            self.assertEqual(r1.json()["stage"], "annoyed")

            r3 = client.post("/api/pet/react", json={"hits": 3, "action": "hit"}, headers=AUTH_HEADERS)
            self.assertEqual(r3.status_code, 200)
            self.assertEqual(r3.json()["stage"], "angry")

            r4 = client.post("/api/pet/react", json={"hits": 4, "action": "hide"}, headers=AUTH_HEADERS)
            self.assertEqual(r4.status_code, 200)
            self.assertEqual(r4.json()["stage"], "hide")
            self.assertEqual(r4.json()["hideSec"], 60)

            rb = client.post("/api/pet/react", json={"hits": 1, "action": "return"}, headers=AUTH_HEADERS)
            self.assertEqual(rb.status_code, 200)
            self.assertEqual(rb.json()["stage"], "return")
        finally:
            config.PERSONA = prev_persona

    def test_make_discord_server_local_trigger_and_auto_run(self):
        with mock.patch.object(screen_guide.guide, "_focus_target_app_for_goal"), \
                mock.patch.object(screen_guide.guide, "start", return_value={"active": True, "status": "locating"}) as st:
            handled, reply = server.handle_local("make a discord server")
            self.assertTrue(handled)
            self.assertIn("Discord", reply)
            st.assert_called_once()

        client = make_client()
        with mock.patch.object(screen_guide.guide, "set_auto_run", return_value={"active": True, "autoRun": True}):
            res = client.post("/api/guide/auto_run", json={"enabled": True}, headers=AUTH_HEADERS)
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.json()["autoRun"])

    def test_uia_play_never_lies_when_playback_did_not_start_and_discord_launcher(self):
        # 1. uia_play_app must return False if GSMTC never reports playback started
        with mock.patch.object(media_mod, "find_app_window", return_value=(1234, (0, 0, 800, 600), "Apple Music")), \
                mock.patch.object(media_mod, "is_app_playing", return_value=False), \
                mock.patch("ctypes.windll", create=True), \
                mock.patch("os.name", "nt"), \
                mock.patch("time.sleep"):
            self.assertFalse(media_mod.uia_play_app("Apple Music"))

        # 2. Discord Squirrel entry uses Update.exe --processStart Discord.exe
        with mock.patch.object(app_launcher, "find", return_value=("Discord", "com.squirrel.Discord.Discord")), \
                mock.patch.dict(os.environ, {"LOCALAPPDATA": r"C:\Users\Test\AppData\Local"}), \
                mock.patch("os.path.exists", return_value=True), \
                mock.patch("subprocess.Popen") as popen:
            launched = app_launcher.launch("discord")
            self.assertEqual(launched, "Discord")
            popen.assert_called_once_with([
                os.path.join(r"C:\Users\Test\AppData\Local", "Discord", "Update.exe"),
                "--processStart", "Discord.exe",
            ])

    def test_screen_guide_auto_run_advances_step(self):
        mgr = screen_guide.ScreenGuideManager()
        published = []
        clicked = []
        steps = [
            {"status": "found", "target_label": "Add a Server (+)", "instruction": "Click +", "box": [100, 100, 150, 150]},
            {"status": "done", "target_label": "", "instruction": "Server created!", "box": None},
        ]
        with mock.patch.object(mgr, "_focus_target_app_for_goal"), \
                mock.patch.object(screen_guide.events, "publish", side_effect=lambda t, d: published.append(d)), \
                mock.patch.object(mgr, "click_current_step", side_effect=lambda: (clicked.append(1), mgr.advance(reason="click", blocking=True))):
            s1 = mgr.start("Create a Discord server", locate_fn=lambda *a, **k: steps.pop(0), blocking=True, auto_run=False)
            self.assertEqual(s1["status"], "pointing")
            s2 = mgr.set_auto_run(True)
            self.assertTrue(s2["autoRun"])
            import time
            for _ in range(30):
                if mgr.state()["status"] == "completed":
                    break
                time.sleep(0.1)
            self.assertGreaterEqual(len(clicked), 1)
            self.assertEqual(mgr.state()["status"], "completed")

    def test_ask_ai_stream_no_infinite_recursion_on_provider_failure(self):
        import config
        import server
        from core import model_manager

        server._PROVIDER_FAILURES.clear()
        orig_ask_ai_stream = server.ask_ai_stream
        real_stream = getattr(sys.modules.get("test_phase0"), "_real_ask_ai_stream", None) or _REAL_ASK_AI_STREAM
        orig_model = server.STATE.get("model")
        orig_gem_key = getattr(config, "GEMINI_API_KEY", "")
        orig_groq_key = getattr(config, "GROQ_API_KEY", "")
        orig_stream_fn = server._stream_openai_with_tools
        orig_route = model_manager.route_request
        calls = {"gemini": 0, "groq": 0}
        fail_groq = False

        def _fake_stream(api_url, headers, model, messages, **kwargs):
            if "generativelanguage.googleapis.com" in api_url:
                calls["gemini"] += 1
                raise RuntimeError("401 UNAUTHENTICATED")
            if "api.groq.com" in api_url:
                calls["groq"] += 1
                if fail_groq:
                    raise RuntimeError("503 Groq down")
                yield f"groq-ok:{model}"
                return
            yield "other-ok"

        try:
            server.ask_ai_stream = real_stream
            model_manager.route_request = lambda m: (m, False)
            server.STATE["model"] = "gemini-2.5-flash"
            config.GEMINI_API_KEY = "test-gem"
            config.GROQ_API_KEY = "test-groq"
            server._stream_openai_with_tools = _fake_stream

            out = "".join(server.ask_ai_stream([{"role": "user", "content": "hi"}]))
            self.assertIn("groq-ok:", out)
            self.assertEqual(calls["gemini"], 1)
            self.assertEqual(calls["groq"], 1)

            # Both Gemini and Groq failing must stop cleanly after max 1 fallback (never recurse/segfault).
            server._PROVIDER_FAILURES.clear()
            server._PROVIDER_DEAD.clear()  # a rejected key is otherwise skipped for hours
            calls["gemini"] = 0
            calls["groq"] = 0
            fail_groq = True
            out2 = "".join(server.ask_ai_stream([{"role": "user", "content": "hi"}]))
            self.assertTrue(len(out2) > 10)
            self.assertEqual(calls["gemini"], 1)
            self.assertEqual(calls["groq"], 1)
        finally:
            server.ask_ai_stream = orig_ask_ai_stream
            server._PROVIDER_FAILURES.clear()
            server.STATE["model"] = orig_model
            config.GEMINI_API_KEY = orig_gem_key
            config.GROQ_API_KEY = orig_groq_key
            server._stream_openai_with_tools = orig_stream_fn
            model_manager.route_request = orig_route

    def test_media_now_payload_prefers_playing_apple_music(self):
        import orchestrator
        import server

        orig_now = server.media_mod.now_playing_json
        orig_builtin = orchestrator.current_builtin_track
        orig_queue = orchestrator.current_queue_state
        try:
            orchestrator.current_builtin_track = lambda: {
                "ok": True,
                "status": "Playing",
                "title": "Lofi Hip Hop Radio",
                "artist": "Lofi Girl",
                "source": "KALKI Music",
            }
            orchestrator.current_queue_state = lambda: {"queue": [], "queueIndex": 0}
            server.media_mod.now_playing_json = lambda: {
                "ok": True,
                "status": "Playing",
                "title": "The Last of Us",
                "artist": "Gustavo Santaolalla",
                "source": "Apple Music",
                "thumbnail": None,
                "position": 12.0,
                "duration": 180.0,
            }
            payload = server._media_now_payload()
            self.assertEqual(payload["source"], "Apple Music")
            self.assertEqual(payload["title"], "The Last of Us")
            self.assertEqual(payload["status"], "Playing")

            # When OS media reports NoMedia, fall back to KALKI built-in music.
            server.media_mod.now_playing_json = lambda: {"ok": True, "status": "NoMedia", "title": "Nothing playing"}
            payload2 = server._media_now_payload()
            self.assertEqual(payload2["source"], "KALKI Music")
            self.assertEqual(payload2["title"], "Lofi Hip Hop Radio")
        finally:
            server.media_mod.now_playing_json = orig_now
            orchestrator.current_builtin_track = orig_builtin
            orchestrator.current_queue_state = orig_queue


if __name__ == "__main__":
    unittest.main()
