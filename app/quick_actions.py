"""Local zero-LLM screen interaction commands & 15-second contextual follow-ups.

Handles:
- "show numbers" / "hide numbers" / "click <1..48 | word>" via uia_map.numbers_mgr
- "scroll up/down [a little | more | N]" with 15-second follow-up memory ("more", "again", "a little more")
- "volume/brightness" 15-second follow-up stepping ("more", "a little more", "less")
- Everyday desktop shortcuts ("close tab", "reopen tab", "refresh page", "redo", "save file")
"""

from __future__ import annotations

import ctypes
import os
import re
import threading
import time
from typing import Callable, Optional, Tuple

import control_guard
import uia_map

FOLLOWUP_TTL_SEC = 15.0

_WORD_NUMBERS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17,
    "eighteen": 18, "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40,
}

_SCROLL_RE = re.compile(
    r"^scroll\s+(up|down)(?:\s+(a\s+little(?:\s+bit)?(?:\s+more)?|a\s+bit(?:\s+more)?|more|again|\d{1,4}))?$",
    re.I,
)
_FOLLOWUP_RE = re.compile(
    r"^(?:scroll\s+)?(?:(a\s+little(?:\s+bit)?(?:\s+more)?|a\s+bit(?:\s+more)?|little\s+more)|(more|again|thoda\s+aur|aur\s+karo|ek\s+baar\s+aur))$",
    re.I,
)
_CLICK_NUM_RE = re.compile(r"^(?:click|tap|select|press)\s+(?:number\s+|tag\s+|item\s+)?(.+?)$", re.I)


def parse_spoken_number(raw: str, max_n: int = uia_map.MAX_SHOW_NUMBERS) -> Optional[int]:
    """Parse digits or English number words ('seven', 'twenty four') in [1..max_n]."""
    clean = re.sub(r"[^a-z0-9\s-]", " ", str(raw or "").lower()).strip()
    if not clean:
        return None
    if re.fullmatch(r"\d{1,3}", clean):
        val = int(clean)
        return val if 1 <= val <= max_n else None
    parts = [p for p in re.split(r"[\s-]+", clean) if p and p != "number"]
    if len(parts) == 1 and parts[0] in _WORD_NUMBERS:
        val = _WORD_NUMBERS[parts[0]]
        return val if 1 <= val <= max_n else None
    if len(parts) == 2 and parts[0] in ("twenty", "thirty", "forty") and parts[1] in _WORD_NUMBERS:
        val = _WORD_NUMBERS[parts[0]] + _WORD_NUMBERS[parts[1]]
        return val if 1 <= val <= max_n else None
    return None


def _win32_scroll(direction: str, amount: int) -> bool:
    if os.name != "nt":
        return False
    try:
        sign = 1 if direction == "up" else -1
        # Win32 WHEEL_DELTA is 120 per detent; 600 px ~ 5 detents, 200 px ~ 2 detents.
        detents = max(1, min(20, round(amount / 120)))
        delta = sign * 120 * detents
        ctypes.windll.user32.mouse_event(0x0800, 0, 0, delta, 0)
        return True
    except Exception:
        return False


def _win32_chord(vks: Tuple[int, ...]) -> bool:
    if os.name != "nt" or not vks:
        return False
    try:
        u32 = ctypes.windll.user32
        keyeventf_keyup = 0x0002
        for vk in vks:
            u32.keybd_event(vk, 0, 0, 0)
        time.sleep(0.025)
        for vk in reversed(vks):
            u32.keybd_event(vk, 0, keyeventf_keyup, 0)
        return True
    except Exception:
        return False


class FollowUpTracker:
    """Remembers the last continuous local command (scroll, volume, brightness) for 15 seconds."""

    def __init__(self, ttl_sec: float = FOLLOWUP_TTL_SEC) -> None:
        self._lock = threading.Lock()
        self._ttl = ttl_sec
        self._kind: str = ""
        self._direction: str = ""
        self._at: float = 0.0

    def record(self, kind: str, direction: str, now: Optional[float] = None) -> None:
        with self._lock:
            self._kind = kind
            self._direction = direction
            self._at = time.monotonic() if now is None else now

    def clear(self) -> None:
        with self._lock:
            self._kind = ""
            self._direction = ""
            self._at = 0.0

    def active(self, now: Optional[float] = None) -> Optional[Tuple[str, str]]:
        t = time.monotonic() if now is None else now
        with self._lock:
            if not self._kind or (t - self._at) > self._ttl:
                self._kind = ""
                return None
            return self._kind, self._direction


followups = FollowUpTracker()

_VK_MAP = {
    "ctrl": 0x11,
    "control": 0x11,
    "shift": 0x10,
    "alt": 0x12,
    "win": 0x5B,
    "meta": 0x5B,
    "enter": 0x0D,
    "return": 0x0D,
    "esc": 0x1B,
    "escape": 0x1B,
    "tab": 0x09,
    "space": 0x20,
    "backspace": 0x08,
    "delete": 0x2E,
    "del": 0x2E,
    "insert": 0x2D,
    "home": 0x24,
    "end": 0x23,
    "pageup": 0x21,
    "pagedown": 0x22,
    "left": 0x25,
    "up": 0x26,
    "right": 0x27,
    "down": 0x28,
    "volumeup": 0xAF,
    "volumedown": 0xAE,
    "mute": 0xAD,
    "playpause": 0xB3,
    "nexttrack": 0xB0,
    "prevtrack": 0xB1,
    **{chr(c): c - 32 for c in range(ord("a"), ord("z") + 1)},
    **{str(d): 0x30 + d for d in range(10)},
    **{f"f{n}": 0x6F + n for n in range(1, 25)},
}

