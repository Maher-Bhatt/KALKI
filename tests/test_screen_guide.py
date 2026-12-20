"""Phase 2 tests: updated vision models, cloud fallback, UI bounding box grounding, and Screen Guide API."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import json  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

from fastapi.testclient import TestClient  # noqa: E402

import api_app  # noqa: E402
import runtime_security  # noqa: E402
import screen_guide  # noqa: E402
import server  # noqa: E402
import vision  # noqa: E402


TOKEN = runtime_security.get_api_token()
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


class TestPhase2VisionAndScreenGuide(unittest.TestCase):
    def test_vision_models_exclude_dead_groq_previews(self):
        dead = {"llama-3.2-11b-vision-preview", "llama-3.2-90b-vision-preview", "llava-v1.5-7b-4096-preview"}
        self.assertFalse(dead & set(vision.VISION_MODELS))
        self.assertEqual(vision.VISION_MODELS, ["qwen/qwen3.8-27b"])

    def test_vision_sends_the_current_gemini_and_groq_models(self):
        blank = mock.mock_open(read_data=b'{"choices":[{"message":{"content":null}}]}')
        output = mock.mock_open(read_data=b'{"choices":[{"message":{"content":"A blank test screen"}}]}')
        with mock.patch.object(vision, "_valid_key", return_value="test-key"), \
                mock.patch.object(vision.urllib.request, "urlopen", side_effect=[blank(), output()]) as request:
            answer = vision.ask_vision("What is on screen?", "ZmFrZQ==", json_mode=True)
        self.assertEqual(answer, "A blank test screen")
        gemini, groq = [json.loads(call.args[0].data) for call in request.call_args_list]
        self.assertEqual(gemini["model"], "gemini-3.5-flash-lite")
        self.assertEqual(groq["model"], "qwen/qwen3.8-27b")
        self.assertEqual(groq["reasoning_effort"], "none")
        self.assertEqual(groq["response_format"], {"type": "json_object"})
        self.assertEqual(groq["messages"][1]["content"][1]["image_url"]["url"], "data:image/jpeg;base64,ZmFrZQ==")

    def test_vision_falls_back_to_cloud_ai_without_local_keys(self):
        with mock.patch.object(vision, "_valid_key", return_value=""), \
                mock.patch.object(vision.cloud_ai, "configured", return_value=True), \
                mock.patch.object(vision.cloud_ai, "ask_vision", return_value=("Cloud sees Discord", "kalki-cloud")):
            ans = vision.ask_vision("What is on screen?", "ZmFrZQ==")
        self.assertEqual(ans, "Cloud sees Discord")

    def test_parse_guide_json_validates_and_clamps_boxes(self):
        raw = '```json\n{"status": "found", "instruction": "Click the + button.", "target_label": "Add a Server", "box": [650, -10, 580, 1050]}\n```'
        parsed = vision._parse_guide_json(raw)
        self.assertIsNotNone(parsed)
        self.assertEqual(parsed["status"], "found")
        self.assertEqual(parsed["target_label"], "Add a Server")
        self.assertEqual(parsed["box"], [580, 0, 650, 1000])

        done_parsed = vision._parse_guide_json('{"status": "done", "instruction": "Server created!"}')
        self.assertEqual(done_parsed["status"], "done")
        self.assertIsNone(done_parsed["box"])

    def test_screen_guide_session_lifecycle_and_routes(self):
        steps = [
            {"ok": True, "status": "found", "instruction": "Click Add Server.", "target_label": "Add Server", "box": [400, 20, 460, 75]},
            {"ok": True, "status": "done", "instruction": "All done!", "target_label": "", "box": None},
        ]
        mgr = screen_guide.ScreenGuideManager()
        published = []
        with mock.patch.object(screen_guide.events, "publish", side_effect=lambda t, d: published.append((t, d))):
            s1 = mgr.start("Create a Discord server", locate_fn=lambda *a, **k: steps.pop(0), blocking=True)
            self.assertTrue(s1["active"])
            self.assertEqual(s1["status"], "pointing")
            self.assertEqual(s1["stepIndex"], 1)
            self.assertEqual(s1["box"], [400, 20, 460, 75])

            s2 = mgr.advance(reason="click", blocking=True)
            self.assertFalse(s2["active"])
            self.assertEqual(s2["status"], "completed")

        self.assertTrue(any(t == "guide" and d.get("status") == "pointing" for t, d in published))

        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        with mock.patch.object(vision, "find_ui_element_on_screen", return_value={"ok": True, "status": "found", "instruction": "Click Create My Own.", "target_label": "Create My Own", "box": [220, 420, 270, 580]}):
            started = client.post("/api/guide/start", headers=AUTH_HEADERS, json={"goal": "New server", "blocking": True})
            self.assertEqual(started.status_code, 200)
            self.assertEqual(started.json()["status"], "pointing")

            stopped = client.post("/api/guide/stop", headers=AUTH_HEADERS)
            self.assertEqual(stopped.status_code, 200)
            self.assertFalse(stopped.json()["active"])


if __name__ == "__main__":
    unittest.main()
