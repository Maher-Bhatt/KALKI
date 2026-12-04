"""Verification suite for multilingual voice/onboarding, cross-language humor, and Badass Pro Max Savage Mode."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import base64  # noqa: E402
import io  # noqa: E402
import types  # noqa: E402
import unittest  # noqa: E402
import wave  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from fastapi.testclient import TestClient  # noqa: E402
import api_app  # noqa: E402
import cloud_ai  # noqa: E402
import commands_chat  # noqa: E402
import persona  # noqa: E402
import server  # noqa: E402
import settings_schema  # noqa: E402
import vision  # noqa: E402
import voice_turn  # noqa: E402
import wake_detect  # noqa: E402

AUTH_HEADERS = {"X-KALKI-Token": server.API_TOKEN}


def _cfg(**kw):
    return types.SimpleNamespace(**kw)


def _wav(seconds: float = 0.15) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\x01\x00" * int(16000 * seconds))
    return buf.getvalue()


class TestMultilingualAndSavageBackend(unittest.TestCase):
    def test_supported_language_codes_validate_and_normalize(self):
        for code in ("en-IN", "en-US", "en-GB", "hi-Latn", "hi-IN", "es-ES", "fr-FR", "de-DE", "ja-JP"):
            self.assertEqual(settings_schema.validate("STT_LANGUAGE", code), code)
        self.assertEqual(persona.normalize_language_code("hinglish"), "hi-Latn")
        self.assertEqual(persona.normalize_language_code("hi_IN"), "hi-IN")
        self.assertEqual(persona.normalize_language_code("de"), "de-DE")

    def test_prompt_block_injects_language_humor_and_badass_savage(self):
        block = persona.prompt_block(_cfg(PERSONA="savage", HUMOR_LEVEL=2, STT_LANGUAGE="hi-Latn"))
        self.assertIn("Personality: Savage", block)
        self.assertIn("Badass Pro Max", block)
        self.assertIn("Never use slurs", block)
        self.assertIn("same language and script", block)
        self.assertIn("Hinglish", block)
        self.assertIn("Humour: high", block)
        self.assertIn("translat", block.lower())

    def test_roast_mode_does_not_override_explicit_persona_anywhere(self):
        cfg_calm = _cfg(PERSONA="calm", ROAST_MODE=True, OWNER_NAME="Maher", STT_LANGUAGE="hi-Latn")
        self.assertEqual(persona.current(cfg_calm), "calm")
        greet = persona.startup_greeting(cfg_calm, reason="boot")
        self.assertEqual(greet["mood"], "calm")
        poke = persona.pet_poke_reply(cfg_calm, hits=1, action="hit")
        self.assertEqual(poke["mood"], "calm")
        with mock.patch.object(server.config, "PERSONA", "calm", create=True), \
                mock.patch.object(server.config, "ROAST_MODE", True, create=True):
            status = server.build_status_payload(hidden=None, is_listener=False, consume_wake=False)
            self.assertEqual(status["persona"], "calm")
            self.assertIn("sttLanguage", status)

    def test_multilingual_previews_and_localized_greetings_and_smalltalk(self):
        for lang_code in ("hi-Latn", "hi-IN", "es-ES", "fr-FR", "de-DE", "ja-JP"):
            prev = persona.preview_reply("savage", 2, "normal", "", "", language=lang_code)
            self.assertTrue(len(prev) > 15, f"empty preview for {lang_code}")
            greet = persona.startup_greeting(_cfg(PERSONA="savage", HUMOR_LEVEL=2, STT_LANGUAGE=lang_code, OWNER_NAME="Aarav"))
            self.assertEqual(greet["mood"], "savage")
            self.assertTrue(len(greet["text"]) > 10)

        with mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "OWNER_TITLE", "", create=True), \
                mock.patch.object(server.config, "STT_LANGUAGE", "hi-Latn", create=True):
            reply = commands_chat.smalltalk_command("namaste bhai")
            self.assertIsNotNone(reply)
            self.assertTrue(any(w in reply.lower() for w in ("bhai", "scene", "kaam")), reply)

        with mock.patch.object(server.config, "STT_LANGUAGE", "hi-IN", create=True), \
                mock.patch.object(server.config, "PERSONA", "buddy", create=True), \
                mock.patch.object(server.config, "OWNER_TITLE", "", create=True):
            reply_hi = commands_chat.smalltalk_command("नमस्ते")
            self.assertIsNotNone(reply_hi)
            self.assertTrue(any(0x0900 <= ord(c) <= 0x097F for c in reply_hi))

    def test_whisper_stt_params_and_language_propagation(self):
        lang_hi, prompt_hi = voice_turn.whisper_stt_params("hi-IN", "KALKI")
        self.assertEqual(lang_hi, "hi")
        self.assertNotIn("KALKI", prompt_hi)

        lang_hing, prompt_hing = voice_turn.whisper_stt_params("hi-Latn", "KALKI")
        self.assertEqual(lang_hing, "")
        self.assertIn("bhai", prompt_hing.lower())

        lang_ja, prompt_ja = voice_turn.whisper_stt_params("ja-JP", "KALKI")
        self.assertEqual(lang_ja, "ja")
        self.assertIn("こんにちは", prompt_ja)

        wav = _wav()
        with mock.patch.object(voice_turn.config, "GROQ_API_KEY", "gsk_test", create=True), \
                mock.patch.object(voice_turn.config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(voice_turn, "_whisper", return_value="") as w_mock, \
                mock.patch.object(voice_turn, "_google", return_value="namaste kalki"):
            res, code = voice_turn.transcribe_route({
                "audio": base64.b64encode(wav).decode("ascii"),
                "language": "hi-IN",
            })
        self.assertEqual(code, 200)
        self.assertTrue(res["ok"])
        self.assertEqual(res["engine"], "google")
        self.assertEqual(w_mock.call_args[0][5], "hi")

    def test_wake_detect_supports_hindi_hinglish_spanish_french_german_and_japanese(self):
        for phrase in ("हे कल्कि आज मौसम कैसा है", "नमस्ते कल्कि", "カルキ、今何時？", "hola kalki qué tal", "salut kalki"):
            lvl, cmd, _ = wake_detect.classify(phrase)
            self.assertEqual(lvl, "wake", f"missed wake for: {phrase} -> cmd={cmd!r}")

    def test_multilingual_tts_routing_preserves_free_tier_and_splits_non_latin(self):
        # Devanagari always picks a verified script-capable voice even on free tier.
        with mock.patch.object(server.config, "ACCOUNT_PLAN", "free", create=True), \
                mock.patch.object(server.config, "TTS_VOICE", "en-US-AndrewNeural", create=True), \
                mock.patch.object(server.config, "STT_LANGUAGE", "en-IN", create=True):
            deva_voice = server._select_speech_voice("नमस्ते भाई, सब सेट है।")
            self.assertTrue(deva_voice.startswith("hi-"), deva_voice)
            self.assertNotIn("AndrewMultilingual", deva_voice)

            ja_voice = server._select_speech_voice("こんにちは、準備完了です。")
            self.assertTrue(ja_voice.startswith("ja-"))

        # Broken en-IN-PrabhatNeural is never returned or attempted via fallback.
        self.assertNotIn("en-IN-PrabhatNeural", [v["id"] for v in server.VOICE_CATALOG])
        self.assertNotIn("en-IN-PrabhatNeural", server._edge_fallbacks_for("en-IN-PrabhatNeural", "Hello there"))

        # Locale-specific free routing works for Spanish/French/German/Hinglish/Japanese.
        for code, prefix in (
            ("es-ES", "es-"),
            ("fr-FR", "fr-"),
            ("de-DE", "de-"),
            ("ja-JP", "ja-"),
            ("hi-Latn", "en-US-BrianMultilingualNeural"),
        ):
            with mock.patch.object(server.config, "ACCOUNT_PLAN", "free", create=True), \
                    mock.patch.object(server.config, "TTS_VOICE", "en-US-AndrewNeural", create=True), \
                    mock.patch.object(server.config, "STT_LANGUAGE", code, create=True):
                chosen = server._select_speech_voice("Hola amigo, todo listo y perfecto.")
                self.assertTrue(chosen.startswith(prefix), f"{code} picked {chosen}")

        # Devanagari danda & Japanese maru split cleanly for pipelined speech.
        deva_parts = server.split_sentences_for_tts(
            "भाई सिस्टम पूरी तरह तैयार है और सारे बैकग्राउंड टास्क अब ठीक से काम कर रहे हैं। बताओ अब आज का कौन सा काम निपटाना है या कोई नया रूटीन सेट करना है।"
        )
        self.assertEqual(len(deva_parts), 2)
        ja_parts = server.split_sentences_for_tts(
            "システムの準備はすべて完了しており、音声パイプラインも各言語向けに最適化済みです。今日はどんな作業から始めましょうか。"
        )
        self.assertEqual(len(ja_parts), 2)

    def test_savage_pro_max_prosody_and_temperature(self):
        with mock.patch.object(server.config, "TTS_EMOTIONS", True, create=True), \
                mock.patch.object(server.config, "TTS_RATE", "+0%", create=True), \
                mock.patch.object(server.config, "TTS_PITCH", "+0Hz", create=True), \
                mock.patch.object(server.config, "TTS_VOLUME", "+0%", create=True):
            sav_rate, sav_pitch, sav_vol = server.analyze_speech_emotion("Warning: your tabs are on fire!", persona_name="savage")
            bud_rate, bud_pitch, bud_vol = server.analyze_speech_emotion("Warning: process crashed.", persona_name="buddy")
            self.assertEqual((bud_rate, bud_pitch), ("+7%", "+2Hz"))
            self.assertNotEqual(sav_pitch, bud_pitch)
            self.assertTrue(int(sav_pitch.replace("Hz", "")) < 0)
            self.assertEqual(sav_vol, "+10%")
            self.assertEqual(bud_vol, "+0%")

        with mock.patch.object(server.config, "PERSONA", "savage", create=True), \
                mock.patch.object(server.config, "HUMOR_LEVEL", 2, create=True):
            self.assertGreaterEqual(server._persona_temperature(with_tools=True), 0.72)
            self.assertGreaterEqual(server._persona_temperature(with_tools=False), 0.90)

    def test_cloud_startup_greeting_uses_ask_chat_and_vision_prompt_safe(self):
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        persona._RECENT_GREETINGS.clear()
        with mock.patch.object(server.config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(cloud_ai, "configured", return_value=True), \
                mock.patch.object(cloud_ai, "ask_chat", return_value="Arre boss, system full power mein hai — bol kya todna hai?") as m_chat:
            resp = client.post("/api/greeting/startup", headers=AUTH_HEADERS, json={"reason": "boot"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["text"], "Arre boss, system full power mein hai — bol kya todna hai?")
        m_chat.assert_called_once()

        # Verify vision helper does not crash on missing persona.owner_title()
        fake_resp = mock.MagicMock()
        fake_resp.read.return_value = b'{"choices":[{"message":{"content":"Screen looks clean."}}]}'
        fake_cm = mock.MagicMock()
        fake_cm.__enter__.return_value = fake_resp
        fake_cm.__exit__.return_value = False
        with mock.patch.object(vision.urllib.request, "urlopen", return_value=fake_cm):
            out = vision._call_openai_vision("https://api.example.com/v1", "key", "mdl", "Check screen", "AAAA")
        self.assertEqual(out, "Screen looks clean.")


if __name__ == "__main__":
    unittest.main()
