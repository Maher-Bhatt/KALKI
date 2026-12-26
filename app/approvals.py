"""Actions waiting for the user's approval, moved out of server.py.

An action is held here with the exact words the user will see, until they approve or
deny it on screen, say "confirm" or "cancel", or it expires. Nothing here knows about
the web server. Routes take the request body and return (payload, status).
"""

import threading
import time
import unicodedata
from typing import Any, Callable, Dict, List, Optional, Tuple

Result = Tuple[Dict[str, Any], int]

DEFAULT_TTL = 30

lock = threading.Lock()
pending: Dict[str, Dict[str, Any]] = {}
_next_id = 0

_CANCEL_WORDS = ("cancel", "never mind", "nevermind")
_CONFIRM_WORDS = ("confirm", "yes confirm", "confirm it", "do it")

# People answer "Shut down your PC?" with "yes", "okay", "haan kar do"... not only "confirm".
# A short reply made only of these words approves the single waiting action; any
# negative word anywhere means it is never treated as a yes.
_YES_WORDS = {
    "yes", "yeah", "yea", "yep", "yup", "ya", "yah", "sure", "ok", "okay", "okey", "k", "confirm",
    "confirmed", "approve", "approved", "agree", "agreed", "proceed", "go", "ahead", "do", "it", "please", "pls", "now",
    "right", "absolutely", "definitely", "correct", "affirmative", "fine",
    # Hindi / Hinglish
    "haan", "han", "haa", "ha", "haanji", "ji", "jee", "kar", "karo", "kardo", "do", "de", "dedo",
    "theek", "thik", "hai", "bilkul", "chalo", "chal", "hmm", "accha", "acha", "sahi",
    "हाँ", "हां", "जी", "करो", "कर", "दो", "ठीक", "है", "बिल्कुल",
    # Naming the action itself: "yes shut it down", "haan restart karo"
    "shut", "down", "shutdown", "restart", "reboot", "sleep", "lock", "turn", "off", "power", "the", "my",
    "pc", "computer", "laptop", "send", "run", "open", "delete", "that", "this",
}
_NO_WORDS = {
    "no", "nope", "nah", "not", "dont", "don't", "stop", "wait", "cancel", "never", "abort", "hold",
    "nahi", "nahin", "na", "mat", "ruko", "ruk", "रुको", "नहीं", "मत",
}
_MAX_SHORT_REPLY_WORDS = 6


def _words(text: str) -> List[str]:
    # Keep letters, digits, combining marks (Devanagari vowel signs) and apostrophes.
    clean = "".join(
        c if (c.isspace() or c == "'" or unicodedata.category(c)[0] in "LMN") else " "
        for c in (text or "").lower()
    )
    return [w for w in clean.split() if w]


def is_affirmative(text: str) -> bool:
    """A short yes ("yes please", "okay do it", "haan kar do") with no negative word in it."""
    words = _words(text)
    if not words or len(words) > _MAX_SHORT_REPLY_WORDS:
        return False
    if any(w in _NO_WORDS for w in words):
        return False
    if not any(w in {"yes", "yeah", "yea", "yep", "yup", "ya", "yah", "sure", "ok", "okay", "okey", "k",
                     "confirm", "confirmed", "approve", "approved", "agree", "agreed", "proceed", "go", "absolutely",
                     "definitely", "correct", "affirmative", "fine", "haan", "han", "haa", "ha",
                     "haanji", "ji", "theek", "thik", "bilkul", "chalo", "accha", "acha", "sahi",
                     "हाँ", "हां", "जी", "ठीक", "बिल्कुल", "do", "kar", "karo", "kardo", "dedo"} for w in words):
        return False
    return all(w in _YES_WORDS for w in words)


def is_send_affirmative(text: str, pending_description: str = "") -> bool:
    """Allow explicit send phrasing ('send it', 'post it') when a send/guide step is waiting."""
    if is_affirmative(text):
        return True
    desc = str(pending_description or "").lower()
    if not any(k in desc for k in ("send", "post", "reply", "submit", "message", "screen guide", "press")):
        return False
    words = _words(text)
    if not words or len(words) > _MAX_SHORT_REPLY_WORDS or any(w in _NO_WORDS for w in words):
        return False
    if "send" not in words and "post" not in words and "bhejo" not in words and "bhej" not in words:
        return False
    return all(w in _YES_WORDS or w in ("message", "msg", "post", "bhejo", "bhej") for w in words)


# Words that can sit around a "no" without changing what it's about ("no, don't do it").
_NO_FILLERS = {
    "it", "that", "this", "do", "please", "pls", "now", "the", "but", "yes", "ok", "okay", "thanks", "thank", "you", "just", "i", "said",
    "changed", "my", "mind", "not", "yet", "later", "go", "ahead", "with", "a", "sec", "second", "minute",
    "karo", "kar", "na", "ji", "yaar", "abhi", "rehne", "de", "do", "bhai", "isko", "ise", "use",
    "करो", "कर", "अभी", "रहने", "दो",
}


