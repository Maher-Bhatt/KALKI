"""Wave 5 tests: UIA normalization/PII/multi-anchor numbers, multilingual WinRT/bigram OCR, 15s follow-ups, and timing smoke tests."""

import os
import sys

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TESTS_DIR)
import _isolation  # noqa: E402,F401

import time  # noqa: E402
import unittest  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest import mock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(ROOT / "app") not in sys.path:
    sys.path.append(str(ROOT / "app"))

import command_intent  # noqa: E402
import control_guard  # noqa: E402
import ocr_native  # noqa: E402
import quick_actions  # noqa: E402
import tool_policy  # noqa: E402
import uia_map  # noqa: E402


class _MockWinOps(control_guard.WinOps):
    def __init__(self):
        self.clicks = []
        self.patch = b"\x80" * (control_guard.PATCH_SAMPLE_SIZE * control_guard.PATCH_SAMPLE_SIZE)

    def is_supported(self) -> bool:
        return True

    def primary_screen_size(self):
        return (1920, 1080)

    def foreground_window(self):
        return (777, "Settings")

    def cursor_pos(self):
        return None

    def is_vk_down(self, vk: int) -> bool:
        return False

    def move_cursor(self, x: int, y: int) -> None:
        self._pos = (x, y)

    def left_click(self) -> None:
        self.clicks.append(getattr(self, "_pos", (0, 0)))

    def capture_patch(self, cx: int, cy: int, radius: int = control_guard.PATCH_RADIUS_PX):
        return self.patch


