"""Hinglish and Hindi quick commands, rewritten to the English command they mean.

The quick-command router (handle_local in server.py) understands English command phrases. People
also say "awaaz 40 kar do", "notepad kholo", "kesariya bajao", "चुप हो जाओ". Without this those went
to the cloud AI (slow, and nothing at all offline), and a few were caught by the wrong handler:
"focus mode chalu karo" asked to run a workflow, "note karo doodh lana hai" saved "karo ...".

Two tiers:
  normalize(t)  unambiguous rewrites, applied before routing.
  fallback(t)   "<thing> bajao / kholo / band karo": tried only when the original text wasn't
                handled, so music-library phrases like "meri pasand ke gaane chalao" keep their
                own handler and only leftovers are treated as "play / open / close <thing>".
Both take the lowercased text and return the English command, or None.
"""
from __future__ import annotations

import re
import unicodedata

_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
_POLITE = re.compile(
    r"^(?:(?:hey|ok|okay|hi)\s+)?kalki[\s,]+|"
    r"^(?:bhai|yaar|dost|please|plz|pls|zara|jara|thoda|thodi|ज़रा|जरा|कृपया|प्लीज़?|भाई|यार|थोड़ा|थोड़ी|कलकी|कल्कि)[\s,]+|"
    r"[\s,]+(?:please|plz|pls|na|naa|jaldi|yaar|bhai|ज़रा|जरा|ना|प्लीज़?|यार|भाई)$"
)

DO = r"(?:kar\s*do|kar\s*dijiye|kar\s*de|karo|kardo|kijiye|करो|कर\s*दो|कर\s*दीजिए|कर\s*दें|कीजिए)"
NUM = r"(\d{1,3})\s*(?:%|percent|pratishat|प्रतिशत|पर्सेंट|परसेंट)?"

_VOLUME_WORD = r"(?:awaaz|aawaz|awaz|aawaaz|awaaj|aavaaz|avaaz|avaz|avaaj|awaj|volume|volum|wallum|sound|voice|audio|आवाज|वॉल्यूम|वोल्यूम|साउंड)"
_PC_WORD = r"(?:pc|computer|laptop|system|kampyutar|पीसी|कंप्यूटर|कम्प्यूटर|लैपटॉप|सिस्टम)"
_BRIGHT_WORD = r"(?:brightness|brightnes|roshni|roshani|ujala|screen\s+brightness|screen\s+light|ब्राइटनेस|रोशनी|चमक)"
_UP = r"(?:badhao|badha\s*do|badhaao|badao|bada\s*do|badaao|tez\s*karo|tez\s*kar\s*do|zyada\s*karo|jyada\s*karo|upar\s*karo|up\s*karo|increase\s*karo|बढ़ाओ|बढ़ा\s*दो|तेज़\s*करो|तेज़\s*कर\s*दो|ज़्यादा\s*करो)"
_DOWN = r"(?:kam\s*karo|kam\s*kar\s*do|kam\s*kar|km\s*karo|ghatao|ghata\s*do|dheere\s*karo|dhire\s*karo|dheemi\s*karo|neeche\s*karo|niche\s*karo|down\s*karo|कम\s*करो|कम\s*कर\s*दो|घटाओ|घटा\s*दो|धीमी\s*करो|धीमा\s*करो)"

_HINDI_NUM_WORDS = {
    "das": "10", "bees": "20", "bis": "20", "pachees": "25", "pachis": "25",
    "tees": "30", "tis": "30", "chalis": "40", "chaalis": "40", "pachas": "50",
    "pachaas": "50", "saath": "60", "sath": "60", "sattar": "70", "assi": "80",
    "nabbe": "90", "sau": "100", "फुल": "100", "full": "100", "पचास": "50", "तीस": "30",
    "दस": "10", "बीस": "20", "चालीस": "40", "साठ": "60", "सत्तर": "70", "अस्सी": "80", "नब्बे": "90", "सौ": "100",
}

# Common app and site names as Hindi speech-to-text writes them.
_APP_NAMES = {
    "नोटपैड": "notepad", "क्रोम": "chrome", "गूगल क्रोम": "google chrome", "कैलकुलेटर": "calculator",
    "स्पॉटिफाई": "spotify", "स्पोटिफाई": "spotify", "यूट्यूब": "youtube", "व्हाट्सएप": "whatsapp",
    "व्हाट्सऐप": "whatsapp", "सेटिंग्स": "settings", "सेटिंग": "settings", "फाइल एक्सप्लोरर": "file explorer",
    "एक्सप्लोरर": "file explorer", "पेंट": "paint", "कैमरा": "camera", "वीएस कोड": "vs code",
    "एज": "edge", "माइक्रोसॉफ्ट एज": "microsoft edge", "वर्ड": "word", "एक्सेल": "excel",
    "टास्क मैनेजर": "task manager", "डिस्कॉर्ड": "discord", "टेलीग्राम": "telegram",
    "इंस्टाग्राम": "instagram", "जीमेल": "gmail", "एप्पल म्यूज़िक": "apple music", "एप्पल म्यूजिक": "apple music",
}

