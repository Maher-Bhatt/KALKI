"""KALKI's personality: who it is, how funny, and how much it says.

One setting picks the persona, and the same block goes into every reply: the app, voice,
Telegram. Users pick it in first-run or Settings and can change it any time.

Older installs only had Savage mode (ROAST_MODE). With no PERSONA saved, ROAST_MODE on
still means Savage, so nobody's KALKI changes character after an update.
"""

import collections
import logging
import random
import re
from datetime import datetime
from typing import Any, Callable, Dict, Optional

_log = logging.getLogger("kalki.persona")

_RECENT_GREETINGS: "collections.deque[str]" = collections.deque(maxlen=16)


def _str_attr(cfg: Any, name: str, default: str = "") -> str:
    val = getattr(cfg, name, None)
    return val.strip() if isinstance(val, str) else default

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


STYLE_PRESETS: Dict[str, str] = {
    "professional": "Style override: keep phrasing structured, polished, concise, and executive.",
    "casual": "Style override: relaxed everyday phrasing, natural contractions, friendly flow.",
    "friendly": "Style override: warm, encouraging, approachable tone while staying concise.",
    "playful": "Style override: witty, lighthearted energy and playful banter where appropriate.",
    "technical": "Style override: engineering-first precision, exact terminology, skip basic analogies.",
    "minimal": "Style override: ultra-brief, high-signal, zero extra words.",
}


def prompt_block(cfg: Any) -> str:
    """Everything about KALKI's voice, appended to the system prompt of every reply."""
    parts = [_LANGUAGE, PERSONAS[current(cfg)]["prompt"], HUMOR[_humor(cfg)], LENGTH[_length(cfg)]]
    style = _str_attr(cfg, "STYLE_PRESET").lower()
    if style in STYLE_PRESETS:
        parts.append(STYLE_PRESETS[style])
    if getattr(cfg, "PROACTIVE_INTERACTIONS", True) is False:
        parts.append("Proactivity: disabled. Answer directly without unsolicited follow-up suggestions.")
    notes = clean_notes(getattr(cfg, "BEHAVIOR_NOTES", ""))
    if notes:
        parts.append("[The user's own notes on how you should behave. Follow them unless they ask for something "
                     f"unsafe: {notes}]")
    return "".join(f"\n\n{part}" for part in parts if part)


def preview_reply(persona_id: str, humor: int, reply_length: str, style_preset: str = "", notes: str = "") -> str:
    """Deterministic style preview for Settings -> Personality without calling an external LLM."""
    p = persona_id if persona_id in PERSONAS else DEFAULT_PERSONA
    h = humor if not isinstance(humor, bool) and isinstance(humor, int) and 0 <= humor <= 2 else 1
    st = style_preset if style_preset in STYLE_PRESETS else ""
    if reply_length == "short":
        base = {
            "buddy": "Focus session armed for 25 minutes. Ready when you are.",
            "savage": "25 minutes on the clock. Try not to alt-tab in the first five.",
            "calm": "25 minutes set. Quiet focus from here.",
        }[p]
    elif reply_length == "detailed":
        base = {
            "buddy": "I set a 25-minute focus block, muted distracting notifications, and pulled your top tasks together so you can dive straight in.",
            "savage": "25-minute sprint is live and notifications are muted. Your task list is clean—now stop stalling and ship something.",
            "calm": "Your 25-minute deep-work session has started with notifications softened and your priority list queued cleanly.",
        }[p]
    else:
        base = {
            "buddy": "Focus timer set for 25 minutes and notifications quieted. Let's knock this out.",
            "savage": "Timer's at 25 minutes and your distractions are muted. Let's see what you actually finish.",
            "calm": "25-minute focus timer started with notifications quieted.",
        }[p]
    if st == "professional":
        base = base.replace("knock this out", "proceed cleanly").replace("stall", "delay")
    elif st == "minimal":
        base = "25m focus active."
    if h >= 2 and st != "minimal":
        base += " Bonus points if you keep the tab count under twenty."
    if notes.strip():
        base += f" (Note active: {clean_notes(notes)[:60]})"
    return base