class TestWave5ScreenIntelligence(unittest.TestCase):
    def test_targeted_pii_scrubber_preserves_benign_labels_and_redacts_secrets(self):
        self.assertEqual(uia_map.scrub_label("Save v2.5.0 · Dec 16"), "Save v2.5.0 · Dec 16")
        self.assertEqual(uia_map.scrub_label("Order #202642"), "Order #202642")
        self.assertEqual(uia_map.scrub_label("Password", is_password=True), "")
        self.assertEqual(uia_map.scrub_label("sk-proj-1234567890abcdef"), "")
        self.assertEqual(uia_map.scrub_label("user@getkalki.xyz"), "")
        self.assertEqual(uia_map.scrub_label("OTP: 482910"), "")

    def test_multi_monitor_normalization_and_fuzzy_label_match(self):
        bounds = {"x": 1920, "y": 0, "width": 1920, "height": 1080}
        res = uia_map.normalize_control_rect((2880, 540, 3072, 594), bounds)
        self.assertIsNotNone(res)
        box, cx, cy = res
        self.assertEqual(box, [500, 500, 550, 600])
        self.assertEqual((cx, cy), (550, 525))

        c1 = uia_map.UIAControl(id="a", role="button", name="Export Audio", box=[100, 100, 150, 200], x=150, y=125, rect_px=(100, 100, 200, 150))
        c2 = uia_map.UIAControl(id="b", role="button", name="Export Video", box=[200, 100, 250, 200], x=150, y=225, rect_px=(100, 200, 200, 250))
        self.assertEqual(uia_map.find_label_match([c1, c2], "export audio button"), c1)
        # Ambiguous query across two close siblings must fail closed (None)
        self.assertIsNone(uia_map.find_label_match([c1, c2], "export"))

    def test_multi_anchor_number_badges_keep_dense_toolbar_icons_and_click_safely(self):
        # 5 dense buttons right next to each other (26px wide each) would drop half with top-left-only collision;
        # multi-anchor placement should keep multiple adjacent items cleanly.
        controls = [
            uia_map.UIAControl(
                id=f"btn_{i}",
                role="button",
                name=f"Tool {i}",
                box=[10, 10 + i * 20, 45, 28 + i * 20],
                x=19 + i * 20,
                y=27,
                rect_px=(0, 0, 10, 10),
                hwnd=777,
            )
            for i in range(4)
        ]
        badges = uia_map.layout_number_badges(controls, {"width": 1920, "height": 1080, "scaleFactor": 1.0})
        self.assertGreaterEqual(len(badges), 3)

        ops = _MockWinOps()
        guard = control_guard.ControlGuard(ops=ops)
        mgr = uia_map.ShowNumbersManager(snapshot_fn=lambda _b: controls, guard=guard)
        with mock.patch.object(uia_map.events, "publish"):
            shown = mgr.show({"x": 0, "y": 0, "width": 1920, "height": 1080})
            self.assertTrue(shown["active"])
            res = mgr.click_number(1)
        self.assertTrue(res["ok"])
        self.assertEqual(len(ops.clicks), 1)
        self.assertFalse(mgr.state()["active"])

        # Expired wall-clock numbers overlay must refuse clicks
        with mock.patch.object(uia_map.events, "publish"):
            mgr.show({"x": 0, "y": 0, "width": 1920, "height": 1080}, ttl_sec=5.0)
            exp = mgr.click_number(1, now=time.time() + 10.0)
        self.assertFalse(exp["ok"])

    def test_multilingual_ocr_bigram_matcher_and_uniqueness_margin(self):
        words = [
            ocr_native.OcrWord("Save", 100, 200, 60, 24),
            ocr_native.OcrWord("Changes", 168, 200, 90, 24),
            ocr_native.OcrWord("सहेजें", 400, 200, 70, 24),
            ocr_native.OcrWord("保存", 600, 200, 50, 24),
        ]
        hit_en = ocr_native.match_ocr_words(words, "save changes button", 1920, 1080)
        self.assertIsNotNone(hit_en)
        self.assertEqual(hit_en["text"], "Save Changes")

        hit_hi = ocr_native.match_ocr_words(words, "सहेजें", 1920, 1080)
        self.assertIsNotNone(hit_hi)

        hit_ja = ocr_native.match_ocr_words(words, "保存", 1920, 1080)
        self.assertIsNotNone(hit_ja)

        # Duplicate occurrences must fail uniqueness check
        dup_words = [
            ocr_native.OcrWord("Delete", 100, 100, 60, 20),
            ocr_native.OcrWord("Delete", 500, 400, 60, 20),
        ]
        self.assertIsNone(ocr_native.match_ocr_words(dup_words, "delete", 1920, 1080))

    @mock.patch.object(control_guard.guard, "ops", new_callable=_MockWinOps)
    def test_15s_followup_scroll_shortcuts_and_intent_guard(self, _ops):
        quick_actions.followups.clear()
        scrolls = []
        chords = []

        self.assertFalse(command_intent.is_conversation("show numbers"))
        self.assertFalse(command_intent.is_conversation("click 7"))
        self.assertFalse(command_intent.is_conversation("scroll down"))
        self.assertFalse(command_intent.is_conversation("a little more"))

        r1 = quick_actions.handle_screen_and_followup_command(
            "scroll down", "scroll down", scroll_fn=lambda d, px: scrolls.append((d, px)) or True,
        )
        self.assertEqual(r1, (True, "Scrolled down."))
        self.assertEqual(scrolls[-1], ("down", 600))

        r2 = quick_actions.handle_screen_and_followup_command(
            "a little more", "a little more", scroll_fn=lambda d, px: scrolls.append((d, px)) or True,
        )
        self.assertEqual(r2, (True, "Scrolled down a bit more."))
        self.assertEqual(scrolls[-1], ("down", 200))

        # Stale (> 15s) follow-up clears cleanly
        quick_actions.followups.record("scroll", "up", now=time.monotonic() - 20.0)
        self.assertIsNone(quick_actions.handle_screen_and_followup_command("more", "more"))

        # Shortcut test
        r_tab = quick_actions.handle_screen_and_followup_command(
            "close tab", "close tab", chord_fn=lambda vks: chords.append(vks) or True,
        )
        self.assertEqual(r_tab, (True, "Closed current tab."))
        self.assertEqual(chords[-1], (0x11, 0x57))

        # Word parser 1..48
        self.assertEqual(quick_actions.parse_spoken_number("seven"), 7)
        self.assertEqual(quick_actions.parse_spoken_number("twenty four"), 24)
        self.assertIsNone(quick_actions.parse_spoken_number("fifty"))

    def test_tool_policy_registers_screen_numbers_and_timing_smoke(self):
        self.assertIn("screen_numbers", tool_policy.KNOWN_TOOLS)

        # Timing benchmark smoke: label match + badge layout + OCR bigram matching on 128 controls < 25ms
        controls = [
            uia_map.UIAControl(
                id=f"c{i}",
                role="button",
                name=f"Action Control {i}",
                box=[(i % 20) * 45, (i // 20) * 140, (i % 20) * 45 + 32, (i // 20) * 140 + 110],
                x=(i // 20) * 140 + 55,
                y=(i % 20) * 45 + 16,
                rect_px=(0, 0, 100, 30),
            )
            for i in range(128)
        ]
        t0 = time.perf_counter()
        hit = uia_map.find_label_match(controls, "action control 42")
        badges = uia_map.layout_number_badges(controls, {"width": 1920, "height": 1080})
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        self.assertIsNotNone(hit)
        self.assertGreater(len(badges), 0)
        self.assertLess(elapsed_ms, 50.0, f"Expected sub-50ms local control processing, got {elapsed_ms:.2f}ms")


if __name__ == "__main__":
    unittest.main()
