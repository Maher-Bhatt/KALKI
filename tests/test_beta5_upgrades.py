"""Regression tests for KALKI v2.0.0-beta.5 upgrades."""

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

import cloud_ai  # noqa: E402
import config  # noqa: E402
import media_mod  # noqa: E402
import server  # noqa: E402

_REAL_ASK_AI_STREAM = getattr(server, "_original_ask_ai_stream", server.ask_ai_stream)


class TestBeta5Upgrades(unittest.TestCase):
    def test_store_source_prevents_multi_window_exchange_duplicate_saves(self):
        store_src = (ROOT / "desktop" / "src" / "renderer" / "src" / "state" / "store.ts").read_text(encoding="utf-8")
        self.assertIn("if (windowKind !== 'main') return", store_src)
        self.assertIn("dedupeMessages", store_src)
        exchange_block = store_src.split("else if (ev.type === 'exchange'")[1].split("ev.type === '")[0]
        self.assertNotIn("void saveThread()", exchange_block)

    def test_pick_groq_model_filters_tts_and_restricted_models(self):
        orig_models = list(server.AVAILABLE_GROQ_MODELS)
        try:
            server.AVAILABLE_GROQ_MODELS = [
                "canopylabs/orpheus-v1-english",
                "whisper-large-v3-turbo",
                "meta-llama/llama-prompt-guard-2-86m",
                "qwen/qwen3-32b",
                "openai/gpt-oss-120b",
                "openai/gpt-oss-20b",
            ]
            self.assertEqual(server._pick_groq_model(fast=True), "openai/gpt-oss-20b")
            self.assertEqual(server._pick_groq_model(fast=False), "openai/gpt-oss-120b")
        finally:
            server.AVAILABLE_GROQ_MODELS = orig_models

    def test_ask_ai_stream_falls_back_to_kalki_cloud_when_local_keys_fail(self):
        from core import model_manager

        server._PROVIDER_FAILURES.clear()
        orig_stream = server.ask_ai_stream
        real_stream = getattr(sys.modules.get("test_phase0"), "_real_ask_ai_stream", None) or _REAL_ASK_AI_STREAM
        orig_model = server.STATE.get("model")
        orig_gem = getattr(config, "GEMINI_API_KEY", "")
        orig_groq = getattr(config, "GROQ_API_KEY", "")
        orig_tool_stream = server._stream_openai_with_tools
        orig_route = model_manager.route_request
        try:
            server.ask_ai_stream = real_stream
            model_manager.route_request = lambda m: (m, False)
            server.STATE["model"] = "gemini-2.5-flash"
            config.GEMINI_API_KEY = "bad-gem"
            config.GROQ_API_KEY = "bad-groq"
            server._stream_openai_with_tools = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("401/404"))
            with mock.patch.object(cloud_ai, "configured", return_value=True), \
                    mock.patch.object(cloud_ai, "stream_chat_events", return_value=iter([{"token": "cloud-saved-you"}])):
                out = "".join(server.ask_ai_stream([{"role": "user", "content": "hi"}]))
            self.assertIn("cloud-saved-you", out)
        finally:
            server.ask_ai_stream = orig_stream
            server._PROVIDER_FAILURES.clear()
            server.STATE["model"] = orig_model
            config.GEMINI_API_KEY = orig_gem
            config.GROQ_API_KEY = orig_groq
            server._stream_openai_with_tools = orig_tool_stream
            model_manager.route_request = orig_route

    def test_apple_music_retries_uia_even_if_gsmtc_play_returns_false_initially(self):
        with mock.patch.object(media_mod, "play_app", side_effect=[None, False, False, False]), \
                mock.patch.object(media_mod, "uia_play_app", side_effect=[False, False, True]), \
                mock.patch.object(server, "_open_apple_music") as opener, \
                mock.patch("time.sleep"):
            reply = server._apple_music(None, wait_seconds=5.0)
        opener.assert_called_once()
        self.assertIn("started playing", reply.lower())

    def test_cloud_tool_continuation_flag_sent_on_second_round(self):
        seen_flags = []

        def fake_stream(messages, fast=False, max_tokens=1024, tools=None, tool_continuation=False):
            seen_flags.append(tool_continuation)
            if len(seen_flags) == 1:
                yield {"tool_calls": [{
                    "index": 0,
                    "id": "tc1",
                    "function": {"name": "get_time", "arguments": "{}"},
                    "geminiThoughtSignature": "opaque+part==",
                    "geminiModel": "gemini-3.5-flash-lite",
                }]}
            else:
                call = cloud_ai._clean_messages(messages)[-2]["tool_calls"][0]
                self.assertEqual(call["geminiThoughtSignature"], "opaque+part==")
                self.assertEqual(call["geminiModel"], "gemini-3.5-flash-lite")
                yield {"token": "It is 7 PM."}

        with mock.patch.object(cloud_ai, "stream_chat_events", side_effect=fake_stream), \
                mock.patch.object(server, "execute_tool_call", return_value="7:00 PM"):
            out = "".join(server._stream_cloud_with_tools([{"role": "user", "content": "time"}], fast=True, tools=[]))
        self.assertEqual(seen_flags, [False, True])
        self.assertIn("It is 7 PM.", out)


if __name__ == "__main__":
    unittest.main()