_EXACT = {
    # Stop talking
    **dict.fromkeys((
        "chup", "chup ho jao", "chup karo", "chup raho", "chup ho ja", "bas", "bas karo", "bas kar",
        "चुप", "चुप हो जाओ", "चुप करो", "चुप रहो", "चुप हो जा", "बस", "बस करो", "बस कर",
    ), "stop"),
    # The time
    **dict.fromkeys((
        "what's the time", "whats the time", "tell me the time", "what is the time", "time please",
        "kitne baje hain", "kitne baje hai", "kitne baje", "kya time hai", "kya time ho gaya", "time kya hai",
        "time kya hua", "time kya hua hai", "time kitna hua", "samay kya hai", "samay kya hua hai", "kitna baj gaya",
        "kya samay hua hai", "abhi kya time hai", "abhi kitne baje hain", "kitne baje hai abhi",
        "कितने बजे हैं", "कितने बजे है", "कितने बजे", "क्या टाइम है", "टाइम क्या है", "समय क्या है",
        "क्या समय हुआ है", "कितना बज गया", "टाइम कितना हुआ",
    ), "what time is it"),
    # Plan the day
    **dict.fromkeys((
        "aaj ka plan batao", "aaj ka plan banao", "aaj ka din plan karo", "mera din plan karo", "din plan karo",
        "आज का प्लान बताओ", "आज का प्लान बनाओ", "आज का दिन प्लान करो", "मेरा दिन प्लान करो", "दिन प्लान करो",
    ), "plan my day"),
    # Focus off ("stop focus mode" fell through to the fuzzy "focus mode" workflow).
    **dict.fromkeys((
        "stop focus mode", "end focus mode", "turn off focus mode", "exit focus mode", "focus mode off",
        "focus band karo", "focus mode band karo", "focus khatam karo", "focus off karo", "focus mode off karo",
        "फोकस बंद करो", "फोकस मोड बंद करो", "फोकस खत्म करो", "फोकस मोड खत्म करो",
    ), "stop focus"),
    # Undo
    **dict.fromkeys(("wapas karo", "waapas karo", "wapas kar do", "undo karo", "undo kar do", "undo last action", "वापस करो", "वापस कर दो", "अनडू करो"), "undo that"),
    # Battery
    **dict.fromkeys(("battery kitni hai", "battery kitna hai", "battery check karo", "बैटरी कितनी है", "बैटरी चेक करो"), "battery status"),
    # Date & reminders
    **dict.fromkeys((
        "aaj ki date kya hai", "aaj tarikh kya hai", "aaj kya date hai", "aaj kaunsi tarikh hai",
        "आज की तारीख क्या है", "आज क्या डेट है",
    ), "what's the date"),
    **dict.fromkeys(("mere reminders dikhao", "reminders dikhao", "रिमाइंडर दिखाओ"), "list my reminders"),
    # Media quick controls
    **dict.fromkeys(("gaana roko", "gaana rok do", "gaana pause karo", "music roko", "गाना रोको", "गाना पॉज़ करो"), "pause music"),
    **dict.fromkeys(("agla gaana", "agla gaana bajao", "agla gaana chalao", "next song bajao", "अगला गाना", "अगला गाना बजाओ"), "next track"),
    **dict.fromkeys(("pichla gaana", "pichla gaana bajao", "pichla gaana chalao", "पिछला गाना", "पिछला गाना बजाओ"), "previous track"),
    # Hinglish task list
    **dict.fromkeys(("aaj ke tasks dikhao", "mere tasks dikhao", "tasks dikhao", "tasks batao", "आज के टास्क दिखाओ", "मेरे टास्क दिखाओ"), "show my tasks"),
}

