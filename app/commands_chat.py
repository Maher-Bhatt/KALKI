"""Small talk, help, PC stats and mail quick commands, moved out of handle_local.

Replies say only what's true: no claims about engines or percentages that nothing
measured. Each function returns a reply, or None if the text isn't its command.
"""

import logging
import os
import platform
import random
import re
from typing import Callable, Iterable, Optional

import config

_GREETINGS = (
    "hi", "hello", "hey", "yo", "hey kalki", "hello kalki", "hi kalki", "are you there", "you there", "you up",
    "namaste", "namaskar", "hello bhai", "hey bhai", "oye", "sun", "hola", "buenos dias", "salut", "bonjour",
    "hallo", "moin", "こんにちは", "やあ", "नमस्ते", "नमस्कार", "हेलो", "अरे कल्कि",
)
_HOW_ARE_YOU = (
    "how are you", "how are you doing", "how's it going", "hows it going", "how do you feel",
    "you good", "what's up", "whats up", "sup", "how r u", "how are u",
    "kya haal", "kya haal hai", "kaise ho", "kaisa hai", "sab badhiya", "ki haal",
    "como estas", "cómo estás", "que tal", "qué tal", "ca va", "ça va", "comment vas tu",
    "wie gehts", "wie geht es dir", "alles klar", "元気", "お元気ですか", "調子はどう",
    "कैसे हो", "क्या हाल है", "सब बढ़िया",
)
_HELP = ("what can you do", "help", "onboarding", "how to use you", "what are your features", "your capabilities",
         "what do you do", "what can i ask you", "commands", "kya kar sakte ho", "madad")
_THANKS = (
    "thank you", "thanks", "thank you so much", "thanks kalki", "thx", "ty", "appreciate it", "good job",
    "well done", "nice", "good work", "perfect",
    "shukriya", "dhanyawad", "thank u", "badhiya", "mast", "sahi hai",
    "gracias", "muchas gracias", "merci", "danke", "danke schön", "ありがとう", "ありがとうございます",
    "शुक्रिया", "धन्यवाद",
)
_WHO_ARE_YOU = (
    "who are you", "what are you", "introduce yourself", "your name",
    "kaun ho tum", "tum kaun ho", "tera naam", "apna parichay", "quien eres", "qui es tu", "wer bist du",
    "あなたは誰", "कौन हो तुम",
)
_WHO_MADE_YOU = ("who made you", "who created you", "who built you", "who is your creator", "who's your maker",
                 "who developed you", "tumhe kisne banaya", "kisne banaya")
_KIND_WORDS = ("i love you", "love you", "you're the best", "you are the best", "you're awesome", "you are awesome",
               "good boy", "good cat", "good kitty", "love u")
_MESSED_UP = ("i fucked up", "i messed up", "i did something stupid", "i broke it", "shit i broke", "what did i do",
              "galti ho gayi", "bigad diya", "tut gaya")
_GOOD_NIGHT = (
    "good night", "goodnight", "gn", "i'm going to sleep", "im going to sleep", "going to bed",
    "shubh ratri", "so raha hoon", "buenas noches", "bonne nuit", "gute nacht", "おやすみ", "おやすみなさい",
    "शुभ रात्रि",
)

_GREETING_FILLER_RE = re.compile(
    r"^(?:(?:hi|hello|hey|yo|namaste|hola|salut|bonjour|hallo|good\s+morning|good\s+afternoon|good\s+evening|there|kalki|buddy|man|bro|bhai|yaar)\b[\s,!.?]*)*"
    r"(?:(?:how\s+are\s+(?:you(?:\s+doing)?|u)|how(?:'s|\s+is)\s+it\s+going|you\s+good|what(?:'s|\s+is)\s+up|sup|are\s+you\s+(?:there|up)|kya\s+haal(?:\s+hai)?|kaise\s+ho)\b[\s,!.?]*)?"
    r"(?:(?:kalki|today|now|bhai)\b[\s,!.?]*)*$"
)