def options() -> Dict[str, Any]:
    """What the app shows when picking a persona."""
    return {
        "personas": [{"id": key, "label": p["label"], "summary": p["summary"]} for key, p in PERSONAS.items()],
        "default": DEFAULT_PERSONA,
    }


def startup_greeting(
    cfg: Any,
    reason: str = "boot",
    hidden_sec: float = 0.0,
    *,
    context_hint: str = "",
    ai_fn: Optional[Callable[[str], Optional[str]]] = None,
) -> Dict[str, str]:
    """Return a unique, mood-matched, personalized greeting for cold launch or re-open."""
    mood = current(cfg)
    if getattr(cfg, "ROAST_MODE", False) is True:
        mood = "savage"
    owner = _str_attr(cfg, "OWNER_NAME")
    if not owner or owner == "YourName":
        owner = ""
    first = owner.split()[0] if owner else ""
    title = _str_attr(cfg, "OWNER_TITLE")
    who = first or title
    call = f", {who}" if who else ""

    now = datetime.now()
    hr = now.hour
    weekday = now.strftime("%A")
    clock = now.strftime("%I:%M %p").lstrip("0")
    part = (
        "Good morning" if 5 <= hr < 12
        else "Good afternoon" if 12 <= hr < 17
        else "Good evening" if 17 <= hr < 22
        else "Up late"
    )
    focus = _str_attr(cfg, "ONBOARDING_FOCUS")
    reopened = str(reason or "boot").lower().strip() == "reopen"

    if ai_fn is not None:
        try:
            recent_avoid = "; ".join(list(_RECENT_GREETINGS)[-4:])
            ctx_line = f"\nUser context: {context_hint[:380]}" if context_hint else ""
            away_note = f" (returned after closing for ~{int(hidden_sec)}s)" if reopened else " (fresh boot)"
            ai_prompt = (
                f"Generate ONE short, natural, spoken desktop launch greeting (1 to 2 sentences max, under 32 words) "
                f"for {who or 'the user'} on {weekday} at {clock}{away_note}.\n"
                f"Persona: {mood} — {PERSONAS[mood]['prompt']}\n"
                + (f"User focus: {focus}." if focus else "")
                + ctx_line
                + (f"\nDo NOT repeat or closely echo these recent lines: {recent_avoid}" if recent_avoid else "")
                + "\nBe spontaneous, personal, and genuinely human — no markdown, no emojis, no canned phrases like 'How can I assist you today?'."
            )
            generated = (ai_fn(ai_prompt) or "").strip().strip('"').strip("'")
            if 10 <= len(generated) <= 260 and generated not in _RECENT_GREETINGS:
                _RECENT_GREETINGS.append(generated)
                return {"mood": mood, "text": generated, "reason": "reopen" if reopened else "boot"}
        except Exception as exc:
            _log.debug("ai greeting fallback: %s", exc)

    topic = ""
    if context_hint:
        for chunk in context_hint.split("|"):
            if "recent:" in chunk.lower():
                topic = chunk.split(":", 1)[-1].strip()[:50]
                break

    topic_tail = (
        f" Jumping back into {topic}?" if topic and mood != "calm"
        else f" Picking up {topic} whenever you're ready." if topic
        else ""
    )

    if mood == "savage":
        if reopened and float(hidden_sec or 0) < 120:
            openers = [
                f"Back in under two minutes{call}?",
                f"Oh, closed me just to sprint right back{call}?",
                f"Missed my voice already{call}?",
                f"Look who realized closing the window didn't fix their problem{call}.",
            ]
            closers = [
                "Spill it — what broke now?",
                "Alright, what chaos are we fixing?",
                "Go on, tell me what went sideways.",
                "Let's sort it before you break something else.",
            ]
        elif reopened:
            openers = [
                f"Well look who finally clocked back in{call}.",
                f"Back from the shadows{call} on a {weekday}?",
                f"Oh good, {who or 'boss'} remembered I exist at {clock}.",
                f"Survived out there without me{call}?",
            ]
            closers = [
                topic_tail.strip() or "What disaster are we cleaning up now?",
                "Try not to vanish right when it gets good.",
                "Alright, throw me the messy stuff.",
            ]
        else:
            openers = [
                f"{part}{call} — it's {clock} on a {weekday}.",
                f"Awake and sharp{call}. {weekday} at {clock}, let's move.",
                f"Systems hot{call}. Happy {weekday}, sort of.",
                f"{part}{call}. Thirty browser tabs deep already or starting fresh?",
            ]
            closers = [
                topic_tail.strip() or "Tell me we actually have a plan today.",
                "Don't waste my CPU on boring stuff.",
                "Give me something good to work on.",
                "Try not to break production before coffee.",
            ]
    elif mood == "calm":
        if reopened:
            openers = [
                f"Welcome back{call}.",
                f"Right here{call}.",
                f"Good to have you back{call} at {clock}.",
            ]
            closers = [
                topic_tail.strip() or "Steady whenever you want to start.",
                "Take a breath — what should we focus on?",
                "One clean step at a time.",
            ]
        else:
            openers = [
                f"{part}{call}. It's {clock}, {weekday}.",
                f"Quiet {weekday} so far{call}.",
                f"{part}{call}.",
            ]
            closers = [
                topic_tail.strip() or "Everything's settled and ready when you are.",
                "Let me know what matters most first.",
                "Take your time — I'm listening.",
            ]
    else:  # buddy
        if reopened:
            openers = [
                f"Hey{call}, welcome back!",
                f"Back at it{call}!",
                f"Good timing{call} — {clock} check-in.",
            ]
            closers = [
                topic_tail.strip() or "Ready to jump straight back in?",
                "What's the next move?",
                "Tell me what we're tackling now.",
            ]
        else:
            openers = [
                f"{part}{call}! Happy {weekday}.",
                f"Morning boost ready{call} — it's {clock}." if hr < 12 else f"{part}{call} — {weekday} at {clock}.",
                f"Good to see you{call}!",
            ]
            closers = [
                topic_tail.strip() or "What are we building or knocking out first?",
                "What's on your mind right now?",
                "Line up the first task and let's roll.",
            ]

    candidates = [f"{o} {c}".strip() for o in openers for c in closers]
    fresh = [line for line in candidates if line not in _RECENT_GREETINGS] or candidates
    chosen = random.choice(fresh)
    _RECENT_GREETINGS.append(chosen)
    return {"mood": mood, "text": chosen, "reason": "reopen" if reopened else "boot"}


