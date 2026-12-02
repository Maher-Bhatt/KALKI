"""Visual Screen Guide session state & multi-step locator controller.

Captures the target display, asks KALKI vision to return a normalized
[ymin, xmin, ymax, xmax] bounding box for the next UI action, and publishes
real-time `guide` events over `/ws/events` so Electron's transparent pointer
overlay can fly the companion directly to the target control and watch clicks.
"""

import threading
import time
import uuid
from typing import Any, Callable, Dict, List, Optional

import events
import vision


class ScreenGuideManager:
    """Thread-safe controller for interactive visual screen guidance."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._active = False
        self._session_id = ""
        self._goal = ""
        self._step_index = 0
        self._status = "idle"
        self._instruction = ""
        self._target_label = ""
        self._box: Optional[List[int]] = None
        self._display_bounds: Optional[Dict[str, Any]] = None
        self._history: List[Dict[str, Any]] = []
        self._locate_fn: Optional[Callable[..., Dict[str, Any]]] = None
        self._auto_run = False
        self._max_auto_steps = 8

    def state(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "active": self._active,
                "sessionId": self._session_id,
                "goal": self._goal,
                "stepIndex": self._step_index,
                "status": self._status,
                "instruction": self._instruction,
                "targetLabel": self._target_label,
                "autoRun": self._auto_run,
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

        with self._lock:
            if not self._active or self._session_id != expected_sid:
                return
            status = str(res.get("status") or "uncertain")
            instruction = str(res.get("instruction") or "").strip()
            target_label = str(res.get("target_label") or "").strip()
            box = res.get("box")
            if status == "found" and box:
                self._status = "pointing"
                self._instruction = instruction or f"Click {target_label or 'the highlighted item'}."
                self._target_label = target_label
                self._box = list(box)
                self._step_index = step_num
                self._history.append({"target_label": target_label, "instruction": self._instruction, "box": list(box)})
            elif status == "done":
                self._active = False
                self._status = "completed"
                self._instruction = instruction or "You're all set!"
                self._target_label = target_label
                self._box = None
            elif status == "error":
                self._active = False
                self._status = "error"
                self._instruction = instruction or "Screen guide couldn't read the screen."
                self._box = None
            else:
                self._status = "uncertain"
                self._instruction = instruction or "I didn't spot that button clearly yet. Navigate closer and click Next."
                self._target_label = target_label
                self._box = None
        self._publish()
        if status == "found" and box:
            with self._lock:
                should_auto = self._active and self._session_id == expected_sid and self._auto_run and step_num < self._max_auto_steps
            if should_auto:
                threading.Thread(
                    target=self._auto_click_after_delay,
                    args=(expected_sid, step_num),
                    daemon=True,
                    name=f"guide-auto-{expected_sid}-{step_num}",
                ).start()

    def _auto_click_after_delay(self, expected_sid: str, expected_step: int) -> None:
        time.sleep(0.75)
        with self._lock:
            if not self._active or self._session_id != expected_sid or self._step_index != expected_step or not self._auto_run:
                return
            if self._status != "pointing" or not self._box:
                return
        self.click_current_step()

    def set_auto_run(self, enabled: bool) -> Dict[str, Any]:
        with self._lock:
            self._auto_run = bool(enabled)
            should_trigger = (
                self._auto_run
                and self._active
                and self._status == "pointing"
                and bool(self._box)
                and self._step_index < self._max_auto_steps
            )
            sid = self._session_id
            step_num = self._step_index
        snap = self._publish()
        if should_trigger:
            threading.Thread(
                target=self._auto_click_after_delay,
                args=(sid, step_num),
                daemon=True,
                name=f"guide-auto-{sid}-{step_num}",
            ).start()
        return snap

    def _focus_target_app_for_goal(self, clean_goal: str) -> None:
        """If the user's goal mentions a desktop app (e.g. Discord), open/focus it and dash the companion there."""
        low = clean_goal.lower()
        import re as _re
        known_apps = ("discord", "spotify", "chrome", "vscode", "code", "obs", "steam", "terminal", "notion", "slack", "figma")
        mentioned = next((app_name for app_name in known_apps if _re.search(rf"\b{_re.escape(app_name)}\b", low)), None)
        if not mentioned:
            return
        try:
            import media_mod
            import app_launcher
            win = media_mod.find_app_window(mentioned)
            if not win:
                app_launcher.launch(mentioned)
                for _ in range(16):
                    time.sleep(0.4)
                    win = media_mod.find_app_window(mentioned)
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
    ) -> Dict[str, Any]:
        clean_goal = str(goal or "").strip()
        if not clean_goal:
            return {"ok": False, "error": "goal required"}

        self._focus_target_app_for_goal(clean_goal)
        sid = uuid.uuid4().hex[:12]
        with self._lock:
            self._active = True
            self._session_id = sid
            self._goal = clean_goal
            self._step_index = 1
            self._status = "locating"
            self._instruction = "Scanning your screen…"
            self._target_label = ""
            self._box = None
            self._display_bounds = dict(display_bounds) if isinstance(display_bounds, dict) else None
            self._history = []
            self._locate_fn = locate_fn
            self._auto_run = bool(auto_run)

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
    ) -> Dict[str, Any]:
        with self._lock:
            if not self._active:
                return {"ok": False, "active": False, "status": "idle"}
            sid = self._session_id
            next_step = self._step_index + 1
            if isinstance(display_bounds, dict):
                self._display_bounds = dict(display_bounds)
            self._step_index = next_step
            self._status = "locating"
            self._instruction = "Checking the next step…"
            self._box = None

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

    def click_current_step(self, display_bounds: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Click the center of the currently highlighted UI box on Windows and advance."""
        import os
        with self._lock:
            if not self._active or not self._box or len(self._box) != 4:
                return {"ok": False, "error": "No highlighted control to click."}
            box = list(self._box)
            bounds = dict(display_bounds) if isinstance(display_bounds, dict) else dict(self._display_bounds or {})
            label = self._target_label or "control"
        if os.name != "nt":
            return {"ok": False, "error": "Auto-click is only available on Windows desktop."}
        try:
            import ctypes
            u32 = ctypes.windll.user32
            bx = int(bounds.get("x") or 0)
            by = int(bounds.get("y") or 0)
            bw = int(bounds.get("width") or u32.GetSystemMetrics(0))
            bh = int(bounds.get("height") or u32.GetSystemMetrics(1))
            ymin, xmin, ymax, xmax = box
            cx = bx + int(((xmin + xmax) / 2000.0) * bw)
            cy = by + int(((ymin + ymax) / 2000.0) * bh)
            u32.SetCursorPos(cx, cy)
            time.sleep(0.06)
            u32.mouse_event(0x0002, 0, 0, 0, 0)
            u32.mouse_event(0x0004, 0, 0, 0, 0)
            snap = self.advance(reason="click", display_bounds=bounds, blocking=False)
            return {"ok": True, "clicked": label, **snap}
        except Exception as exc:
            return {"ok": False, "error": f"Auto-click failed: {exc}"}

    def stop(self, reason: str = "user") -> Dict[str, Any]:
        with self._lock:
            self._active = False
            self._auto_run = False
            self._status = "completed" if reason == "done" else "stopped"
            self._box = None
            self._instruction = ""
        return self._publish()


guide = ScreenGuideManager()