def is_negative(text: str) -> bool:
    """A short no ("no", "nahi", "mat karo", "wait", "no don't do it") said while something is waiting.

    Every word must belong to a "no" reply, so "stop the music" or "don't play this song" stay
    commands of their own instead of cancelling whatever is waiting for approval.
    """
    words = _words(text)
    if not words or len(words) > _MAX_SHORT_REPLY_WORDS:
        return False
    return any(w in _NO_WORDS for w in words) and all(w in _NO_WORDS or w in _NO_FILLERS for w in words)


def queue(description: str, action: Callable[[], Any], source: str = "chat", ttl: Optional[int] = None, *,
          replace_same: bool = False) -> str:
    """Hold `action` until it's approved. Returns its id."""
    global _next_id
    now = time.time()
    with lock:
        if replace_same:
            for key in [k for k, item in pending.items() if item["action"] is action]:
                del pending[key]
        _next_id += 1
        approval_id = str(_next_id)
        pending[approval_id] = {
            "id": approval_id,
            "description": description,
            "source": source,
            "action": action,
            "created": now,
            "expires": now + (ttl or DEFAULT_TTL),
        }
    return approval_id


def _drop_expired(now: float) -> None:
    for approval_id in [a for a, p in pending.items() if p["expires"] < now]:
        del pending[approval_id]


def count() -> int:
    """How many are still waiting. Expired ones don't count."""
    now = time.time()
    with lock:
        return sum(1 for p in pending.values() if p["expires"] >= now)


def waiting() -> List[Dict[str, Any]]:
    """What the screen shows: never the action itself."""
    now = time.time()
    with lock:
        _drop_expired(now)
        return [{"id": p["id"], "description": p["description"], "expires": p["expires"]} for p in pending.values()]


def _publish_count(description: str = "") -> None:
    import events
    cnt = count()
    events.publish("approvals", {"pending": cnt, "count": cnt, "description": description})
    events.notify_status()


def cancel_actions(*actions: Callable[[], Any]) -> int:
    """Withdraw only the selected callbacks. Never use model-generated descriptions to match."""
    with lock:
        _drop_expired(time.time())
        ids = [key for key, item in pending.items() if any(item["action"] is action for action in actions)]
        for key in ids:
            del pending[key]
    if ids:
        _publish_count()
    return len(ids)


def decide(approval_id: Any, decision: Any) -> Result:
    with lock:
        item = pending.pop(str(approval_id), None) if approval_id is not None else None
    _publish_count(str(item.get("description") or "") if item else "")
    if not item or item["expires"] < time.time():
        return {"ok": False, "error": "This approval has expired or was already decided."}, 400
    if decision != "approve":
        return {"ok": True, "result": "Denied"}, 200
    try:
        return {"ok": True, "result": item["action"]()}, 200
    except Exception as exc:
        return {"ok": False, "error": str(exc)}, 500


def answer_spoken(command: str) -> Optional[Tuple[bool, str]]:
    """Handle "confirm" or "cancel" said or typed in chat. None if it's neither."""
    clean = "".join(c for c in (command or "") if c not in ".,!?").strip().lower()
    with lock:
        _drop_expired(time.time())
        waiting_now = len(pending)
        sole_desc = next(iter(pending.values()))["description"] if waiting_now == 1 else ""
    if clean in _CANCEL_WORDS or (waiting_now and is_negative(clean)):
        with lock:
            had_any = bool(pending)
            pending.clear()
        if had_any:
            _publish_count()
        return (True, "Cancelled.") if had_any else None
    affirm = clean in _CONFIRM_WORDS or (waiting_now and (
        is_affirmative(clean) or (waiting_now == 1 and is_send_affirmative(clean, sole_desc))
    ))
    if not affirm:
        return None
    with lock:
        _drop_expired(time.time())
        if not pending:
            return True, "There is no active action to confirm."
        if len(pending) > 1:
            # Saying "confirm" can't show which one it means, so never guess.
            return True, (f"{len(pending)} actions are waiting, so I won't guess which you mean. "
                          "Approve or deny each one on screen.")
        if next(iter(pending.values())).get("source") in ("live", "guide"):
            return True, "Review this action in Approvals and confirm on screen."
        item = pending.pop(next(iter(pending)))
    _publish_count()
    res = item["action"]()
    if isinstance(res, dict):
        return bool(res.get("ok", True)), str(res.get("result") or res.get("instruction") or res.get("error") or "Done.")
    return res


def list_route(body: Dict[str, Any]) -> Result:
    items = waiting()
    return {"ok": True, "approvals": items, "pending": items}, 200


def decide_route(body: Dict[str, Any]) -> Result:
    return decide(body.get("id"), body.get("decision"))


POST_ROUTES = {
    "/api/approvals/list": list_route,
    "/api/approvals/decide": decide_route,
}