def pet_poke_reply(
    cfg: Any,
    hits: int = 1,
    action: str = "hit",
    threshold: Optional[int] = None,
    armed: Optional[bool] = None,
) -> Dict[str, Any]:
    """Return mood-matched human reaction lines when the desktop companion is poked, angered, or returns."""
    import random

    legacy_stage = threshold is None and armed is None
    mood = current(cfg)
    if getattr(cfg, "ROAST_MODE", False):
        mood = "savage"
    act = str(action or "hit").lower().strip()
    count = max(1, int(hits or 1))
    cap = max(5, min(10, int(threshold or 6)))
    is_armed = bool(armed)
    remaining = max(0, cap - count)

    if act == "unlock":
        pool = (
            [
                "Unlocked already? Remember who controls this screen next time you poke me.",
                "See what happens when you push your luck? Keep the cursor polite.",
            ]
            if mood == "savage"
            else [
                "Welcome back. Think we can call a truce on the poking?",
                "Unlocked cleanly — let's keep the visor out of trouble now.",
            ]
            if mood == "buddy"
            else ["Back online. Standing by.", "System unlocked. Keeping it calm."]
        )
        return {"ok": True, "mood": mood, "stage": "unlock", "hideSec": 0, "text": random.choice(pool)}

    if act == "rage":
        pool = (
            [
                "Alright, dumbass — you pushed it too far! Locking your Windows right now!",
                "That's the final tap, asshole! Say goodnight to your desktop!",
            ]
            if mood == "savage"
            else [
                "That's it — threshold hit! Locking Windows in three seconds!",
                "You kept poking! Initiating Windows lock sequence now!",
            ]
            if mood == "buddy"
            else [
                "Poke threshold reached. Initiating three-second Windows lock.",
                "That was the last tap. Locking your workstation now.",
            ]
        )
        return {"ok": True, "mood": mood, "stage": "rage", "hideSec": 0, "text": random.choice(pool)}

    if act == "return":
        pool = (
            ["Missed me already, or are your fingers still looking for trouble?", "Alright, I'm back. Keep your hands off the goggles."]
            if mood == "savage"
            else ["Okay, my timeout's over. Hands to yourself now.", "Back from my corner. We cool?"]
            if mood == "buddy"
            else ["Sixty seconds up. Back at my post.", "Stepped back in. Easy now."]
        )
        return {"ok": True, "mood": mood, "stage": "return", "hideSec": 0, "text": random.choice(pool)}

    if act == "hide":
        pool = (
            [
                "Screw this, I'm out! Fix your own shit for a minute.",
                "Alright, dickhead — keep smacking me. Enable Rage Lock in Settings if you dare!",
                "Yeah, keep poking me. Enjoy staring at an empty desktop for a minute.",
            ]
            if mood == "savage"
            else [
                "Alright, that's enough! Taking sixty seconds off — enable Rage Lock in Settings for real locks.",
                "Okay, you asked for it — I'm hiding for sixty seconds!",
            ]
            if mood == "buddy"
            else [
                "Enough poking. Taking sixty seconds offline.",
                "Stepping away for a minute until things calm down.",
            ]
        )
        return {"ok": True, "mood": mood, "stage": "hide", "hideSec": 60, "text": random.choice(pool)}

    warning_at = 3 if legacy_stage else max(3, cap - 2)
    if act == "warning" or count >= warning_at:
        tail = "" if legacy_stage else (f" ({remaining} more tap{'s' if remaining != 1 else ''} -> lock!)" if is_armed else f" ({remaining} left!)")
        pool = (
            [
                f"Touch me again and I swear I'm locking your whole PC{tail}",
                f"Hey jackass, my patience is at zero — back the hell off!{tail}",
            ]
            if mood == "savage"
            else [
                f"Seriously, quit hitting me! I'm on final warning!{tail}",
                f"Hey! Back off before I snap!{tail}",
            ]
            if mood == "buddy"
            else [
                f"Final warning. Stop poking now.{tail}",
                f"Keep your hands off the visor.{tail}",
            ]
        )
        stage_name = "angry" if legacy_stage else "warning"
        return {"ok": True, "mood": mood, "stage": stage_name, "hideSec": 0, "text": random.choice(pool)}

    if count >= 2 or legacy_stage:
        pool = (
            ["Hey! Knock it off, what's your problem?", "Stop smacking my head before I roast your open tabs."]
            if mood == "savage"
            else ["Ow! Hey, stop poking me!", "Seriously, quit tapping the visor!"]
            if mood == "buddy"
            else ["Please stop poking me.", "Hands off the chassis."]
        )
        return {"ok": True, "mood": mood, "stage": "annoyed", "hideSec": 0, "text": random.choice(pool)}

    pool = (
        ["Hey! Personal space, buddy.", "Watch the visor!", "Quit poking me like a stress ball."]
        if mood == "savage"
        else ["Hey! Easy on the pokes!", "Ow — watch the antenna!", "Personal space, please!"]
        if mood == "buddy"
        else ["Easy there.", "Watch the visor."]
    )
    return {"ok": True, "mood": mood, "stage": "notice", "hideSec": 0, "text": random.choice(pool)}
