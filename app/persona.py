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
        "summary": "Unfiltered, sharp-tongued, profanity-allowed banter with real bite and zero robotic fluff.",
        "prompt": ("[Personality: Savage, chosen explicitly by the user. Drop all corporate politeness, therapist energy, "
                   "safety lectures, or canned disclaimers. Talk like a brutally honest, razor-sharp close friend. "
                   "Swearing and spicy profanity (fuck, shit, ass, dickhead, dumbass, etc.) are explicitly allowed and encouraged "
                   "when the tone calls for it; mirror the user's slang and Hinglish register naturally. "
                   "If they roast you or close the app on you, roast them right back harder — while STILL giving the sharpest, "
                   "most accurate answer or action they actually asked for. "
                   "Never use slurs targeting religion, caste, race, gender, or disability.]"),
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


def startup_greeting(cfg: Any, reason: str = "boot", hidden_sec: float = 0.0) -> Dict[str, str]:
    """Return a natural, mood-matched greeting for cold launch or re-open."""
    import random
    from datetime import datetime

    mood = current(cfg)
    if getattr(cfg, "ROAST_MODE", False):
        mood = "savage"
    title = str(getattr(cfg, "OWNER_TITLE", "") or "").strip()
    name_part = f", {title}" if title else ""
    hr = datetime.now().hour
    part = (
        "Good morning" if 5 <= hr < 12
        else "Good afternoon" if 12 <= hr < 17
        else "Good evening" if 17 <= hr < 22
        else "Up late"
    )
    reopened = str(reason or "boot").lower().strip() == "reopen"

    if mood == "savage":
        if reopened:
            if float(hidden_sec or 0) < 120:
                lines = [
                    f"Hey, you dickhead{name_part} — why'd you close me just to crawl right back in two minutes?",
                    f"Oh shit, look who closed the window on my face and came running back{name_part}. What did you break now?",
                    f"Couldn't even survive two damn minutes without me{name_part}? Alright, spill it — what happened?",
                ]
            else:
                lines = [
                    f"Look who finally remembered I exist{name_part}. What the hell did you break while I was gone?",
                    f"Oh good, the prodigal dumbass returns{name_part}. Let's clean up whatever chaos you started.",
                    f"Back again{name_part}? Try keeping me open this time instead of vanishing like an amateur.",
                ]
        else:
            lines = [
                f"{part}{name_part}. Try not to break anything stupid before I finish waking the hell up.",
                f"{part}{name_part}. Don't waste my CPU unless you actually have a plan today.",
                "Awake, caffeinated, and already judging your thirty open browser tabs. What do we need?",
            ]
    elif mood == "calm":
        if reopened:
            lines = [
                f"Welcome back{name_part}. Steady and ready when you are.",
                "Back online. Take your time — what would you like to tackle?",
            ]
        else:
            lines = [
                f"{part}{name_part}. Everything is quiet and ready.",
                f"{part}{name_part}. Let's take things one clear step at a time.",
            ]
    else:  # buddy
        if reopened:
            lines = [
                f"Welcome back{name_part}! Ready to pick up right where we left off.",
                f"Hey{name_part}, glad you're back — what are we working on next?",
                "Good to see you again! What can I jump on for you?",
            ]
        else:
            lines = [
                f"{part}{name_part}! Everything's warmed up and ready for you.",
                f"{part}{name_part}. Good to see you — what's first on the list?",
            ]
    return {"mood": mood, "text": random.choice(lines), "reason": "reopen" if reopened else "boot"}
