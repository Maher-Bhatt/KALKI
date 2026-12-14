"""A log of every time KALKI captured the screen, and a signal the notch shows while it happens.

KALKI only looks at the screen when you ask (a question about the screen, the screen tile, the
guide, or the AI's screen tool during your request). Each capture is written to Activity as
kind "screen" with the reason and the window that was in front; the picture itself is never
saved by this log. Rapid captures for the same reason (guide steps) count as one entry.
"""
from __future__ import annotations

import threading
import time
from contextlib import contextmanager
from typing import Any, Callable, Dict, Iterator, Optional

import activity

COALESCE_S = 30.0

publish: Callable[[str, Any], None] = lambda _type, _data: None  # server.py wires this to events
window_title: Callable[[], str] = lambda: ""  # server.py wires this to the foreground window

_local = threading.local()
_lock = threading.Lock()
_last: Dict[str, Any] = {}


@contextmanager
def reason(text: str, source: str = "user") -> Iterator[None]:
    """Say why the screen is about to be captured (used by the log and the notch)."""
    prev = getattr(_local, "why", None)
    _local.why = (text, source)
    try:
        yield
    finally:
        _local.why = prev


def note_capture(kind: str = "screen") -> Optional[str]:
    """Record one capture. Called by vision.take_screenshot after every successful grab."""
    why, source = getattr(_local, "why", None) or ("Looked at your screen", "user")
    try:
        win = str(window_title() or "")[:120]
    except Exception:
        win = ""
    now = time.time()
    try:
        publish("screen_capture", {"reason": why, "window": win, "at": int(now * 1000)})
    except Exception as exc:
        import logging
        logging.getLogger(__name__).debug("publish(screen_capture) skipped: %s", exc)
    with _lock:
        if _last.get("why") == why and now - _last.get("time", 0) < COALESCE_S:
            _last["time"] = now
            _last["count"] = _last.get("count", 1) + 1
            return _last.get("id")
    detail = f"Window in front: {win}" if win else "Window in front: unknown"
    if kind == "file":
        detail += ". Saved to your Desktop because you asked for a screenshot."
    else:
        detail += ". Used for this request only; the picture wasn't saved."
    activity_id = activity.record(f"Captured the screen: {why}", source, kind="screen", detail=detail)
    with _lock:
        _last.update({"why": why, "time": now, "count": 1, "id": activity_id})
    return activity_id
