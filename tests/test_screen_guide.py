"""Phase 2 tests: updated vision models, cloud fallback, UI bounding box grounding, and Screen Guide API."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import json  # noqa: E402
import threading  # noqa: E402
import time  # noqa: E402
from types import SimpleNamespace  # noqa: E402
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


def _synchronous_guide():
    # Do not replace time.sleep or Thread globally. Background workers still need
    # their own real delays and clipboard polling cadence during these tests.
    return mock.patch.multiple(
        screen_guide,
        threading=SimpleNamespace(Thread=mock.Mock(), Event=threading.Event,
                                  Lock=threading.Lock, RLock=threading.RLock, local=threading.local),
        time=SimpleNamespace(sleep=lambda _: None, monotonic=time.monotonic),
    )


TOKEN = runtime_security.get_api_token()
AUTH_HEADERS = {runtime_security.TOKEN_HEADER: TOKEN}


class TestPhase2VisionAndScreenGuide(unittest.TestCase):
    def tearDown(self):
        import approvals
        with approvals.lock:
            approvals.pending.clear()
        screen_guide.guide.stop(reason="test_cleanup")

    def test_vision_models_exclude_dead_groq_previews(self):
        dead = {"llama-3.2-11b-vision-preview", "llama-3.2-90b-vision-preview", "llava-v1.5-7b-4096-preview"}
        self.assertFalse(dead & set(vision.VISION_MODELS))
        self.assertEqual(vision.VISION_MODELS, ["qwen/qwen3.8-27b"])

    def test_vision_sends_the_current_gemini_and_groq_models(self):
        blank = mock.mock_open(read_data=b'{"choices":[{"message":{"content":null}}]}')
        output = mock.mock_open(read_data=b'{"choices":[{"message":{"content":"A blank test screen"}}]}')
        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(vision, "_valid_key", return_value="test-key"), \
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
        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(vision, "_valid_key", return_value=""), \
                mock.patch.object(vision.cloud_ai, "configured", return_value=True), \
                mock.patch.object(vision.cloud_ai, "ask_vision", return_value=("Cloud sees Discord", "kalki-cloud")):
            ans = vision.ask_vision("What is on screen?", "ZmFrZQ==")
        self.assertEqual(ans, "Cloud sees Discord")

    def test_free_or_unknown_plan_stops_before_capture_or_provider(self):
        for plan in ("free", None, "unknown"):
            with mock.patch.object(vision.config, "ACCOUNT_PLAN", plan, create=True), \
                    mock.patch.object(vision, "take_screenshot") as capture, \
                    mock.patch.object(vision, "_valid_key") as key:
                self.assertEqual(vision.analyze_screen()["mode"], "plan_required")
                self.assertEqual(vision.analyze_user_image("test")["mode"], "plan_required")
                self.assertFalse(vision.find_ui_element_on_screen("click plus")["ok"])
                self.assertIsNone(vision.ask_vision("test", "test"))
                capture.assert_not_called()
                key.assert_not_called()

    def test_ocr_fallback_uses_the_single_frame_sent_for_vision(self):
        frame = object()
        with (
            mock.patch.object(vision, "vision_allowed", return_value=True),
            mock.patch.object(vision.config, "ALLOW_SCREEN_AWARENESS", True, create=True),
            mock.patch.object(vision, "take_screenshot", return_value=frame) as capture,
            mock.patch.object(vision, "_encode_capture", return_value="encoded") as encode,
            mock.patch.object(vision, "ask_vision", return_value=None),
            mock.patch.object(vision, "ocr_screen", return_value="sample") as ocr,
        ):
            self.assertEqual(vision.analyze_screen("Read it")["ocr"], "sample")
            capture.assert_called_once_with()
            encode.assert_called_once_with(frame)
            ocr.assert_called_once_with(img=frame)

    def test_disabled_screen_awareness_stops_before_capture(self):
        with (
            mock.patch.object(vision, "vision_allowed", return_value=True),
            mock.patch.object(vision.config, "ALLOW_SCREEN_AWARENESS", False, create=True),
            mock.patch.object(vision, "take_screenshot") as capture,
        ):
            self.assertEqual(vision.analyze_screen()["mode"], "error")
            capture.assert_not_called()

    def test_paid_image_keeps_original_format(self):
        for plan in ("pro", "ultra"):
            with mock.patch.object(vision.config, "ACCOUNT_PLAN", plan, create=True), \
                    mock.patch.object(vision, "_valid_key", return_value=""), \
                    mock.patch.object(vision.cloud_ai, "configured", return_value=True), \
                    mock.patch.object(vision.cloud_ai, "ask_vision", return_value=("200", "test")) as ask:
                self.assertEqual(vision.analyze_user_image("abc", mime_type="image/png")["reply"], "200")
                self.assertEqual(ask.call_args.kwargs["mime_type"], "image/png")

    def test_bad_region_never_expands_to_full_screen(self):
        with mock.patch.object(vision.ImageGrab, "grab", side_effect=OSError("unavailable")) as grab:
            self.assertIsNone(vision.take_screenshot({"x": 0, "y": 0, "width": 25, "height": 30}))
            self.assertIsNone(vision.take_screenshot({"x": 0, "y": 0, "width": 0, "height": 0}))
            self.assertEqual(grab.call_count, 1)

    def test_calculator_layout_requires_all_anchors_and_regular_grid(self):
        from PIL import Image, ImageDraw
        from calculator_vision import keypad_box
        from ocr_native import OcrWord
        image = Image.new("RGB", (430, 620), "#aaaaaa")
        draw = ImageDraw.Draw(image)
        for row in range(6):
            for col in range(4):
                x, y = 15 + col * 100, 185 + row * 70
                draw.rectangle((x, y, x + 95, y + 65), fill="white")
        words = [OcrWord("Calculator", 42, 12, 77, 13), OcrWord("Standard", 40, 50, 85, 21),
                 OcrWord("CE", 153, 213, 20, 14)]
        for label, row, col in [("seven", 2, 0), ("0", 5, 1), ("plus", 4, 3), ("=", 5, 3)]:
            y1, x1, y2, x2 = keypad_box(image, words, label)
            self.assertAlmostEqual((x1 + x2) * 430 / 2000, 63 + col * 100, delta=3)
            self.assertAlmostEqual((y1 + y2) * 620 / 2000, 218 + row * 70, delta=3)
        self.assertIsNone(keypad_box(image, words[1:], "equals"))
        self.assertIsNone(keypad_box(image, words + words, "equals"))
        self.assertIsNone(keypad_box(image.crop((0, 0, 430, 580)), words, "equals"))
        self.assertIsNone(keypad_box(image, words, "not a key"))

    def test_live_and_guide_routes_require_paid_access_before_any_work(self):
        import live_session
        client = TestClient(api_app.create_app(), base_url=f"http://127.0.0.1:{server.config.PORT}")
        payload = {"screen": False, "mic": True}
        with mock.patch.object(live_session.live_copilot, "start", return_value={"ok": True}) as start:
            with mock.patch.object(vision.config, "ACCOUNT_PLAN", "free", create=True):
                for url in ("/api/guide/start", "/api/live/start"):
                    self.assertEqual(client.post(url, headers=AUTH_HEADERS, json=payload).status_code, 403)
                start.assert_not_called()
            for plan in ("pro", "ultra"):
                with mock.patch.object(vision.config, "ACCOUNT_PLAN", plan, create=True):
                    start.reset_mock()
                    for bad in ({}, {"screen": "false", "mic": True}, {"screen": True, "mic": 1}):
                        self.assertEqual(client.post("/api/live/start", headers=AUTH_HEADERS, json=bad).status_code, 400)
                    start.assert_not_called()
                    self.assertEqual(client.post("/api/live/start", headers=AUTH_HEADERS, json=payload).status_code, 200)
                    start.assert_called_once_with(modality="AUDIO", screen=False, mic=True)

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
        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(vision, "find_ui_element_on_screen", return_value={"ok": True, "status": "found", "instruction": "Click Create My Own.", "target_label": "Create My Own", "box": [220, 420, 270, 580]}):
            started = client.post("/api/guide/start", headers=AUTH_HEADERS, json={"goal": "New server", "blocking": True})
            self.assertEqual(started.status_code, 200)
            self.assertEqual(started.json()["status"], "pointing")

            stopped = client.post("/api/guide/stop", headers=AUTH_HEADERS)
            self.assertEqual(stopped.status_code, 200)
            self.assertFalse(stopped.json()["active"])

    def test_parse_guide_json_supports_type_and_scroll_actions(self):
        typed = vision._parse_guide_json(
            '{"status": "found", "action": "type", "text": "Games", "press_enter": true, '
            '"instruction": "Type Games as the server name.", "target_label": "Server Name", "box": [300, 400, 340, 600]}'
        )
        self.assertIsNotNone(typed)
        self.assertEqual(typed["action"], "type")
        self.assertEqual(typed["text"], "Games")
        self.assertTrue(typed["press_enter"])

        scrolled = vision._parse_guide_json(
            '{"status": "found", "action": "scroll", "direction": "down", "instruction": "Scroll down"}'
        )
        self.assertIsNotNone(scrolled)
        self.assertEqual(scrolled["action"], "scroll")
        self.assertEqual(scrolled["direction"], "down")

    @mock.patch.object(screen_guide.control_guard.WinOps, "is_vk_down", return_value=False)
    @mock.patch.object(screen_guide.control_guard.WinOps, "foreground_window", return_value=(101, "Discord"))
    def test_type_step_runs_automatically_only_when_explicit_in_goal(self, _foreground, _keys):
        mgr = screen_guide.ScreenGuideManager()
        allow = screen_guide.control_guard.GuardOutcome(ok=True, code="allowed")
        # This test drives both auto clicks synchronously. A delayed worker from the
        # first guide would otherwise type into the second guide's mock.
        with mock.patch.object(screen_guide.events, "publish"), \
                _synchronous_guide(), \
                mock.patch.object(screen_guide, "_win32_type_unicode", return_value=True) as typ, \
                mock.patch.object(mgr._guard, "execute_click", return_value=allow):
            # Explicit text ("Games") from user goal auto-types cleanly in Auto-Run mode
            mgr.start(
                "Make a new Discord server called Games",
                locate_fn=lambda *a, **k: {
                    "ok": True, "status": "found", "action": "type", "text": "Games",
                    "press_enter": True, "instruction": "Type Games", "target_label": "Server Name", "box": [300, 400, 340, 600],
                },
                blocking=True,
                auto_run=True,
            )
            mgr._auto_click_tls.from_auto = True
            try:
                res = mgr.click_current_step()
            finally:
                mgr._auto_click_tls.from_auto = False
            typ.assert_called_once_with("Games", press_enter=True)
            self.assertNotEqual(res.get("status"), "paused")

            # Unrequested/invented text MUST pause for user approval instead of typing blindly
            mgr2 = screen_guide.ScreenGuideManager()
            with mock.patch.object(screen_guide, "_win32_type_unicode", return_value=True) as typ2, \
                    mock.patch.object(mgr2._guard, "execute_click", return_value=allow):
                mgr2.start(
                    "Make a new Discord server",
                    locate_fn=lambda *a, **k: {
                        "ok": True, "status": "found", "action": "type", "text": "UnexpectedPassword",
                        "press_enter": False, "instruction": "Type text", "target_label": "Input", "box": [300, 400, 340, 600],
                    },
                    blocking=True,
                    auto_run=True,
                )
                mgr2._auto_click_tls.from_auto = True
                try:
                    res2 = mgr2.click_current_step()
                finally:
                    mgr2._auto_click_tls.from_auto = False
                typ2.assert_not_called()
                self.assertEqual(res2.get("status"), "paused")

    def test_apple_music_playlist_and_discord_phrase_trigger_auto_vision(self):
        import media_apple
        import local_commands
        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(server, "apple_music_installed", return_value=True), \
                mock.patch.object(server, "_open_apple_music") as open_am, \
                mock.patch.object(screen_guide.guide, "start") as guide_start, \
                mock.patch.object(media_apple.time, "sleep"):
            reply = media_apple._apple_music("Just Enjoy playlist")
        open_am.assert_called_once()
        guide_start.assert_called_once()
        self.assertTrue(guide_start.call_args.kwargs.get("auto_run"))
        self.assertIn("Just Enjoy", guide_start.call_args.args[0])
        self.assertIn("navigating visually", reply.lower())

        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "ultra", create=True), \
                mock.patch.object(screen_guide.guide, "start", return_value={"active": True}) as d_start, \
                mock.patch.object(local_commands, "_srv", side_effect=lambda n: {"events": mock.Mock(), "_has_own_cloud_key": lambda: False, "cloud_ai": mock.Mock(configured=lambda: True), "pick_ollama_model": lambda: None}.get(n, getattr(server, n))):
            handled, msg = local_commands.handle_local("Hey, make a new server on the discord called Games")
        self.assertTrue(handled)
        d_start.assert_called_once()
        self.assertTrue(d_start.call_args.kwargs.get("auto_run"))
        self.assertIn("Discord", msg)

    def test_compose_draft_types_automatically_then_requires_on_screen_confirm(self):
        mgr = screen_guide.ScreenGuideManager()
        allow = screen_guide.control_guard.GuardOutcome(ok=True, code="allowed")
        steps = [
            {
                "ok": True, "status": "found", "action": "type", "text": "Hey Rahul, 9pm tonight?",
                "press_enter": False, "instruction": "Type message", "target_label": "Message input",
                "box": [800, 300, 860, 700],
            },
            {
                "ok": True, "status": "found", "action": "click",
                "instruction": "Click Send", "target_label": "Send",
                "box": [800, 720, 860, 780],
            },
            {"ok": True, "status": "done", "instruction": "Sent!", "target_label": "", "box": None},
        ]
        sent_clicks = []

        def fake_execute_click(**kwargs):
            if kwargs.get("approved_by_user") and kwargs.get("target_label") == "Send":
                sent_clicks.append("Send")
                return allow
            paused, reason = screen_guide.control_guard.requires_pause(
                "click",
                target_label=kwargs.get("target_label", ""),
                instruction=kwargs.get("instruction", ""),
                goal=kwargs.get("goal", ""),
                auto_run=bool(kwargs.get("auto_run")),
                approved_by_user=bool(kwargs.get("approved_by_user")),
            )
            if paused:
                return screen_guide.control_guard.GuardOutcome(
                    ok=False, paused=True, reason=reason, code="risky_action", needs_approval=True
                )
            return allow

        with mock.patch.object(screen_guide.events, "publish"), \
                _synchronous_guide(), \
                mock.patch.object(screen_guide, "_win32_type_unicode", return_value=True) as typ, \
                mock.patch.object(mgr._guard.ops, "is_vk_down", return_value=False), \
                mock.patch.object(mgr._guard, "execute_click", side_effect=fake_execute_click), \
                mock.patch.object(mgr._guard.ops, "foreground_window", return_value=(101, "WhatsApp")):
            mgr.start(
                "Write a message to Rahul asking about 9pm",
                locate_fn=lambda *a, **k: steps.pop(0),
                blocking=True,
                auto_run=True,
                draft_mode=True,
            )
            # Step 1: types composed draft automatically without pressing Enter
            mgr._auto_click_tls.from_auto = True
            try:
                draft_result = mgr.click_current_step(blocking_advance=True)
                self.assertTrue(draft_result.get("ok"), draft_result)
            finally:
                mgr._auto_click_tls.from_auto = False
            typ.assert_called_once_with("Hey Rahul, 9pm tonight?", press_enter=False)

            # Step 2: pauses at Send and queues tuple-safe approval
            mgr._auto_click_tls.from_auto = True
            try:
                paused_res = mgr.click_current_step(blocking_advance=True)
            finally:
                mgr._auto_click_tls.from_auto = False
            self.assertEqual(paused_res.get("status"), "paused")
            self.assertEqual(sent_clicks, [])

            # Audio alone cannot authorize a guided send.
            spoken_res = screen_guide.approvals.answer_spoken("send it")
            self.assertIsNotNone(spoken_res)
            self.assertTrue(spoken_res[0])
            self.assertEqual(sent_clicks, [])
            screen_guide.approvals.decide(paused_res["approvalId"], "approve")
            self.assertEqual(sent_clicks, ["Send"])

    def test_live_guide_sends_only_the_requested_draft_in_the_same_window(self):
        for requested, switched, expected in [(True, False, True), (False, False, False), (True, True, False)]:
            mgr = screen_guide.ScreenGuideManager()
            owner = threading.Event()
            steps = [
                {"status": "found", "action": "type", "text": "Hello", "press_enter": True,
                 "instruction": "Type message", "target_label": "Chat input"},
                {"status": "found", "action": "click", "instruction": "Click Send",
                 "target_label": "Send", "box": [800, 720, 860, 780]},
            ]
            with _synchronous_guide(), mock.patch.object(screen_guide, "_win32_type_unicode", return_value=True) as typ, \
                    mock.patch.object(mgr, "_focus_target_app_for_goal"), \
                    mock.patch.object(mgr._guard.ops, "is_vk_down", return_value=False), \
                    mock.patch.object(mgr._guard.ops, "foreground_window", return_value=(11, "Chat")) as fg, \
                    mock.patch.object(mgr._guard, "execute_click") as click, \
                    mock.patch.object(mgr._guard, "snapshot_context", return_value={}), \
                    mock.patch.object(screen_guide.approvals, "queue") as queue:
                mgr.start("Write hello", locate_fn=lambda *a, **k: steps.pop(0), blocking=True, auto_run=True,
                          draft_mode=True, live_cancel=owner, live_send=requested)
                mgr._auto_click_tls.from_auto = True
                mgr.click_current_step(blocking_advance=True)
                typ.assert_called_once_with("Hello", press_enter=False)
                if switched:
                    fg.return_value = (12, "Different chat")
                click.return_value = screen_guide.control_guard.GuardOutcome(
                    ok=expected, needs_approval=not expected, code="allowed" if expected else "risky_action")
                result = mgr.click_current_step(blocking_advance=True)
                self.assertEqual(click.call_args.kwargs["requested_send"], expected)
                self.assertEqual(result["status"], "completed" if expected else "stopped")
                queue.assert_not_called()

    def test_live_wait_does_not_finish_after_first_step(self):
        mgr = screen_guide.ScreenGuideManager()
        with _synchronous_guide(), mock.patch.object(mgr, "_focus_target_app_for_goal"):
            snap = mgr.start("Next song", live_cancel=threading.Event(), auto_run=True)
            old = mgr._cancel_event

            def advance(**_):
                mgr.advance(reason="next")
                mgr._cancel_event = mock.Mock()
                mgr._cancel_event.wait.side_effect = lambda **_: mgr.stop("done")
                return True

            with mock.patch.object(old, "wait", side_effect=advance):
                result = mgr.wait_until_settled(session_id=snap["sessionId"])
            self.assertEqual(result["status"], "completed")
            self.assertEqual(mgr.wait_until_settled(session_id="replaced")["status"], "stopped")

    def test_stop_live_only_cancels_its_own_guide(self):
        mgr = screen_guide.ScreenGuideManager()
        owner = threading.Event()
        with _synchronous_guide(), mock.patch.object(mgr, "_focus_target_app_for_goal"):
            mgr.start("Play music", live_cancel=owner, auto_run=True)
            mgr.stop_live(threading.Event())
            self.assertTrue(mgr.state()["active"])
            mgr.stop_live(owner)
            self.assertFalse(mgr.state()["active"])

    def test_sensitive_type_target_blocks_passwords_and_terminals(self):
        self.assertTrue(screen_guide.control_guard.is_sensitive_type_target("Windows PowerShell", "Input"))
        self.assertTrue(screen_guide.control_guard.is_sensitive_type_target("Chrome", "Enter Password"))
        self.assertFalse(screen_guide.control_guard.is_sensitive_type_target("WhatsApp", "Message Rahul"))

    def test_vlm_off_target_box_snaps_to_matching_uia_control_and_ocr(self):
        from PIL import Image
        import uia_map
        import ocr_native

        fake_img = Image.new("RGB", (1920, 1080), "#1e1f22")
        add_btn = uia_map.UIAControl(
            id="add1",
            role="button",
            name="Add a Server",
            box=[782, 10, 818, 34],
            x=22,
            y=800,
            rect_px=(20, 845, 65, 883),
        )
        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(uia_map.uia_worker, "snapshot", return_value=[add_btn]), \
                mock.patch.object(vision, "take_screenshot", return_value=fake_img), \
                mock.patch.object(ocr_native, "recognize_image", return_value=("", [])), \
                mock.patch.object(
                    vision,
                    "ask_vision",
                    return_value='{"status":"found","action":"click","instruction":"Click Add Server.","target_label":"Add Server","box":[150,80,185,110]}',
                ):
            res = vision.find_ui_element_on_screen("Hey, make a new Discord server called Games")
        self.assertEqual(res["source"], "uia+vision")
        self.assertEqual(res["box"], [782, 10, 818, 34])

        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "pro", create=True), \
                mock.patch.object(uia_map.uia_worker, "snapshot", return_value=[]), \
                mock.patch.object(vision, "take_screenshot", return_value=fake_img), \
                mock.patch.object(ocr_native, "recognize_image", return_value=("Create My Own", [ocr_native.OcrWord("Create", 800, 400, 70, 20), ocr_native.OcrWord("My", 878, 400, 28, 20), ocr_native.OcrWord("Own", 914, 400, 42, 20)])), \
                mock.patch.object(
                    vision,
                    "ask_vision",
                    return_value='{"status":"found","action":"click","instruction":"Click Create My Own.","target_label":"Create My Own","box":[100,100,150,200]}',
                ):
            ocr_res = vision.find_ui_element_on_screen("Make a new Discord server", step_history=[{"target_label": "Add a Server"}])
        self.assertEqual(ocr_res["source"], "ocr+vision")
        self.assertGreater(ocr_res["box"][0], 350)
        self.assertGreater(ocr_res["box"][1], 400)

    def test_guide_on_screen_tool_enables_auto_run_for_paid_plans(self):
        import tool_dispatch
        import tool_policy
        tool_policy.reset()
        with mock.patch.object(vision.config, "ACCOUNT_PLAN", "ultra", create=True), \
                mock.patch.object(screen_guide.guide, "start", return_value={"status": "pointing", "stepIndex": 1, "targetLabel": "Add a Server", "instruction": "Click Add a Server."}) as st:
            reply = tool_dispatch.execute_tool_call("guide_on_screen", {"goal": "Make a Discord server"})
        self.assertTrue(st.call_args.kwargs.get("auto_run"))
        self.assertIn("Auto-Run", reply)


if __name__ == "__main__":
    unittest.main()
