"""Small talk, help, PC stats and mail quick commands, moved out of handle_local.

Replies say only what's true: no claims about engines or percentages that nothing
measured. Each function returns a reply, or None if the text isn't its command.
"""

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
        if _lang == "hi-Latn" and not _title():
            pools = {
                "savage": ["Haan bol bhai — kya kaam todna hai abhi?", "System full power pe hai. Seedha bata kya scene hai."],
                "calm": ["Namaste. Aaram se batao, kya madad karun?"],
                "buddy": ["Namaste! Sab badhiya — aaj kya karna hai?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "hi-IN" and not _title():
            pools = {
                "savage": ["बोलो, अब कौन सा बड़ा काम निपटाना है?", "पूरी ताकत से तैयार हूँ। सीधे मुद्दे पर आओ।"],
                "calm": ["नमस्ते। बताइए, अभी किस चीज़ में मदद चाहिए?"],
                "buddy": ["नमस्ते! सब तैयार है — बताओ आज क्या करें?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "es-ES" and not _title():
            pools = {
                "savage": ["Dime, ¿qué rompemos o arreglamos hoy?", "Motores al cien. Suelta lo que necesitas."],
                "calm": ["Hola. Todo listo, dime cuando quieras."],
                "buddy": ["¡Hola! Todo listo por aquí — ¿qué hacemos?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "fr-FR" and not _title():
            pools = {
                "savage": ["Balance, on règle quoi maintenant ?", "Prêt et affûté. Vas-y, c'est quoi le plan ?"],
                "calm": ["Bonjour. Tout est calme, dis-moi ce qu'il te faut."],
                "buddy": ["Salut ! Je suis là — par quoi on commence ?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "de-DE" and not _title():
            pools = {
                "savage": ["Ansage bitte — was liefern wir jetzt ab?", "System scharf. Raus mit dem Plan."],
                "calm": ["Hallo. Alles ruhig und bereit, sag Bescheid."],
                "buddy": ["Hallo! Alles startklar — worum kümmern wir uns?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "ja-JP" and not _title():
            pools = {
                "savage": ["おう、準備は万端だ。次はどれを片付ける？", "キレキレで待機中だぞ。用件を言え。"],
                "calm": ["こんにちは。落ち着いて対応できますよ。"],
                "buddy": ["こんにちは！準備OKだよ、何から始めようか？"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _mood == "savage":
            tails = [
                f"Engine's running hot{title_suffix} — drop the hard work.",
                f"Took you long enough{title_suffix}. What are we shipping or un-breaking right now?",
                "Talk to me. Let's make this quick and dangerous.",
            ]
        elif _mood == "calm":
            tails = [
                "Calm and ready whenever you need me.",
                "Good to hear from you. How can I help?",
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
                "savage": ["Tere browser tabs ki halat dekh ke bhi zinda hoon — bol kya kaam hai?", "Full swag mein hoon bhai. Tu apna scene bata."],
                "calm": ["Sab shaant aur theek hai. Tum batao, kya help karun?"],
                "buddy": ["Bilkul mast hoon! Tum batao, kya chal raha hai?"],
            }
            return spice(random.choice(pools.get(_mood, pools["buddy"])))
        if _lang == "hi-IN":
            pools = {
                "savage": ["मस्त और तेज़ चल रहा हूँ — अब बताओ क्या काम अटका है?", "बिल्कुल सेट हूँ। तुम सीधे मुद्दे की बात बताओ।"],
                "calm": ["सब शांत और सही चल रहा है। बताइए, क्या मदद करूँ?"],
                "buddy": ["बिल्कुल बढ़िया हूँ! बताओ अभी क्या चल रहा है?"],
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
                "Doing well, and ready to help. What's next?",
            ]
        return spice(random.choice(lines))
    if norm in _HELP:
        names = [n.replace("_", " ") for n in tools][:6]
        if _mood == "savage":
            parts = ["I handle tasks, reminders, notes, calendar, mail, music, screen vision, and Windows controls — fast, without corporate fluff."]
            if names:
                parts.append(f"Tools on deck right now: {', '.join(names)}.")
            mode_list = list(modes)
            if mode_list:
                parts.append(f"Your routines: {', '.join(mode_list)}.")
            parts.append("Throw a real command at me — 'remind me in 10 minutes', 'open Spotify', or 'what's on my calendar'.")
            return " ".join(parts)
        parts = ["I can answer questions, and look after your tasks, reminders, notes, calendar, mail and music."]
        if names:
            parts.append(f"When you ask, I can also use tools like {', '.join(names)}.")
        mode_list = list(modes)
        if mode_list:
            parts.append(f"Your routines: {', '.join(mode_list)}.")
        parts.append("Try 'remind me in 10 minutes', 'what's on my calendar' or 'take a note'.")
        return " ".join(parts)
    if norm in _THANKS or t in _THANKS:
        if _lang == "hi-Latn":
            return "Chalta hai bhai, agla kaam la." if _mood == "savage" else "Koi baat nahi, anytime!"
        if _lang == "hi-IN":
            return "बस इतनी सी बात थी। अगला काम बताओ।" if _mood == "savage" else "कभी भी! मदद करके अच्छा लगा।"
        if _mood == "savage":
            return random.choice(["Obviously it worked. Next.", "Don't thank me, keep shipping.", "Easy work. What else?"])
        return random.choice(["Anytime.", "My pleasure.", "Happy to help.", "Glad that worked."])
    if norm in _WHO_ARE_YOU or t in _WHO_ARE_YOU:
        if _mood == "savage":
            return ("I'm KALKI — built on this machine, named after Vishnu's final avatar, and zero percent interested in boring fluff. "
                    "I run your day, guard your PC, and keep things moving while you focus.")
        return ("I'm KALKI, your personal AI assistant on this PC, named after the final avatar of Vishnu. "
                "I help with your day, your files and code, and keeping your PC safe.")
    if norm in _WHO_MADE_YOU or t in _WHO_MADE_YOU:
        return "Maher Bhatt built me — now stop stalling and tell me what we're building." if _mood == "savage" else "KALKI was built by Maher Bhatt."
    if norm in _KIND_WORDS or t in _KIND_WORDS:
        if _mood == "savage":
            return random.choice(["Careful, flattery won't keep me from roasting your tabs.", "Smooth. Now let's actually finish something."])
        return random.choice(["That's kind of you.", "Thank you, likewise.", "Glad I could help."])
    if any(p in t for p in _MESSED_UP):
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


def pc_command(t: str, workspace: str) -> Optional[str]:
    """Stats, processes and files, measured now."""
    if t in _PC_STATS:
        import psutil
        try:
            cpu = psutil.cpu_percent(interval=0.2)
            mem = psutil.virtual_memory()
            disk = psutil.disk_usage(os.path.abspath(os.sep))
            battery = psutil.sensors_battery()
        except Exception as exc:
            return f"I couldn't read this PC's stats: {exc}"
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
