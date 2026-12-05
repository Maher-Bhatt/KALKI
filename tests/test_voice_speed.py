"""Voice speed: Edge synthesis budget, fast English twins and dead-key provider skipping."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Before anything from the app: a throwaway profile.

import asyncio  # noqa: E402
import os  # noqa: E402
import sys  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402
import urllib.error  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))
import server  # noqa: E402


class FastTwinTests(unittest.TestCase):
    def test_multilingual_voice_uses_english_twin_first_for_english(self):
        out = server._fast_twin_voices("en-US-AvaMultilingualNeural", "Hello there.", ["en-US-AvaMultilingualNeural", "en-US-AndrewNeural"])
        self.assertEqual(out[0], "en-US-AvaNeural")
        self.assertIn("en-US-AvaMultilingualNeural", out)

    def test_hindi_text_keeps_multilingual_voice(self):
        voices = ["en-US-AvaMultilingualNeural", "hi-IN-SwaraNeural"]
        self.assertEqual(server._fast_twin_voices("en-US-AvaMultilingualNeural", "नमस्ते दोस्त", voices), voices)

    def test_regular_voice_unchanged(self):
        voices = ["en-IN-NeerjaNeural"]
        self.assertEqual(server._fast_twin_voices("en-IN-NeerjaNeural", "Hi.", voices), voices)


class EdgeBudgetTests(unittest.TestCase):
    def test_hedged_request_returns_the_faster_copy(self):
        calls = []

        async def fake_once(text, voice, rate, volume, pitch):
            calls.append(voice)
            await asyncio.sleep(5 if len(calls) == 1 else 0.05)
            return b"audio"

        with mock.patch.object(server, "_edge_once", fake_once), mock.patch.object(server, "_EDGE_HEDGE_AFTER", 0.1):
            t = time.perf_counter()
            out = asyncio.run(server._edge_hedged("hi", "v", "+0%", "+0%", "+0Hz", budget=3, hedge=True))
        self.assertEqual(out, b"audio")
        self.assertEqual(len(calls), 2)
        self.assertLess(time.perf_counter() - t, 1.0)

    def test_whole_sentence_fails_within_budget(self):
        async def stuck(text, voice, rate, volume, pitch):
            await asyncio.sleep(30)

        with mock.patch.object(server, "_edge_once", stuck), \
                mock.patch.object(server, "_EDGE_TOTAL_BUDGET", 1.0), \
                mock.patch.object(server, "_EDGE_HEDGE_AFTER", 0.2):
            t = time.perf_counter()
            with self.assertRaises(Exception):
                asyncio.run(server._speak_async_bytes("Hello there.", "en-US-AndrewNeural", "+0%", "+0%"))
        self.assertLess(time.perf_counter() - t, 2.5)


class DeadKeyTests(unittest.TestCase):
    def setUp(self):
        server._PROVIDER_DEAD.clear()
        server._PROVIDER_FAILURES.clear()

    def test_404_skips_provider_until_key_changes(self):
        err = urllib.error.HTTPError("u", 404, "Not Found", None, None)
        with mock.patch.object(server.config, "GROQ_API_KEY", "key-one", create=True):
            server.mark_provider_failed("groq", err)
            self.assertFalse(server.is_provider_healthy("groq"))
            server._PROVIDER_FAILURES.clear()
            self.assertFalse(server.is_provider_healthy("groq"))
        with mock.patch.object(server.config, "GROQ_API_KEY", "key-two", create=True):
            self.assertTrue(server.is_provider_healthy("groq"))

    def test_timeout_is_short_lived(self):
        server.mark_provider_failed("groq", TimeoutError("slow"))
        self.assertEqual(server._PROVIDER_DEAD, {})


if __name__ == "__main__":
    unittest.main()
