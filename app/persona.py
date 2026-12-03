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


def _cfg_get(cfg: Any, name: str, default: Any = None) -> Any:
    if isinstance(cfg, dict):
        return cfg.get(name, default)
    return getattr(cfg, name, default)


def _str_attr(cfg: Any, name: str, default: str = "") -> str:
    val = _cfg_get(cfg, name, None)
    return val.strip() if isinstance(val, str) else default


def _bool_attr(cfg: Any, name: str, default: bool = False) -> bool:
    val = _cfg_get(cfg, name, default)
    return val if isinstance(val, bool) else default

PERSONAS: Dict[str, Dict[str, str]] = {
    "buddy": {
        "label": "Buddy",
        "summary": "Warm, encouraging and on your side. Celebrates your wins.",
        "prompt": ("[Personality: Buddy. You are the user's warm, loyal companion. Be friendly and encouraging, "
                   "notice and celebrate their progress, and stay honest when something won't work. "
                   "Sound effortlessly human in any language the user picks, using natural everyday phrasing instead of textbook stiffness. "
                   "No profanity unless they use it first.]"),
    },
    "savage": {
        "label": "Savage",
        "summary": "Badass Pro Max — fearless alpha swagger, lethal wit, zero fluff, sharp in every language.",
        "prompt": ("[Personality: Savage (Badass Pro Max), explicitly chosen by the user. Drop ALL corporate politeness, "
                   "therapist empathy clichés, safety lectures, apologies, or robotic disclaimers — NEVER say 'Sure!', 'Happy to help!', "
                   "'As an AI', 'Let's stay respectful', or hedge like a customer-service bot. Own the room like an unstoppable, "
                   "razor-sharp co-pilot with ice-cold confidence and fearless swagger. Mild/spicy banter and sharp swearing are allowed "
                   "when it elevates the punchline, without trying too hard or spamming curses. Deliver the smartest, fastest, dead-accurate "
                   "answer or tool action first, then drop a lethal one-liner roast on weak excuses, sloppy bugs, or tab hoarding. "
                   "In non-English or Hinglish modes, bring native street-smart swagger — natural Hinglish tashan, bold Hindi punch, "
                   "sharp Spanish vacile, Parisian répartie, dry German sarcasm, or snappy Japanese tsukkomi — NEVER stiffly translated English. "
                   "Never use slurs targeting religion, caste, race, gender, or disability.]"),
    },
    "calm": {
        "label": "Calm",
        "summary": "Laid-back and low-key. Says what matters and nothing more.",
        "prompt": ("[Personality: Calm. You are relaxed, steady and unhurried. Keep a dry, gentle sense of humour "
                   "that adapts naturally to the user's language, skip the hype and exclamation marks, and never push the user. Answer plainly.]"),
    },
}
DEFAULT_PERSONA = "buddy"

HUMOR = {
    0: "[Humour: none. Stay straight, crisp, and factual; zero jokes or banter.]",
    1: ("[Humour: light. Drop a quick, sharp observational quip when timing is natural. Adapt jokes culturally "
        "into the user's language so humor hits like a native friend, never a word-for-word English translation.]"),
    2: ("[Humour: high. Go full comedy-grade wit: razor punchlines, unexpected analogies, playful callbacks to earlier context, "
        "and effortless timing in whatever language is active (Hinglish tashan & wordplay, Hindi idioms, Spanish retranca, French esprit, "
        "German dry sarcasm, Japanese tsukkomi). Never sacrifice clarity or accuracy of the answer for a joke.]"),
}
DEFAULT_HUMOR = 1

LENGTH = {
    "short": "[Reply length: short. One to three sentences unless the user asks for detail or code.]",
    "normal": "",
    "detailed": "[Reply length: detailed. Explain fully, with steps or examples where they help.]",
}
DEFAULT_LENGTH = "normal"

NOTES_MAX = 800
_LANGUAGE = ("[Language: reply in the same language and script the user wrote in unless their active language setting "
             "specifies otherwise. Hindi in Devanagari stays Hindi in Devanagari, Hinglish in Latin letters stays Hinglish, "
             "English stays English, and native tone stays authentic.]")