_SHORTCUT_COMMANDS = {
    "close tab": (("ctrl", "w"), "Closed current tab."),
    "close this tab": (("ctrl", "w"), "Closed current tab."),
    "reopen tab": (("ctrl", "shift", "t"), "Reopened last closed tab."),
    "reopen closed tab": (("ctrl", "shift", "t"), "Reopened last closed tab."),
    "refresh page": (("f5",), "Refreshed current page."),
    "reload page": (("f5",), "Refreshed current page."),
    "reload tab": (("f5",), "Refreshed current page."),
    "save file": (("ctrl", "s"), "Sent Save."),
    "redo": (("ctrl", "y"), "Sent Redo."),
    "redo that": (("ctrl", "y"), "Sent Redo."),
}


def handle_screen_and_followup_command(
    t: str,
    raw: str,
    *,
    scroll_fn: Optional[Callable[[str, int], bool]] = None,
    chord_fn: Optional[Callable[[Tuple[int, ...]], bool]] = None,
    volume_step_fn: Optional[Callable[[int], Tuple[bool, str]]] = None,
    brightness_step_fn: Optional[Callable[[int], Tuple[bool, str]]] = None,
    numbers_mgr_override: Optional[uia_map.ShowNumbersManager] = None,
) -> Optional[Tuple[bool, str]]:
    """Evaluate local Show Numbers, Click N, Scroll + 15s follow-ups, and everyday shortcuts."""
    _ = raw
    mgr = numbers_mgr_override or uia_map.numbers_mgr
    clean = str(t or "").strip().rstrip(".!?")

    # 1. Show / Hide / Click numbered badges
    if clean in ("show numbers", "show the numbers", "number the buttons", "number screen"):
        snap = mgr.show()
        count = len(snap.get("badges") or [])
        followups.clear()
        if count == 0:
            return True, "I didn't spot interactive controls in this window to number right now."
        return True, f"Showing {count} numbered controls on your screen. Say 'click' and a number, or 'hide numbers'."

    if clean in ("hide numbers", "hide the numbers", "clear numbers"):
        mgr.hide()
        followups.clear()
        return True, "Hid screen numbers."

    m_num = _CLICK_NUM_RE.match(clean)
    if m_num:
        parsed_n = parse_spoken_number(m_num.group(1))
        if parsed_n is not None:
            followups.clear()
            res = mgr.click_number(parsed_n)
            if res.get("ok"):
                return True, f"Clicked {res.get('clicked') or parsed_n}."
            return True, str(res.get("error") or f"Could not click number {parsed_n}.")
        # Handle malformed number commands when numbers overlay is active locally without waking AI.
        if mgr.state().get("active") and re.search(r"\b\d+|zero|fifty|hundred\b", m_num.group(1)):
            return True, f"Pick a number between 1 and {uia_map.MAX_SHOW_NUMBERS} shown on screen."

    # 2. Scroll + 15s Follow-ups
    m_scroll = _SCROLL_RE.match(clean)
    if m_scroll:
        direction = m_scroll.group(1).lower()
        mod = (m_scroll.group(2) or "").lower()
        if mod.isdigit():
            px = max(80, min(3000, int(mod)))
        elif "little" in mod or "bit" in mod:
            px = 200
        else:
            px = 600
        fn = scroll_fn or _win32_scroll
        fn(direction, px)
        followups.record("scroll", direction)
        return True, f"Scrolled {direction}."

    m_fup = _FOLLOWUP_RE.match(clean)
    if m_fup:
        prev = followups.active()
        if prev:
            kind, direction = prev
            small = bool(m_fup.group(1))
            if kind == "scroll":
                px = 200 if small else 600
                (scroll_fn or _win32_scroll)(direction, px)
                followups.record("scroll", direction)
                return True, f"Scrolled {direction} a bit more."
            if kind == "volume" and volume_step_fn:
                delta = (5 if small else 10) * (1 if direction == "up" else -1)
                ok, msg = volume_step_fn(delta)
                followups.record("volume", direction)
                return True, msg if ok else "Couldn't adjust volume."
            if kind == "brightness" and brightness_step_fn:
                delta = (8 if small else 15) * (1 if direction == "up" else -1)
                ok, msg = brightness_step_fn(delta)
                followups.record("brightness", direction)
                return True, msg if ok else "Couldn't adjust brightness."

    # 3. Everyday foreground shortcuts (verified via ControlGuard takeover check)
    if clean in _SHORTCUT_COMMANDS:
        keys, reply = _SHORTCUT_COMMANDS[clean]
        if control_guard.active_human_input(control_guard.guard.ops.is_vk_down):
            return True, "Paused · You took control."
        vks = tuple(_VK_MAP[k] for k in keys)
        ok = (chord_fn or _win32_chord)(vks)
        followups.clear()
        return True, reply if ok else "That shortcut is only available on Windows desktop."

    return None
