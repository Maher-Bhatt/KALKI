"""Undo for things KALKI changes on the PC: volume, brightness, Bluetooth, closed apps, settings.

Each change is recorded in Activity with a way to put it back (while this run of KALKI lasts).
Quick repeats of the same kind (dragging a slider, toggling a few settings) count as one step,
so Undo returns to where you started, not to the second-last nudge. Right after a change the
notch shows an Undo chip, and "undo that" by voice undoes the most recent change.
"""
from __future__ import annotations

import re
import subprocess
import threading
import time
from typing import Any, Callable, Dict, List, Optional

import activity

COALESCE_S = 10.0
OFFER_S = 15.0
VOICE_WINDOW_S = 10 * 60

publish: Callable[[str, Any], None] = lambda _type, _data: None  # server.py wires this to events
_lock = threading.Lock()
_recent: Dict[str, Dict[str, Any]] = {}  # kind -> {"id", "time", "prev"}


def offer(kind: str, action: str, restore: Callable[[Dict[str, Any]], Any], prev: Dict[str, Any],
          source: str = "user", detail: str = "") -> Optional[str]:
    """Record a reversible change. ``restore(prev)`` puts things back; it should raise on failure."""
    now = time.time()
    with _lock:
        last = _recent.get(kind)
        if last and now - last["time"] < COALESCE_S and not _is_undone(last["id"]):
            # Same kind again within a few seconds: keep the original "before" values.
            for k, v in prev.items():
                last["prev"].setdefault(k, v)
            last["time"] = now
            return last["id"]
        state: Dict[str, Any] = dict(prev)
        activity_id = activity.record(action, source, reversible=True, undo_fn=lambda: restore(state),
                                      kind="undoable", detail=detail)
        _recent[kind] = {"id": activity_id, "time": now, "prev": state}
    try:
        publish("undo_offer", {"id": activity_id, "action": action, "until": int((now + OFFER_S) * 1000)})
    except Exception as exc:
        import logging
        logging.getLogger(__name__).debug("publish(undo_offer) skipped: %s", exc)
    return activity_id


def _is_undone(activity_id: str) -> bool:
    with activity.lock:
        item = next((a for a in activity.items if a["id"] == activity_id), None)
    return bool(not item or item.get("undone"))


def undo(activity_id: str) -> Dict[str, Any]:
    body, code = activity.undo_route({"id": activity_id})
    if code == 200:
        with _lock:
            for kind, rec in list(_recent.items()):
                if rec["id"] == activity_id:
                    del _recent[kind]
        try:
            publish("undo_done", {"id": activity_id})
        except Exception as exc:
            import logging
            logging.getLogger(__name__).debug("publish(undo_done) skipped: %s", exc)
    return body


def latest_undoable(within_s: float = VOICE_WINDOW_S) -> Optional[Dict[str, Any]]:
    cutoff = time.time() - within_s
    with activity.lock:
        for item in reversed(activity.items):
            if item.get("time", 0) < cutoff:
                break
            if item.get("reversible") and not item.get("undone"):
                return dict(item)
    return None


_UNDO_RE = re.compile(
    r"^(?:(?:kalki|hey kalki)[, ]+)?(?:please\s+)?(?:undo(?:\s+(?:that|it|this|the last (?:thing|change)))?"
    r"|take (?:that|it) back|put it back(?: (?:how|the way) it was)?|change it back"
    r"|(?:undo|wapas|vapas|pehle jaisa)\s+(?:karo|kar do|kardo)"
    r"|पहले जैसा\s*(?:करो|कर दो)|वापस\s*(?:करो|कर दो)|अनडू\s*(?:करो|कर दो)?)"
    r"(?:\s+please)?[\s.!?]*$",
    re.IGNORECASE,
)


def is_undo_command(text: str) -> bool:
    return bool(_UNDO_RE.match((text or "").strip()))


def voice_undo(text: str) -> Optional[str]:
    """Reply for "undo that", or None if the words weren't an undo request."""
    if not is_undo_command(text):
        return None
    item = latest_undoable()
    if not item:
        return "There's nothing recent I can undo."
    result = undo(item["id"])
    if result.get("ok"):
        return f"Undone: {item['action'][0].lower()}{item['action'][1:]}."
    return f"I couldn't undo that: {result.get('error') or 'it failed'}."


# ── Helpers for the common kinds ──────────────────────────────────────────────────────────────

def relaunch(paths: List[str]) -> None:
    """Reopen apps that were closed (one window per app; unsaved work can't come back)."""
    started = 0
    for path in dict.fromkeys(p for p in paths if p):
        subprocess.Popen([path], close_fds=True, creationflags=getattr(subprocess, "DETACHED_PROCESS", 0))
        started += 1
    if not started:
        raise RuntimeError("I don't know where that app lives, so I can't reopen it.")


def _undo_route(body: Dict[str, Any]):
    result = undo(str((body or {}).get("id") or ""))
    return result, 200 if result.get("ok") else 400


# The Activity page's Undo button goes through here too, so the notch chip and history agree.
activity.POST_ROUTES["/api/activity/undo"] = _undo_route
activity.POST_ROUTES["/api/undo"] = _undo_route
