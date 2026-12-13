"""Verification suite for KALKI v2.0.0-beta.6 (Neural TTS default, emotions, Pro voices & onboarding schema)."""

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
import routes_settings  # noqa: E402
import server  # noqa: E402
import settings_schema  # noqa: E402

AUTH_HEADERS = {"X-KALKI-Token": server.API_TOKEN}


class TestBeta6VoiceAndOnboarding(unittest.TestCase):
    def test_local_defaults_and_legacy_migration(self):
        self.assertEqual(settings_schema.SCHEMA["TTS_PROVIDER"].default, "piper")
        self.assertEqual(settings_schema.SCHEMA["TTS_VOICE"].default, "en-US-AndrewNeural")
        self.assertEqual(routes_settings.SHOWN_SETTINGS["TTS_PROVIDER"], "piper")
        self.assertEqual(routes_settings.SHOWN_SETTINGS["TTS_VOICE"], "en-US-AndrewNeural")

        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = os.path.join(tmp, "user_config.json")
            with mock.patch.object(server.config, "_USER_CONFIG_PATH", cfg_path, create=True), \
                    mock.patch.object(server.config, "TTS_PROVIDER", "sapi", create=True), \
                    mock.patch.object(server.config, "TTS_VOICE", "en-US-AndrewMultilingualNeural", create=True), \
                    mock.patch.object(server.config, "TTS_SAPI_VOICE", "david", create=True):
                server._migrate_legacy_tts_defaults()
                self.assertEqual(server.config.TTS_PROVIDER, "piper")
                self.assertEqual(server.config.TTS_VOICE, "en-US-AndrewNeural")

            with open(cfg_path, "w", encoding="utf-8") as f:
                json.dump({"TTS_PROVIDER": "sapi"}, f)
            with mock.patch.object(server.config, "_USER_CONFIG_PATH", cfg_path, create=True), \
                    mock.patch.object(server.config, "TTS_PROVIDER", "sapi", create=True), \
                    mock.patch.object(server.config, "TTS_VOICE", "zira", create=True), \
                    mock.patch.object(server.config, "TTS_SAPI_VOICE", "david", create=True):
                server._migrate_legacy_tts_defaults()
                self.assertEqual(server.config.TTS_PROVIDER, "sapi")
                self.assertEqual(server.config.TTS_SAPI_VOICE, "zira")
                self.assertEqual(server.config.TTS_VOICE, "en-US-AndrewNeural")

    def test_free_single_voice_lock_and_pro_unlock(self):
        with mock.patch.object(server.config, "ACCOUNT_PLAN", "free", create=True), \
                mock.patch.object(server.config, "TTS_VOICE", "en-US-AvaMultilingualNeural", create=True):
            self.assertEqual(server._resolve_tts_voice(), "en-US-AndrewNeural")
            payload_free = server.tts_voices_payload()
            self.assertEqual(payload_free["plan"], "free")
            self.assertTrue(any(v["id"] == "en-US-AvaMultilingualNeural" and v["locked"] for v in payload_free["voices"]))

        with mock.patch.object(server.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(server.config, "TTS_VOICE", "en-US-AvaMultilingualNeural", create=True):
            self.assertEqual(server._resolve_tts_voice(), "en-US-AvaMultilingualNeural")
            payload_pro = server.tts_voices_payload()
            self.assertEqual(payload_pro["plan"], "pro")
            self.assertTrue(all(not v["locked"] for v in payload_pro["voices"]))

    def test_ultra_keeps_pro_voices(self):
        # v2.0 bug: Ultra was treated as "not Pro" and fell back to the Free voice.
        with mock.patch.object(server.config, "ACCOUNT_PLAN", "ultra", create=True),                 mock.patch.object(server.config, "TTS_VOICE", "en-US-AvaMultilingualNeural", create=True):
            self.assertEqual(server._resolve_tts_voice(), "en-US-AvaMultilingualNeural")
            payload = server.tts_voices_payload()
            self.assertEqual(payload["plan"], "ultra")
            self.assertTrue(all(not v["locked"] for v in payload["voices"]))

    def test_emotion_prosody_inflection(self):
        with mock.patch.object(server.config, "TTS_EMOTIONS", True, create=True), \
                mock.patch.object(server.config, "TTS_RATE", "+0%", create=True), \
                mock.patch.object(server.config, "TTS_PITCH", "+0Hz", create=True), \
                mock.patch.object(server.config, "TTS_VOLUME", "+0%", create=True):
            exc_rate, exc_pitch, _ = server.analyze_speech_emotion("Awesome, we nailed it!", persona_name="buddy")
            calm_rate, calm_pitch, _ = server.analyze_speech_emotion("All quiet here.", persona_name="calm")
            urg_rate, urg_pitch, _ = server.analyze_speech_emotion("Warning: process crashed.", persona_name="buddy")
            self.assertNotEqual(exc_rate, calm_rate)
            self.assertNotEqual(exc_pitch, calm_pitch)
            self.assertEqual(urg_rate, "+7%")
            self.assertEqual(urg_pitch, "+2Hz")

        with mock.patch.object(server.config, "TTS_EMOTIONS", False, create=True), \
                mock.patch.object(server.config, "TTS_RATE", "+0%", create=True), \
                mock.patch.object(server.config, "TTS_PITCH", "+0Hz", create=True):
            r, p, _ = server.analyze_speech_emotion("Awesome, we nailed it!", persona_name="savage")
            self.assertEqual((r, p), ("+0%", "+0Hz"))

    def test_default_piper_does_not_send_speech_to_cloud(self):
        import piper_speech

        with mock.patch.object(server.config, "TTS_PROVIDER", "piper", create=True), \
                mock.patch.object(piper_speech, "synthesize", return_value=(b"RIFF-local", "audio/wav", "piper")) as piper, \
                mock.patch.object(server.cloud_ai, "speak_bytes") as cloud:
            self.assertEqual(server._build_tts_bytes("Testing local speech."), (b"RIFF-local", "audio/wav", "piper"))
        piper.assert_called_once()
        cloud.assert_not_called()

    def test_tts_voices_route_and_onboarding_fields(self):
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        r = client.get("/api/tts/voices", headers=AUTH_HEADERS)
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertTrue(body.get("ok"))
        self.assertGreaterEqual(len(body.get("voices", [])), 5)

        for key, val in (
            ("ONBOARDING_SOURCE", "GitHub"),
            ("ONBOARDING_FOCUS", "dev"),
            ("TTS_SAPI_VOICE", "zira"),
            ("TTS_EMOTIONS", True),
        ):
            self.assertEqual(settings_schema.validate(key, val), val)


if __name__ == "__main__":
    unittest.main()