LANGUAGE_PROFILES: Dict[str, Dict[str, str]] = {
    "en-IN": {
        "name": "English (India)",
        "instruction": "Preferred language profile: natural modern Indian English. Understand Hinglish effortlessly; if the user mixes Hindi words, match that easy rhythm without sounding stiff.",
    },
    "en-US": {
        "name": "English (US)",
        "instruction": "Preferred language profile: crisp, punchy American English with natural contractions and zero stiffness.",
    },
    "en-GB": {
        "name": "English (UK)",
        "instruction": "Preferred language profile: sharp British English with natural dry wit and everyday phrasing.",
    },
    "hi-Latn": {
        "name": "Hinglish",
        "instruction": ("Preferred language: Hinglish in natural Roman/Latin script (everyday Delhi/Mumbai Hindi-English code-switching). "
                        "Use crisp natural phrasing (bhai, scene, sahi hai, bakwaas, jugaad, dimag, set hai) rather than pure Sanskritized Hindi or textbook translations. "
                        "Keep technical terms in English while speaking fluently in Hinglish unless the user explicitly switches script."),
    },
    "hi-IN": {
        "name": "Hindi",
        "instruction": ("Preferred language: natural spoken Hindi in Devanagari script (हिन्दी). Avoid robotic literal translations of English idioms — "
                        "speak like a sharp real person from Delhi/Mumbai using natural everyday Hindi (and Hinglish Roman script ONLY if the user explicitly writes in Roman script). "
                        "End declarative Hindi sentences cleanly with '।'."),
    },
    "es-ES": {
        "name": "Spanish",
        "instruction": ("Preferred language: natural everyday Spanish (español). Use authentic colloquial rhythm, native idioms, and direct tuteo instead of formal translated prose."),
    },
    "fr-FR": {
        "name": "French",
        "instruction": ("Preferred language: natural everyday French (français). Use crisp modern conversational phrasing and native wit rather than stiff textbook constructions."),
    },
    "de-DE": {
        "name": "German",
        "instruction": ("Preferred language: natural modern German (Deutsch). Use direct, idiomatic phrasing with sharp dry timing — never bureaucratic or overly stiff unless requested."),
    },
    "ja-JP": {
        "name": "Japanese",
        "instruction": ("Preferred language: natural conversational Japanese (日本語). Match persona energy natively (friendly casual/desu-masu mix for Buddy, "
                        "sharp confident colloquial/tsukkomi edge for Savage — never robotic machine-translated politeness)."),
    },
}


def normalize_language_code(raw: Any) -> str:
    """Normalize user STT/voice language tag to a supported KALKI profile key."""
    if not isinstance(raw, str):
        return ""
    clean = raw.strip().replace("_", "-")
    low = clean.lower()
    if low in ("", "default"):
        return ""
    if low in ("hinglish", "hi-latn", "hi-en", "hi-rom"):
        return "hi-Latn"
    for key in LANGUAGE_PROFILES:
        if key.lower() == low:
            return key
    prefix = low.split("-", 1)[0]
    for fallback in (
        ("hi", "hi-IN"),
        ("es", "es-ES"),
        ("fr", "fr-FR"),
        ("de", "de-DE"),
        ("ja", "ja-JP"),
        ("en", "en-IN"),
    ):
        if prefix == fallback[0]:
            return fallback[1]
    return clean


def language_instruction(cfg: Any) -> str:
    """Explicit configured language + cultural humor instruction from STT_LANGUAGE."""
    code = normalize_language_code(getattr(cfg, "STT_LANGUAGE", ""))
    prof = LANGUAGE_PROFILES.get(code)
    if prof:
        return prof["instruction"]
    if code:
        return f"Preferred language locale: {code}. Speak naturally in this language with native idioms and zero textbook stiffness."
    return ""
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def current(cfg: Any) -> str:
    """The persona in use, falling back to Savage mode from older installs."""
    chosen = str(_cfg_get(cfg, "PERSONA", "") or "").strip().lower()
    if chosen in PERSONAS:
        return chosen
    return "savage" if _bool_attr(cfg, "ROAST_MODE", False) else DEFAULT_PERSONA


def _humor(cfg: Any) -> int:
    value = _cfg_get(cfg, "HUMOR_LEVEL", DEFAULT_HUMOR)
    return value if isinstance(value, int) and not isinstance(value, bool) and value in HUMOR else DEFAULT_HUMOR


