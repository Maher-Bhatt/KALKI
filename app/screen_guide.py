"""Visual Screen Guide session state & multi-step locator controller.

Captures the target display, asks KALKI vision to return a normalized
[ymin, xmin, ymax, xmax] bounding box for the next UI action, and publishes
real-time `guide` events over `/ws/events` so Electron's transparent pointer
overlay can fly the companion directly to the target control while
ControlGuard enforces safety checks, risky-action pauses, overlap hiding,
and human-takeover yielding.
"""

import threading
import time
from typing import Any, Callable, Dict, List, Optional, Tuple
import uuid

import approvals
import control_guard
import events
import uia_map
import vision

AUTO_CLICK_DEDUPE_WINDOW_SEC = 1.25


def _win32_type_unicode(text: str, press_enter: bool = False) -> bool:
    """Type arbitrary UTF-16 text into the foreground Win32 window without touching the clipboard."""
    import os
    if os.name != "nt" or not text:
        return os.name != "nt" and False
    try:
        import ctypes
        from ctypes import wintypes

        class _KEYBDINPUT(ctypes.Structure):
            _fields_ = [
                ("wVk", wintypes.WORD),
                ("wScan", wintypes.WORD),
                ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD),
                ("dwExtraInfo", ctypes.c_size_t),
            ]

        class _INPUT_UNION(ctypes.Union):
            _fields_ = [("ki", _KEYBDINPUT), ("padding", ctypes.c_ubyte * 32)]

        class _INPUT(ctypes.Structure):
            _fields_ = [("type", wintypes.DWORD), ("union", _INPUT_UNION)]

        u32 = ctypes.windll.user32
        input_keyboard = 1
        keyeventf_keyup = 0x0002
        keyeventf_unicode = 0x0004
        vk_return = 0x0D

        # Expressive/Unicode chars via UTF-16 code units
        raw = text.encode("utf-16-le")
        units = [int.from_bytes(raw[i : i + 2], "little") for i in range(0, len(raw), 2)]
        events_arr = []
        for u in units:
            ev_d = _INPUT(type=input_keyboard)
            ev_d.union.ki = _KEYBDINPUT(wVk=0, wScan=u, dwFlags=keyeventf_unicode, time=0, dwExtraInfo=0)
            ev_u = _INPUT(type=input_keyboard)
            ev_u.union.ki = _KEYBDINPUT(wVk=0, wScan=u, dwFlags=keyeventf_unicode | keyeventf_keyup, time=0, dwExtraInfo=0)
            events_arr.extend((ev_d, ev_u))
        if press_enter:
            ev_d = _INPUT(type=input_keyboard)
            ev_d.union.ki = _KEYBDINPUT(wVk=vk_return, wScan=0, dwFlags=0, time=0, dwExtraInfo=0)
            ev_u = _INPUT(type=input_keyboard)
            ev_u.union.ki = _KEYBDINPUT(wVk=vk_return, wScan=0, dwFlags=keyeventf_keyup, time=0, dwExtraInfo=0)
            events_arr.extend((ev_d, ev_u))
        if not events_arr:
            return True
        arr = (_INPUT * len(events_arr))(*events_arr)
        sent = int(u32.SendInput(len(events_arr), arr, ctypes.sizeof(_INPUT)))
        return sent == len(events_arr)
    except Exception:
        return False


