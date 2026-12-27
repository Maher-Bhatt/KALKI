"""Wave 1 tests: ControlGuard & ScreenGuide Auto-click safety, pauses, overlap hide, takeover, and double-advance dedupe."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401  isolated sandbox profile before importing app modules

import threading  # noqa: E402
import time  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))

import approvals  # noqa: E402
import control_guard  # noqa: E402
import screen_guide  # noqa: E402


class FakeWinOps(control_guard.WinOps):
    """Deterministic in-memory Win32 mock for ControlGuard unit tests."""

    def __init__(self) -> None:
        self.supported = True
        self.screen_size = (1920, 1080)
        self.hwnd = 101
        self.title = "Notepad"
        self.cursor = (200, 200)
        self.cursor_after_move = None
        self.held_vks = set()
        self.patch = b"\x80" * (control_guard.PATCH_SAMPLE_SIZE * control_guard.PATCH_SAMPLE_SIZE)
        self.clicks = []

    def is_supported(self) -> bool:
        return self.supported

    def primary_screen_size(self):
        return self.screen_size

    def foreground_window(self):
        return (self.hwnd, self.title) if self.hwnd else None

    def cursor_pos(self):
        return self.cursor

    def is_vk_down(self, vk: int) -> bool:
        return vk in self.held_vks

    def move_cursor(self, x: int, y: int) -> None:
        self.cursor = self.cursor_after_move if self.cursor_after_move is not None else (x, y)

    def left_click(self) -> None:
        self.clicks.append(self.cursor)

    def capture_patch(self, cx: int, cy: int, radius: int = control_guard.PATCH_RADIUS_PX):
        _ = (cx, cy, radius)
        return self.patch


class TestControlGuardAndScreenGuide(unittest.TestCase):
    def setUp(self) -> None:
        with approvals.lock:
            approvals.pending.clear()
        self.ops = FakeWinOps()
        self.guard = control_guard.ControlGuard(ops=self.ops)

    def test_risky_actions_and_typing_ignore_model_confirmation_flag(self):
        for label in ("Delete file", "Send email", "Pay ₹299", "Install driver", "Sign out", "Allow permission"):
            paused, reason = control_guard.requires_pause(
                "click", target_label=label, auto_run=True, confirmed=True,
            )
            self.assertTrue(paused, f"Expected pause for {label}")
            self.assertIn("Paused", reason)

        paused_type, _ = control_guard.requires_pause("type", text="hello", auto_run=False, confirmed=True)
        self.assertTrue(paused_type)

        paused_key, _ = control_guard.requires_pause("press", text="ctrl+shift+del", auto_run=False, confirmed=True)
        self.assertTrue(paused_key)

        safe_nav, _ = control_guard.requires_pause("press", text="ctrl+tab", auto_run=True)
        self.assertFalse(safe_nav)

    def test_live_send_retains_target_checks_and_cannot_authorize_other_controls(self):
        opts = dict(box=[100, 100, 150, 160], display_bounds={"width": 1920, "height": 1080},
                    auto_run=True, requested_send=True, located_hwnd=101, settle_sec=0.0)
        with mock.patch.object(screen_guide.events, "publish"):
            self.assertFalse(self.guard.execute_click(target_label="Send", **opts).ok)
            self.assertFalse(self.guard.execute_click(target_label="Pay", located_patch=self.ops.patch, **opts).ok)
            self.assertTrue(self.guard.execute_click(target_label="Send", located_patch=self.ops.patch, **opts).ok)
        self.assertEqual(len(self.ops.clicks), 1)

    def test_auto_run_completes_safe_steps_within_cap_and_never_double_advances(self):
        steps = [
            {"ok": True, "status": "found", "instruction": "Click View", "target_label": "View", "box": [100, 100, 140, 160]},
            {"ok": True, "status": "found", "instruction": "Click Zoom", "target_label": "Zoom", "box": [200, 120, 240, 180]},
            {"ok": True, "status": "done", "instruction": "Finished!", "target_label": "", "box": None},
        ]
        mgr = screen_guide.ScreenGuideManager(guard=self.guard)
        mgr._auto_delay_sec = 0.01
        bounds = {"x": 0, "y": 0, "width": 1920, "height": 1080}

        with mock.patch.object(screen_guide.events, "publish"):
            s1 = mgr.start("Zoom view", display_bounds=bounds, locate_fn=lambda *a, **k: steps.pop(0), blocking=True, auto_run=True)
            self.assertTrue(s1["active"])
            # Wait briefly for auto thread to click step 1 -> advance step 2 -> click step 2 -> done
            deadline = time.time() + 2.5
            while mgr.state()["active"] and time.time() < deadline:
                time.sleep(0.02)

        final = mgr.state()
        self.assertFalse(final["active"])
        self.assertEqual(final["status"], "completed")
        self.assertEqual(len(self.ops.clicks), 2)
        self.assertEqual(final["stepIndex"], 3)

        # Verify manual double-advance dedupe ignores trailing uiohook click on same step
        mgr2 = screen_guide.ScreenGuideManager(guard=self.guard)
        steps2 = [
            {"ok": True, "status": "found", "instruction": "Click One", "target_label": "One", "box": [100, 100, 140, 160]},
            {"ok": True, "status": "found", "instruction": "Click Two", "target_label": "Two", "box": [200, 100, 240, 160]},
        ]
        with mock.patch.object(screen_guide.events, "publish"):
            mgr2.start("Two step", display_bounds=bounds, locate_fn=lambda *a, **k: steps2.pop(0), blocking=True)
            res = mgr2.click_current_step(blocking_advance=True)
            self.assertTrue(res["ok"])
            self.assertEqual(mgr2.state()["stepIndex"], 2)
            # Verify external trailing click event right after programmatic click is deduped cleanly
            self.assertEqual(mgr2.state()["stepIndex"], 2)
            dedup = mgr2.advance(reason="click", blocking=True)
            self.assertTrue(dedup.get("deduped"))
            self.assertEqual(dedup["stepIndex"], 2)

    def test_programmatic_click_dedupe_on_same_step(self):
        mgr = screen_guide.ScreenGuideManager(guard=self.guard)
        with mock.patch.object(screen_guide.events, "publish"):
            mgr.start(
                "One",
                display_bounds={"x": 0, "y": 0, "width": 1000, "height": 1000},
                locate_fn=lambda *a, **k: {"ok": True, "status": "found", "target_label": "One", "box": [100, 100, 140, 160]},
                blocking=True,
            )
            with mgr._lock:
                mgr._last_programmatic_click = (mgr._session_id, 1, time.monotonic())
            deduped = mgr.advance(reason="click", blocking=True)
            self.assertTrue(deduped.get("deduped"))
            self.assertEqual(deduped["stepIndex"], 1)

    def test_moved_target_and_window_change_pause_and_queue_approval(self):
        mgr = screen_guide.ScreenGuideManager(guard=self.guard)
        bounds = {"x": 0, "y": 0, "width": 1920, "height": 1080}
        with mock.patch.object(screen_guide.events, "publish"):
            mgr.start(
                "Click Apply",
                display_bounds=bounds,
                locate_fn=lambda *a, **k: {"ok": True, "status": "found", "target_label": "Apply", "box": [100, 100, 150, 200]},
                blocking=True,
                auto_run=True,
            )
            # Mutate screen target patch before Auto clicks
            self.ops.patch = b"\x00" * (control_guard.PATCH_SAMPLE_SIZE * control_guard.PATCH_SAMPLE_SIZE)
            res = mgr.click_current_step(from_auto=True, blocking_advance=True)

        self.assertFalse(res["ok"])
        self.assertTrue(res["paused"])
        self.assertEqual(mgr.state()["status"], "paused")
        self.assertFalse(mgr.state()["autoRun"])
        self.assertEqual(len(self.ops.clicks), 0)
        self.assertEqual(approvals.count(), 1)

        # Resume after user confirms still obeys Guard if target changed back or window swapped
        self.ops.hwnd = 999  # different foreground window
        res2 = mgr.resume_paused(blocking_advance=True)
        self.assertFalse(res2["ok"])
        self.assertEqual(len(self.ops.clicks), 0)

        # Restore matching foreground window and target appearance -> Resume clicks cleanly
        self.ops.hwnd = 101
        self.ops.patch = b"\x80" * (control_guard.PATCH_SAMPLE_SIZE * control_guard.PATCH_SAMPLE_SIZE)
        with mock.patch.object(screen_guide.events, "publish"):
            res3 = mgr.resume_paused(blocking_advance=False)
        self.assertTrue(res3["ok"])
        self.assertEqual(len(self.ops.clicks), 1)

    def test_human_takeover_drift_and_keys_abort_immediately(self):
        bounds = {"x": 0, "y": 0, "width": 1920, "height": 1080}
        # Cursor drift > 10px
        self.ops.cursor_after_move = (999, 999)
        ctx = self.guard.snapshot_context([100, 100, 150, 200], bounds)
        out = self.guard.execute_click(
            box=[100, 100, 150, 200],
            display_bounds=bounds,
            target_label="Save View",
            auto_run=True,
            located_hwnd=ctx["hwnd"],
            located_patch=ctx["patch"],
            settle_sec=0.02,
        )
        self.assertFalse(out.ok)
        self.assertEqual(out.code, "takeover")
        self.assertIn("You took control", out.reason)
        self.assertEqual(len(self.ops.clicks), 0)

        # Controller mode allows up to 16px, rejects > 16px
        self.guard.controller_mode = True
        self.ops.cursor_after_move = (299 + 12, 135)  # center of [100..150, 100..200] is (288, 135); 23px away -> abort
        out_ctrl = self.guard.execute_click(
            box=[100, 100, 150, 200],
            display_bounds=bounds,
            target_label="Tab",
            auto_run=True,
            located_hwnd=ctx["hwnd"],
            located_patch=ctx["patch"],
            settle_sec=0.02,
        )
        self.assertFalse(out_ctrl.ok)
        self.assertEqual(out_ctrl.code, "takeover")

        # Keyboard typing abort
        self.guard.controller_mode = False
        self.ops.cursor_after_move = None
        self.ops.held_vks.add(65)  # 'A' key
        out_key = self.guard.execute_click(
            box=[100, 100, 150, 200],
            display_bounds=bounds,
            target_label="Tab",
            auto_run=True,
            located_hwnd=ctx["hwnd"],
            located_patch=ctx["patch"],
            settle_sec=0.02,
        )
        self.assertFalse(out_key.ok)
        self.assertEqual(out_key.code, "takeover")

    def test_overlap_hide_confirms_or_pauses_when_unconfirmed(self):
        bounds = {"x": 0, "y": 0, "width": 1920, "height": 1080}
        # Point inside box [0..100, 400..600] -> center ~ (960, 54)
        self.guard.set_overlay_rects(notch={"x": 800, "y": 10, "width": 320, "height": 64}, pet=None)
        ctx = self.guard.snapshot_context([0, 400, 100, 600], bounds)

        # Without ack -> pauses
        out_no_ack = self.guard.execute_click(
            box=[0, 400, 100, 600],
            display_bounds=bounds,
            target_label="Header",
            auto_run=True,
            located_hwnd=ctx["hwnd"],
            located_patch=ctx["patch"],
            settle_sec=0.0,
            hide_confirm_timeout=0.03,
            publish_fn=lambda *a: None,
        )
        self.assertFalse(out_no_ack.ok)
        self.assertEqual(out_no_ack.code, "overlay_overlap")

        # With Electron ack -> succeeds and clicks
        def fake_publish(_typ, payload):
            threading.Thread(
                target=lambda: self.guard.ack_overlay_hide(payload["hideId"], True),
                daemon=True,
            ).start()

        out_ack = self.guard.execute_click(
            box=[0, 400, 100, 600],
            display_bounds=bounds,
            target_label="Header",
            auto_run=True,
            located_hwnd=ctx["hwnd"],
            located_patch=ctx["patch"],
            settle_sec=0.0,
            hide_confirm_timeout=0.25,
            publish_fn=fake_publish,
        )
        self.assertTrue(out_ack.ok)
        self.assertEqual(len(self.ops.clicks), 1)

    def test_stop_auto_off_new_goal_cancel_pending_click_and_expired_approval_fails(self):
        mgr = screen_guide.ScreenGuideManager(guard=self.guard)
        mgr._auto_delay_sec = 0.25
        bounds = {"x": 0, "y": 0, "width": 1920, "height": 1080}

        with mock.patch.object(screen_guide.events, "publish"):
            mgr.start(
                "Delete everything",
                display_bounds=bounds,
                locate_fn=lambda *a, **k: {"ok": True, "status": "found", "target_label": "Delete", "box": [100, 100, 150, 200]},
                blocking=True,
                auto_run=True,
            )
            res = mgr.click_current_step(from_auto=True)
        self.assertFalse(res["ok"])
        aid = mgr.state()["approvalId"]
        self.assertIsNotNone(aid)

        # Expire approval and verify decide() rejects it
        with approvals.lock:
            approvals.pending[aid]["expires"] = time.time() - 5
        decided, code = approvals.decide(aid, "approve")
        self.assertFalse(decided["ok"])
        self.assertEqual(code, 400)
        self.assertEqual(len(self.ops.clicks), 0)

        # Test Stop cancels pending Auto delay
        with mock.patch.object(screen_guide.events, "publish"):
            mgr.start(
                "Safe click",
                display_bounds=bounds,
                locate_fn=lambda *a, **k: {"ok": True, "status": "found", "target_label": "View", "box": [100, 100, 150, 200]},
                blocking=True,
                auto_run=True,
            )
            mgr.stop("user")
            time.sleep(0.32)
        self.assertEqual(len(self.ops.clicks), 0)


if __name__ == "__main__":
    unittest.main()
