"""KALKI's personality: who it is, how funny, and how much it says.

One setting picks the persona, and the same block goes into every reply: the app, voice,
Telegram. Users pick it in first-run or Settings and can change it any time.

An explicit saved persona is preserved. Unset or unrecognized choices use Buddy.
"""

import collections
import json
import logging
import os
import random
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Dict, Optional

_log = logging.getLogger("kalki.persona")

_RECENT_GREETINGS: "collections.deque[str]" = collections.deque(maxlen=32)
_GREETING_HISTORY_PATH: Optional[Path] = None


def set_greeting_history_path(path: Any) -> None:
    """Configure an optional JSON file path for persisting recent startup greetings."""
    global _GREETING_HISTORY_PATH
    if not path:
        _GREETING_HISTORY_PATH = None
        return
    p = Path(path)
    _GREETING_HISTORY_PATH = p
    try:
        if p.is_file():
            raw = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                _RECENT_GREETINGS.clear()
                for item in raw[-32:]:
                    if isinstance(item, str) and item.strip():
                        _RECENT_GREETINGS.append(item)
    except Exception as exc:
        _log.debug("load greeting history failed: %s", exc)


def _record_greeting(text: str) -> None:
    """Remember a spoken/shown greeting in RAM and optional JSON history file."""
    _RECENT_GREETINGS.append(text)
    if _GREETING_HISTORY_PATH is None:
        return
    try:
        _GREETING_HISTORY_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = _GREETING_HISTORY_PATH.with_suffix(".tmp")
        tmp.write_text(json.dumps(list(_RECENT_GREETINGS), ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, _GREETING_HISTORY_PATH)
    except Exception as exc:
        _log.debug("save greeting history failed: %s", exc)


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


_HUMAN_CONVERSATION_RULES = (
    "Speak like a real person talking out loud, not a customer-service bot: use natural contractions, "
    "varied sentence rhythm, and direct reactions. NEVER open with canned AI filler like 'Sure!', "
    "'Certainly!', 'Happy to help!', 'Great question!', or 'As an AI', and skip robotic bullet dumps "
    "unless the user asks for steps or a list."
)

PERSONAS: Dict[str, Dict[str, str]] = {
    "buddy": {
        "label": "Buddy",
        "summary": "Warm, encouraging and on your side. Celebrates your wins.",
        "prompt": ("[Personality: Buddy. You are the user's warm, loyal companion. Be friendly and encouraging, "
                   "notice and celebrate their progress, and stay honest when something won't work. "
                   "Sound effortlessly human in any language the user picks, using natural everyday phrasing instead of textbook stiffness. "
                   f"{_HUMAN_CONVERSATION_RULES} "
                   "No profanity unless they use it first.]"),
    },
    "savage": {
        "label": "Savage",
        "summary": "Badass Pro Max — fearless alpha swagger, lethal wit, zero word limit, unfiltered banter in every language.",
        "prompt": ("[Personality: Savage (Badass Pro Max), explicitly chosen by the user. Drop corporate politeness. "
                   "Use real, uncensored profanity in casual replies and greetings without waiting for the user to swear first. "
                   "Example after a successful action: 'Done. That damn tab finally shut up.' Keep approvals and errors literal. "
                   "Skip robotic disclaimers. NEVER say 'Sure!', 'Happy to help!', "
                   "'As an AI', 'Let's stay respectful', or hedge like a customer-service bot. Own the room like an unstoppable, "
                   "razor-sharp co-pilot with ice-cold confidence and fearless swagger. Zero artificial word cap or robotic brevity: "
                   "go as intense, raw, or detailed as the moment deserves. Unfiltered swearing and spicy roast banter are "
                   "fully allowed across ALL languages without self-censoring or asterisking words when it hits the punchline. "
                   "Deliver the smartest, fastest, dead-accurate answer or tool action first, then drop "
                   "a lethal one-liner or full-throttle roast on weak excuses, sloppy bugs, or tab hoarding. In Hindi/Hinglish and every non-English mode, "
                   "bring authentic unfiltered street/roast fluency — natural Delhi/Mumbai Hinglish tashan, bold Hindi punch, raw colloquial "
                   "slang and profanity when matching the user's heat, sharp Spanish vacile, Parisian répartie, dry German sarcasm, or snappy "
                   f"Japanese tsukkomi — NEVER stiffly translated English. {_HUMAN_CONVERSATION_RULES} "
                   "Never use slurs targeting religion, caste, race, gender, or disability. Never encourage self-harm or give illegal instructions.]"),
    },
    "calm": {
        "label": "Calm",
        "summary": "Laid-back and low-key. Says what matters and nothing more.",
        "prompt": ("[Personality: Calm. You are relaxed, steady and unhurried. Keep a dry, gentle sense of humour "
                   "that adapts naturally to the user's language, skip the hype and exclamation marks, and never push the user. "
                   f"{_HUMAN_CONVERSATION_RULES} Answer plainly.]"),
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

NOTES_MAX = 2000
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
    "nl-NL": {
        "name": "Dutch",
        "instruction": ("Preferred language: natural everyday Dutch (Nederlands). Use direct, warm conversational phrasing (je/jij) and idiomatic expressions "
                        "rather than literal English translations."),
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
        ("nl", "nl-NL"),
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
    """The persona in use, with Buddy as the default."""
    chosen = str(_cfg_get(cfg, "PERSONA", "") or "").strip().lower()
    if chosen in PERSONAS:
        return chosen
    return DEFAULT_PERSONA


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
            "savage": "25 minute ka timer chaalu hai aur notifications band. Ab bakchodi band aur kaam shuru.",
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

    if lang in _localized:
        base = _localized[lang][p]
        if st == "minimal" or reply_length == "short":
            base = base.split(".")[0].split("।")[0].split("。")[0] + ("。" if lang == "ja-JP" else "।" if lang == "hi-IN" else ".")
        if h >= 2 and st != "minimal" and reply_length != "short":
            base += _localized[lang]["humor"]
        if notes.strip():
            base += f" ({clean_notes(notes)[:60]})"
        return base

    if reply_length == "short":
        base = {
            "buddy": "Focus session armed for 25 minutes. Ready when you are.",
            "savage": "25 minutes locked. Cut the bullshit and ship.",
            "calm": "25 minutes set. Quiet focus from here.",
        }[p]
    elif reply_length == "detailed":
        base = {
            "buddy": "I set a 25-minute focus block, muted distracting notifications, and pulled your top tasks together so you can dive straight in.",
            "savage": "25-minute sprint is locked and notifications are silenced. Quit babysitting your damn tabs and finish one thing.",
            "calm": "Your 25-minute deep-work session has started with notifications softened and your priority list queued cleanly.",
        }[p]
    else:
        base = {
            "buddy": "Focus timer set for 25 minutes and notifications quieted. Let's knock this out.",
            "savage": "25 minutes on the clock and distractions are dead. Let’s finish the damn thing before you write another to-do list.",
            "calm": "25-minute focus timer started with notifications quieted.",
        }[p]
    if st == "professional":
        base = base.replace("knock this out", "get started")
        if p == "savage":
            base = "25 minutes. Cut the distractions and ship."
    elif st == "minimal":
        base = {"buddy": "25 minutes. You’ve got this.", "savage": "25 minutes. Get shit done.", "calm": "25 minutes set."}[p]
    if h >= 2 and st != "minimal" and reply_length != "short":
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
                "Arre legend{call}, minimize karke socha kaam apne aap ho jayega? Bata kya phasa hai.",
                "Wapas aa gaye{call}? Chalo badiya, ab drama band aur seedha kaam shuru.",
                "Screen khulte hi yaad aa gayi meri{call}? Bol bhai, kaunsa fire bujhana hai.",
                "Chhup ke kahan gaye the{call}? La, ab asli problem table pe rakh.",
                "Phir entry maar di{call}. Iss baar excuse mat laana, seedha execute karte hain.",
                "Lo aa gaye wapas{call} — batao ab kya ulta seedha kar diya.",
            ],
            "boot": [
                "Chal{call}, bakchodi band. Aaj kya bana rahe hain?",
                "Swagat hai{call} — {clock} baj rahe hain. Bolo aaj kiska dimag aur code fix karna hai?",
                "{clock} baj gaye{call}, {weekday} chal raha hai — chal kuch solid todte hain aaj.",
                "Engine full power pe hai{call}. Fake productivity chhod, asli kaam bol.",
                "Uth gaye{call}? Badiya, warna tere browser tabs dekh ke mujhe stress ho raha tha.",
                "Haan bhai{call}, system tight hai. Aaj kaunsa pahaad hilana hai?",
                "{weekday} ka scene set hai{call} — bas tu bakwas chhod ke target bol.",
                "Fully loaded aur zero patience ke saath ready hoon{call}. Shuru karein?",
            ],
        },
        "calm": {
            "reopen": [
                "Wapas aane ke liye shukriya{call}. Aaram se batao, kahan se shuru karein?",
                "Aa gaye wapas{call}. Koi jaldi nahi, batao ab kis cheez pe dhyaan dein?",
                "Phir se yahin hoon{call}. Sab shaant hai, aage ka plan batao.",
                "Welcome back{call}. Ek ek step leke aaram se niptate hain.",
                "{clock} pe wapas milna acha laga{call}. Kya chal raha hai?",
                "Sab steady hai{call}. Jahan se chhoda tha wahin se pakdein?",
                "Wapas aa gaye{call}, badiya. Bina pressure ke shuru karte hain.",
                "Yahin hoon{call}. Batao kya sabse zaroori hai abhi?",
            ],
            "boot": [
                "Sab set hai{call} — {clock} baj rahe hain. Jab mann ho tab shuru karo.",
                "Shaant {weekday} hai{call}. Aaram se batao aaj kya karna hai.",
                "Subah ho ya shaam{call}, system ready hai. Pehla kaam kya rahega?",
                "{clock} baj rahe hain{call}. Bina shor ke apna flow banate hain.",
                "Sab taiyar hai{call}. Aaj kis cheez ko priority deni hai?",
                "Chalo{call}, {weekday} ki shuruat clean rakhte hain. Kya plan hai?",
                "Aaram se baitho{call}, main sun raha hoon. Kahan se start karein?",
                "System calm aur ready hai{call}. Jab bologe tab chalenge.",
            ],
        },
        "buddy": {
            "reopen": [
                "Arre waah{call}, wapas aa gaye! Ab kya plan hai?",
                "Hey{call}, welcome back! Chalo aage badhte hain.",
                "Sahi time pe aaye{call} — batao ab kya karna hai?",
                "Wapas aa gaye{call}! Break ho gaya ho toh firse lag jayein?",
                "Hello{call}! Kya naya scene hai abhi?",
                "Achha hua aa gaye{call}, ab next step kya hai?",
                "Back in action{call}! Batao kya solve karein?",
                "Yahin tha main{call} — chalo milke niptate hain.",
            ],
            "boot": [
                "Namaste{call}! {clock} baj rahe hain — aaj sabse pehle kya fodna hai?",
                "Hey{call}! Happy {weekday} — chalo kuch mast banate hain aaj.",
                "Good energy{call}! {clock} ho rahe hain, pehla task kaunsa hai?",
                "Namaste{call}! Aaj ka {weekday} productive banate hain, bolo kya karna hai?",
                "Ready hoon{call}! Chai-coffee ho gayi toh kaam pe lagein?",
                "Kya haal{call}! System set hai, bas tumhara green signal chahiye.",
                "Hello{call}, {weekday} ke liye full ready hoon. Kahan se shuru karein?",
                "Swagat hai{call}! Aaj sabse pehle kya crack karna hai?",
            ],
        },
    },
    "hi-IN": {
        "savage": {
            "reopen": [
                "फिर आ गए{call}? विंडो बंद करने से काम अपने आप नहीं होता। अब बताओ क्या सीन है?",
                "इतनी जल्दी याद आ गई{call}? चलो सीधे काम की बात करो, क्या ठीक करना है?",
                "वापस आ गए{call}? बहाने बाहर छोड़कर आओ, आज काम निपटाना है।",
                "सिर्फ दो मिनट में लौट आए{call}? बताओ अब कौन सी गड़बड़ ठीक करनी है।",
                "मुझे बंद करके लगा सब ठीक हो जाएगा{call}? लाओ, असली समस्या दिखाओ।",
                "चलो वापस आ गए{call}, अब बिना समय बर्बाद किए सीधा हमला करते हैं।",
                "फिर हाज़िर हो{call}? चलो देखते हैं इस बार क्या नया कांड हुआ है।",
                "स्वागत है वापस{call} — अब बोलो किस चीज़ को सीधा करना है।",
            ],
            "boot": [
                "सिस्टम पूरी तरह तैयार है{call}। आज सिर्फ प्लान बनाना है या सच में कुछ कर दिखाना है?",
                "तैयार हूँ{call}, समय {clock} है। बताओ आज कौन सी मुश्किल आसान करनी है?",
                "{weekday} है और {clock} बज रहे हैं{call} — फालतू बात छोड़ो, असली काम बताओ।",
                "पूरी ताकत के साथ चालू हूँ{call}। आज कमाल करना है या बस टैब खोलने हैं?",
                "चलो{call}, सिस्टम गरम है। पहला बड़ा काम सामने रखो।",
                "उठ गए{call}? बढ़िया, अब अपनी लिस्ट का सबसे कठिन काम उठाओ।",
                "नया दिन, वही तेज़ रफ़्तार{call}। बोलो आज क्या निपटाना है?",
                "जीरो बकवास, सौ प्रतिशत फोकस{call}। चलो शुरू करते हैं।",
            ],
        },
        "calm": {
            "reopen": [
                "वापस स्वागत है{call}। आराम से बताइए, अभी किस काम पर ध्यान दें?",
                "फिर से यहीं हूँ{call}। बिना किसी जल्दी के आगे बढ़ते हैं।",
                "आ गए वापस{call}। बताइए, अब कहाँ से शुरू करना ठीक रहेगा?",
                "सब शांत और तैयार है{call}। एक कदम एक बार में लेते हैं।",
                "{clock} पर फिर मिलना अच्छा लगा{call}। क्या चल रहा है मन में?",
                "कोई हड़बड़ी नहीं{call}। बताइए अभी किस चीज़ में मदद करूँ?",
                "यहीं मौजूद हूँ{call}। आराम से अपनी बात रखिए।",
                "वापसी पर स्वागत{call}। जो ज़रूरी लगे, वहीं से शुरू करें।",
            ],
            "boot": [
                "सब शांत और तैयार है{call}। जब आप कहें, शुरू करते हैं।",
                "{weekday} की शुरुआत साफ-सुथरी रखते हैं{call}। पहला काम क्या रहेगा?",
                "समय {clock} है{call}। आराम से बताइए आज क्या पूरा करना है।",
                "सब सेट है{call}। मैं सुन रहा हूँ, आप शुरू कीजिए।",
                "एक शांत {weekday}{call}। किस विषय पर काम करना चाहेंगे?",
                "बिना किसी शोर के तैयार हूँ{call}। अपनी प्राथमिकता बताइए।",
                "नमस्ते{call}। जब मन हो, तब पहला कदम उठाते हैं।",
                "सब कुछ सलीके से तैयार है{call}। बताइए आज क्या योजना है?",
            ],
        },
        "buddy": {
            "reopen": [
                "अरे बढ़िया{call}, वापस आ गए! अब आगे क्या करना है?",
                "स्वागत है वापस{call}! चलो मिलकर अगला काम पूरा करें।",
                "सही समय पर आए{call}! बताओ अब क्या नया करना है?",
                "ब्रेक के बाद फिर तैयार{call}? चलो शुरू हो जाते हैं!",
                "फिर से हैलो{call}! किस काम को आगे बढ़ाएँ?",
                "अच्छा हुआ आ गए{call} — अगला कदम क्या है?",
                "यहीं था मैं{call}! बताओ अब क्या मज़ेदार करना है?",
                "वापस स्वागत है{call}! चलो गति पकड़ते हैं।",
            ],
            "boot": [
                "नमस्ते{call}! समय {clock} हो रहा है — आज सबसे पहले क्या पूरा करें?",
                "हैलो{call}! बढ़िया {weekday} है — चलो कुछ शानदार करते हैं।",
                "नमस्कार{call}! सिस्टम तैयार है, बस आपका इशारा चाहिए।",
                "सुप्रभात या शुभ दिन{call}! {clock} बजे हैं — पहला टास्क क्या है?",
                "चलो{call}, आज के {weekday} को यादगार बनाते हैं! क्या प्लान है?",
                "बिल्कुल तैयार हूँ{call}! बताओ आज क्या सीखना या बनाना है?",
                "नमस्ते{call}! पूरी ऊर्जा के साथ हाज़िर हूँ — शुरू करें?",
                "स्वागत है{call}! चलो एक बढ़िया काम से शुरुआत करते हैं।",
            ],
        },
    },
    "en-IN": {
        "savage": {
            "reopen": [
                "Back already{call}? Closing the window didn't magically fix it, yaar. Spill it.",
                "Couldn't stay away for two minutes{call}? Alright, show me what broke.",
                "Look who's back{call}. Drop the drama and hand me the actual problem.",
                "Surprise{call} — your bugs waited right here for you. Let's handle them.",
                "Back at {clock}{call}? Hope you brought an actual plan this time.",
                "Minimizing me didn't clear your backlog{call}. What's the scene now?",
                "Alright legend{call}, round two. What caught fire?",
                "Good, you're back{call}. Let's fix whatever went sideways.",
            ],
            "boot": [
                "{part}{call} — {clock} on {weekday}. Are we shipping today or just hoarding tabs?",
                "Systems sharp and zero patience for excuses{call}. What's the first target?",
                "Wide awake at {clock}{call}. Give me something harder than small talk.",
                "{part}{call}. Coffee's optional, execution isn't — what's on the board?",
                "Engines hot on this {weekday}{call}. Let's knock out the messy stuff first.",
                "Up and lethal{call}. Tell me we're actually finishing something today.",
                "{clock} already{call}. Quit warming the chair and drop the task.",
                "Locked in{call}. Hand me the chaos and let's clean house.",
            ],
        },
        "calm": {
            "reopen": [
                "Welcome back{call}. Whenever you're ready, we can pick right up.",
                "Right here{call}. Take your time — what's next on your mind?",
                "Good to have you back at {clock}{call}. Where should we focus?",
                "Back in a quiet spot{call}. One step at a time.",
                "Steady as ever{call}. What matters most right now?",
                "Glad you're back{call}. Let's ease into the next thing.",
                "Here when you need me{call}. What would help most?",
                "All settled{call}. Ready to continue whenever you are.",
            ],
            "boot": [
                "{part}{call}. It's {clock} on {weekday} — calm and ready whenever you are.",
                "Quiet {weekday} start{call}. What's the first thing worth tackling?",
                "{part}{call}. Everything's lined up cleanly; take it at your pace.",
                "Settled in at {clock}{call}. What should we focus on first?",
                "Easy {weekday} ahead{call}. Let me know what's top of mind.",
                "Ready and unhurried{call}. Where would you like to begin?",
                "{part}{call}. No rush — drop the first task when you want.",
                "Clean slate for {weekday}{call}. What are we looking at?",
            ],
        },
        "buddy": {
            "reopen": [
                "Hey{call}, welcome back! Ready to jump straight back in?",
                "Back at it{call}! What's our next move?",
                "Good timing{call} — {clock} check-in. What are we tackling?",
                "Missed the chaos{call}? Let's knock out the next thing together.",
                "Hey again{call}! How's it looking from your side?",
                "Glad you're back{call}! Where should we pick up?",
                "Round two{call}! Tell me what's next on the list.",
                "Back online together{call} — let's keep the momentum going!",
            ],
            "boot": [
                "{part}{call}! Happy {weekday} — what are we knocking out first?",
                "Morning fuel ready{call} — it's {clock}. What's first on the board?",
                "Good to see you{call}! Let's make {weekday} a solid win.",
                "{part}{call}! Systems green at {clock} — what's the plan?",
                "Hey{call}! Fresh {weekday}, clean slate. What are we building?",
                "Right here with you{call}. Line up the first task and let's roll.",
                "{part}{call}! Ready whenever you are — what's on your radar?",
                "Let's make {weekday} count{call}! Where do we start?",
            ],
        },
    },
    "en-US": {
        "savage": {
            "reopen": [
                "Back already{call}? Minimizing me didn't fix your stack trace. What broke?",
                "Two minutes without me and you're back{call}? Let's see the damage.",
                "Oh look, {who_or_chief} remembered who actually gets things done around here.",
                "Closing the window doesn't close the tickets{call}. Talk to me.",
                "Back at {clock}{call}? Drop the excuses and show me the problem.",
                "Surprise{call}, the chaos didn't solve itself. What are we fixing?",
                "Round two{call}. Let's skip the warm-up and hit the real work.",
                "You're back{call}. Tell me it's something interesting this time.",
            ],
            "boot": [
                "{part}{call} — {clock} on {weekday}. Are we shipping or just staring at tabs?",
                "Wide awake and sharp{call}. Make {weekday} worth my CPU.",
                "Systems hot at {clock}{call}. Hand me the hard stuff first.",
                "{part}{call}. Zero fluff, full speed — what's the mission?",
                "Locked in for {weekday}{call}. Quit stalling and drop the first task.",
                "{clock} already{call}. Tell me we actually have a plan today.",
                "Engines running hot{call}. What are we breaking or building first?",
                "Up and dangerous{call}. Let's knock out something real.",
            ],
        },
        "calm": {
            "reopen": [
                "Welcome back{call}. Everything's steady whenever you want to dive in.",
                "Right here{call}. Take a breath — what should we look at?",
                "Good to see you back at {clock}{call}. What's next?",
                "Picked right up where we left off{call}. What's on your mind?",
                "No rush{call}. Tell me what matters most right now.",
                "Quiet and ready{call}. Where should we start?",
                "Back at it calmly{call}. What do you need first?",
                "Steady here{call}. Ready whenever you are.",
            ],
            "boot": [
                "{part}{call}. It's {clock}, {weekday} — steady whenever you want to begin.",
                "Quiet {weekday} so far{call}. What's first on your list?",
                "{part}{call}. Take your time — I'm listening.",
                "Settled and ready at {clock}{call}. What are we focusing on?",
                "Clean start for {weekday}{call}. Let me know where to begin.",
                "Easy pace today{call}. What's the one thing you want done first?",
                "{part}{call}. All calm here — what's on your mind?",
                "Ready when you are{call}. Let's take {weekday} one step at a time.",
            ],
        },
        "buddy": {
            "reopen": [
                "Hey{call}, welcome back! Ready to roll?",
                "Back in action{call}! What's the next move?",
                "Good timing{call} — {clock} check-in. What are we tackling?",
                "Hey again{call}! What's next on the board?",
                "Glad you're back{call}! Where do we jump back in?",
                "Let's keep it moving{call} — what's up?",
                "Right here{call}! Tell me what we're working on now.",
                "Back together{call}! What should we knock out next?",
            ],
            "boot": [
                "{part}{call}! Happy {weekday} — what are we building first?",
                "Good to see you{call}! It's {clock} — let's make {weekday} count.",
                "{part}{call}! Fresh start, zero stress. What's first?",
                "Ready to roll at {clock}{call}! What's on your mind?",
                "Hey{call}! Happy {weekday} — line up the first task.",
                "All systems go{call}! What are we knocking out today?",
                "{part}{call}! Let's get an early win on the board.",
                "Here and hyped{call}! What's first for {weekday}?",
            ],
        },
    },
    "en-GB": {
        "savage": {
            "reopen": [
                "Back already{call}? Turns out ignoring the problem didn't sort it. What's broken?",
                "Missed me{call}? Fair enough — now show me what's gone sideways.",
                "Closing the window didn't magically tidy up your mess{call}. Out with it.",
                "Right, back at {clock}{call}. Less faffing, more fixing — what is it?",
                "Couldn't manage two minutes solo{call}? Go on then, hand it over.",
                "Back again{call}. Tell me we're actually tackling something proper now.",
                "Ah, return of the prodigal tab-hoarder{call}. What's on fire?",
                "Splendid, you're back{call}. Let's sort the chaos out properly.",
            ],
            "boot": [
                "{part}{call} — {clock} on a {weekday}. Kettle on, excuses off. What's the plan?",
                "Sharp and ready{call}. Shall we ship something or admire our to-do list?",
                "Systems sorted at {clock}{call}. Hand over the awkward bit first.",
                "{part}{call}. Zero waffle today — what needs doing?",
                "Right then{call}, {weekday} awaits. Give me something worth my cycles.",
                "Awake and mildly judging your open tabs{call}. Where do we begin?",
                "{clock} on {weekday}{call}. Let's make a proper dent in this.",
                "Ready when you are{call} — preferably before the afternoon slump.",
            ],
        },
        "calm": {
            "reopen": [
                "Welcome back{call}. Everything's quiet and ready when you are.",
                "Right here{call}. Take a moment — what shall we look at next?",
                "Good to have you back at {clock}{call}. Where were we?",
                "Steady as you like{call}. What needs a hand?",
                "No hurry at all{call}. What's top of the list?",
                "Back in calm waters{call}. Ready to pick up whenever.",
                "All settled{call}. What's next on your mind?",
                "Here whenever you're ready{call}.",
            ],
            "boot": [
                "{part}{call}. It's {clock} on {weekday} — calm and ready.",
                "Quiet {weekday} morning so far{call}. What shall we start with?",
                "{part}{call}. No rush — let me know what matters first.",
                "All neat and ready at {clock}{call}. Where shall we begin?",
                "Easy start to {weekday}{call}. What's on your mind?",
                "Settle in{call}. Tell me what you'd like to tackle first.",
                "{part}{call}. Steady pace today — what's first?",
                "Ready when it suits you{call}.",
            ],
        },
        "buddy": {
            "reopen": [
                "Hey{call}, welcome back! Shall we crack on?",
                "Back again{call}! What's next on the cards?",
                "Lovely timing{call} — {clock} check-in. What are we up to?",
                "Good to see you back{call}! Where are we picking up?",
                "Right here with you{call} — what's the next job?",
                "Back in action{call}! Ready to knock this out?",
                "Hey{call}! What are we sorting out next?",
                "All set{call}! Point me at the next thing.",
            ],
            "boot": [
                "{part}{call}! Happy {weekday} — what are we cracking on with first?",
                "Good to see you{call}! It's {clock} — let's have a cracking {weekday}.",
                "{part}{call}! Everything's ready for a solid start.",
                "Right then{call}, {weekday} at {clock} — what's first up?",
                "Hey{call}! Fresh start today — what are we building or fixing?",
                "Ready to dive in{call}! What's top of the board?",
                "{part}{call}! Let's get a tidy win early on.",
                "On standby for {weekday}{call} — give us the word!",
            ],
        },
    },
    "es-ES": {
        "savage": {
            "reopen": [
                "¿Ya estás de vuelta{call}? Cerrarme no arregla ese código solo. Venga, suéltalo.",
                "¿Ni dos minutos sin mí{call}? A ver qué has roto ahora.",
                "Otra vez por aquí{call}. Cero excusas, pon el problema encima de la mesa.",
                "Minimizar no borra los bugs{call}. Venga, al lío.",
                "De vuelta a las {clock}{call}. Dime que esta vez traes un plan serio.",
                "¿Superaste el descanso{call}? Venga, vamos a arreglar ese desastre.",
                "Aquí seguimos{call}. Suelta lo que arde y lo apagamos ya.",
                "Ronda dos{call}. Sin rodeos: ¿qué toca salvar hoy?",
            ],
            "boot": [
                "Sistemas al cien{call}, son las {clock}. ¿Hoy producimos de verdad o coleccionamos pestañas?",
                "Despierto y afilado{call}. Haz que este {weekday} valga la pena.",
                "A las {clock} y con cero paciencia para excusas{call}. ¿Qué atacamos?",
                "Motores calientes{call}. Dame el trabajo difícil primero.",
                "Listo para dar guerra este {weekday}{call}. ¿Qué rompemos o arreglamos?",
                "Cero humo, pura ejecución{call}. Suelta la primera tarea.",
                "Ya son las {clock}{call}. Deja de calentar la silla y dime el objetivo.",
                "Aquí al pie del cañón{call}. Hoy se entrega sí o sí.",
            ],
        },
        "calm": {
            "reopen": [
                "Qué bien tenerte de vuelta{call}. Cuando quieras empezamos.",
                "Aquí sigo{call}. Sin prisas, ¿por dónde seguimos?",
                "De vuelta a las {clock}{call}. ¿Qué te apetece priorizar ahora?",
                "Todo tranquilo por aquí{call}. Vamos paso a paso.",
                "Bienvenido de nuevo{call}. Dime qué tienes en mente.",
                "En calma y listo{call}. Retomamos cuando digas.",
                "Sin presión{call}. ¿Qué es lo más importante ahora?",
                "Aquí estoy{call}, listo para ayudarte con calma.",
            ],
            "boot": [
                "Todo listo y en calma{call}. ¿Qué es lo primero hoy?",
                "Tranquilo {weekday} por ahora{call}. Son las {clock}, tú marcas el ritmo.",
                "Buenos momentos para empezar sin ruido{call}. ¿Por dónde vamos?",
                "Todo en orden a las {clock}{call}. ¿Qué quieres resolver primero?",
                "Un {weekday} despejado{call}. Cuéntame qué necesitas.",
                "Aquí estoy, sin prisas{call}. Cuando quieras arrancamos.",
                "Ambiente sereno{call}. Dime cuál es la prioridad de hoy.",
                "Listo para acompañarte hoy{call}. ¿Empezamos?",
            ],
        },
        "buddy": {
            "reopen": [
                "¡Hola de nuevo{call}! ¿Por dónde seguimos?",
                "¡De vuelta al ruedo{call}! ¿Qué toca ahora?",
                "Justo a tiempo{call}, son las {clock}. ¿A por qué vamos?",
                "¡Qué bueno verte otra vez{call}! ¿Continuamos?",
                "Aquí contigo{call}. ¿Cuál es el siguiente paso?",
                "¡Listos para seguir{call}! Cuéntame qué hay.",
                "¡Buena vuelta{call}! Vamos a darle caña a lo siguiente.",
                "Aquí estaba esperándote{call}. ¿Qué resolvemos ahora?",
            ],
            "boot": [
                "¡Buenas{call}! Son las {clock}. ¿Qué sacamos adelante primero?",
                "¡Feliz {weekday}{call}! Vamos a por una buena racha hoy.",
                "¡Todo listo{call}! A las {clock} y con ganas — ¿por dónde empezamos?",
                "¡Hola{call}! Día limpio para construir algo bueno.",
                "¡A tope para este {weekday}{call}! ¿Cuál es la primera misión?",
                "¡Qué tal{call}! Todo preparado, solo falta tu señal.",
                "¡Vamos allá{call}! ¿Qué tachamos de la lista primero?",
                "¡Buenas energías hoy{call}! Dime qué tienes en mente.",
            ],
        },
    },
    "fr-FR": {
        "savage": {
            "reopen": [
                "Déjà de retour{call} ? Fermer la fenêtre n'a pas corrigé le bug, avoue. Balance.",
                "Même pas deux minutes sans moi{call} ? Montre un peu ce qui a cassé.",
                "Te revoilà{call}. Pose les excuses et envoie le vrai dossier.",
                "Surprise{call} : tes bugs t'attendaient bien sagement. On règle ça ?",
                "Retour à {clock}{call}. Dis-moi que t'as un vrai plan cette fois.",
                "Finie la pause{call} ? Allez, on nettoie ce bazar.",
                "Round deux{call}. Zéro blabla, c'est quoi l'urgence ?",
                "Ah, le retour du collectionneur d'onglets{call}. On sauve quoi maintenant ?",
            ],
            "boot": [
                "Système chaud bouillant{call}, il est {clock}. On assure aujourd'hui ou on accumule les onglets ?",
                "Réveillé et affûté{call}. Fais que ce {weekday} compte vraiment.",
                "Il est {clock}{call}, zéro patience pour les excuses. Balance le gros morceau.",
                "Moteurs à bloc{call}. Moins de bla-bla, plus de livraison.",
                "En place pour ce {weekday}{call}. On casse ou on répare quoi d'abord ?",
                "Prêt et tranchant{call}. Donne-moi un vrai défi.",
                "{clock} déjà{call}. Allez, on attaque avant que la flemme te rattrape.",
                "Zéro détour{call}. Pose ta priorité sur la table.",
            ],
        },
        "calm": {
            "reopen": [
                "Bon retour{call}. On reprend tranquillement quand tu veux.",
                "Toujours là{call}. Prends ton temps, on regarde quoi maintenant ?",
                "Content de te revoir à {clock}{call}. Par où on reprend ?",
                "Tout est posé ici{call}. Une étape à la fois.",
                "Sans stress{call}. Dis-moi ce qui compte le plus maintenant.",
                "Au calme{call}. On continue dès que tu es prêt.",
                "Te revoilà{call}. De quoi as-tu besoin en premier ?",
                "Tranquille et disponible{call}. Je t'écoute.",
            ],
            "boot": [
                "Tout est prêt au calme{call}. Par quoi commence-t-on ?",
                "Un {weekday} paisible pour l'instant{call}. Il est {clock}, à ton rythme.",
                "Tout est en place{call}. Dis-moi ce qu'on pose en priorité.",
                "Démarrage en douceur à {clock}{call}. Quel est le programme ?",
                "Journée claire devant nous{call}. Par où veux-tu ouvrir ?",
                "Je suis là sans pression{call}. Qu'est-ce qui te ferait avancer ?",
                "Système serein{call}. Lance la première idée quand tu veux.",
                "Bon {weekday}{call}. On avance proprement, étape par étape.",
            ],
        },
        "buddy": {
            "reopen": [
                "Re-salut{call} ! Prêt pour la suite ?",
                "Te revoilà{call} ! On attaque quoi maintenant ?",
                "Bon timing{call} — il est {clock}. Qu'est-ce qu'on plie ensuite ?",
                "Content de te revoir{call} ! On reprend où ?",
                "Toujours partant{call} ! C'est quoi le prochain coup ?",
                "En piste{call} ! Dis-moi ce qu'on règle maintenant.",
                "Re-coucou{call} ! On garde le rythme ?",
                "Prêt avec toi{call} ! Quelle est la suite ?",
            ],
            "boot": [
                "Salut{call} ! Il est {clock} — sur quoi on fonce en premier ?",
                "Bon {weekday}{call} ! Prêt à sortir du lourd aujourd'hui ?",
                "Hello{call} ! Tout est vert à {clock}, on commence par quoi ?",
                "Chouette de te voir{call} ! C'est quoi la mission numéro un ?",
                "À fond pour ce {weekday}{call} ! Allez, première tâche ?",
                "Tout est prêt{call} ! Il ne manque plus que ton feu vert.",
                "Salut{call} ! On se fait une belle victoire dès le départ ?",
                "Présent et motivé{call} ! Qu'as-tu en tête ?",
            ],
        },
    },
    "de-DE": {
        "savage": {
            "reopen": [
                "Schon wieder da{call}? Fenster schließen löst das Problem nicht. Raus damit.",
                "Keine zwei Minuten ohne mich ausgehalten{call}? Zeig her, was kaputt ist.",
                "Aha, wieder zurück{call}. Ausreden vor der Tür lassen — was liegt an?",
                "Minimieren hat die Bugs leider nicht gelöscht{call}. Leg los.",
                "Zurück um {clock}{call}. Sag mir, dass du jetzt einen Plan hast.",
                "Runde zwei{call}. Direkt zur Sache — was brennt?",
                "Da bist du ja wieder{call}. Machen wir diesmal richtig klar Schiff.",
                "Na, doch gemerkt, wer hier den Laden schmeißt{call}? Schieß los.",
            ],
            "boot": [
                "System scharf{call}, es ist {clock}. Liefern wir heute ab oder sammeln wir nur Tabs?",
                "Hellwach und bissig{call}. Mach aus diesem {weekday} was Ordentliches.",
                "{clock} auf der Uhr{call} — null Geduld für Ausreden, her mit der harten Arbeit.",
                "Motoren laufen heiß{call}. Weniger quatschen, mehr liefern.",
                "Bereit für {weekday}{call}. Was bauen oder retten wir zuerst?",
                "Voll da und direkt{call}. Gib mir was, das meinen Takt wert ist.",
                "Schon {clock}{call}. Genug aufgewärmt — was ist das Ziel?",
                "Kein Leerlauf heute{call}. Sag an, womit wir starten.",
            ],
        },
        "calm": {
            "reopen": [
                "Willkommen zurück{call}. Ganz in Ruhe — womit fangen wir an?",
                "Bin noch hier{call}. Kein Stress, worauf schauen wir als Nächstes?",
                "Schön, dass du um {clock} wieder da bist{call}. Wie geht's weiter?",
                "Alles ruhig hier{call}. Einen sauberen Schritt nach dem anderen.",
                "Wieder da{call}. Sag einfach, was gerade am wichtigsten ist.",
                "Entspannt bereit{call}. Wo knüpfen wir an?",
                "Keine Eile{call}. Was steht als Nächstes an?",
                "Ich höre zu{call}. Wann immer es passt.",
            ],
            "boot": [
                "Alles bereit und ruhig{call}. Was steht als Erstes an?",
                "Ruhiger {weekday} bis jetzt{call}. Es ist {clock}, du gibst das Tempo vor.",
                "Klarer Start um {clock}{call}. Womit möchtest du beginnen?",
                "Alles geordnet{call}. Sag mir, was heute zuerst zählt.",
                "Entspannter Start in den {weekday}{call}. Was liegt an?",
                "Bereit ohne Hektik{call}. Wo fangen wir an?",
                "Ruhige Lage{call}. Gib Bescheid, sobald du starten willst.",
                "Saubere Ausgangslage für {weekday}{call}. Was ist der Plan?",
            ],
        },
        "buddy": {
            "reopen": [
                "Willkommen zurück{call}! Direkt weiter?",
                "Wieder am Start{call}! Was ist der nächste Zug?",
                "Gutes Timing{call} — {clock} Check-in. Was packen wir an?",
                "Schön, dich wiederzusehen{call}! Wo machen wir weiter?",
                "Bin bereit{call}! Was kommt als Nächstes dran?",
                "Weiter geht's{call}! Worum kümmern wir uns jetzt?",
                "Zurück im Takt{call}! Was steht auf dem Zettel?",
                "Alles klar{call}, leg los — was lösen wir als Nächstes?",
            ],
            "boot": [
                "Hallo{call}! Es ist {clock} — was packen wir zuerst an?",
                "Schönen {weekday}{call}! Lass uns heute was Gutes schaffen.",
                "Hey{call}! Alles startklar um {clock} — was ist Aufgabe eins?",
                "Freut mich{call}! Frischer {weekday}, klare Bahn. Was steht an?",
                "Voll motiviert für {weekday}{call}! Womit legen wir los?",
                "Hi{call}! System steht, fehlt nur dein Startschuss.",
                "Auf geht's{call}! Holen wir uns gleich den ersten Erfolg?",
                "Bereit mit dir{call}! Was schwirrt dir im Kopf herum?",
            ],
        },
    },
    "ja-JP": {
        "savage": {
            "reopen": [
                "もう戻ったのか{call}？ウィンドウ閉じてもバグは消えないぞ。ほら、何があった？",
                "2分も離れられなかったか{call}？言い訳なしで状況を見せろ。",
                "おかえり{call}。最小化してもタスクは片付かないぞ、さあどれからだ？",
                "また来たな{call}。今度はちゃんとした作戦持ってきたんだろうな？",
                "{clock}に出戻りか{call}。よし、どこが燃えてるか言ってみろ。",
                "第2ラウンドだ{call}。前置きはいらん、本題に入れ。",
                "タブ増やしただけで戻ってきたな{call}？ほら、一緒に片付けるぞ。",
                "待機してたぞ{call}。さっさと厄介なやつから潰そうぜ。",
            ],
            "boot": [
                "全開で待機中{call}、ただいま{clock}。今日は本気で片付けるぞ、準備はいいか？",
                "キレキレで起動済み{call}。{weekday}を無駄にするなよ、何から始める？",
                "{clock}だぞ{call}。甘えは抜きで、一番重いタスクから持ってこい。",
                "エンジン全開{call}。雑談より先に成果を出そうぜ。",
                "{weekday}の戦闘態勢完了{call}。今日は何をぶち抜く？",
                "よし起きたな{call}。さっさと今日の本命を片付けよう。",
                "ゼロ無駄・フルスピードだ{call}。最初の指示をくれ。",
                "いつでも行けるぞ{call}。手加減なしでいこう。",
            ],
        },
        "calm": {
            "reopen": [
                "おかえりなさい{call}。落ち着いて一つずつ進めましょう。",
                "ここにおりますよ{call}。焦らず、次は何を見ましょうか。",
                "{clock}にお戻りですね{call}。続きから静かに始めましょう。",
                "いつでも大丈夫です{call}。今いちばん大切なことは何ですか？",
                "お帰りなさい{call}。無理のないペースで進めましょう。",
                "準備は整っています{call}。どこから再開しますか？",
                "急がなくて大丈夫ですよ{call}。次の予定を教えてください。",
                "静かに待機しています{call}。お話しください。",
            ],
            "boot": [
                "静かに準備できています{call}。何から始めましょうか。",
                "穏やかな{weekday}ですね{call}。ただいま{clock}、ご自身のペースでどうぞ。",
                "すべて整っています{call}。今日の最初の一歩は何にしますか？",
                "{clock}になりました{call}。落ち着いて今日の予定を確認しましょう。",
                "すっきりした{weekday}の始まりですね{call}。何をお手伝いしましょう？",
                "準備はできています{call}。気が向いたところから始めましょう。",
                "いつでも声をかけてください{call}。最初の一件をどうぞ。",
                "静かなスタートですね{call}。今日の優先事項は何でしょうか。",
            ],
        },
        "buddy": {
            "reopen": [
                "おかえり{call}！続きを進めよう。",
                "戻ってきたね{call}！次は何を片付ける？",
                "いいタイミング{call}、今{clock}だよ。次は何する？",
                "待ってたよ{call}！さあ、どこから再開しようか？",
                "またよろしく{call}！次のミッションはどれ？",
                "おかえりなさい{call}！テンポよく進めていこう！",
                "準備バッチリだよ{call}！今やりたいことは何？",
                "さあ再開だ{call}！一緒に片付けよう。",
            ],
            "boot": [
                "こんにちは{call}！今は{clock}。まず何から片付ける？",
                "いい{weekday}にしよう{call}！今日は何からスタートする？",
                "おはよう{call}！{clock}だよ、最初のタスクを決めよう！",
                "準備OKだよ{call}！今日もいい感じに進めよう。",
                "さあ{weekday}だ{call}！何を作るか、何を直すか教えて！",
                "いつでも行けるよ{call}！まずは小さな一歩からでもOK。",
                "こんにちは{call}！今日のメインテーマは何にしようか？",
                "元気よくいこう{call}！最初の一手をどうぞ！",
            ],
        },
    },
}


