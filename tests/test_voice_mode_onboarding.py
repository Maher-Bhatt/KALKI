"""Voice mode's server side (speech to text, text to speech) and the in-app onboarding."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Before anything from the app: a throwaway profile.


import base64
import io
import os
import sys
import unittest
import wave
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

import server  # noqa: E402
import voice_turn  # noqa: E402
import routes_setup  # noqa: E402
import settings_schema  # noqa: E402


def wav_bytes(seconds=0.2):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\0\0" * int(16000 * seconds))
    return buf.getvalue()


class Transcribe(unittest.TestCase):
    def test_guest_recognition_stays_offline_even_when_native_speech_fails(self):
        wav = wav_bytes()
        body = {"audio": base64.b64encode(wav).decode(), "language": "en-IN", "localOnly": True}
        with mock.patch.object(voice_turn, "_windows_transcribe", side_effect=["volume thirty", OSError("no recognizer")]) as native, \
                mock.patch.object(voice_turn, "_google") as online, \
                mock.patch.object(voice_turn, "_whisper") as whisper:
            result, status = voice_turn.transcribe_route(body)
            self.assertEqual((result["text"], result["engine"], status), ("volume thirty", "windows-local", 200))
            self.assertFalse(voice_turn.transcribe_route(body)[0]["ok"])
        native.assert_called_with(wav, "en-IN")
        online.assert_not_called()
        whisper.assert_not_called()

    def test_bad_input_is_refused(self):
        self.assertEqual(voice_turn.transcribe_route({"audio": "%%%"})[1], 400)
        self.assertEqual(voice_turn.transcribe_route({"audio": base64.b64encode(b"not a wav").decode()})[1], 400)
        self.assertEqual(voice_turn.transcribe_route({})[1], 400)

    def test_groq_first_then_the_next_engine(self):
        wav = wav_bytes()
        with mock.patch.object(server.config, "GROQ_API_KEY", "gsk_x", create=True), \
                mock.patch.object(server.config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(voice_turn, "_whisper", return_value="hello there") as whisper:
            r = voice_turn.transcribe(wav)
        self.assertEqual((r["text"], r["engine"]), ("hello there", "groq-whisper"))
        self.assertIn("groq.com", whisper.call_args[0][0])
        with mock.patch.object(server.config, "GROQ_API_KEY", "gsk_x", create=True), \
                mock.patch.object(server.config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(voice_turn, "_whisper", side_effect=OSError("down")), \
                mock.patch.object(voice_turn, "_google", return_value="fallback words"):
            r = voice_turn.transcribe(wav)
        self.assertEqual((r["text"], r["engine"]), ("fallback words", "google"))

    def test_all_engines_failing_says_so(self):
        with mock.patch.object(server.config, "GROQ_API_KEY", "", create=True), \
                mock.patch.object(server.config, "OPENAI_API_KEY", "", create=True), \
                mock.patch.object(voice_turn, "_google", side_effect=ImportError("no")):
            r = voice_turn.transcribe(wav_bytes())
        self.assertFalse(r["ok"])
        self.assertIn("google: not installed", r["error"])

    def test_multipart_has_the_file_and_model(self):
        body, ctype = voice_turn._multipart({"model": "m"}, "speech.wav", b"RIFFdata", "audio/wav")
        self.assertIn("multipart/form-data; boundary=", ctype)
        self.assertIn(b'name="model"\r\n\r\nm', body)
        self.assertIn(b'filename="speech.wav"', body)


class Speak(unittest.TestCase):
    def test_guest_audio_uses_local_speech_with_a_cloud_provider_selected(self):
        with mock.patch.object(server, "_tts_provider", return_value="openai"), \
                mock.patch.object(server, "_build_local_tts", return_value=(b"WAV", "audio/wav", "sapi")):
            self.assertEqual(voice_turn.speech_audio_bytes("hello", local_only=True), (b"WAV", "audio/wav", "sapi", ""))

    def test_returns_audio_and_cleans_up(self):
        path = os.path.join(os.environ.get("TEMP", "."), "vt_test.mp3")
        with open(path, "wb") as f:
            f.write(b"ID3fake")
        with mock.patch.object(voice_turn, "_build_tts_file", lambda text: (path, "edge")):
            r = voice_turn.speech_audio("hello")
        self.assertEqual(base64.b64decode(r["audio"]), b"ID3fake")
        self.assertFalse(os.path.exists(path))

    def test_failure_lets_the_app_use_its_own_voice(self):
        with mock.patch.object(voice_turn, "_build_tts_file", side_effect=RuntimeError("No audio was received.")):
            self.assertFalse(voice_turn.speech_audio("hello")["ok"])
        self.assertEqual(voice_turn.speak_route({})[1], 400)


class ChatInVoiceMode(unittest.TestCase):
    def test_setup_volume_uses_real_signed_out_router(self):
        def request(text):
            return server.run_chat_turn({
                "localOnly": True, "clientSpeech": True, "messages": [{"role": "user", "content": text}],
            })

        with mock.patch.object(server, "set_volume", return_value=True) as volume, \
                mock.patch.object(server, "_volume_snapshot", return_value=None), \
                mock.patch.object(server, "_offer_volume_undo"), \
                mock.patch.object(server, "append_history"), \
                mock.patch.object(server, "ask_ai_stream") as cloud:
            for text, expected in [("volume thirty", 30), ("Volume thirty.", 30), ("volume 30", 30),
                                   ("set the volume to thirty-five percent", 35), ("volume one hundred", 100),
                                   ("volume zero", 0), ("volume thirty percent", 30)]:
                volume.reset_mock()
                result, status = request(text)
                self.assertEqual((status, result["source"]), (200, "local"))
                self.assertNotIn("commandFailed", result)
                volume.assert_called_once_with(expected)
                self.assertIn(f"{expected} percent", result["reply"])
            volume.reset_mock()
            for text in ("volume -30", "volume 3 5", "volume 101"):
                self.assertTrue(request(text)[0]["commandFailed"])
            volume.assert_not_called()
            volume.return_value = False
            failure, status = request("volume thirty")
            self.assertIn("couldn't change", failure["reply"])
            self.assertTrue(failure["commandFailed"])
            frames = []
            server.run_chat_turn({
                "localOnly": True, "clientSpeech": True, "stream": True,
                "messages": [{"role": "user", "content": "volume thirty"}],
            }, emit=frames.append)
            self.assertEqual(frames[-1], {"done": True, **failure})
            cloud.assert_not_called()

    def test_guest_command_runs_and_cloud_request_defers_without_network(self):
        def request(text):
            return server.run_chat_turn({
                "localOnly": True, "clientSpeech": True, "messages": [{"role": "user", "content": text}],
            })

        with mock.patch.object(server, "handle_local", side_effect=[(True, "Volume set to 30%"), (False, None)]), \
                mock.patch.object(server.config, "JOKE_OFFERS_ENABLED", False, create=True), \
                mock.patch.object(server, "append_history"), \
                mock.patch.object(server, "_remember_from_turn") as remember, \
                mock.patch.object(server, "ask_ai_stream") as cloud:
            self.assertEqual(request("volume thirty"), ({"reply": "Volume set to 30%", "source": "local"}, 200))
            response, status = request("Explain the origin of the solar system")
            self.assertEqual((response["code"], status), ("CLOUD_SIGN_IN_REQUIRED", 403))
        cloud.assert_not_called()
        remember.assert_not_called()

    def test_voice_mode_asks_for_short_spoken_replies(self):
        source = (ROOT / "app" / "chat_engine.py").read_text(encoding="utf-8")
        self.assertIn('if body.get("voiceMode"):', source)
        self.assertIn("VOICE_STYLE", source)


class Onboarding(unittest.TestCase):
    def setUp(self):
        path = routes_setup._marker_path()
        if os.path.exists(path):
            os.remove(path)
        self.addCleanup(lambda: os.path.exists(path) and os.remove(path))

    def test_marker_round_trip(self):
        self.assertFalse(routes_setup.setup_state({})[0]["complete"])
        routes_setup.setup_complete({})
        self.assertTrue(routes_setup.setup_state({})[0]["complete"])

    def test_telegram_can_be_saved(self):
        self.assertEqual(settings_schema.validate("TELEGRAM_USER_ID", "123456789"), "123456789")
        with self.assertRaises(settings_schema.SettingError):
            settings_schema.validate("TELEGRAM_USER_ID", "@me")
        self.assertEqual(settings_schema.validate("TELEGRAM_BOT_TOKEN", "123:abc"), "123:abc")



if __name__ == "__main__":
    unittest.main()