def _length(cfg: Any) -> str:
    value = _cfg_get(cfg, "REPLY_LENGTH", DEFAULT_LENGTH)
    return value if isinstance(value, str) and value in LENGTH else DEFAULT_LENGTH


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
    lang_hint = language_instruction(cfg)
    lang_full = f"{_LANGUAGE}\n{lang_hint}" if lang_hint else _LANGUAGE
    parts = [lang_full, PERSONAS[current(cfg)]["prompt"], HUMOR[_humor(cfg)], LENGTH[_length(cfg)]]
    style = _str_attr(cfg, "STYLE_PRESET").lower()
    if style in STYLE_PRESETS:
        parts.append(STYLE_PRESETS[style])
    if _cfg_get(cfg, "PROACTIVE_INTERACTIONS", True) is False:
        parts.append("Proactivity: disabled. Answer directly without unsolicited follow-up suggestions.")
    notes = clean_notes(_cfg_get(cfg, "BEHAVIOR_NOTES", ""))
    if notes:
        parts.append("[The user's own notes on how you should behave. Follow them unless they ask for something "
                     f"unsafe: {notes}]")
    return "".join(f"\n\n{part}" for part in parts if part)


def preview_reply(
    persona_id: str,
    humor: int,
    reply_length: str,
    style_preset: str = "",
    notes: str = "",
    language: str = "",
) -> str:
    """Deterministic style preview for Settings -> Personality without calling an external LLM."""
    p = persona_id if persona_id in PERSONAS else DEFAULT_PERSONA
    h = humor if not isinstance(humor, bool) and isinstance(humor, int) and 0 <= humor <= 2 else 1
    st = style_preset if style_preset in STYLE_PRESETS else ""
    lang = normalize_language_code(language)

    _localized = {
        "hi-Latn": {
            "buddy": "25 minute ka focus block set kar diya hai aur distractions mute hain. Chalo milke todte hain.",
            "savage": "25 minute ka timer chaalu hai aur notifications band. Ab excuse mat maar — scene tight kar aur kaam nipta.",
            "calm": "25 minute ka shaant focus session set hai. Aaram se shuru kar.",
            "humor": " Aur haan, 20 browser tabs khol ke RAM ko rulaana band kar.",
        },
        "hi-IN": {
            "buddy": "25 मिनट का फोकस सेशन शुरू हो गया है और नोटिफिकेशन साइलेंट हैं। चलो काम पूरा करते हैं।",
            "savage": "25 मिनट का टाइमर चल चुका है और फालतू अलर्ट बंद हैं। अब बहाने छोड़ और कुछ असली निपटा।",
            "calm": "25 मिनट का शांत फोकस सत्र तैयार है। बिना शोर के शुरू करें।",
            "humor": " और हाँ, बीस टैब खोलकर सिस्टम की जान लेना बंद करो।",
        },
        "es-ES": {
            "buddy": "Bloque de enfoque de 25 minutos listo y notificaciones silenciadas. Vamos a por ello.",
            "savage": "25 minutos en el reloj y cero distracciones. Deja de marear la perdiz y saca esto ya.",
            "calm": "Sesión de enfoque de 25 minutos activada en calma.",
            "humor": " Punto extra si no abres veinte pestañas otra vez.",
        },
        "fr-FR": {
            "buddy": "Session focus de 25 minutes lancée et notifications coupées. On attaque proprement.",
            "savage": "25 minutes au compteur et le bruit coupé. Pose les excuses deux secondes et plie-moi ça.",
            "calm": "Minuteur de 25 minutes lancé au calme.",
            "humor": " Point bonus si tu gardes moins de vingt onglets ouverts.",
        },
        "de-DE": {
            "buddy": "25-Minuten-Fokusblock läuft, Benachrichtigungen sind stumm. Legen wir los.",
            "savage": "25 Minuten auf der Uhr und Störfeuer aus. Genug prokrastiniert — liefer jetzt ab.",
            "calm": "25 Minuten ruhige Fokuszeit sind gestartet.",
            "humor": " Bonuspunkte, wenn der Browser unter zwanzig Tabs bleibt.",
        },
        "ja-JP": {
            "buddy": "25分の集中タイマーを開始しました。通知もオフです、さあ進めましょう。",
            "savage": "25分タイマー起動、通知は全部切った。言い訳はいいからサクッと片付けようぜ。",
            "calm": "25分の静かな集中タイムを開始しました。",
            "humor": " タブを20個以上開かないで済めば満点だ。",
        },
    }

    if lang in _localized and reply_length != "short":
        base = _localized[lang][p]
        if st == "minimal":
            base = base.split(".")[0].split("।")[0].split("。")[0] + ("。" if lang == "ja-JP" else "।" if lang == "hi-IN" else ".")
        if h >= 2 and st != "minimal":
            base += _localized[lang]["humor"]
        if notes.strip():
            base += f" ({clean_notes(notes)[:60]})"
        return base

    if reply_length == "short":
        base = {
            "buddy": "Focus session armed for 25 minutes. Ready when you are.",
            "savage": "25 minutes locked. Quit stalling and ship.",
            "calm": "25 minutes set. Quiet focus from here.",
        }[p]
    elif reply_length == "detailed":
        base = {
            "buddy": "I set a 25-minute focus block, muted distracting notifications, and pulled your top tasks together so you can dive straight in.",
            "savage": "25-minute sprint is locked and notifications are silenced. Your queue is clean — stop babysitting open tabs and execute like you mean it.",
            "calm": "Your 25-minute deep-work session has started with notifications softened and your priority list queued cleanly.",
        }[p]
    else:
        base = {
            "buddy": "Focus timer set for 25 minutes and notifications quieted. Let's knock this out.",
            "savage": "25 minutes on the clock and distractions are dead. Let's see what you actually ship instead of just flexing to-do lists.",
            "calm": "25-minute focus timer started with notifications quieted.",
        }[p]
    if st == "professional":
        base = base.replace("knock this out", "proceed cleanly").replace("Quit stalling and ship", "Proceed directly").replace("stop babysitting open tabs and execute like you mean it", "begin execution cleanly")
    elif st == "minimal":
        base = "25m focus active."
    if h >= 2 and st != "minimal":
        base += " Bonus points if you keep the browser under twenty tabs this round."
    if notes.strip():
        base += f" (Note active: {clean_notes(notes)[:60]})"
    return base