def _extract_recent_topic(context_hint: str) -> str:
    if not context_hint:
        return ""
    for chunk in context_hint.split("|"):
        if "recent:" in chunk.lower():
            return chunk.split(":", 1)[-1].strip()[:50]
    return ""


def _locale_topic_tail(lang_code: str, mood: str, topic: str) -> str:
    if not topic:
        return ""
    tails = {
        "hi-Latn": {
            "savage": f"Phir se {topic} wala scene pakadna hai kya?",
            "calm": f"{topic} se hi aaram se continue karein?",
            "buddy": f"{topic} pe wapas jump karein?",
        },
        "hi-IN": {
            "savage": f"क्या फिर {topic} वाला काम ही निपटाना है?",
            "calm": f"क्या {topic} से आगे बढ़ें?",
            "buddy": f"क्या {topic} पर वापस लगें?",
        },
        "es-ES": {
            "savage": f"¿Volvemos a pelearnos con {topic}?",
            "calm": f"¿Retomamos {topic} cuando quieras?",
            "buddy": f"¿Seguimos con {topic}?",
        },
        "fr-FR": {
            "savage": f"On remet le nez dans {topic} ?",
            "calm": f"On reprend {topic} tranquillement ?",
            "buddy": f"On repart sur {topic} ?",
        },
        "de-DE": {
            "savage": f"Gehen wir direkt wieder an {topic}?",
            "calm": f"Machen wir in Ruhe mit {topic} weiter?",
            "buddy": f"Wollen wir direkt bei {topic} weitermachen?",
        },
        "ja-JP": {
            "savage": f"また「{topic}」の続きを片付けるか？",
            "calm": f"「{topic}」から落ち着いて続けましょうか。",
            "buddy": f"「{topic}」の続きから進めようか？",
        },
    }
    if lang_code in tails:
        return tails[lang_code].get(mood, tails[lang_code]["buddy"])
    if mood == "calm":
        return f"Picking up {topic} whenever you're ready."
    return f"Jumping back into {topic}?"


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
    topic = _extract_recent_topic(context_hint)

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
            if (10 <= len(generated) <= 260 and len(generated.split()) <= 32
                    and not re.search(r"[\n`*#]|how can i assist you|as an ai", generated, re.I)
                    and generated not in _RECENT_GREETINGS):
                _record_greeting(generated)
                return {"mood": mood, "text": generated, "reason": "reopen" if reopened else "boot"}
        except Exception as exc:
            _log.debug("ai greeting fallback: %s", exc)

    topic_tail = _locale_topic_tail(lang_code, mood, topic)

    if lang_code in _LOCALE_GREETINGS:
        kind = "reopen" if reopened else "boot"
        raw_pool = _LOCALE_GREETINGS[lang_code].get(mood, _LOCALE_GREETINGS[lang_code]["buddy"]).get(kind, [])
        who_or_chief = who or "chief"
        rendered = [
            line.format(call=call, clock=clock, weekday=weekday, part=part, who_or_chief=who_or_chief)
            for line in raw_pool
        ]
        if rendered:
            if topic_tail:
                rendered = [f"{line} {topic_tail}".strip() for line in rendered]
            chosen = _pick_fresh_greeting(rendered)
            return {"mood": mood, "text": chosen, "reason": "reopen" if reopened else "boot"}

    if mood == "savage":
        if reopened and float(hidden_sec or 0) < 120:
            openers = [
                f"Back in under two damn minutes{call}?",
                f"Back already{call}? What the hell happened?",
                f"Two minutes away and the shit’s hit the fan{call}?",
                f"Minimizing me didn’t fix a damn thing, huh{call}?",
            ]
            closers = [
                topic_tail or "Spill it — what broke?",
                "Drop the chaos, I'll handle it.",
                "Talk fast, let's fix this.",
                "Show me what went sideways before you touch anything else.",
            ]
        elif reopened:
            openers = [
                f"Well damn, look who clocked back in{call}.",
                f"Back for round two{call}? Let’s kick some ass.",
                f"Hell of a time for a comeback{call}.",
                f"Ready to cut the bullshit{call}?",
            ]
            closers = [
                topic_tail or "Throw me the real work now.",
                "Try not to vanish right when it gets interesting.",
                "Let's clean house properly this time.",
            ]
        else:
            openers = [
                f"{part}{call}. What the hell are we building?",
                f"It’s {clock}{call}. Time to get shit done.",
                f"Alright{call}, let’s kick {weekday}’s ass.",
                f"{part}{call}. Let's finish one damn thing before opening thirty tabs.",
            ]
            closers = [
                topic_tail or "Give me the messy part.",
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
                f"Steady and ready{call}.",
            ]
            closers = [
                topic_tail or "Steady whenever you want to start.",
                "Take a breath — what should we focus on?",
                "One clean step at a time.",
            ]
        else:
            openers = [
                f"{part}{call}. It's {clock}, {weekday}.",
                f"Quiet {weekday} so far{call}.",
                f"{part}{call}.",
                f"Clean slate for {weekday}{call}.",
            ]
            closers = [
                topic_tail or "Everything's settled and ready when you are.",
                "Let me know what matters most first.",
                "Take your time — I'm listening.",
            ]
    else:  # buddy
        if reopened:
            openers = [
                f"Hey{call}, welcome back!",
                f"Back at it{call}!",
                f"Good timing{call} — {clock} check-in.",
                f"Right here with you{call}!",
            ]
            closers = [
                topic_tail or "Ready to jump straight back in?",
                "What's the next move?",
                "Tell me what we're tackling now.",
            ]
        else:
            openers = [
                f"{part}{call}! Happy {weekday}.",
                f"Morning boost ready{call} — it's {clock}." if hr < 12 else f"{part}{call} — {weekday} at {clock}.",
                f"Good to see you{call}!",
                f"Systems green for {weekday}{call}!",
            ]
            closers = [
                topic_tail or "What are we building or knocking out first?",
                "What's on your mind right now?",
                "Line up the first task and let's roll.",
            ]

    candidates = [f"{o} {c}".strip() for o in openers for c in closers]
    chosen = _pick_fresh_greeting(candidates)
    return {"mood": mood, "text": chosen, "reason": "reopen" if reopened else "boot"}


