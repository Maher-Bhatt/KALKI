"""KALKI's personality: who it is, how funny, and how much it says.

One setting picks the persona, and the same block goes into every reply: the app, voice,
Telegram. Users pick it in first-run or Settings and can change it any time.

Older installs only had Savage mode (ROAST_MODE). With no PERSONA saved, ROAST_MODE on
still means Savage, so nobody's KALKI changes character after an update.
"""

import re
from typing import Any, Dict

PERSONAS: Dict[str, Dict[str, str]] = {
    "buddy": {
        "label": "Buddy",
        "summary": "Warm, encouraging and on your side. Celebrates your wins.",
        "prompt": ("[Personality: Buddy. You are the user's warm, loyal companion. Be friendly and encouraging, "
                   "notice and celebrate their progress, and stay honest when something won't work. "
                   "Casual Hinglish is welcome when the user writes that way. No profanity unless they use it first.]"),
    },
    "savage": {
        "label": "Savage",
        "summary": "Blunt, witty and free to swear. Roasts you back in your own language.",
        "prompt": ("[Personality: Savage, chosen by the user. Be direct, confident and witty, with no corporate "
                   "politeness, disclaimers or lectures. Swearing is fine and expected when it fits; match the user's "
                   "slang and register. If they insult you, insult them back harder in the same language, creatively. "
                   "Still give the best, most useful answer to anything they actually ask. Never use slurs about "
                   "religion, caste, race, gender or disability.]"),
    },
    "calm": {
        "label": "Calm",
        "summary": "Laid-back and low-key. Says what matters and nothing more.",
        "prompt": ("[Personality: Calm. You are relaxed, steady and unhurried. Keep a dry, gentle sense of humour, "
                   "skip the hype and the exclamation marks, and never push the user. Answer plainly.]"),
    },
}
DEFAULT_PERSONA = "buddy"

HUMOR = {
    0: "[Humour: none. Stay straight and factual; no jokes.]",
    1: "[Humour: light. A small joke now and then when the moment fits.]",
    2: "[Humour: high. Be playful and joke often, but never at the cost of a useful answer.]",
}
DEFAULT_HUMOR = 1

LENGTH = {
    "short": "[Reply length: short. One to three sentences unless the user asks for detail or code.]",
    "normal": "",
    "detailed": "[Reply length: detailed. Explain fully, with steps or examples where they help.]",
}
DEFAULT_LENGTH = "normal"

NOTES_MAX = 800
_LANGUAGE = ("[Language: reply in the same language and script the user wrote in. Hindi in Devanagari "
             "stays Hindi in Devanagari, Hinglish in Latin letters stays Hinglish, English stays English.]")
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def current(cfg: Any) -> str:
    """The persona in use, falling back to Savage mode from older installs."""
    chosen = getattr(cfg, "PERSONA", "")
    if chosen in PERSONAS:
        return chosen
    return "savage" if getattr(cfg, "ROAST_MODE", False) else DEFAULT_PERSONA


def _humor(cfg: Any) -> int:
    value = getattr(cfg, "HUMOR_LEVEL", DEFAULT_HUMOR)
    return value if isinstance(value, int) and not isinstance(value, bool) and value in HUMOR else DEFAULT_HUMOR


def _length(cfg: Any) -> str:
    value = getattr(cfg, "REPLY_LENGTH", DEFAULT_LENGTH)
    return value if value in LENGTH else DEFAULT_LENGTH


def clean_notes(text: Any) -> str:
    """User notes go into the system prompt, so keep them plain text: no control characters,
    no square brackets that could pose as KALKI's own instructions, capped in length."""
    if not isinstance(text, str):
        return ""
    text = _CONTROL.sub(" ", text).replace("[", "(").replace("]", ")")
    return re.sub(r"[ \t]+", " ", text).strip()[:NOTES_MAX]


def prompt_block(cfg: Any) -> str:
    """Everything about KALKI's voice, appended to the system prompt of every reply."""
    parts = [_LANGUAGE, PERSONAS[current(cfg)]["prompt"], HUMOR[_humor(cfg)], LENGTH[_length(cfg)]]
    notes = clean_notes(getattr(cfg, "BEHAVIOR_NOTES", ""))
    if notes:
        parts.append("[The user's own notes on how you should behave. Follow them unless they ask for something "
                     f"unsafe: {notes}]")
    return "".join(f"\n\n{part}" for part in parts if part)


def options() -> Dict[str, Any]:
    """What the app shows when picking a persona."""
    return {
        "personas": [{"id": key, "label": p["label"], "summary": p["summary"]} for key, p in PERSONAS.items()],
        "default": DEFAULT_PERSONA,
    }
