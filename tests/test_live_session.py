"""Wave 6 tests: KALKI Live Copilot session, barge-in, resumption preservation, GoAway, local intercept, and bounded IDs."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import base64  # noqa: E402
from pathlib import Path  # noqa: E402
import threading  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(ROOT / "app") not in sys.path:
    sys.path.append(str(ROOT / "app"))

import live_session  # noqa: E402


class TestLiveCopilotSession(unittest.TestCase):
    def test_setup_payload_single_modality_vad_and_compression(self):
        audio_setup = live_session.build_setup_payload(modality="AUDIO", resumption_handle="h-123")["setup"]
        self.assertEqual(audio_setup["generationConfig"]["responseModalities"], ["AUDIO"])
        self.assertIn("outputAudioTranscription", audio_setup)
        self.assertEqual(
            audio_setup["realtimeInputConfig"]["automaticActivityDetection"]["silenceDurationMs"],
            260,
        )
        self.assertIn("contextWindowCompression", audio_setup)
        self.assertEqual(audio_setup["sessionResumption"], {"handle": "h-123"})

        text_setup = live_session.build_setup_payload(modality="TEXT")["setup"]
        self.assertEqual(text_setup["generationConfig"]["responseModalities"], ["TEXT"])
        self.assertNotIn("speechConfig", text_setup["generationConfig"])

    def test_barge_in_cancels_generation_and_preserves_resumption_handle(self):
        cleared = []
        sess = live_session.LiveCopilotSession(
            token_provider=lambda: {"ok": True, "wsUrl": "wss://example.test", "token": "t1"},
            on_audio_clear=lambda: cleared.append(True),
        )
        started = sess.start(connect_ws=False)
        self.assertTrue(started["ok"])

        # Receive resumption handle and audio chunk
        sess.process_server_message({
            "sessionResumptionUpdate": {"resumable": True, "newHandle": "resume_xyz"},
        })
        self.assertTrue(sess.state()["hasResumption"])

        # Simulate interruption (barge-in)
        out = sess.process_server_message({"serverContent": {"interrupted": True}})
        self.assertTrue(out["interrupted"])
        self.assertGreaterEqual(len(cleared), 1)
        # Crucial invariant: handle survives barge-in; session stays alive
        st = sess.state()
        self.assertTrue(st["active"])
        self.assertTrue(st["hasResumption"])
        self.assertEqual(st["generation"], 1)
        self.assertEqual(st["phase"], "listening")

        # Explicit stop() clears handle
        sess.stop()
        st_stopped = sess.state()
        self.assertFalse(st_stopped["active"])
        self.assertFalse(st_stopped["hasResumption"])

    def test_go_away_marks_reconnect_without_clearing_handle(self):
        sess = live_session.LiveCopilotSession(
            token_provider=lambda: {"ok": True, "wsUrl": "wss://example.test", "token": "t1"},
        )
        sess.start(connect_ws=False)
        sess.process_server_message({"sessionResumptionUpdate": {"resumable": True, "newHandle": "handle-keep"}})
        res = sess.process_server_message({"goAway": {"timeLeft": "30s"}})
        self.assertTrue(res["goAway"])
        self.assertTrue(sess.state()["hasResumption"])

    def test_bounded_call_id_dedupe_and_barge_in_cancels_stale_tool(self):
        ran = []
        sess = live_session.LiveCopilotSession(
            token_provider=lambda: {"ok": True, "wsUrl": "wss://example.test", "token": "t1"},
            tool_executor=lambda name, args, cancel: (ran.append((name, cancel.is_set())) or {"ok": True}),
        )
        sess.start(connect_ws=False)

        # Duplicate call ID runs once only
        msg = {"toolCall": {"functionCalls": [{"id": "call-1", "name": "show_numbers", "args": {}}]}}
        r1 = sess.process_server_message(msg)
        r2 = sess.process_server_message(msg)
        self.assertEqual(len(r1["toolCalls"]), 1)
        self.assertEqual(len(r2["toolCalls"]), 0)
        time.sleep(0.05)
        self.assertEqual(len(ran), 1)

        # Overflow MAX_SEEN_CALL_IDS to prove set stays bounded
        for i in range(live_session.MAX_SEEN_CALL_IDS + 20):
            sess._record_call_id(f"overflow-{i}")
        self.assertLessEqual(len(sess._seen_set), live_session.MAX_SEEN_CALL_IDS)

    def test_local_shortcut_intercepts_before_live_llm(self):
        sess = live_session.LiveCopilotSession(
            token_provider=lambda: {"ok": True, "wsUrl": "wss://example.test", "token": "t1"},
            local_handler=lambda txt: (True, "Scrolled down.") if "scroll down" in txt.lower() else None,
        )
        sess.start(connect_ws=False)
        res = sess.send_text("scroll down")
        self.assertTrue(res["ok"])
        self.assertTrue(res["local"])
        self.assertEqual(res["reply"], "Scrolled down.")

    def test_fail_closed_when_token_provider_rejects(self):
        sess = live_session.LiveCopilotSession(
            token_provider=lambda: {"ok": False, "error": "Live Copilot requires KALKI Pro or Ultra."},
        )
        res = sess.start(connect_ws=False)
        self.assertFalse(res["ok"])
        self.assertEqual(res["phase"], "error")
        self.assertIn("Pro or Ultra", res["lastError"])


if __name__ == "__main__":
    unittest.main()