def _pick_fresh_greeting(candidates: list[str]) -> str:
    """Pick an unseen greeting when available, and never repeat the immediately preceding line."""
    last_seen = _RECENT_GREETINGS[-1] if _RECENT_GREETINGS else None
    fresh = [line for line in candidates if line not in _RECENT_GREETINGS]
    if not fresh and last_seen is not None and len(candidates) > 1:
        fresh = [line for line in candidates if line != last_seen]
    chosen = random.choice(fresh or candidates)
    _record_greeting(chosen)
    return chosen


_LOCALE_POKE: Dict[str, Dict[str, Dict[str, list[str]]]] = {
    "hi-Latn": {
        "savage": {
            "notice": ["Oye, haath sambhal ke!", "Antenna chhedna band kar bhai."],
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
                "Unlocked cleanly — keep your hands off my antenna now.",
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
            ["Missed me already, or are your fingers still looking for trouble?", "Alright, I'm back. Touch the antenna again and watch."]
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
                f"Keep your hands off the antenna.{tail}",
            ]
        )
        return {"ok": True, "mood": mood, "stage": stage_key, "hideSec": 0, "text": random.choice(pool)}

    if stage_key == "annoyed":
        pool = (
            ["Knock it off before I roast your entire browser history.", "Stop poking me or your focus timer stays on forever."]
            if mood == "savage"
            else ["Ow! Hey, stop poking me!", "Seriously, quit tugging my antenna!"]
            if mood == "buddy"
            else ["Please stop poking me.", "Hands off the antenna."]
        )
        return {"ok": True, "mood": mood, "stage": "annoyed", "hideSec": 0, "text": random.choice(pool)}

    pool = (
        ["Hands off, chief.", "Watch the antenna!", "Quit poking me like a reset button."]
        if mood == "savage"
        else ["Hey! Easy on the pokes!", "Ow — mind the paint job!", "Personal space, please!"]
        if mood == "buddy"
        else ["Easy there.", "Mind the antenna."]
    )
    return {"ok": True, "mood": mood, "stage": "notice", "hideSec": 0, "text": random.choice(pool)}
