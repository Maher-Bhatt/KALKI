"""Action safety guard & human-takeover yield for automated screen control.

Every automated screen click or key action from ScreenGuide or future UI tools
routes through ControlGuard so KALKI never clicks shifted targets, bypasses risky
confirmations, obscures its own click behind Notch/Pet overlays, or fights the
user for control of the cursor or keyboard.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import math
import os
import re
import threading
import time
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple
import uuid

import events

NORMAL_DRIFT_PX = 10.0
CONTROLLER_DRIFT_PX = 16.0
DEFAULT_SETTLE_SEC = 0.06
OVERLAY_HIDE_TIMEOUT_SEC = 0.22
PATCH_RADIUS_PX = 18
PATCH_SAMPLE_SIZE = 16
MAX_PATCH_MEAN_DIFF = 16.0

_SAFE_NAV_KEYS_RE = re.compile(
    r"^(?:tab|shift\+tab|escape|esc|left|right|up|down|home|end|pageup|pagedown|ctrl\+(?:shift\+)?tab)$",
    re.I,
)

# Risky target labels or user goals pause Auto for explicit confirmation.
# Models never grant themselves permission via a flag; only user approval does.
_RISK_WORD_RE = re.compile(
    r"\b("
    r"delete|remove|erase|uninstall|format|wipe|destroy|purge|"
    r"send|submit|post|publish|reply|forward|"
    r"pay|purchase|buy|checkout|subscribe|billing|charge|transfer|"
    r"install|download|execute|run as|admin|administrator|"
    r"sign out|log out|logout|disconnect|revoke|"
    r"permission|allow|grant|trust|elevate|"
    r"reset|factory|merge|drop"
    r")\b",
    re.I,
)


_SENSITIVE_TYPE_LABEL_RE = re.compile(
    r"\b(password|passphrase|pin\b|otp|2fa|cvv|card\s*number|secret|api\s*key|token|private\s*key)\b",
    re.I,
)
_TERMINAL_WINDOW_RE = re.compile(
    r"(?:command\s*prompt|powershell|pwsh|windows\s*terminal|cmd\.exe|terminal|wsl|ubuntu|bash|putty|uac|consent)",
    re.I,
)


def is_sensitive_type_target(fg_title: str = "", target_label: str = "", is_password: bool = False) -> bool:
    """Return True for password inputs, secret prompts, or shells/terminals that must never be auto-typed into."""
    if is_password:
        return True
    if target_label and _SENSITIVE_TYPE_LABEL_RE.search(str(target_label)):
        return True
    if fg_title and _TERMINAL_WINDOW_RE.search(str(fg_title)):
        return True
    return False


def detect_risky_intent(*texts: str) -> Optional[str]:
    """Return the matched risky keyword if any label, instruction, or goal is sensitive."""
    for raw in texts:
        text = str(raw or "").strip()
        if not text:
            continue
        m = _RISK_WORD_RE.search(text)
        if m:
            return m.group(1).lower()
    return None


def requires_pause(
    action_kind: str,
    *,
    target_label: str = "",
    instruction: str = "",
    goal: str = "",
    text: str = "",
    auto_run: bool = False,
    approved_by_user: bool = False,
    confirmed: bool = False,
    foreground_title: str = "",
) -> Tuple[bool, str]:
    """Decide whether an automated step must pause for explicit user approval.

    `confirmed` from model arguments is intentionally ignored so a model can never
    self-approve sensitive steps. Only explicit `approved_by_user` clears a step.
    """
    _ = confirmed  # Never trust model-supplied confirmation.
    if approved_by_user:
        return False, ""

    kind = str(action_kind or "click").strip().lower()
    if kind == "type":
        return True, "Paused · Typing text requires your confirmation."
    if kind == "press":
        combo = str(text or "").strip()
        # Only an explicit request in the active player qualifies. A tool label
        # alone must never turn a letter into an unrestricted navigation key.
        fullscreen = (
            auto_run and combo.lower() in ("f", "f11")
            and re.search(r"\bfull[\s-]?screen\b|फुल स्क्रीन", goal, re.I)
            and not detect_risky_intent(goal, instruction, target_label)
            and not is_sensitive_type_target(foreground_title, target_label)
            and re.search(r"\b(?:YouTube|VLC media player)\b", foreground_title, re.I)
        )
        if not fullscreen and not _SAFE_NAV_KEYS_RE.fullmatch(combo):
            return True, f"Paused · Pressing '{combo or 'key'}' requires your confirmation."

    if auto_run:
        # Check target_label and instruction; also check goal only on non-trivial verbs
        # directly attached to the target or instruction, plus risky UI button names.
        risky = detect_risky_intent(target_label, instruction)
        if risky:
            return True, f"Paused · Risky action ('{risky}') needs your approval."
        goal_risk = detect_risky_intent(goal)
        if goal_risk and not target_label:
            return True, f"Paused · Goal involves '{goal_risk}'; approve to click."

    return False, ""


def point_for_box(
    box: Optional[Sequence[Any]],
    display_bounds: Optional[Dict[str, Any]],
    fallback_size: Optional[Tuple[int, int]] = None,
) -> Tuple[Optional[Tuple[int, int]], str]:
    """Convert normalized [ymin, xmin, ymax, xmax] to physical screen coordinates.

    Handles both physical bounds (`x, y, width, height` with optional `scaleFactor`)
    and verifies that the computed center stays strictly inside the captured display.
    """
    if not isinstance(box, (list, tuple)) or len(box) != 4:
        return None, "No highlighted control box to click."
    try:
        ymin, xmin, ymax, xmax = [float(v) for v in box]
    except Exception:
        return None, "Invalid target box coordinates."

    if min(ymin, xmin, ymax, xmax) < 0 or max(ymin, xmin, ymax, xmax) > 1000:
        return None, "Paused · Target box lies outside display bounds."
    if ymin > ymax or xmin > xmax:
        return None, "Invalid target box ordering."

    bounds = dict(display_bounds) if isinstance(display_bounds, dict) else {}
    bx = int(bounds.get("x") or 0)
    by = int(bounds.get("y") or 0)
    bw = int(bounds.get("width") or 0)
    bh = int(bounds.get("height") or 0)

    if (bw <= 0 or bh <= 0) and fallback_size:
        bw, bh = int(fallback_size[0] or 0), int(fallback_size[1] or 0)

    if bw <= 0 or bh <= 0:
        return None, "Paused · Display bounds unavailable for safe click."

    # If callers pass logical DIP bounds with physicalWidth/physicalHeight or dipBounds=True,
    # respect scaleFactor so mixed-DPI monitors land cleanly on the target.
    if bounds.get("isDip") and bounds.get("scaleFactor"):
        try:
            sf = float(bounds["scaleFactor"])
            if sf > 0:
                bx = round(bx * sf)
                by = round(by * sf)
                bw = round(bw * sf)
                bh = round(bh * sf)
        except Exception:
            pass

    cx = bx + round(((xmin + xmax) / 2000.0) * bw)
    cy = by + round(((ymin + ymax) / 2000.0) * bh)

    if not (bx <= cx < bx + bw and by <= cy < by + bh):
        return None, "Paused · Target point fell outside display bounds."
    return (cx, cy), ""


def cursor_drifted(
    expected_x: float,
    expected_y: float,
    actual_x: float,
    actual_y: float,
    controller_mode: bool = False,
) -> bool:
    """Return True if the user moved the cursor further than takeover tolerance."""
    limit = CONTROLLER_DRIFT_PX if controller_mode else NORMAL_DRIFT_PX
    return math.hypot(actual_x - expected_x, actual_y - expected_y) > limit


def active_human_input(held_fn: Callable[[int], bool]) -> bool:
    """Return True if any keyboard key (excluding gamepad states) or mouse button is held."""
    for button_vk in (1, 2, 4, 5, 6):
        try:
            if held_fn(button_vk):
                return True
        except Exception:
            continue
    for vk in range(8, 223):
        # Skip Win32 gamepad states (VK_GAMEPAD_A .. VK_GAMEPAD_RIGHT_THUMBSTICK_LEFT).
        if 0xC3 <= vk <= 0xDA:
            continue
        try:
            if held_fn(vk):
                return True
        except Exception:
            continue
    return False


def patches_match(
    before: Optional[bytes],
    after: Optional[bytes],
    max_mean_diff: float = MAX_PATCH_MEAN_DIFF,
) -> bool:
    """Compare two normalized grayscale patch buffers of equal length."""
    if not before or not after or len(before) != len(after):
        return False
    total = sum(abs(a - b) for a, b in zip(before, after))
    return (total / len(before)) <= max_mean_diff


class WinOps:
    """Thin OS adapter so ControlGuard runs cleanly on Windows and in mocked unit tests."""

    _u32 = None

    @classmethod
    def _user32(cls):
        if cls._u32 is None and os.name == "nt":
            import ctypes
            cls._u32 = ctypes.windll.user32
        return cls._u32

    def is_supported(self) -> bool:
        return os.name == "nt"

    def primary_screen_size(self) -> Tuple[int, int]:
        if os.name != "nt":
            return (0, 0)
        try:
            u32 = self._user32()
            return (int(u32.GetSystemMetrics(0)), int(u32.GetSystemMetrics(1)))
        except Exception:
            return (0, 0)

    def focused_text_field(self) -> Optional[bool]:
        try:
            from uia_map import uia_worker
            return uia_worker.focused_text_field()
        except Exception:
            return None

    def foreground_window(self) -> Optional[Tuple[int, str]]:
        if os.name != "nt":
            return None
        try:
            import ctypes
            u32 = self._user32()
            hwnd = int(u32.GetForegroundWindow() or 0)
            if not hwnd:
                return None
            length = int(u32.GetWindowTextLengthW(hwnd) or 0)
            title = ""
            if length > 0:
                buf = ctypes.create_unicode_buffer(length + 1)
                u32.GetWindowTextW(hwnd, buf, length + 1)
                title = buf.value.strip()
            return (hwnd, title)
        except Exception:
            return None

    def cursor_pos(self) -> Optional[Tuple[int, int]]:
        if os.name != "nt":
            return None
        try:
            import ctypes
            from ctypes import wintypes
            pt = wintypes.POINT()
            if self._user32().GetCursorPos(ctypes.byref(pt)):
                return (int(pt.x), int(pt.y))
        except Exception:
            pass
        return None

    def is_vk_down(self, vk: int) -> bool:
        if os.name != "nt":
            return False
        try:
            return (self._user32().GetAsyncKeyState(int(vk)) & 0x8000) != 0
        except Exception:
            return False

    def move_cursor(self, x: int, y: int) -> None:
        if os.name != "nt":
            return
        self._user32().SetCursorPos(int(x), int(y))

    def left_click(self) -> None:
        if os.name != "nt":
            return
        u32 = self._user32()
        u32.mouse_event(0x0002, 0, 0, 0, 0)
        u32.mouse_event(0x0004, 0, 0, 0, 0)

    def capture_patch(self, cx: int, cy: int, radius: int = PATCH_RADIUS_PX) -> Optional[bytes]:
        if os.name != "nt":
            return None
        try:
            import screen_stream
            patch = screen_stream.grab_patch_bytes(cx, cy, radius, PATCH_SAMPLE_SIZE)
            if patch is not None:
                return patch
        except Exception:
            pass
        try:
            from PIL import Image, ImageGrab
            bbox = (int(cx - radius), int(cy - radius), int(cx + radius), int(cy + radius))
            img = ImageGrab.grab(bbox=bbox, all_screens=False)
            if img is None:
                return None
            sample = img.convert("L").resize((PATCH_SAMPLE_SIZE, PATCH_SAMPLE_SIZE), Image.Resampling.BILINEAR)
            return sample.tobytes()
        except Exception:
            return None


@dataclass
class GuardOutcome:
    ok: bool
    paused: bool = False
    reason: str = ""
    code: str = ""
    clicked_point: Optional[Tuple[int, int]] = None
    needs_approval: bool = False
    extra: Dict[str, Any] = field(default_factory=dict)


def _point_in_rect(cx: int, cy: int, rect: Optional[Dict[str, Any]], pad: int = 4) -> bool:
    if not isinstance(rect, dict):
        return False
    try:
        rx = int(rect.get("x") or 0) - pad
        ry = int(rect.get("y") or 0) - pad
        rw = int(rect.get("width") or 0) + pad * 2
        rh = int(rect.get("height") or 0) + pad * 2
    except Exception:
        return False
    return rw > 0 and rh > 0 and rx <= cx < rx + rw and ry <= cy < ry + rh


class ControlGuard:
    """Validates and executes automated screen actions with human-takeover yielding."""

    def __init__(self, ops: Optional[WinOps] = None) -> None:
        self.ops: WinOps = ops or WinOps()
        self._lock = threading.Lock()
        self._overlay_rects: Dict[str, Optional[Dict[str, Any]]] = {"notch": None, "pet": None}
        self._pending_hides: Dict[str, Tuple[threading.Event, List[bool]]] = {}
        self.controller_mode = False

    def set_overlay_rects(self, notch: Optional[Dict[str, Any]] = None, pet: Optional[Dict[str, Any]] = None) -> None:
        """Store physical bounds of Notch and floating Pet windows pushed by Electron."""
        with self._lock:
            self._overlay_rects["notch"] = dict(notch) if isinstance(notch, dict) else None
            self._overlay_rects["pet"] = dict(pet) if isinstance(pet, dict) else None

    def ack_overlay_hide(self, hide_id: str, ok: bool = True) -> bool:
        """Called by Electron after hiding overlapping overlays before a click."""
        with self._lock:
            entry = self._pending_hides.get(str(hide_id or ""))
        if not entry:
            return False
        ev, result_box = entry
        result_box.append(bool(ok))
        ev.set()
        return True

    def overlays_at_point(self, cx: int, cy: int) -> List[str]:
        with self._lock:
            rects = dict(self._overlay_rects)
        hits = []
        for kind in ("notch", "pet"):
            if _point_in_rect(cx, cy, rects.get(kind)):
                hits.append(kind)
        return hits

    def _hide_overlapping_overlays(
        self,
        cx: int,
        cy: int,
        *,
        hide_confirm_timeout: float = OVERLAY_HIDE_TIMEOUT_SEC,
        publish_fn: Optional[Callable[[str, Dict[str, Any]], None]] = None,
    ) -> Tuple[bool, str]:
        hits = self.overlays_at_point(cx, cy)
        if not hits:
            return True, ""

        hide_id = uuid.uuid4().hex[:10]
        ev = threading.Event()
        result_box: List[bool] = []
        with self._lock:
            self._pending_hides[hide_id] = (ev, result_box)
        try:
            pub = publish_fn or events.publish
            pub("guide_overlay_hide", {
                "hideId": hide_id,
                "targets": hits,
                "x": int(cx),
                "y": int(cy),
                "durationMs": 45,
            })
            if not ev.wait(timeout=max(0.02, hide_confirm_timeout)):
                return False, "Paused · KALKI overlay overlaps target and could not hide in time."
            if not result_box or not result_box[0]:
                return False, "Paused · KALKI overlay could not clear target."
            return True, ""
        finally:
            with self._lock:
                self._pending_hides.pop(hide_id, None)

    def snapshot_context(
        self,
        box: Optional[Sequence[Any]],
        display_bounds: Optional[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Record foreground window and target visual patch at locate time."""
        fg = self.ops.foreground_window()
        fallback = self.ops.primary_screen_size()
        pt, _ = point_for_box(box, display_bounds, fallback_size=fallback)
        patch = self.ops.capture_patch(pt[0], pt[1]) if pt else None
        return {
            "hwnd": fg[0] if fg else None,
            "title": fg[1] if fg else "",
            "patch": patch,
            "point": pt,
        }

    def execute_click(
        self,
        *,
        box: Optional[Sequence[Any]],
        display_bounds: Optional[Dict[str, Any]],
        goal: str = "",
        target_label: str = "",
        instruction: str = "",
        auto_run: bool = False,
        approved_by_user: bool = False,
        confirmed: bool = False,
        located_hwnd: Optional[int] = None,
        located_patch: Optional[bytes] = None,
        uia_verify_fn: Optional[Callable[[], bool]] = None,
        cancel_event: Optional[threading.Event] = None,
        settle_sec: float = DEFAULT_SETTLE_SEC,
        publish_fn: Optional[Callable[[str, Dict[str, Any]], None]] = None,
        hide_confirm_timeout: float = OVERLAY_HIDE_TIMEOUT_SEC,
        requested_send: bool = False,
    ) -> GuardOutcome:
        """Verify window, target, risk, overlay overlap, and human takeover before clicking."""
        if cancel_event and cancel_event.is_set():
            return GuardOutcome(ok=False, paused=True, reason="Paused · Stopped.", code="stopped")

        if not self.ops.is_supported():
            return GuardOutcome(ok=False, paused=True, reason="Auto-click is only available on Windows desktop.", code="unsupported")

        pt, pt_err = point_for_box(box, display_bounds, fallback_size=self.ops.primary_screen_size())
        if not pt:
            return GuardOutcome(ok=False, paused=True, reason=pt_err, code="out_of_bounds", needs_approval=True)
        cx, cy = pt

        # 1. Pause for risky labels or model actions when running Auto without step approval.
        pause_risk, risk_reason = requires_pause(
            "click",
            target_label=target_label,
            instruction=instruction,
            goal=goal,
            auto_run=auto_run,
            approved_by_user=approved_by_user,
            confirmed=confirmed,
        )
        # A Live chat request covers just its final Send button. Keep every
        # position, UIA, patch and takeover check enabled for this automated click.
        if requested_send and target_label.strip().casefold() in {"send", "send message", "send reply", "भेजें"}:
            pause_risk = False
        if pause_risk:
            return GuardOutcome(ok=False, paused=True, reason=risk_reason, code="risky_action", needs_approval=True)

        # 2. Verify foreground window stayed the same as when located.
        if located_hwnd is not None:
            fg = self.ops.foreground_window()
            if not fg or fg[0] != located_hwnd:
                return GuardOutcome(
                    ok=False,
                    paused=True,
                    reason="Paused · Active window changed before clicking.",
                    code="window_changed",
                    needs_approval=True,
                )

        # 3. Verify optional UIA handle and target patch stability.
        if uia_verify_fn is not None:
            try:
                if not uia_verify_fn():
                    return GuardOutcome(
                        ok=False,
                        paused=True,
                        reason="Paused · The target control moved or disappeared.",
                        code="target_changed",
                        needs_approval=True,
                    )
            except Exception:
                return GuardOutcome(
                    ok=False,
                    paused=True,
                    reason="Paused · Could not verify target control.",
                    code="unverified",
                    needs_approval=True,
                )

        if located_patch is not None:
            now_patch = self.ops.capture_patch(cx, cy)
            if now_patch is None:
                if auto_run and not approved_by_user:
                    return GuardOutcome(
                        ok=False,
                        paused=True,
                        reason="Paused · Target could not be re-verified.",
                        code="unverified",
                        needs_approval=True,
                    )
            elif not patches_match(located_patch, now_patch):
                return GuardOutcome(
                    ok=False,
                    paused=True,
                    reason="Paused · The target changed before clicking.",
                    code="target_changed",
                    needs_approval=True,
                )
        elif auto_run and not approved_by_user:
            # In Auto mode, fail closed if caller requested Auto without any verification snapshot.
            return GuardOutcome(
                ok=False,
                paused=True,
                reason="Paused · Target could not be verified automatically.",
                code="unverified",
                needs_approval=True,
            )

        # 4. Hide KALKI Notch/Pet overlays if they overlap the point, and require confirmation.
        overlap_ok, overlap_err = self._hide_overlapping_overlays(
            cx,
            cy,
            hide_confirm_timeout=hide_confirm_timeout,
            publish_fn=publish_fn,
        )
        if not overlap_ok:
            return GuardOutcome(ok=False, paused=True, reason=overlap_err, code="overlay_overlap", needs_approval=True)

        # 5. Human input takeover check before moving cursor.
        if active_human_input(self.ops.is_vk_down):
            return GuardOutcome(ok=False, paused=True, reason="Paused · You took control.", code="takeover")

        try:
            self.ops.move_cursor(cx, cy)
        except Exception as exc:
            return GuardOutcome(ok=False, paused=True, reason=f"Paused · Cursor move failed: {exc}", code="cursor_error")

        # 6. Watch cursor drift & key/mouse presses during settle window.
        steps = max(1, int(round(max(0.0, settle_sec) / 0.015)))
        step_sleep = (settle_sec / steps) if settle_sec > 0 else 0.0
        for _ in range(steps):
            if step_sleep > 0:
                time.sleep(step_sleep)
            if cancel_event and cancel_event.is_set():
                return GuardOutcome(ok=False, paused=True, reason="Paused · Stopped.", code="stopped")
            if active_human_input(self.ops.is_vk_down):
                return GuardOutcome(ok=False, paused=True, reason="Paused · You took control.", code="takeover")
            observed = self.ops.cursor_pos()
            if observed is not None and cursor_drifted(cx, cy, observed[0], observed[1], controller_mode=self.controller_mode):
                return GuardOutcome(ok=False, paused=True, reason="Paused · You took control.", code="takeover")

        # Re-check foreground window one final time immediately before click.
        if located_hwnd is not None:
            fg_final = self.ops.foreground_window()
            if not fg_final or fg_final[0] != located_hwnd:
                return GuardOutcome(
                    ok=False,
                    paused=True,
                    reason="Paused · Active window changed.",
                    code="window_changed",
                    needs_approval=True,
                )

        if cancel_event and cancel_event.is_set():
            return GuardOutcome(ok=False, paused=True, reason="Paused · Stopped.", code="stopped")

        self.ops.left_click()
        return GuardOutcome(ok=True, clicked_point=(cx, cy), code="clicked")

    def check_action(
        self,
        action_kind: str,
        *,
        text: str = "",
        target_label: str = "",
        instruction: str = "",
        goal: str = "",
        auto_run: bool = False,
        approved_by_user: bool = False,
        confirmed: bool = False,
        located_hwnd: Optional[int] = None,
    ) -> GuardOutcome:
        """Validate non-click keyboard/type actions before execution."""
        title = ""
        if action_kind == "press" and text.lower() in ("f", "f11") and auto_run:
            fg = self.ops.foreground_window()
            if fg:
                title = fg[1]
                if located_hwnd is None:
                    located_hwnd = fg[0]
        paused, reason = requires_pause(
            action_kind,
            foreground_title=title,
            text=text,
            target_label=target_label,
            instruction=instruction,
            goal=goal,
            auto_run=auto_run,
            approved_by_user=approved_by_user,
            confirmed=confirmed,
        )
        if paused:
            return GuardOutcome(ok=False, paused=True, reason=reason, code="risky_action", needs_approval=True)
        if title and text.lower() == "f" and not approved_by_user:
            # Search fields can be focused while the window title still says YouTube.
            if self.ops.focused_text_field() is not False:
                return GuardOutcome(
                    ok=False, paused=True, code="text_focus",
                    reason="Use the player's Full screen button. Keyboard focus may be in a text field.",
                )
        if located_hwnd is not None:
            fg = self.ops.foreground_window()
            if not fg or fg[0] != located_hwnd or (title and fg[1] != title):
                return GuardOutcome(
                    ok=False,
                    paused=True,
                    reason="Paused · Active window changed.",
                    code="window_changed",
                    needs_approval=True,
                )
        if active_human_input(self.ops.is_vk_down):
            return GuardOutcome(ok=False, paused=True, reason="Paused · You took control.", code="takeover")
        return GuardOutcome(ok=True, code="allowed")


guard = ControlGuard()
