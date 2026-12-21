"""Phase 1 voice pipeline tests: instant greetings, streamed tool calling, binary TTS, non-blocking memory."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import io  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import command_intent  # noqa: E402
import commands_chat  # noqa: E402
from core import model_manager  # noqa: E402
import runtime_security  # noqa: E402
import semantic_memory  # noqa: E402
import server  # noqa: E402
import voice_turn  # noqa: E402


TOKEN = runtime_security.get_api_token()
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


class _FakeSseResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()
        return False


class TestPhase1VoicePipeline(unittest.TestCase):
    def test_compound_greetings_hit_instant_fast_path(self):
        for phrase in (
            "Hey, hello, how are you?",
            "Hello! How are you doing today?",
            "Hi Kalki, what's up?",
            "Hey there, how is it going?",
        ):
            self.assertFalse(command_intent.is_conversation(phrase), f"should not fall through: {phrase}")
            reply = commands_chat.smalltalk_command(phrase)
            self.assertIsNotNone(reply, f"expected fast greeting reply for: {phrase}")

        self.assertTrue(command_intent.is_conversation("How do I set up a new Discord server?"))
        self.assertTrue(command_intent.is_conversation("Why is the sky blue?"))

    def test_semantic_memory_skips_network_embeddings_when_disallowed(self):
        mem = semantic_memory.SemanticMemory()
        mem.documents = [{"id": "1", "text": "User prefers dark mode", "type": "fact", "importance": 5, "vector": [1.0]}]
        with mock.patch.object(semantic_memory, "get_embedding", side_effect=AssertionError("network call forbidden")):
            hits = mem.search("dark mode", top_k=2, allow_network=False)
        self.assertTrue(any(d["id"] == "1" for d in hits))

    def test_ask_ai_stream_executes_streamed_tool_calls(self):
        sse_round1 = (
            b'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"companion_perform","arguments":"{\\"pose\\": "}}]}}]}\n'
            b'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"dance\\", \\"message\\": \\"Let\\u0027s go!\\"}"}}]}}]}\n'
            b'data: [DONE]\n'
        )
        sse_round2 = (
            b'data: {"choices":[{"delta":{"content":"Dancing "}}]}\n'
            b'data: {"choices":[{"delta":{"content":"for you now."}}]}\n'
            b'data: [DONE]\n'
        )
        responses = [_FakeSseResponse(sse_round1), _FakeSseResponse(sse_round2)]

        server._turn_ctx.voice_mode = True
        try:
            real_stream = getattr(server, "_original_ask_ai_stream", server.ask_ai_stream)
            with mock.patch.object(model_manager, "route_request", return_value=("llama-3.1-8b-instant", False)), \
                    mock.patch.object(server.config, "GROQ_API_KEY", "gsk_test_fake", create=True), \
                    mock.patch.object(server, "execute_tool_call", return_value="Pet posed: dance") as run_tool, \
                    mock.patch.object(server.urllib.request, "urlopen", side_effect=responses):
                tokens = list(real_stream([{"role": "user", "content": "Do a quick dance"}]))
        finally:
            server._turn_ctx.voice_mode = False

        self.assertEqual("".join(tokens), "Dancing for you now.")
        run_tool.assert_called_once_with("companion_perform", '{"pose": "dance", "message": "Let\'s go!"}')

    def test_offline_recognition_uses_an_installed_language_family(self):
        for configured, windows in (("hi-Latn", "en-IN"), ("hi_IN", "hi-IN"), ("en-GB", "en-GB")):
            with self.subTest(configured=configured), \
                    mock.patch.object(voice_turn, "_windows_transcribe", return_value="volume thirty") as recognize, \
                    mock.patch.object(voice_turn, "_google") as cloud:
                result = voice_turn.transcribe(b"recording", language=configured, local_only=True)
            self.assertEqual(result, {"ok": True, "text": "volume thirty", "engine": "windows-local"})
            recognize.assert_called_once_with(b"recording", windows)
            cloud.assert_not_called()

    def test_voice_speak_json_honors_local_only(self):
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        with mock.patch.object(voice_turn, "_build_tts_file") as file, \
                mock.patch.object(voice_turn, "_build_tts_bytes", return_value=(b"RIFF", "audio/wav", "windows-sapi")) as local:
            resp = client.post("/api/voice/speak", headers=AUTH_HEADERS, json={"text": "Hello", "localOnly": True})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"ok": True, "audio": "UklGRg==", "mime": "audio/wav", "provider": "windows-sapi"})
        local.assert_called_once_with("Hello", local_only=True)
        file.assert_not_called()

    def test_voice_speak_raw_returns_binary_audio(self):
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        with mock.patch.object(voice_turn, "_build_tts_bytes", return_value=(b"ID3binary", "audio/mpeg", "edge")):
            resp = client.post("/api/voice/speak_raw", headers=AUTH_HEADERS, json={"text": "Hello"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.content, b"ID3binary")
        self.assertTrue(resp.headers["content-type"].startswith("audio/mpeg"))
        self.assertEqual(resp.headers.get("x-kalki-tts-provider"), "edge")


if __name__ == "__main__":
    unittest.main()
