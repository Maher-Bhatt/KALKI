"""No live credentials or providers. Use the test profile for desktop imports."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

import unittest  # noqa: E402
import urllib.error  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(__file__)), "app"))
import chat_engine  # noqa: E402
import cloud_ai  # noqa: E402
import llm_providers  # noqa: E402


class CloudResilienceTests(unittest.TestCase):
    def tearDown(self):
        llm_providers.mark_provider_healthy("groq")

    def test_preserve_current_tool_group_and_limit_utf16_history(self):
        history = [{"role": "system", "content": "rules"}]
        for i in range(55):
            history.extend([{"role": "user", "content": str(i)}, {"role": "assistant", "content": "a" * 800}])
        history.extend([{"role": "user", "content": "current"},
                        {"role": "assistant", "tool_calls": [{"id": "t1"}]},
                        {"role": "tool", "tool_call_id": "t1", "content": "🌅" * 50000 + "end"}])
        sent = cloud_ai._clean_messages(history)
        self.assertLessEqual(len(sent), 40)
        self.assertLessEqual(sum(cloud_ai._units(m["content"]) for m in sent), 48000)
        self.assertEqual(sent[0], history[0])
        self.assertEqual(sent[-3]["content"], "current")
        self.assertEqual(sent[-2]["tool_calls"][0]["id"], sent[-1]["tool_call_id"])
        self.assertTrue(sent[-1]["content"].endswith("end"))
        self.assertEqual(len(history[-1]["content"]), 50003)
        with self.assertRaisesRegex(ValueError, "16,000"):
            cloud_ai.fit_messages([{"role": "user", "content": "x" * 16001}])

    def test_request_size_does_not_disable_provider_and_throttle_expires(self):
        llm_providers.mark_provider_healthy("groq")
        with mock.patch.object(llm_providers.time, "time", return_value=1000) as clock:
            llm_providers.mark_provider_failed("groq", urllib.error.HTTPError("u",413,"large",{},None))
            self.assertTrue(llm_providers.is_provider_healthy("groq"))
            llm_providers.mark_provider_failed("groq", urllib.error.HTTPError("u",429,"slow",{"Retry-After":"18"},None))
            clock.return_value = 1017
            self.assertFalse(llm_providers.is_provider_healthy("groq"))
            clock.return_value = 1018
            self.assertTrue(llm_providers.is_provider_healthy("groq"))

    def test_tool_followup_reuses_result_without_repeating_tool(self):
        first = mock.MagicMock()
        first.__enter__.return_value = [
            b'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"get_time","arguments":"{}"}}]}}]}',
            b'data: [DONE]',
        ]
        action = mock.Mock(return_value="noon")
        hooks = {"_persona_temperature": lambda **_: 0.7, "log": lambda *_: None,
                 "execute_tool_call": action, "_stream_openai_with_tools": chat_engine._stream_openai_with_tools,
                 "mark_provider_failed": mock.Mock()}
        with mock.patch.object(chat_engine, "_srv", side_effect=hooks.__getitem__), \
             mock.patch("urllib.request.urlopen", side_effect=[first, urllib.error.HTTPError("u",429,"slow",{},None)]), \
             mock.patch.object(cloud_ai, "configured", return_value=True), \
             mock.patch.object(cloud_ai, "stream_chat_events", return_value=iter([{"token":"finished"}])) as backup:
            reply = "".join(chat_engine._stream_openai_with_tools("https://example.invalid", {}, "openai/gpt-oss-120b",
                [{"role":"user","content":"time?"}], tools=[{}]))
        self.assertEqual(reply, "finished")
        action.assert_called_once()
        self.assertEqual(backup.call_args.args[0][-1]["content"], "noon")
        self.assertIsNone(backup.call_args.kwargs["tools"])
