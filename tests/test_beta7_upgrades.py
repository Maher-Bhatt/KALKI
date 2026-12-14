"""Verification suite for KALKI v2.0.0-beta.7:
- Unique context-aware greetings (no scripted repetition, optional fast AI hook, Mock-safe)
- Anti-cliche human system prompt + recent conversation topic memory
- Electron single-voice startup gating & WebSocket watchdog + Notch stuck-error/shadow fixes
- Upgraded Eclipse Orb + Pearl-White Chibi Sentinel Robot companion markers
"""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import json  # noqa: E402
import tempfile  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from fastapi.testclient import TestClient  # noqa: E402
import api_app  # noqa: E402
import persona  # noqa: E402
import server  # noqa: E402

AUTH_HEADERS = {"X-KALKI-Token": server.API_TOKEN}


class TestBeta7Upgrades(unittest.TestCase):
    def test_startup_greeting_is_unique_and_mock_safe(self):
        # Clear history first to test combinatorial freshness without cross-test pollution.
        persona._RECENT_GREETINGS.clear()
        cfg = mock.Mock(PERSONALITY="buddy", USER_NAME="Maher")

        seen = []
        for _ in range(10):
            res = persona.startup_greeting(cfg, reason="boot", context_hint="Recent: Play music on Apple Music")
            line = res["text"] if isinstance(res, dict) else str(res)
            self.assertTrue(isinstance(res, dict) and isinstance(line, str) and len(line) > 8)
            self.assertNotIn("MagicMock", line)
            self.assertNotIn("Mock", line)
            if seen:
                self.assertNotEqual(line, seen[-1])
            seen.append(line)

        self.assertGreaterEqual(len(set(seen)), 8)

    def test_startup_greeting_supports_ai_hook_and_fallback(self):
        persona._RECENT_GREETINGS.clear()
        cfg = mock.Mock(PERSONALITY="calm", USER_NAME="Aarav")
        ai_res = persona.startup_greeting(
            cfg,
            reason="boot",
            ai_fn=lambda _p: '"Morning Aarav — quiet coffee start today or diving straight in?"',
        )
        self.assertEqual(ai_res["text"], "Morning Aarav — quiet coffee start today or diving straight in?")

        # If ai_fn fails, gracefully fall back to a fresh local line.
        def _boom(_p):
            raise RuntimeError("offline")

        fallback = persona.startup_greeting(cfg, reason="boot", ai_fn=_boom)
        self.assertTrue(len(fallback["text"]) > 6)
        self.assertNotEqual(fallback["text"], ai_res["text"])

    def test_api_greeting_startup_endpoint(self):
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        resp = client.post("/api/greeting/startup", headers=AUTH_HEADERS)
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertIn("text", body)
        self.assertTrue(isinstance(body["text"], str) and len(body["text"]) > 4)

    def test_system_prompt_bans_cliches_and_injects_recent_topics(self):
        self.assertIn("Never open with 'Sure!'", server.SYSTEM_PROMPT_BASE)
        fake_threads = mock.Mock()
        fake_threads.list_threads.return_value = [
            {"title": "Discord server setup"},
            {"title": "Apple Music playlist"},
        ]
        with mock.patch.object(server, "threads", fake_threads), mock.patch.object(server, "get_memory_prompt", return_value=""):
            prompt = server.build_system_prompt("hello")
        self.assertIn("RECENT CONVERSATION TOPICS", prompt)
        self.assertIn("Discord server setup", prompt)

    def test_electron_host_dual_voice_and_notch_pet_invariants(self):
        sidecar_ts = (ROOT / "desktop" / "src" / "main" / "sidecar.ts").read_text(encoding="utf-8")
        index_ts = "\n".join(
            (ROOT / "desktop" / "src" / "main" / f).read_text(encoding="utf-8")
            for f in ("index.ts", "windowFactory.ts")
        )
        notch_tsx = (ROOT / "desktop" / "src" / "renderer" / "src" / "notch" / "NotchWindow.tsx").read_text(encoding="utf-8")
        notch_css = (ROOT / "desktop" / "src" / "renderer" / "src" / "notch" / "notch.css").read_text(encoding="utf-8")
        voice_ts = (ROOT / "desktop" / "src" / "renderer" / "src" / "audio" / "voiceEngine.ts").read_text(encoding="utf-8")
        bolt_tsx = (ROOT / "desktop" / "src" / "renderer" / "src" / "pet" / "Bolt.tsx").read_text(encoding="utf-8")
        orb_tsx = (ROOT / "desktop" / "src" / "renderer" / "src" / "components" / "Orb.tsx").read_text(encoding="utf-8")
        server_py = "\n".join(
            (ROOT / "app" / f).read_text(encoding="utf-8")
            for f in ("server.py", "lifecycle.py")
        )
        pkg_json = json.loads((ROOT / "desktop" / "package.json").read_text(encoding="utf-8"))

        self.assertRegex(pkg_json["version"], r"^(?:2\.0\.0-beta\.(?:[7-9]|\d{2,})|2\.\d+\.\d+(?:-\S+)?)$")
        self.assertIn("KALKI_ELECTRON_HOST: '1'", sidecar_ts)
        self.assertIn("45_000", sidecar_ts)
        self.assertRegex(index_ts, r"NOTCH = \{ width: 580, height: (?:320|392|440) \}")
        self.assertIn("voice.phase !== 'idle' && voice.phase !== 'error'", notch_tsx)
        self.assertIn("scheduleErrorReset", voice_ts)
        self.assertNotIn("0 24px 58px", notch_css)
        self.assertIn("'laptop'", bolt_tsx)
        self.assertIn("'headphones'", bolt_tsx)
        self.assertIn("drawRibbon", orb_tsx)
        self.assertIn('KALKI_ELECTRON_HOST', server_py)


if __name__ == "__main__":
    unittest.main()