_RULES: list[tuple[re.Pattern, str]] = [
    # "awaaz 40 kar do", "volume ko 40 pe set karo", "आवाज़ 40 करो", "40 par awaaz karo"
    (re.compile(rf"^{_VOLUME_WORD}\s+(?:ko\s+|को\s+)?{NUM}\s*(?:par|pe|पर|पे)?\s*(?:set\s+)?{DO}?$"), "volume {0}"),
    (re.compile(rf"^{NUM}\s*(?:par|pe|पर|पे)?\s+{_VOLUME_WORD}\s*(?:set\s+)?{DO}?$"), "volume {0}"),
    (re.compile(rf"^{_VOLUME_WORD}\s+{_UP}$"), "volume up"),
    (re.compile(rf"^{_VOLUME_WORD}\s+{_DOWN}$"), "volume down"),
    # Mute / unmute
    (re.compile(rf"^(?:{_VOLUME_WORD}\s+(?:band|off|mute|बंद|म्यूट)|mute|म्यूट)\s*{DO}?$"), "mute"),
    (re.compile(rf"^(?:{_VOLUME_WORD}\s+(?:chalu|wapas|on|unmute|चालू|वापस|ऑन)|unmute|अनम्यूट)\s*{DO}?$"), "unmute"),
    # Brightness
    (re.compile(rf"^{_BRIGHT_WORD}\s+(?:ko\s+|को\s+)?{NUM}\s*(?:par|pe|पर|पे)?\s*(?:set\s+)?{DO}?$"), "brightness {0}"),
    (re.compile(rf"^{_BRIGHT_WORD}\s+{_UP}$"), "brightness up"),
    (re.compile(rf"^{_BRIGHT_WORD}\s+{_DOWN}$"), "brightness down"),
    (re.compile(rf"^(?:screen|display|स्क्रीन)\s+(?:tez|bright|zyada|बढ़ा|तेज)\s*{DO}?$"), "brightness up"),
    (re.compile(rf"^(?:screen|display|स्क्रीन)\s+(?:dim|kam|dhima|dheema|कम|धीमा)\s*{DO}?$"), "brightness down"),
    # Power: "pc band kar do", "laptop restart karo", "computer ko sula do", "कंप्यूटर बंद करो"
    (re.compile(rf"^{_PC_WORD}\s+(?:ko\s+|को\s+)?(?:band|shut\s*down|बंद|शटडाउन)\s*{DO}$"), "shut down the pc"),
    (re.compile(rf"^{_PC_WORD}\s+(?:ko\s+|को\s+)?(?:restart|reboot|रीस्टार्ट)\s*{DO}$"), "restart the pc"),
    (re.compile(rf"^{_PC_WORD}\s+(?:ko\s+|को\s+)?(?:sula\s*do|sleep\s*{DO}|सुला\s*दो|स्लीप\s*{DO})$"), "put the pc to sleep"),
    (re.compile(rf"^{_PC_WORD}\s+(?:ko\s+|को\s+)?(?:lock|लॉक)\s*{DO}$"), "lock the pc"),
    # Focus on ("focus mode chalu karo" / "deep focus lagao" was asking to run a workflow or play music)
    (re.compile(rf"^(?:(?:deep\s+)?focus|फोकस)(?:\s+(?:mode|मोड|session|सेशन))?\s+(?:chalu|shuru|start|on|lagao|laga\s*do|चालू|शुरू|ऑन|लगाओ)\s*{DO}?$"), "start focus mode"),
    # Notes: "note karo doodh lana hai", "ye likh lo kal meeting hai", "doodh lana hai note kar lo"
    (re.compile(r"^(?:note|नोट)\s+(?:kar\s*lo|kar\s*do|karo|likho|likh\s*lo|करो|कर\s*लो|कर\s*दो|लिखो|लिख\s*लो)\s*[:,\-]?\s+(.+)$"), "note {0}"),
    (re.compile(r"^(?:ye|yeh|यह|ये)?\s*(?:likh\s*lo|likho|लिख\s*लो|लिखो)\s*[:,\-]?\s+(.+)$"), "note {0}"),
    (re.compile(r"^(.+?)\s+(?:note\s+kar\s*lo|note\s+karo|note\s+kar\s*do|likh\s*lo|नोट\s+करो|नोट\s+कर\s*लो|नोट\s+कर\s*दो|लिख\s*लो)$"), "note {0}"),
]