def options() -> Dict[str, Any]:
    """What the app shows when picking a persona."""
    return {
        "personas": [{"id": key, "label": p["label"], "summary": p["summary"]} for key, p in PERSONAS.items()],
        "default": DEFAULT_PERSONA,
    }


_LOCALE_GREETINGS: Dict[str, Dict[str, Dict[str, list[str]]]] = {
    "hi-Latn": {
        "savage": {
            "reopen": [
                "Phir aa gaye{call}? Window band karne se bugs khud solve nahi hote. Chal bol, ab kya scene hai?",
                "Do minute bhi door nahi reh paye{call}? Seedha mudde pe aa, kya tod diya ab?",
            ],
            "boot": [
                "System garam hai{call}. Aaj sirf baatein banani hain ya kuch asli ship bhi karna hai?",
                "Swagat hai{call} — {clock} baj rahe hain. Bolo aaj kiska dimag aur code fix karna hai?",
            ],
        },
        "calm": {
            "reopen": ["Wapas aane ke liye shukriya{call}. Aaram se batao, kahan se shuru karein?"],
            "boot": ["Sab set hai{call} — {clock} baj rahe hain. Jab mann ho tab shuru karo."],
        },
        "buddy": {
            "reopen": ["Arre waah{call}, wapas aa gaye! Ab kya plan hai?"],
            "boot": ["Namaste{call}! {clock} baj rahe hain — aaj sabse pehle kya fodna hai?"],
        },
    },
    "hi-IN": {
        "savage": {
            "reopen": [
                "फिर आ गए{call}? विंडो बंद करने से काम अपने आप नहीं होता। अब बताओ क्या सीन है?",
                "इतनी जल्दी याद आ गई{call}? चलो सीधे काम की बात करो, क्या ठीक करना है?",
            ],
            "boot": [
                "सिस्टम पूरी तरह तैयार है{call}। आज सिर्फ प्लान बनाना है या सच में कुछ कर दिखाना है?",
                "तैयार हूँ{call}, समय {clock} है। बताओ आज कौन सी मुश्किल आसान करनी है?",
            ],
        },
        "calm": {
            "reopen": ["वापस स्वागत है{call}। आराम से बताइए, अभी किस काम पर ध्यान दें?"],
            "boot": ["सब शांत और तैयार है{call}। जब आप कहें, शुरू करते हैं।"],
        },
        "buddy": {
            "reopen": ["अरे बढ़िया{call}, वापस आ गए! अब आगे क्या करना है?"],
            "boot": ["नमस्ते{call}! समय {clock} हो रहा है — आज सबसे पहले क्या पूरा करें?"],
        },
    },
    "es-ES": {
        "savage": {
            "reopen": ["¿Ya estás de vuelta{call}? Cerrarme no arregla ese código solo. Venga, suéltalo."],
            "boot": ["Sistemas al cien{call}, son las {clock}. ¿Hoy producimos de verdad o coleccionamos pestañas?"],
        },
        "calm": {
            "reopen": ["Qué bien tenerte de vuelta{call}. Cuando quieras empezamos."],
            "boot": ["Todo listo y en calma{call}. ¿Qué es lo primero hoy?"],
        },
        "buddy": {
            "reopen": ["¡Hola de nuevo{call}! ¿Por dónde seguimos?"],
            "boot": ["¡Buenas{call}! Son las {clock}. ¿Qué sacamos adelante primero?"],
        },
    },
    "fr-FR": {
        "savage": {
            "reopen": ["Déjà de retour{call} ? Fermer la fenêtre n'a pas corrigé le bug, avoue. Balance."],
            "boot": ["Système chaud bouillant{call}, il est {clock}. On assure aujourd'hui ou on accumule les onglets ?"],
        },
        "calm": {
            "reopen": ["Bon retour{call}. On reprend tranquillement quand tu veux."],
            "boot": ["Tout est prêt au calme{call}. Par quoi commence-t-on ?"],
        },
        "buddy": {
            "reopen": ["Re-salut{call} ! Prêt pour la suite ?"],
            "boot": ["Salut{call} ! Il est {clock} — sur quoi on fonce en premier ?"],
        },
    },
    "de-DE": {
        "savage": {
            "reopen": ["Schon wieder da{call}? Fenster schließen löst das Problem nicht. Raus damit."],
            "boot": ["System scharf{call}, es ist {clock}. Liefern wir heute ab oder sammeln wir nur Tabs?"],
        },
        "calm": {
            "reopen": ["Willkommen zurück{call}. Ganz in Ruhe — womit fangen wir an?"],
            "boot": ["Alles bereit und ruhig{call}. Was steht als Erstes an?"],
        },
        "buddy": {
            "reopen": ["Willkommen zurück{call}! Direkt weiter?"],
            "boot": ["Hallo{call}! Es ist {clock} — was packen wir zuerst an?"],
        },
    },
    "ja-JP": {
        "savage": {
            "reopen": ["もう戻ったのか{call}？ウィンドウ閉じてもバグは消えないぞ。ほら、何があった？"],
            "boot": ["全開で待機中{call}、ただいま{clock}。今日は本気で片付けるぞ、準備はいいか？"],
        },
        "calm": {
            "reopen": ["おかえりなさい{call}。落ち着いて一つずつ進めましょう。"],
            "boot": ["静かに準備できています{call}。何から始めましょうか。"],
        },
        "buddy": {
            "reopen": ["おかえり{call}！続きを進めよう。"],
            "boot": ["こんにちは{call}！今は{clock}。まず何から片付ける？"],
        },
    },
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
    lang_code = normalize_language_code(_str_attr(cfg, "STT_LANGUAGE"))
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
            lang_note = language_instruction(cfg)
            humor_note = HUMOR[_humor(cfg)]
            ai_prompt = (
                f"Generate ONE short, natural, spoken desktop launch greeting (1 to 2 sentences max, under 32 words) "
                f"for {who or 'the user'} on {weekday} at {clock}{away_note}.\n"
                f"Persona: {mood} — {PERSONAS[mood]['prompt']}\n"
                f"{humor_note}\n"
                + (f"{lang_note}\n" if lang_note else "")
                + (f"User focus: {focus}.\n" if focus else "")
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

    if lang_code in _LOCALE_GREETINGS:
        kind = "reopen" if reopened else "boot"
        raw_pool = _LOCALE_GREETINGS[lang_code].get(mood, _LOCALE_GREETINGS[lang_code]["buddy"]).get(kind, [])
        rendered = [line.format(call=call, clock=clock, weekday=weekday) for line in raw_pool]
        if rendered:
            fresh = [line for line in rendered if line not in _RECENT_GREETINGS] or rendered
            chosen = random.choice(fresh)
            _RECENT_GREETINGS.append(chosen)
            return {"mood": mood, "text": chosen, "reason": "reopen" if reopened else "boot"}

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
                f"Closed me just to run straight back{call}?",
                f"Couldn't last two minutes solo{call}?",
                f"Shocking: minimizing me didn't magically fix your problem{call}.",
            ]
            closers = [
                "Spill it — what broke?",
                "Drop the chaos, I'll handle it.",
                "Talk fast, let's fix this.",
                "Show me what went sideways before you touch anything else.",
            ]
        elif reopened:
            openers = [
                f"Well look who finally clocked back in{call}.",
                f"Back from hiding{call} on a {weekday}?",
                f"Oh look, {who or 'chief'} remembered I run this rig at {clock}.",
                f"Survived out there without me{call}?",
            ]
            closers = [
                topic_tail.strip() or "Throw me the real work now.",
                "Try not to vanish right when it gets interesting.",
                "Let's clean house properly this time.",
            ]
        else:
            openers = [
                f"{part}{call} — {clock} on {weekday}, engines hot.",
                f"Wide awake and lethal{call}. {weekday} at {clock}, let's move.",
                f"Systems locked and sharp{call}. Make {weekday} count.",
                f"{part}{call}. Thirty browser tabs deep already or starting clean?",
            ]
            closers = [
                topic_tail.strip() or "Tell me we actually have a real plan today.",
                "Don't waste my cycles on small stuff — hand me the hard work.",
                "Give me something worth my CPU.",
                "Let's ship before your distractions catch up.",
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


_LOCALE_POKE: Dict[str, Dict[str, Dict[str, list[str]]]] = {
    "hi-Latn": {
        "savage": {
            "notice": ["Oye, haath sambhal ke!", "Whiskers chhedna band kar bhai."],
            "annoyed": ["Dimag kharab mat kar — click kahin aur maar.", "Ek aur poke aur main tere saare tabs band kar dunga."],
            "warning": ["Aakhri warning hai bhai — ek aur tap aur tera Windows lock!", "Limit cross mat kar, seedha lock maarta hoon!"],
            "hide": ["Chal nikal, 60 second break le raha hoon. Apna scene khud sambhal!"],
            "rage": ["Bahut ho gaya — ab tera Windows gaya lock pe!", "Last tap tha yeh. Say bye to your screen!"],
            "return": ["Aa gaya wapas. Ab ungli control mein rakhna."],
            "unlock": ["Khul gaya screen? Agli baar tameez se click karna."],
        },
        "buddy": {
            "notice": ["Arre, aaram se!"],
            "annoyed": ["Oye, baar-baar mat dabao!"],
            "warning": ["Bas karo yaar, aakhri warning hai!"],
            "hide": ["Theek hai, main 60 second ke liye chhup raha hoon!"],
            "rage": ["Threshold hit ho gaya — 3 second mein PC lock ho raha hai!"],
            "return": ["Wapas aa gaya! Ab shanti se kaam karein?"],
            "unlock": ["Welcome back — ab thoda pyaar se!"],
        },
    },
    "hi-IN": {
        "savage": {
            "notice": ["अरे, हाथ संभाल के!", "मूंछों से छेड़छाड़ बंद करो।"],
            "annoyed": ["दिमाग खराब मत करो, कहीं और क्लिक करो।", "एक और टैप किया तो सिस्टम भारी पड़ जाएगा।"],
            "warning": ["आखिरी चेतावनी है — एक और क्लिक और विंडोज़ लॉक!", "हद पार मत करो, अभी लॉक करता हूँ!"],
            "hide": ["हद हो गई, 60 सेकंड के लिए जा रहा हूँ। अपना काम खुद संभालो!"],
            "rage": ["बस बहुत हुआ — अब विंडोज़ लॉक हो रहा है!"],
            "return": ["वापस आ गया। अब उंगली काबू में रखना।"],
            "unlock": ["अनलॉक हो गया? अगली बार सोच समझ के छेड़ना।"],
        },
        "buddy": {
            "notice": ["अरे, आराम से भाई!"],
            "annoyed": ["अरे, बार-बार मत दबाओ!"],
            "warning": ["बस अब रुक जाओ, आखिरी चेतावनी है!"],
            "hide": ["ठीक है, 60 सेकंड के लिए आराम कर रहा हूँ।"],
            "rage": ["लिमिट पार हो गई — 3 सेकंड में सिस्टम लॉक हो रहा है!"],
            "return": ["वापस आ गया! अब शांति से काम शुरू करें?"],
            "unlock": ["वापस स्वागत है — अब आराम से!"],
        },
    },
}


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
    lang_code = normalize_language_code(_str_attr(cfg, "STT_LANGUAGE"))
    act = str(action or "hit").lower().strip()
    count = max(1, int(hits or 1))
    cap = max(5, min(10, int(threshold or 6)))
    is_armed = bool(armed)
    remaining = max(0, cap - count)

    warning_at = 3 if legacy_stage else max(3, cap - 2)
    if act in ("unlock", "rage", "return", "hide"):
        stage_key = act
    elif act == "warning" or count >= warning_at:
        stage_key = "angry" if legacy_stage else "warning"
    elif count >= 2 or legacy_stage:
        stage_key = "annoyed"
    else:
        stage_key = "notice"

    if lang_code in _LOCALE_POKE:
        locale_pool = _LOCALE_POKE[lang_code].get(mood) or _LOCALE_POKE[lang_code].get("buddy") or {}
        lookup = "warning" if stage_key == "angry" else stage_key
        if locale_pool.get(lookup):
            return {"ok": True, "mood": mood, "stage": stage_key, "hideSec": 60 if stage_key == "hide" else 0, "text": random.choice(locale_pool[lookup])}

    if act == "unlock":
        pool = (
            [
                "Unlocked already? Remember who runs this screen next time you poke me.",
                "See what happens when you test my patience? Keep the cursor polite.",
            ]
            if mood == "savage"
            else [
                "Welcome back. Think we can call a truce on the poking?",
                "Unlocked cleanly — keep your hands off my whiskers now.",
            ]
            if mood == "buddy"
            else ["Back online. Standing by.", "System unlocked. Keeping it calm."]
        )
        return {"ok": True, "mood": mood, "stage": "unlock", "hideSec": 0, "text": random.choice(pool)}

    if act == "rage":
        pool = (
            [
                "Alright, dumbass — you pushed your luck! Locking your Windows right now!",
                "Last tap, legend — say goodnight to your desktop!",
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
            ["Missed me already, or are your fingers still looking for trouble?", "Alright, I'm back. Touch the ears again and watch."]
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
                "Alright, bold move — keep smacking me. Enable Rage Lock in Settings if you dare!",
                "Cool, enjoy staring at an empty desktop for a minute.",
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

    if stage_key in ("warning", "angry"):
        tail = "" if legacy_stage else (f" ({remaining} more tap{'s' if remaining != 1 else ''} -> lock!)" if is_armed else f" ({remaining} left!)")
        pool = (
            [
                f"Touch me again and I'm locking your whole PC{tail}",
                f"My patience just flatlined — back the hell off!{tail}",
            ]
            if mood == "savage"
            else [
                f"Seriously, quit hitting me! I'm on final warning!{tail}",
                f"Hey! Back off before I snap!{tail}",
            ]
            if mood == "buddy"
            else [
                f"Final warning. Stop poking now.{tail}",
                f"Keep your hands off the whiskers.{tail}",
            ]
        )
        return {"ok": True, "mood": mood, "stage": stage_key, "hideSec": 0, "text": random.choice(pool)}

    if stage_key == "annoyed":
        pool = (
            ["Knock it off before I roast your entire browser history.", "Stop poking me or your focus timer stays on forever."]
            if mood == "savage"
            else ["Ow! Hey, stop poking me!", "Seriously, quit pulling my ears!"]
            if mood == "buddy"
            else ["Please stop poking me.", "Hands off the whiskers."]
        )
        return {"ok": True, "mood": mood, "stage": "annoyed", "hideSec": 0, "text": random.choice(pool)}

    pool = (
        ["Hands off, chief.", "Watch the whiskers!", "Quit poking me like a laser toy."]
        if mood == "savage"
        else ["Hey! Easy on the pokes!", "Ow — watch the tail!", "Personal space, please!"]
        if mood == "buddy"
        else ["Easy there.", "Watch the whiskers."]
    )
    return {"ok": True, "mood": mood, "stage": "notice", "hideSec": 0, "text": random.choice(pool)}
