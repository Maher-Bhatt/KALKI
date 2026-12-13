"""Voice timers: "set a timer for 5 minutes", "5 minute ka timer lagao", "5 मिनट का टाइमर लगाओ".

Timers run to the second on their own threads (reminders poll every 30 s, too coarse for a
kitchen timer). They live in memory: a timer is for now, not for after a restart. The notch
shows the nearest one as a countdown; when one finishes, on_done(timer) rings it.
"""
import re
import threading
import time
import uuid
from typing import Any, Callable, Dict, List, Optional, Tuple

MAX_SECONDS = 24 * 3600
MAX_TIMERS = 10

_lock = threading.Lock()
_timers: Dict[str, Dict[str, Any]] = {}
_threads: Dict[str, threading.Timer] = {}
_on_done: Callable[[Dict[str, Any]], None] = lambda _t: None
_on_change: Callable[[], None] = lambda: None


def configure(on_done: Callable[[Dict[str, Any]], None], on_change: Callable[[], None]) -> None:
    global _on_done, _on_change
    _on_done, _on_change = on_done, on_change


# ── Parsing ──────────────────────────────────────────────────────────────────
_HINDI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
_WORD_NUMBERS = {
    "a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
    "nine": 9, "ten": 10, "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40, "forty five": 45, "fifty": 50,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "paanch": 5, "panch": 5, "das": 10, "pandrah": 15, "bees": 20, "tees": 30,
}
_UNITS = (
    (1, r"s|secs?|seconds?|second|sekand|सेकंड|सेकेंड"),
    (60, r"m|mins?|minutes?|minute|minat|मिनट"),
    (3600, r"h|hrs?|hours?|hour|ghanta|ghante|घंटा|घंटे"),
)
_NUM = r"(\d+(?:\.\d+)?|" + "|".join(sorted((re.escape(w) for w in _WORD_NUMBERS), key=len, reverse=True)) + r")"
_PART = re.compile(rf"{_NUM}\s*-?\s*({'|'.join(u for _s, u in _UNITS)})\b")
_HALF_HOUR = re.compile(r"\b(?:half an hour|half hour|aadha ghanta|आधा घंटा)\b")

_TIMER_WORD = r"(?:timer|countdown|टाइमर)"
_CANCEL = re.compile(rf"^(?:cancel|stop|clear|delete|remove|end|turn\s+off|switch\s+off)\s+(?:the\s+|my\s+|all\s+(?:the\s+)?)?{_TIMER_WORD}s?$|"
                     rf"^{_TIMER_WORD}\s+(?:band|cancel|hatao|hata|khatam|off)\s*(?:karo|kar do|kar de|do)?$|"
                     rf"^{_TIMER_WORD}\s+(?:बंद|हटाओ)\s*(?:करो|कर दो)?$")
_LEFT = re.compile(rf"^(?:how (?:much time|long) (?:is )?(?:left|remaining)(?: on (?:the |my )?{_TIMER_WORD})?|"
                   rf"(?:time )?left on (?:the |my )?{_TIMER_WORD}|{_TIMER_WORD} status|"
                   rf"{_TIMER_WORD} (?:mein )?kitna (?:time )?(?:bacha|baaki) hai|kitna time bacha hai|"
                   rf"{_TIMER_WORD} में कितना (?:समय|टाइम) (?:बचा|बाकी) है)$")
_START_HINT = re.compile(rf"{_TIMER_WORD}")


def parse_duration(text: str) -> Optional[int]:
    """'1 hour 30 minutes' -> 5400, 'half an hour' -> 1800, 'paanch minute' -> 300; None if none."""
    s = str(text or "").lower().translate(_HINDI_DIGITS)
    total = 0.0
    if _HALF_HOUR.search(s):
        total += 1800
        s = _HALF_HOUR.sub(" ", s)
    for m in _PART.finditer(s):
        raw, unit = m.group(1), m.group(2)
        n = float(raw) if raw[0].isdigit() else float(_WORD_NUMBERS[raw])
        for scale, pattern in _UNITS:
            if re.fullmatch(pattern, unit):
                total += n * scale
                break
    seconds = int(round(total))
    return seconds if seconds > 0 else None


def _label(text: str) -> str:
    m = re.match(r".*\b(?:for|called|named|labelled|labeled)\s+(?:the\s+|my\s+)?([a-z][a-z \-']{1,30})$", text)
    if not m:
        return ""
    label = m.group(1).strip()
    return "" if parse_duration(label) else label