class ScreenGuideManager:
    """Thread-safe controller for interactive visual screen guidance."""

    def __init__(self, guard: Optional[control_guard.ControlGuard] = None) -> None:
        self._lock = threading.RLock()
        self._guard: control_guard.ControlGuard = guard or control_guard.guard
        self._active = False
        self._session_id = ""
        self._goal = ""
        self._step_index = 0
        self._status = "idle"
        self._instruction = ""
        self._target_label = ""
        self._pause_reason = ""
        self._approval_id: Optional[str] = None
        self._box: Optional[List[int]] = None
        self._display_bounds: Optional[Dict[str, Any]] = None
        self._history: List[Dict[str, Any]] = []
        self._locate_fn: Optional[Callable[..., Dict[str, Any]]] = None
        self._auto_run = False
        self._draft_mode = False
        self._live_cancel: Optional[threading.Event] = None
        self._live_send = False
        self._draft_window = None
        self._max_auto_steps = 12
        self._action_kind = "click"
        self._action_text = ""
        self._press_enter = False
        self._action_keys: List[str] = []
        self._action_direction = "down"
        self._located_hwnd: Optional[int] = None
        self._located_patch: Optional[bytes] = None
        self._uia_target: Optional[Dict[str, Any]] = None
        self._cancel_event = threading.Event()
        self._auto_click_tls = threading.local()
        self._last_programmatic_click: Tuple[str, int, float] = ("", 0, 0.0)
        self._auto_delay_sec = 0.45

    def state(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "active": self._active,
                "sessionId": self._session_id,
                "goal": self._goal,
                "stepIndex": self._step_index,
                "maxAutoSteps": self._max_auto_steps,
                "status": self._status,
                "instruction": self._instruction,
                "targetLabel": self._target_label,
                "pauseReason": self._pause_reason,
                "approvalId": self._approval_id,
                "autoRun": self._auto_run,
                "action": self._action_kind,
                "box": list(self._box) if self._box else None,
                "displayBounds": dict(self._display_bounds) if self._display_bounds else None,
            }

    def _publish(self) -> Dict[str, Any]:
        snap = self.state()
        events.publish("guide", snap)
        return snap

    def _run_step(self, expected_sid: str, step_num: int, settle_sec: float = 0.0) -> None:
        if settle_sec > 0:
            time.sleep(settle_sec)
        with self._lock:
            if not self._active or self._session_id != expected_sid:
                return
            goal = self._goal
            history = list(self._history)
            bounds = dict(self._display_bounds) if self._display_bounds else None
            locate = self._locate_fn or vision.find_ui_element_on_screen

        try:
            res = locate(goal, step_history=history, display_bounds=bounds)
        except Exception as exc:
            res = {
                "ok": False,
                "status": "error",
                "instruction": f"Screen lookup failed: {exc}",
                "target_label": "",
                "box": None,
            }

        status = str(res.get("status") or "uncertain")
        box = res.get("box")
        snap_ctx = (
            self._guard.snapshot_context(box, bounds)
            if status == "found" and box
            else {"hwnd": None, "patch": None}
        )

        with self._lock:
            if not self._active or self._session_id != expected_sid:
                return
            instruction = str(res.get("instruction") or "").strip()
            target_label = str(res.get("target_label") or "").strip()
            action_kind = str(res.get("action") or "click").lower().strip()
            if action_kind not in ("click", "type", "key", "scroll"):
                action_kind = "click"
            action_text = str(res.get("text") or "")[:300]
            press_enter = bool(res.get("press_enter", False))
            raw_keys = res.get("keys")
            action_keys = [str(k).strip().lower() for k in raw_keys[:4] if str(k).strip()] if isinstance(raw_keys, list) else []
            action_dir = "up" if str(res.get("direction") or "").lower().strip() == "up" else "down"
            has_executable = bool(box) or (action_kind in ("type", "key", "scroll"))
            self._pause_reason = ""
            self._approval_id = None
            if status == "found" and has_executable:
                # Layout inference can guide the user, but must never trigger an automatic press.
                if res.get("source") == "calculator":
                    self._auto_run = False
                self._status = "pointing"
                self._instruction = instruction or f"Click {target_label or 'the highlighted item'}."
                self._target_label = target_label
                self._box = list(box) if isinstance(box, (list, tuple)) and len(box) == 4 else None
                self._action_kind = action_kind
                self._action_text = action_text
                self._press_enter = press_enter
                self._action_keys = action_keys
                self._action_direction = action_dir
                self._step_index = step_num
                self._located_hwnd = snap_ctx.get("hwnd")
                self._located_patch = snap_ctx.get("patch")
                self._uia_target = dict(res["uia_target"]) if isinstance(res.get("uia_target"), dict) else None
                self._history.append({"target_label": target_label, "instruction": self._instruction, "box": list(box) if box else None})
            elif status == "done":
                self._active = False
                self._auto_run = False
                self._status = "completed"
                self._instruction = instruction or "You're all set!"
                self._target_label = target_label
                self._box = None
                self._located_hwnd = None
                self._located_patch = None
            elif status == "error":
                self._active = False
                self._auto_run = False
                self._status = "error"
                self._instruction = instruction or "Screen guide couldn't read the screen."
                self._box = None
                self._located_hwnd = None
                self._located_patch = None
            else:
                self._status = "uncertain"
                self._instruction = instruction or "I didn't spot that button clearly yet. Navigate closer and click Next."
                self._target_label = target_label
                self._box = None
                self._located_hwnd = None
                self._located_patch = None
                self._auto_run = False
        self._publish()

        if status == "found" and (box or action_kind in ("type", "key", "scroll")):
            with self._lock:
                should_auto = (
                    self._active
                    and self._session_id == expected_sid
                    and self._auto_run
                    and step_num <= self._max_auto_steps
                )
                cancel_ev = self._cancel_event
            if should_auto:
                threading.Thread(
                    target=self._auto_click_after_delay,
                    args=(expected_sid, step_num, cancel_ev),
                    daemon=True,
                    name=f"guide-auto-{expected_sid}-{step_num}",
                ).start()

    def _auto_click_after_delay(
        self,
        expected_sid: str,
        expected_step: int,
        cancel_ev: threading.Event,
    ) -> None:
        # Wait with early wake-up if Stop, Auto OFF, or a new goal cancels this run.
        if cancel_ev.wait(timeout=max(0.0, self._auto_delay_sec)):
            return
        with self._lock:
            if (
                not self._active
                or self._session_id != expected_sid
                or self._step_index != expected_step
                or not self._auto_run
                or self._status != "pointing"
                or (not self._box and self._action_kind not in ("type", "key", "scroll"))
            ):
                return
        self._auto_click_tls.from_auto = True
        try:
            self.click_current_step()
        finally:
            self._auto_click_tls.from_auto = False

    def set_auto_run(self, enabled: bool) -> Dict[str, Any]:
        with self._lock:
            next_enabled = bool(enabled)
            if not next_enabled:
                self._cancel_event.set()
                self._cancel_event = threading.Event()
            elif self._status == "paused":
                # Resuming from pause requires explicit Resume / approval, not toggling Auto.
                next_enabled = False
            self._auto_run = next_enabled
            should_trigger = (
                self._auto_run
                and self._active
                and self._status == "pointing"
                and (bool(self._box) or self._action_kind in ("type", "key", "scroll"))
                and self._step_index <= self._max_auto_steps
            )
            sid = self._session_id
            step_num = self._step_index
            cancel_ev = self._cancel_event
        snap = self._publish()
        if should_trigger:
            threading.Thread(
                target=self._auto_click_after_delay,
                args=(sid, step_num, cancel_ev),
                daemon=True,
                name=f"guide-auto-{sid}-{step_num}",
            ).start()
        return snap

    def _focus_target_app_for_goal(self, clean_goal: str) -> None:
        """If the user's goal mentions a desktop app (e.g. Discord, WhatsApp), open/focus it and dash the companion there."""
        low = clean_goal.lower()
        import re as _re
        known_apps = (
            "apple music", "whatsapp", "discord", "telegram", "instagram", "spotify",
            "chrome", "edge", "brave", "vscode", "code", "obs", "steam",
            "terminal", "notion", "slack", "figma", "teams", "outlook", "gmail", "calculator",
        )
        mentioned = next((app_name for app_name in known_apps if _re.search(rf"\b{_re.escape(app_name)}\b", low)), None)
        if not mentioned:
            return
        try:
            import app_launcher
            import media_mod
            import sys
            import webbrowser
            search_title = "Apple Music" if mentioned == "apple music" else mentioned
            win = media_mod.find_app_window(search_title)
            if not win:
                if mentioned == "apple music":
                    import media_apple
                    media_apple._open_apple_music()
                else:
                    launched = app_launcher.launch(mentioned)
                    if not launched:
                        srv = sys.modules.get("server")
                        web_apps = getattr(srv, "WEB_APPS", {}) if srv else {}
                        if mentioned in web_apps:
                            webbrowser.open(web_apps[mentioned])
                        elif mentioned == "telegram" and "telegram web" in web_apps:
                            webbrowser.open(web_apps["telegram web"])
                for _ in range(18):
                    time.sleep(0.45)
                    win = media_mod.find_app_window(search_title)
                    if win:
                        break
            if win:
                hwnd, (left, top, right, bottom), title = win
                try:
                    import ctypes
                    u32 = ctypes.windll.user32
                    u32.ShowWindow(hwnd, 9)
                    u32.BringWindowToTop(hwnd)
                    u32.SetForegroundWindow(hwnd)
                except Exception as fg_exc:
                    _ = fg_exc
                events.publish("pet", {
                    "pose": "dash",
                    "targetRect": {
                        "x": int(left),
                        "y": int(top),
                        "width": int(right - left),
                        "height": int(bottom - top),
                        "title": title,
                    },
                })
                time.sleep(0.35)
        except Exception as exc:
            _ = exc

    def start(
        self,
        goal: str,
        *,
        display_bounds: Optional[Dict[str, Any]] = None,
        locate_fn: Optional[Callable[..., Dict[str, Any]]] = None,
        blocking: bool = False,
        auto_run: bool = False,
        draft_mode: bool = False,
        live_cancel: Optional[threading.Event] = None,
        live_send: bool = False,
    ) -> Dict[str, Any]:
        clean_goal = str(goal or "").strip()
        if not clean_goal:
            return {"ok": False, "error": "goal required"}

        if live_cancel is not None and live_cancel.is_set():
            return {"ok": False, "status": "stopped", "error": "Live session stopped."}
        self._focus_target_app_for_goal(clean_goal)
        if isinstance(display_bounds, dict):
            resolved_bounds: Optional[Dict[str, Any]] = dict(display_bounds)
        else:
            pw, ph = self._guard.ops.primary_screen_size()
            resolved_bounds = {"x": 0, "y": 0, "width": pw, "height": ph} if (pw > 0 and ph > 0) else None
        sid = uuid.uuid4().hex[:12]
        with self._lock:
            # Cancel any pending click from a prior goal before starting the new session.
            if live_cancel is not None and live_cancel.is_set():
                return {"ok": False, "status": "stopped", "error": "Live session stopped."}
            self._cancel_event.set()
            self._cancel_event = threading.Event()
            self._last_programmatic_click = ("", 0, 0.0)
            self._active = True
            self._session_id = sid
            self._goal = clean_goal
            self._step_index = 1
            self._status = "locating"
            self._instruction = "Scanning your screen…"
            self._target_label = ""
            self._pause_reason = ""
            self._approval_id = None
            self._box = None
            self._located_hwnd = None
            self._located_patch = None
            self._uia_target = None
            self._display_bounds = resolved_bounds
            self._history = []
            self._locate_fn = locate_fn
            self._auto_run = bool(auto_run)
            self._draft_mode = bool(draft_mode)
            self._live_cancel = live_cancel
            self._live_send = live_cancel is not None and live_send
            self._draft_window = None

        snap = self._publish()
        if blocking:
            self._run_step(sid, 1, 0.0)
            return self.state()

        threading.Thread(
            target=self._run_step,
            args=(sid, 1, 0.0),
            daemon=True,
            name=f"guide-step-{sid}",
        ).start()
        return snap

    def advance(
        self,
        *,
        reason: str = "click",
        display_bounds: Optional[Dict[str, Any]] = None,
        blocking: bool = False,
        _from_guard: bool = False,
    ) -> Dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            if not self._active:
                return {"ok": False, "active": False, "status": "idle"}
            if reason == "click" and not _from_guard:
                last_sid, last_step, last_at = self._last_programmatic_click
                if (
                    last_sid == self._session_id
                    and self._step_index <= last_step + 1
                    and (now - last_at) <= AUTO_CLICK_DEDUPE_WINDOW_SEC
                ):
                    return {
                        "ok": True,
                        "deduped": True,
                        "active": self._active,
                        "sessionId": self._session_id,
                        "goal": self._goal,
                        "stepIndex": self._step_index,
                        "maxAutoSteps": self._max_auto_steps,
                        "status": self._status,
                        "instruction": self._instruction,
                        "targetLabel": self._target_label,
                        "pauseReason": self._pause_reason,
                        "approvalId": self._approval_id,
                        "autoRun": self._auto_run,
                        "box": list(self._box) if self._box else None,
                        "displayBounds": dict(self._display_bounds) if self._display_bounds else None,
                    }

            self._cancel_event.set()
            self._cancel_event = threading.Event()
            sid = self._session_id
            next_step = self._step_index + 1
            if isinstance(display_bounds, dict):
                self._display_bounds = dict(display_bounds)
            self._step_index = next_step
            self._status = "locating"
            self._instruction = "Checking the next step…"
            self._pause_reason = ""
            self._approval_id = None
            self._box = None
            self._located_hwnd = None
            self._located_patch = None
            self._uia_target = None

        snap = self._publish()
        settle = 0.28 if reason == "click" else 0.0
        if blocking:
            self._run_step(sid, next_step, settle)
            return self.state()

        threading.Thread(
            target=self._run_step,
            args=(sid, next_step, settle),
            daemon=True,
            name=f"guide-next-{sid}-{next_step}",
        ).start()
        return snap

    def _resume_as_approval(self, expected_sid: str, expected_step: int) -> Tuple[bool, str]:
        res = self.resume_paused(expected_sid=expected_sid, expected_step=expected_step)
        msg = str(res.get("instruction") or res.get("error") or ("Continued." if res.get("ok") else "Paused."))
        return bool(res.get("ok")), msg

    def cancel_pending_approval(self) -> None:
        """Clear any pending Screen Guide approval cleanly (e.g. before revising a typed draft)."""
        with self._lock:
            aid = self._approval_id
            self._approval_id = None
        if aid is not None:
            with approvals.lock:
                had = approvals.pending.pop(str(aid), None)
            if had is not None:
                cnt = approvals.count()
                events.publish("approvals", {"pending": cnt, "count": cnt})
                events.notify_status()

    def wait_until_settled(self, timeout_sec: float = 8.0, *, session_id: Optional[str] = None) -> Dict[str, Any]:
        """Follow the guide across per-step cancellation events, never into the next task."""
        deadline = time.monotonic() + max(0.2, min(20.0, float(timeout_sec)))
        with self._lock:
            sid = session_id or self._session_id
        while True:
            with self._lock:
                if sid != self._session_id:
                    return {"status": "stopped", "error": "Guide was replaced."}
                if not self._active or not self._auto_run or self._status in ("paused", "completed", "error", "uncertain", "stopped"):
                    return self.state()
                if time.monotonic() >= deadline:
                    if self._live_cancel is not None:
                        self.stop("timeout")
                        return {"status": "stopped", "error": "Guide timed out."}
                    return self.state()
                cancel_ev = self._cancel_event
            # Advancing a step signals its old event as well. Recheck the session.
            cancel_ev.wait(timeout=0.08)

    def _pause_current_step(self, expected_sid: str, expected_step: int, outcome: control_guard.GuardOutcome) -> Dict[str, Any]:
        with self._lock:
            if not self._active or self._session_id != expected_sid or self._step_index != expected_step:
                return self.state()
            self._auto_run = False
            self._status = "paused"
            self._pause_reason = outcome.reason or "Paused · Needs your approval."
            self._last_programmatic_click = ("", 0, 0.0)
            target_desc = self._target_label or "highlighted target"
            goal_desc = self._goal
            aid: Optional[str] = None
            if self._live_cancel is not None:
                self._active = False
                self._status = "stopped"
                self._box = None
                if outcome.needs_approval and outcome.code == "risky_action":
                    self._pause_reason = "Stopped before a protected control."
                self._instruction = self._pause_reason
            elif outcome.needs_approval:
                aid = approvals.queue(
                    f"Screen Guide click '{target_desc}' ({goal_desc})",
                    lambda s=expected_sid, st=expected_step: self._resume_as_approval(s, st),
                    source="guide",
                )
            self._approval_id = aid
        if aid is not None:
            cnt = approvals.count()
            events.publish("approvals", {"pending": cnt, "count": cnt, "description": outcome.reason})
            events.notify_status()
        snap = self._publish()
        return {"ok": False, "paused": True, "error": outcome.reason, "code": outcome.code, **snap}

    def click_current_step(
        self,
        display_bounds: Optional[Dict[str, Any]] = None,
        *,
        from_auto: bool = False,
        approved_by_user: bool = False,
        confirmed: bool = False,
        blocking_advance: bool = False,
    ) -> Dict[str, Any]:
        """Validate and click the highlighted UI control through ControlGuard."""
        is_auto = bool(from_auto or getattr(getattr(self, "_auto_click_tls", None), "from_auto", False))
        with self._lock:
            if not self._active:
                return {"ok": False, "error": "No highlighted control to click."}
            action_kind = self._action_kind
            action_text = self._action_text
            press_enter = self._press_enter
            action_keys = list(self._action_keys)
            action_dir = self._action_direction
            if not self._box and action_kind not in ("type", "key", "scroll"):
                return {"ok": False, "error": "No highlighted control to click."}
            if is_auto and not self._auto_run:
                return {"ok": False, "paused": True, "error": "Auto mode is turned off."}
            sid = self._session_id
            step_num = self._step_index
            box = list(self._box) if self._box else None
            bounds = dict(display_bounds) if isinstance(display_bounds, dict) else dict(self._display_bounds or {})
            goal = self._goal
            label = self._target_label or "control"
            instruction = self._instruction
            located_hwnd = self._located_hwnd
            located_patch = self._located_patch
            uia_target = dict(self._uia_target) if isinstance(self._uia_target, dict) else None
            live_cancel = self._live_cancel
            live = live_cancel is not None
            live_send = self._live_send
            draft_window = self._draft_window
            draft_mode = self._draft_mode or live
            if live:
                # A chat send is a separate, visible step after the text has been entered.
                press_enter = False
            cancel_ev = self._cancel_event
            self._last_programmatic_click = (sid, step_num, time.monotonic())

        events.publish("guide_clicking", {"sessionId": sid, "stepIndex": step_num, "active": True})
        before_fg = self._guard.ops.foreground_window()
        try:
            if cancel_ev.is_set() or (live and live_cancel.is_set()):
                return {"ok": False, "status": "stopped", "error": "Guide stopped."}
            # Only the requested message, in the same window as the draft. Never
            # generalize this permission to other buttons or subsequent steps.
            send_step = bool(live and live_send and draft_window and before_fg == draft_window
                             and action_kind == "click" and label.strip().casefold() in
                             {"send", "send message", "send reply", "भेजें"})
            if live and action_kind == "type" and control_guard.is_sensitive_type_target(
                before_fg[1] if before_fg else "", label, bool(uia_target and uia_target.get("isPassword"))
            ):
                return self._pause_current_step(sid, step_num, control_guard.GuardOutcome(
                    ok=False, paused=True, reason="Stopped at a sensitive field.", code="sensitive"))

            if box and len(box) == 4:
                outcome = self._guard.execute_click(
                    box=box,
                    display_bounds=bounds,
                    goal=goal,
                    target_label=label,
                    instruction=instruction,
                    auto_run=is_auto,
                    approved_by_user=bool(approved_by_user or not is_auto),
                    requested_send=send_step,
                    confirmed=confirmed,
                    located_hwnd=located_hwnd,
                    located_patch=located_patch,
                    uia_verify_fn=(lambda tgt=uia_target: uia_map.numbers_mgr.matches_target(tgt)) if uia_target else None,
                    cancel_event=cancel_ev,
                )
            else:
                outcome = control_guard.GuardOutcome(ok=True, code="allowed")

            if outcome.ok and action_kind == "type":
                # Only allow automatic typing when the user explicitly supplied this string in their goal
                # OR trusted draft_mode is typing non-submitting draft text into a non-sensitive composer.
                fg = self._guard.ops.foreground_window()
                fg_title = fg[1] if fg else ""
                is_pwd = bool(uia_target and uia_target.get("isPassword"))
                sensitive_box = control_guard.is_sensitive_type_target(fg_title, label, is_pwd)
                goal_explicit_text = bool(
                    action_text
                    and action_text.strip().lower() in goal.lower()
                    and not control_guard.detect_risky_intent(action_text, label, instruction)
                )
                draft_safe_text = bool(
                    draft_mode
                    and not press_enter
                    and action_text.strip()
                    and not sensitive_box
                )
                type_outcome = self._guard.check_action(
                    "type",
                    text=action_text,
                    target_label=label,
                    instruction=instruction,
                    goal=goal,
                    auto_run=is_auto,
                    approved_by_user=bool((approved_by_user or not is_auto or goal_explicit_text or draft_safe_text) and not sensitive_box),
                    confirmed=confirmed,
                    located_hwnd=located_hwnd,
                )
                if not type_outcome.ok:
                    outcome = type_outcome
                else:
                    time.sleep(0.14)
                    if cancel_ev.is_set() or (live and (
                        live_cancel.is_set() or not fg or self._guard.ops.foreground_window() != fg
                        or control_guard.active_human_input(self._guard.ops.is_vk_down)
                    )):
                        outcome = control_guard.GuardOutcome(ok=False, paused=True, reason="Typing interrupted.", code="takeover")
                    elif not _win32_type_unicode(action_text, press_enter=press_enter):
                        outcome = control_guard.GuardOutcome(ok=False, paused=True, reason="Paused · Typing failed on desktop.", code="type_failed")
                    elif live:
                        with self._lock:
                            if self._session_id == sid:
                                self._draft_window = fg

            elif outcome.ok and action_kind == "key":
                combo = "+".join(action_keys)
                key_outcome = self._guard.check_action(
                    "press",
                    text=combo,
                    target_label=label,
                    instruction=instruction,
                    goal=goal,
                    auto_run=is_auto,
                    approved_by_user=bool(approved_by_user or not is_auto),
                    confirmed=confirmed,
                    located_hwnd=located_hwnd,
                )
                if not key_outcome.ok:
                    outcome = key_outcome
                else:
                    import quick_actions
                    vks = tuple(quick_actions._VK_MAP.get(k) for k in action_keys)
                    if not vks or None in vks or not quick_actions._win32_chord(vks):
                        outcome = control_guard.GuardOutcome(ok=False, paused=True, reason=f"Paused · Unsupported key combo '{combo}'.", code="key_failed")

            elif outcome.ok and action_kind == "scroll":
                import quick_actions
                quick_actions._win32_scroll(action_dir, 480)
        finally:
            events.publish("guide_clicking", {"sessionId": sid, "stepIndex": step_num, "active": False})

        if not outcome.ok:
            return self._pause_current_step(sid, step_num, outcome)

        if send_step:
            with self._lock:
                if self._session_id == sid:
                    self._live_send = False
                    self._draft_window = None
                    self._active = self._auto_run = False
                    self._status = "completed"
                    self._instruction = "Clicked Send."
                    self._box = None
            return {"ok": True, **self._publish()}

        # Observe post-action transition (window switch or visual change) for self-correcting loops
        after_fg = self._guard.ops.foreground_window()
        obs = "ok"
        if after_fg and before_fg and after_fg[0] != before_fg[0]:
            obs = f"switched window to {after_fg[1][:40]}"
        elif located_patch is not None and box and len(box) == 4:
            pt, _ = control_guard.point_for_box(box, bounds, fallback_size=self._guard.ops.primary_screen_size())
            if pt:
                after_patch = self._guard.ops.capture_patch(pt[0], pt[1])
                if after_patch and control_guard.patches_match(located_patch, after_patch, max_mean_diff=3.0):
                    obs = "clicked but visual target unchanged; try scroll or alternative button"
        try:
            import screen_stream
            screen_stream.screen_streamer.trigger_now()
        except Exception:
            pass
        try:
            with uia_map.uia_worker._cache_lock:
                uia_map.uia_worker._cache_key = None
        except Exception:
            pass

        with self._lock:
            if not self._active or self._session_id != sid or self._step_index != step_num or self._cancel_event.is_set():
                return {"ok": False, "paused": True, "error": "Guide stopped before advancing."}
            if self._history:
                self._history[-1]["outcome"] = obs
            # Keep the monotonic timestamp fresh so late uiohook mouseup still dedupes.
            self._last_programmatic_click = (sid, step_num, time.monotonic())

        snap = self.advance(reason="click", display_bounds=bounds, blocking=blocking_advance, _from_guard=True)
        return {"ok": True, "clicked": label, **snap}

    def resume_paused(
        self,
        *,
        expected_sid: Optional[str] = None,
        expected_step: Optional[int] = None,
        display_bounds: Optional[Dict[str, Any]] = None,
        blocking_advance: bool = False,
    ) -> Dict[str, Any]:
        """Execute a paused step after explicit user confirmation / Resume."""
        with self._lock:
            if not self._active or self._status != "paused" or (not self._box and self._action_kind not in ("type", "key", "scroll")):
                return {"ok": False, "error": "No paused Screen Guide step to resume."}
            if expected_sid and self._session_id != expected_sid:
                return {"ok": False, "error": "Screen Guide session changed."}
            if expected_step is not None and self._step_index != expected_step:
                return {"ok": False, "error": "Screen Guide step already moved on."}
            aid = self._approval_id
            self._status = "pointing"
            self._pause_reason = ""
            self._approval_id = None
        if aid is not None:
            # Remove from approvals queue cleanly if resumed from Notch banner directly.
            with approvals.lock:
                approvals.pending.pop(str(aid), None)
        self._publish()
        return self.click_current_step(
            display_bounds=display_bounds,
            from_auto=False,
            approved_by_user=True,
            blocking_advance=blocking_advance,
        )

    def stop_live(self, owner: threading.Event) -> None:
        """Cancel only the guide started by this Live generation."""
        with self._lock:
            if self._live_cancel is owner and self._active:
                self.stop("live ended")

    def stop(self, reason: str = "user") -> Dict[str, Any]:
        with self._lock:
            self._cancel_event.set()
            self._cancel_event = threading.Event()
            aid = self._approval_id
            self._active = False
            self._auto_run = False
            self._live_cancel = None
            self._live_send = False
            self._draft_window = None
            self._status = "completed" if reason == "done" else "stopped"
            self._pause_reason = ""
            self._approval_id = None
            self._box = None
            self._located_hwnd = None
            self._located_patch = None
            self._instruction = ""
        if aid is not None:
            with approvals.lock:
                approvals.pending.pop(str(aid), None)
        return self._publish()


guide = ScreenGuideManager()