_PLAY = re.compile(
    r"^(.+?)\s+(?:bajao|baja\s*do|bajaao|chalao|chala\s*do|lagao|laga\s*do|sunao|suna\s*do|play\s+karo|play\s+kar\s*do|"
    r"बजाओ|बजा\s*दो|चलाओ|चला\s*दो|लगाओ|लगा\s*दो|सुनाओ|सुना\s*दो|प्ले\s+करो|प्ले\s+कर\s*दो)$"
)
_OPEN = re.compile(
    r"^(.+?)\s+(?:kholo|khol\s*do|khol\s*de|khol|kohl|open\s+karo|open\s+kar\s*do|chalu\s+karo|chalu\s+kar\s*do|start\s+karo|launch\s+karo|"
    r"खोलो|खोल\s*दो|खोल|ओपन\s+करो|ओपन\s+कर\s*दो|चालू\s+करो|चालू\s+कर\s*दो)$"
)
_CLOSE = re.compile(r"^(.+?)\s+(?:band\s+karo|band\s+kar\s*do|band\s+kar|close\s+karo|close\s+kar\s*do|बंद\s+करो|बंद\s+कर\s*दो|क्लोज़?\s+करो)$")
_MUSIC_WORDS = r"(?:gaana|gana|gaane|gane|song|songs|music|गाना|गाने|संगीत|म्यूज़िक|म्यूजिक)"
_PLAY_GENERIC = re.compile(rf"^(?:koi|kuch|ek|achha|accha|कोई|कुछ|एक|अच्छा)?\s*(?:sa\s+|सा\s+)?{_MUSIC_WORDS}?$")
_PLAY_SKIP = re.compile(r"\b(?:agla|agle|pichla|pichle|next|previous|meri|mera|my|pasand)\b|अगला|पिछला|मेरी|मेरा|पसंद|playlist|प्लेलिस्ट")
_NOT_AN_APP = re.compile(
    rf"\b{_MUSIC_WORDS}\b|{_VOLUME_WORD}|{_BRIGHT_WORD}|\b(?:timer|alarm|focus|light|lights|bluetooth|wifi|fan|tv|track)\b|"
    r"टाइमर|अलार्म|फोकस|लाइट|ब्लूटूथ|वाईफाई|पंखा|गाना|गाने|संगीत"
)


def _fold(t: str) -> str:
    """Drop the nukta so आवाज़, आवाज and the precomposed ज़ all read the same."""
    return unicodedata.normalize("NFD", t).replace("़", "")


def _clean(t: str) -> str:
    t = _fold((t or "").translate(_DEVANAGARI_DIGITS))
    t = re.sub(r"[?!।.,]+$", "", t.strip().lower()).strip()
    for _ in range(4):
        t = _POLITE.sub("", t).strip()
    return re.sub(r"\s+", " ", t)


def _app(name: str) -> str:
    name = re.sub(r"^(?:the|app|एप|ऐप)\s+|\s+(?:app|application|एप|ऐप|एप्लिकेशन)$", "", name.strip()).strip()
    return _APP_NAMES.get(name, name)


def _replace_level_word(s: str) -> str:
    """Rewrite spoken Hindi number words inside volume/brightness phrases only."""
    if not re.search(rf"\b(?:{_VOLUME_WORD}|{_BRIGHT_WORD})\b|आवाज|वॉल्यूम|वोल्यूम|साउंड|ब्राइटनेस|रोशनी", s):
        return s
    parts = s.split()
    return " ".join(_HINDI_NUM_WORDS.get(tok, tok) for tok in parts)


def normalize(t: str) -> str | None:
    """The English command for an unambiguous Hinglish/Hindi command, else None."""
    s = _clean(t)
    if not s:
        return None
    if s in _EXACT:
        return _EXACT[s]
    s_num = _replace_level_word(s)
    for pattern, template in _RULES:
        m = pattern.match(s_num)
        if m:
            out = template.format(*[g.strip() for g in m.groups()])
            return out if out != s else None
    return None


def fallback(t: str) -> str | None:
    """'<thing> bajao / kholo / band karo' as play / open / close, for text nothing else handled."""
    s = _clean(t)
    if not s or re.match(r"^(?:play|open|close|start|launch|quit)\b", s):
        return None
    m = _PLAY.match(s)
    if m:
        what = m.group(1).strip()
        if _PLAY_SKIP.search(what):
            return None
        if _PLAY_GENERIC.match(what):
            return "play music"
        what = re.sub(rf"\s+(?:wala|vala|वाला)?\s*{_MUSIC_WORDS}$", "", what).strip()
        return f"play {what}" if what else "play music"
    for pattern, verb in ((_OPEN, "open"), (_CLOSE, "close")):
        m = pattern.match(s)
        if m:
            name = _app(m.group(1))
            # "gaana band karo" is pause and "awaaz band karo" is mute, not "close gaana";
            # a known app name ("apple music") is always an app.
            if name in _KNOWN_APPS or not _NOT_AN_APP.search(m.group(1)):
                return f"{verb} {name}"
    return None


# Patterns and tables are written with nukta letters; fold them the same way as the input.
_EXACT = {_fold(k): v for k, v in _EXACT.items()}
_APP_NAMES = {_fold(k): v for k, v in _APP_NAMES.items()}
_KNOWN_APPS = frozenset(_APP_NAMES.values())
_RULES = [(re.compile(_fold(p.pattern)), tmpl) for p, tmpl in _RULES]
_PLAY, _OPEN, _CLOSE, _PLAY_GENERIC, _PLAY_SKIP, _NOT_AN_APP = (
    re.compile(_fold(p.pattern)) for p in (_PLAY, _OPEN, _CLOSE, _PLAY_GENERIC, _PLAY_SKIP, _NOT_AN_APP)
)