def parse(text: str) -> Optional[Tuple[str, Optional[int], str]]:
    """('start', seconds, label) | ('cancel', None, '') | ('left', None, '') | None."""
    t = re.sub(r"[.!?]+$", "", str(text or "").strip().lower())
    t = re.sub(r"^(?:(?:hey|ok|okay)\s+)?(?:kalki[\s,]+)?(?:please\s+|can you\s+|could you\s+)*", "", t).strip()
    t = re.sub(r"\s+(?:please|na|yaar)$", "", t)
    if _CANCEL.match(t):
        return ("cancel", None, "")
    if _LEFT.match(t):
        return ("left", None, "")
    if not _START_HINT.search(t):
        return None
    seconds = parse_duration(t)
    if not seconds:
        asks = re.match(rf"^(?:set|start|create|make)\s+(?:a\s+|an\s+|the\s+)?{_TIMER_WORD}$", t)
        return ("ask", None, "") if asks else None
    # A plain duration ("for 5 minutes") must not be mistaken for the label.
    rest = _PART.sub(" ", _HALF_HOUR.sub(" ", t.translate(_HINDI_DIGITS)))
    return ("start", seconds, _label(re.sub(r"\s+", " ", rest).strip()))


# ── Timers ───────────────────────────────────────────────────────────────────
def spoken_duration(seconds: int) -> str:
    seconds = max(0, int(seconds))
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    parts = []
    if h:
        parts.append(f"{h} hour{'s' if h != 1 else ''}")
    if m:
        parts.append(f"{m} minute{'s' if m != 1 else ''}")
    if s and not h:
        parts.append(f"{s} second{'s' if s != 1 else ''}")
    return " and ".join(parts) if parts else "0 seconds"


def _fire(timer_id: str) -> None:
    with _lock:
        timer = _timers.pop(timer_id, None)
        _threads.pop(timer_id, None)
    if timer:
        try:
            _on_done(timer)
        finally:
            _on_change()


def start(seconds: int, label: str = "") -> Dict[str, Any]:
    seconds = int(seconds)
    if not 1 <= seconds <= MAX_SECONDS:
        raise ValueError("A timer can run from 1 second to 24 hours.")
    with _lock:
        if len(_timers) >= MAX_TIMERS:
            raise ValueError(f"You already have {MAX_TIMERS} timers running.")
        timer_id = uuid.uuid4().hex[:10]
        timer = {"id": timer_id, "label": label.strip()[:40], "seconds": seconds,
                 "endsAt": int((time.time() + seconds) * 1000)}
        _timers[timer_id] = timer
        th = threading.Timer(seconds, _fire, args=(timer_id,))
        th.daemon = True
        _threads[timer_id] = th
        th.start()
    _on_change()
    return dict(timer)


def cancel(timer_id: Optional[str] = None) -> int:
    """Cancel one timer, or all of them when no id is given. Returns how many stopped."""
    with _lock:
        ids = [timer_id] if timer_id else list(_timers)
        stopped = 0
        for tid in ids:
            if _timers.pop(tid, None) is not None:
                stopped += 1
            th = _threads.pop(tid, None)
            if th:
                th.cancel()
    if stopped:
        _on_change()
    return stopped


def active() -> List[Dict[str, Any]]:
    """Running timers, soonest first. endsAt is fixed, so the status payload stays stable."""
    with _lock:
        return sorted((dict(t) for t in _timers.values()), key=lambda t: t["endsAt"])


def remaining(timer: Dict[str, Any]) -> int:
    return max(0, int(round(timer["endsAt"] / 1000 - time.time())))


def timer_command(text: str) -> Optional[Tuple[bool, str]]:
    """Voice entry point. None when the words aren't about a timer."""
    parsed = parse(text)
    if not parsed:
        return None
    kind, seconds, label = parsed
    if kind == "ask":
        return True, "How long? Say something like 'set a timer for 5 minutes'."
    if kind == "cancel":
        n = cancel()
        return True, ("Timer cancelled." if n == 1 else f"Cancelled {n} timers." if n else "No timer is running.")
    if kind == "left":
        running = active()
        if not running:
            # "how much time is left" without the word timer may be about Focus; let it answer.
            return (True, "No timer is running.") if re.search(_TIMER_WORD, str(text).lower()) else None
        lines = []
        for t in running[:3]:
            line = f"{spoken_duration(remaining(t))} left"
            lines.append(f"{line} on {t['label']}" if t["label"] else line)
        text = "; ".join(lines)
        return True, text[0].upper() + text[1:] + "."
    try:
        timer = start(seconds or 0, label)
    except ValueError as exc:
        return True, str(exc)
    what = f"{timer['label'][:1].upper()}{timer['label'][1:]} timer" if timer["label"] else "Timer"
    return True, f"{what} set for {spoken_duration(timer['seconds'])}."