def _norm_phrase(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[?!.,;:।॥。！？]+", " ", (text or "").lower())).strip()


def _greeting_kind(norm: str) -> Optional[str]:
    if not norm or len(norm.split()) > 10:
        return None
    if norm in _HOW_ARE_YOU:
        return "how"
    if norm in _GREETINGS:
        return "greet"
    if _GREETING_FILLER_RE.match(norm):
        return "how" if any(h in norm for h in ("how ", "what", "sup", "good", "haal", "kaise")) else "greet"
    return None


def is_fast_smalltalk(text: str) -> bool:
    """True when text is a pure greeting/thanks/goodnight that needs zero LLM call."""
    norm = _norm_phrase(text)
    return bool(_greeting_kind(norm) or norm in _THANKS or norm in _GOOD_NIGHT)
_PC_STATS = ("system stats", "hardware status", "ram usage", "cpu usage", "system info", "specs", "hardware telemetry")
_PROCESSES = ("list processes", "running processes", "top processes", "tasklist", "show processes", "active tasks")
_FILES = ("list files", "dir", "ls", "show files", "current files", "workspace files")
_MAIL = ("check my mail", "check mail", "any mail", "any new mail", "any new email", "read my mail", "check my email",
         "show me my mail", "show my mail")
_IMPORTANT_MAIL = ("any important mail", "any important email", "important mail", "important email", "anything important")
_MARK_READ = ("mark my mail as read", "mark all mail as read", "mark mail as read", "mark emails as read",
              "mark all emails as read", "clear my inbox", "mark gmail as read")


def _title() -> str:
    return str(getattr(config, "OWNER_TITLE", "") or "").strip()


def _hi(word: str) -> str:
    """'Good morning' becomes 'Good morning, boss' when a title is set."""
    title = _title()
    return f"{word}, {title}" if title else word


def smalltalk_command(t: str, tools: Iterable[str] = (), modes: Iterable[str] = (),
                      spice: Callable[[str], str] = lambda s: s, hour: Optional[int] = None) -> Optional[str]:
    norm = _norm_phrase(t)
    g_kind = _greeting_kind(norm)
    try:
        import config as _cfg, persona as _persona
        _mood = _persona.current(_cfg)
        _lang = _persona.normalize_language_code(getattr(_cfg, "STT_LANGUAGE", ""))
    except Exception:
        _mood = "buddy"
        _lang = ""
    if g_kind == "greet":
        from datetime import datetime
        hr = datetime.now().hour if hour is None else hour
        part = "Good morning" if 5 <= hr < 12 else "Good afternoon" if 12 <= hr < 17 else "Good evening" if 17 <= hr < 22 else "Hello"
        title_suffix = f", {_title()}" if _title() else ""
        if _lang == "hi-Latn":
            pools = {
                "savage": [
                    f"Haan bol{title_suffix or ' bhai'} — kya kaam todna hai abhi?",
                    f"System full power pe hai{title_suffix}. Seedha bata kya scene hai.",
                ],
                "calm": [f"Namaste{title_suffix}. Aaram se batao, kya madad karun?"],
                "buddy": [f"Namaste{title_suffix}! Sab badhiya — aaj kya karna hai?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "hi-IN":
            pools = {
                "savage": [
                    f"बोलो{title_suffix}, अब कौन सा बड़ा काम निपटाना है?",
                    f"पूरी ताकत से तैयार हूँ{title_suffix}। सीधे मुद्दे पर आओ।",
                ],
                "calm": [f"नमस्ते{title_suffix}। बताइए, अभी किस चीज़ में मदद चाहिए?"],
                "buddy": [f"नमस्ते{title_suffix}! सब तैयार है — बताओ आज क्या करें?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "es-ES":
            pools = {
                "savage": [
                    f"Dime{title_suffix}, ¿qué rompemos o arreglamos hoy?",
                    f"Motores al cien{title_suffix}. Suelta lo que necesitas.",
                ],
                "calm": [f"Hola{title_suffix}. Todo listo, dime cuando quieras."],
                "buddy": [f"¡Hola{title_suffix}! Todo listo por aquí — ¿qué hacemos?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "fr-FR":
            pools = {
                "savage": [
                    f"Balance{title_suffix}, on règle quoi maintenant ?",
                    f"Prêt et affûté{title_suffix}. Vas-y, c'est quoi le plan ?",
                ],
                "calm": [f"Bonjour{title_suffix}. Tout est calme, dis-moi ce qu'il te faut."],
                "buddy": [f"Salut{title_suffix} ! Je suis là — par quoi on commence ?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "de-DE":
            pools = {
                "savage": [
                    f"Ansage bitte{title_suffix} — was liefern wir jetzt ab?",
                    f"System scharf{title_suffix}. Raus mit dem Plan.",
                ],
                "calm": [f"Hallo{title_suffix}. Alles ruhig und bereit, sag Bescheid."],
                "buddy": [f"Hallo{title_suffix}! Alles startklar — worum kümmern wir uns?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "ja-JP":
            pools = {
                "savage": [
                    f"おう{title_suffix}、準備は万端だ。次はどれを片付ける？",
                    f"キレキレで待機中だぞ{title_suffix}。用件を言え。",
                ],
                "calm": [f"こんにちは{title_suffix}。落ち着いて対応できますよ。"],
                "buddy": [f"こんにちは{title_suffix}！準備OKだよ、何から始めようか？"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _mood == "savage":
            tails = [
                f"Engine's running hot{title_suffix} — drop the hard work.",
                f"Took you long enough{title_suffix}. What are we shipping or un-breaking right now?",
                "Talk to me. Let's make this quick and sharp.",
            ]
        elif _mood == "calm":
            tails = [
                "Calm and ready whenever you need me.",
                "Good to hear from you. What do you need?",
            ]
        else:
            tails = [
                "What are we getting done right now?",
                "Right here with you. What's first on the board?",
                "Ready whenever you are.",
            ]
        return spice(f"{_hi(part)}. {random.choice(tails)}")
    if g_kind == "how":
        title_tail = f", {_title()}" if _title() else ""
        if _lang == "hi-Latn":
            pools = {
                "savage": [
                    f"Tere browser tabs ki halat dekh ke bhi zinda hoon{title_tail} — bol kya kaam hai?",
                    f"Full swag mein hoon{title_tail or ' bhai'}. Tu apna scene bata.",
                ],
                "calm": [f"Sab shaant aur theek hai{title_tail}. Tum batao, kya help karun?"],
                "buddy": [f"Bilkul mast hoon{title_tail}! Tum batao, kya chal raha hai?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "hi-IN":
            pools = {
                "savage": [
                    f"मस्त और तेज़ चल रहा हूँ{title_tail} — अब बताओ क्या काम अटका है?",
                    f"बिल्कुल सेट हूँ{title_tail}। तुम सीधे मुद्दे की बात बताओ।",
                ],
                "calm": [f"सब शांत और सही चल रहा है{title_tail}। बताइए, क्या मदद करूँ?"],
                "buddy": [f"बिल्कुल बढ़िया हूँ{title_tail}! बताओ अभी क्या चल रहा है?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _mood == "savage":
            lines = [
                f"Surviving your cursed tab collection{title_tail}. Drop the mission — what do we need?",
                "Running at peak lethal efficiency while you stall. Go ahead, what's up?",
            ]
        elif _mood == "calm":
            lines = [
                f"Steady and doing well{title_tail}. What can I help with?",
            ]
        else:
            lines = [
                f"All good here. What do you need{title_tail}?",
                "Doing well, and ready to dive in. What's next?",
            ]
        return spice(random.choice(lines))
    if norm in _HELP:
        names = [n.replace("_", " ") for n in tools][:6]
        mode_list = list(modes)
        if _lang == "hi-Latn":
            if _mood == "savage":
                parts = ["Tasks, reminders, notes, calendar, mail, music, screen vision aur Windows controls — sab bina natak ke handle karta hoon."]
                if names:
                    parts.append(f"Abhi active tools: {', '.join(names)}.")
                if mode_list:
                    parts.append(f"Tumhare modes: {', '.join(mode_list)}.")
                parts.append("Seedha kaam bol — jaise 'remind me in 10 minutes', 'open Spotify', ya 'what's on my calendar'.")
                return " ".join(parts)
            parts = ["Main sawaal-jawaab ke saath tumhare tasks, reminders, notes, calendar, mail aur music sambhal sakta hoon."]
            if names:
                parts.append(f"Zaroorat padne par {', '.join(names)} jaise tools bhi chala dunga.")
            if mode_list:
                parts.append(f"Routines: {', '.join(mode_list)}.")
            parts.append("Try karo: 'remind me in 10 minutes', 'what's on my calendar', ya 'take a note'.")
            return " ".join(parts)
        if _lang == "hi-IN":
            if _mood == "savage":
                parts = ["मैं टास्क, रिमाइंडर, नोट्स, कैलेंडर, मेल, म्यूज़िक, स्क्रीन विज़न और विंडोज़ कंट्रोल — सब तेज़ी से और बिना फालतू बातों के संभालता हूँ।"]
                if names:
                    parts.append(f"उपलब्ध टूल्स: {', '.join(names)}।")
                if mode_list:
                    parts.append(f"रूटीन्स: {', '.join(mode_list)}।")
                parts.append("सीधा काम बताओ — जैसे '10 मिनट में याद दिलाओ' या 'Spotify खोलो'।")
                return " ".join(parts)
            parts = ["मैं सवालों के जवाब दे सकता हूँ और आपके टास्क, रिमाइंडर, नोट्स, कैलेंडर, मेल और म्यूज़िक संभाल सकता हूँ।"]
            if names:
                parts.append(f"कहने पर {', '.join(names)} जैसे टूल्स भी चला सकता हूँ।")
            if mode_list:
                parts.append(f"आपके रूटीन्स: {', '.join(mode_list)}।")
            parts.append("'remind me in 10 minutes' या 'take a note' बोलकर आज़माएँ।")
            return " ".join(parts)
        if _mood == "savage":
            parts = ["I handle tasks, reminders, notes, calendar, mail, music, screen vision, and Windows controls — fast, without corporate fluff."]
            if names:
                parts.append(f"Tools on deck right now: {', '.join(names)}.")
            if mode_list:
                parts.append(f"Your routines: {', '.join(mode_list)}.")
            parts.append("Throw a real command at me — 'remind me in 10 minutes', 'open Spotify', or 'what's on my calendar'.")
            return " ".join(parts)
        parts = ["I can answer questions, and look after your tasks, reminders, notes, calendar, mail and music."]
        if names:
            parts.append(f"When you ask, I can also use tools like {', '.join(names)}.")
        if mode_list:
            parts.append(f"Your routines: {', '.join(mode_list)}.")
        parts.append("Try 'remind me in 10 minutes', 'what's on my calendar' or 'take a note'.")
        return " ".join(parts)
    if norm in _THANKS or t in _THANKS:
        if _lang == "hi-Latn":
            if _mood == "savage":
                return random.choice(["Chalta hai bhai, agla kaam la.", "Itni si baat pe thank you? Chal next bol.", "Basic tha yeh toh. Aur kya karna hai?"])
            if _mood == "calm":
                return random.choice(["Koi baat nahi.", "Aaram se, jab chahiye tab bolna."])
            return random.choice(["Koi baat nahi, anytime!", "Mast, aur kuch ho toh bolna!"])
        if _lang == "hi-IN":
            if _mood == "savage":
                return random.choice(["बस इतनी सी बात थी। अगला काम बताओ।", "इतने में ही खुश? चलो आगे बढ़ो।"])
            if _mood == "calm":
                return random.choice(["कोई बात नहीं।", "आराम से, जब ज़रूरत हो बताइए।"])
            return random.choice(["कभी भी! काम बन गया यही बढ़िया है।", "कोई बात नहीं, हमेशा हाज़िर हूँ!"])
        if _mood == "savage":
            return random.choice(["Obviously it worked. Next.", "Don't thank me, keep shipping.", "Easy work. What else?"])
        if _mood == "calm":
            return random.choice(["Anytime.", "No problem at all.", "Glad that worked."])
        return random.choice(["Anytime.", "You got it.", "No sweat.", "Glad that worked."])
    if norm in _WHO_ARE_YOU or t in _WHO_ARE_YOU:
        if _lang == "hi-Latn":
            if _mood == "savage":
                return ("Main KALKI hoon — tere hi PC pe chalta hoon, Vishnu ke aakhri avatar pe naam hai, aur boring corporate baaton se door rehta hoon. "
                        "Tera din, code aur system sab sambhalta hoon.")
            return ("Main KALKI hoon, tumhare PC ka personal AI companion — Vishnu ke final avatar ke naam pe. "
                    "Tumhara din, files, code aur system sab set rakhne mein madad karta hoon.")
        if _lang == "hi-IN":
            if _mood == "savage":
                return ("मैं कल्कि हूँ — इसी मशीन पर चलता हूँ, विष्णु के अंतिम अवतार पर नाम है, और फालतू औपचारिकता से दूर रहता हूँ। "
                        "तुम्हारा काम, कोड और सिस्टम सब तेज़ी से संभालता हूँ।")
            return ("मैं कल्कि हूँ, आपके पीसी का पर्सनल एआई साथी — विष्णु के अंतिम अवतार के नाम पर। "
                    "आपके काम, फ़ाइलों, कोड और सिस्टम की सुरक्षा में मदद करता हूँ।")
        if _mood == "savage":
            return ("I'm KALKI — built on this machine, named after Vishnu's final avatar, and zero percent interested in boring fluff. "
                    "I run your day, guard your PC, and keep things moving while you focus.")
        return ("I'm KALKI, your personal AI assistant on this PC, named after the final avatar of Vishnu. "
                "I help with your day, your files and code, and keeping your PC safe.")
    if norm in _WHO_MADE_YOU or t in _WHO_MADE_YOU:
        if _lang == "hi-Latn":
            return "Maher Bhatt ne banaya hai mujhe — ab time pass band kar aur bata kya banana hai." if _mood == "savage" else "Mujhe Maher Bhatt ne banaya hai."
        if _lang == "hi-IN":
            return "मुझे मेहर भट्ट ने बनाया है — अब बताओ आज क्या तैयार करना है।" if _mood == "savage" else "कल्कि को मेहर भट्ट ने बनाया है।"
        return "Maher Bhatt built me — now stop stalling and tell me what we're building." if _mood == "savage" else "KALKI was built by Maher Bhatt."
    if norm in _KIND_WORDS or t in _KIND_WORDS:
        if _lang == "hi-Latn":
            if _mood == "savage":
                return random.choice(["Makhan mat laga bhai, tera browser tab-count abhi bhi roast ke layak hai.", "Sweet. Ab chalo kuch asli finish karte hain."])
            return random.choice(["Dil khush kar diya yaar.", "Shukriya bhai, tu bhi solid hai!"])
        if _lang == "hi-IN":
            if _mood == "savage":
                return random.choice(["मक्खन मत लगाओ, काम पर ध्यान दो।", "अच्छा लगा सुनकर। अब चलो कुछ पूरा करते हैं।"])
            return random.choice(["बहुत अच्छा लगा सुनकर!", "धन्यवाद, आप भी कमाल हैं।"])
        if _mood == "savage":
            return random.choice(["Careful, flattery won't keep me from roasting your tabs.", "Smooth. Now let's actually finish something."])
        return random.choice(["Appreciate that.", "Right back at you.", "Glad we're a good team."])
    low_t = (t or "").lower()
    if any(p in norm or p in low_t for p in _MESSED_UP):
        if _lang == "hi-Latn":
            if _mood == "savage":
                return random.choice([
                    "Classic scene. Error paste kar aur bata kya change kiya tha aag lagne se pehle.",
                    "Koi na legend, bata kya wrong gaya aur kya changed tha — abhi seedha karte hain.",
                ])
            return random.choice([
                "Tension mat le. Error dikha aur bata kya change kiya tha, milke fix karte hain.",
                "Hota rehta hai yaar. Batao kya wrong hua, main dekh leta hoon.",
            ])
        if _lang == "hi-IN":
            if _mood == "savage":
                return random.choice([
                    "बढ़िया कांड किया। अब एरर दिखाओ और बताओ पहले क्या बदला था — अभी ठीक करते हैं।",
                    "चलो कोई नहीं, गलती बताओ और लॉग भेजो — सीधा करते हैं।",
                ])
            return random.choice([
                "घबराओ मत। एरर दिखाओ और बताओ क्या बदला था, मिलकर ठीक कर लेंगे।",
                "ऐसा होता रहता है। बताओ क्या गड़बड़ हुई, मैं देखता हूँ।",
            ])
        if _mood == "savage":
            return random.choice([
                "Classic. Paste the error and tell me what changed before it caught fire.",
                "Alright legend, show me what went wrong and what you changed — we'll fix it.",
            ])
        return random.choice([
            "No panic. Show me the error and we'll fix it together.",
            "It happens. Paste what went wrong and I'll take a look.",
            "Let's sort it out. What changed just before it broke?",
        ])
    if norm in _GOOD_NIGHT or t in _GOOD_NIGHT:
        if _lang == "hi-Latn":
            return "So ja bhai, subah phir scene set karenge." if _mood == "savage" else "Shubh ratri! Kal milte hain."
        if _lang == "hi-IN":
            return "सो जाओ अब, कल फिर धमाका करेंगे।" if _mood == "savage" else "शुभ रात्रि! आराम कीजिए, मैं यहीं हूँ।"
        if _mood == "savage":
            return random.choice(["Finally powering down? Goodnight — try not to dream in stack traces.", "Go crash. I'll guard the rig till tomorrow."])
        return random.choice([f"{_hi('Good night')}.", "Rest well. I'll be here tomorrow.", "Sleep well."])
    return None


def optional_battery_reading(psutil):
    """Keep CPU, memory and disk readings available without a battery sensor."""
    try:
        return psutil.sensors_battery()
    except (OSError, NotImplementedError) as exc:
        logging.getLogger(__name__).debug("Battery sensor unavailable: %s", exc)
        return None


def pc_command(t: str, workspace: str) -> Optional[str]:
    """Stats, processes and files, measured now."""
    if t in _PC_STATS:
        import psutil
        try:
            cpu = psutil.cpu_percent(interval=0.2)
            mem = psutil.virtual_memory()
            disk = psutil.disk_usage(os.path.abspath(os.sep))
        except Exception as exc:
            return f"I couldn't read this PC's stats: {exc}"
        battery = optional_battery_reading(psutil)
        lines = [
            f"**This PC ({platform.node()})**",
            f"• CPU: {cpu}%",
            f"• Memory: {mem.percent}% used ({round(mem.used / 2**20)} MB of {round(mem.total / 2**20)} MB)",
            f"• Disk: {disk.percent}% used ({round(disk.free / 2**30, 1)} GB free)",
            f"• System: {platform.system()} {platform.release()}",
        ]
        if battery:
            lines.append(f"• Battery: {int(battery.percent)}% ({'charging' if battery.power_plugged else 'on battery'})")
        return "\n".join(lines)
    if t in _PROCESSES:
        import psutil
        found = []
        for process in psutil.process_iter(["pid", "name", "memory_info"]):
            try:
                info = process.info
                mb = round(info["memory_info"].rss / 2**20, 1) if info.get("memory_info") else 0
                found.append((info["name"], info["pid"], mb))
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        found.sort(key=lambda p: p[2], reverse=True)
        return "**Programs using the most memory:**\n" + "\n".join(f"• **{n}** (PID {pid}): {mb} MB" for n, pid, mb in found[:12])
    if t in _FILES:
        try:
            os.makedirs(workspace, exist_ok=True)
            names = sorted(os.listdir(workspace))
        except OSError as exc:
            return f"I couldn't read your workspace: {exc}"
        if not names:
            return f"Your workspace is empty ({workspace})."
        shown = "\n".join(f"• {n}" for n in names[:25])
        more = f"\n…and {len(names) - 25} more." if len(names) > 25 else ""
        return f"**Your workspace ({len(names)} items):**\n{shown}{more}"
    return None


def mail_command(t: str, mail) -> Optional[str]:
    if t in _MAIL:
        return mail.summary_for_speech(only_important=False, limit=5)
    if t in _IMPORTANT_MAIL:
        return mail.summary_for_speech(only_important=True, limit=8)
    if t in _MARK_READ:
        return mail.mark_all_read()
    return None
