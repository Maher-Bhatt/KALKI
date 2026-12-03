"""Abuse detection for KALKI's mood feature.

KALKI changes its tone when the user is abusive, and locks the PC after
sustained abuse. That makes false positives expensive, so matching is strict:
whole words only, on clear insults. Everyday words that can be rude in some
sentences ("trash", "dumb", "sucks", "useless", "crap") and uncontextualized
English abbreviations ("is the BC ferry running", "post the mc results") never
trigger false positives, and external venting about code/bugs/PC/traffic is
distinguished from direct abuse aimed at KALKI.
"""
import re

# Clear insults. Each entry is matched as a whole word (an optional trailing
# "s" is allowed, so "idiots" counts but "idiotic" does not).
INSULT_WORDS = (
    "idiot", "moron", "asshole", "dumbass", "jackass", "bitch", "bastard",
    "motherfucker", "fucker", "stfu",
    # Hinglish
    "chutiya", "chutiye", "chutiyo", "chutiyon", "chutiyapa",
    "bhosdike", "bhosdiwale", "bhosdi",
    "bhenchod", "behenchod", "behnchod",
    "madarchod", "maderchod",
    "gandu", "gaandu", "ganduon", "gand", "gaand",
    "harami", "haramkhor", "bsdk",
    "lodu", "loduon", "lawde", "lavde", "laude", "lauda",
    "kamina", "kamine", "kameena", "kameene",
    "randi", "chodu", "chut",
    "bakchod", "bakchodi", "bhadwa", "bhadwe", "jhatu",
)

# The same insults written in Devanagari, matched with explicit Devanagari
# token boundaries so vowel marks/matras stay part of the token.
DEVANAGARI_INSULTS = (
    "चूतिया", "चुतिया", "चुटिया", "चूतिये", "चूतियों", "चूतियापा",
    "मादरचोद", "बहनचोद", "भोसड़ीके", "भोसडीके", "भोसड़ी",
    "गांडू", "गाँडू", "गांड", "गांडुओं",
    "हरामी", "हरामखोर", "कमीना", "कमीने",
    "लौड़ा", "लौड़े", "लवड़े", "लोडू",
    "बकचोद", "बकचोदी", "भड़वा", "झांटू", "रंडी",
)

# Insulting phrases aimed at the assistant or clear Hinglish multi-word abuse,
# matched with word boundaries at both ends and flexible whitespace.
INSULT_PHRASES = (
    "fuck you", "fuck off", "screw you", "shut up bitch",
    "teri maa ki", "teri ma ki", "teri behan ki", "teri bhen ki",
    "bhen ke laude", "behen ke laude", "bhen ke lavde", "bhen ke lode",
    "maa ke laude", "ma ke laude", "maa ki chut", "teri maa ki chut",
    "nikal lawde", "nikal laude", "nikal lavde", "nikal lodu",
    "chal lawde", "chal laude", "bhaag bsdk", "bhag bsdk",
    "gand mara", "gaand mara", "gand marwa", "gaand marwa",
)

# Common masked/censored insult spellings.
MASKED_INSULTS = (
    "f*ck", "f**k", "f***", "f*cking",
    "b*tch", "b**ch", "a**hole", "assh*le",
    "ch*tiya", "ch**iya", "ch*tiye",
    "b*dk", "bs*k",
    "m*darchod", "b*henchod", "b*ench*d",
    "g*ndu", "g**ndu", "l*du", "l*wde", "l*ude", "r*ndi",
)

_WORD_RE = re.compile(
    r"\b(?:" + "|".join(re.escape(w) for w in INSULT_WORDS) + r")s?\b",
    re.IGNORECASE,
)
_CUM_LAUDE_RE = re.compile(r"\b(?:magna|summa)?\s*cum\s+laude\b", re.IGNORECASE)
_DEVANAGARI_RE = re.compile(
    r"(?<![\u0900-\u0963\u0966-\u097fA-Za-z0-9_])(?:"
    + "|".join(re.escape(w) for w in DEVANAGARI_INSULTS)
    + r")(?![\u0900-\u0963\u0966-\u097fA-Za-z0-9_])"
)
_PHRASE_RE = re.compile(
    r"\b(?:" + "|".join(r"\s+".join(re.escape(p) for p in ph.split())
                        for ph in INSULT_PHRASES) + r")\b",
    re.IGNORECASE,
)
_MASKED_RE = re.compile(
    r"(?<![A-Za-z0-9_*])(?:" + "|".join(re.escape(m) for m in MASKED_INSULTS) + r")(?![A-Za-z0-9_*])",
    re.IGNORECASE,
)

# Short abbreviations ("mc", "bc") can appear in everyday English ("BC ferry",
# "mc results"), so only treat them as insults when standalone or paired with
# Hinglish/vocative/insult cues.
_HINGLISH_SHORT_CUE = (
    r"tu|tere|tera|teri|tum|abe|abey|oye|arre|arey|nikal|chal|hatt|hat|bhag|bhaag|"
    r"sala|saala|sale|saale|kamina|kamine|kameena|kameene|chutiya|chutiye|lodu|gandu|"
    r"bsdk|bkl|mc|bc|hai|ho|kar|mat|be|yaar|kya|gaya|gayi|diya|raha|rahi|karo|bhai"
)
_CONTEXTUAL_ABBREV_RE = re.compile(
    r"^(?:mc|bc)(?:\s+(?:mc|bc))?[!?.]*$"
    r"|\b(?:" + _HINGLISH_SHORT_CUE + r")\s+(?:mc|bc)\b"
    r"|\b(?:mc|bc)\s+(?:" + _HINGLISH_SHORT_CUE + r")\b",
    re.IGNORECASE,
)

_ASSISTANT_ATTACK_RE = re.compile(
    r"\b(?:you|you're|youre|your|yours|u|ur|tu|tera|teri|tere|tum|tumhara|tumhari|aap|kalki|assistant|bot)\b"
    r"|\b(?:fuck\s+you|fuck\s+off|screw\s+you|shut\s+up|stfu|nikal|bhaag|bhag)\b"
    r"|(?<![\u0900-\u0963\u0966-\u097f])(?:तू|तुम|तेरा|तेरी|तेरे|तुम्हारा|तुम्हारी|आप|कल्कि)(?![\u0900-\u0963\u0966-\u097f])",
    re.IGNORECASE,
)
_VENTING_TARGET_RE = re.compile(
    r"\b(?:code|bug|bugs|error|errors|exception|traceback|stacktrace|compiler|compile|build|builds|"
    r"server|servers|git|repo|branch|merge|deploy|docker|npm|pip|python|typescript|javascript|"
    r"windows|pc|laptop|system|computer|hardware|wifi|internet|network|traffic|commute|metro|"
    r"bus|cab|boss|manager|client|deadline|exam|assignment|homework|printer|browser|chrome|"
    r"tab|tabs|update|updates|app|database|sql|query)\b"
    r"|(?<![\u0900-\u0963\u0966-\u097f])(?:कोड|बग|एरर|कंप्यूटर|लैपटॉप|ट्रैफिक|सर्वर|बिल्ड|इंटरनेट|वाईफाई)(?![\u0900-\u0963\u0966-\u097f])",
    re.IGNORECASE,
)
_VENTING_FRUSTRATION_RE = re.compile(
    r"\b(?:sucks|suck|broken|broke|crashed|crash|failing|failed|fail|stuck|slow|freezing|froze|"
    r"hang|hanging|messed\s+up|screwed|ruined|annoying|frustrating|hate|killed|killing|"
    r"bakwas|bakwaas|bekar|bekaar|kharab|dimag\s+kharab|mar\s+gaya|atak\s+gaya|"
    r"kaam\s+nahi|nahi\s+chal|fucked|fuck\s+this|fuck\s+my|shit|crap|damn|ugh|wtf)\b",
    re.IGNORECASE,
)

# Abusive messages in a row (net of decay) before the PC is locked.
LOCK_THRESHOLD = 11
# Streak at which KALKI starts warning that it will lock the PC.
WARN_THRESHOLD = 6


def is_abusive(text):
    """True when the message contains a clear insult as a whole word."""
    if not text or not isinstance(text, str):
        return False
    cleaned = _CUM_LAUDE_RE.sub("", text)
    return bool(
        _WORD_RE.search(cleaned)
        or _PHRASE_RE.search(cleaned)
        or _MASKED_RE.search(cleaned)
        or _DEVANAGARI_RE.search(cleaned)
        or _CONTEXTUAL_ABBREV_RE.search(cleaned.strip())
    )


def is_venting(text: str) -> bool:
    """True when the user is venting about external frustrations (code/bugs/PC/traffic) rather than attacking KALKI."""
    if not text or not isinstance(text, str):
        return False
    if _ASSISTANT_ATTACK_RE.search(text):
        return False
    return bool(_VENTING_TARGET_RE.search(text) and (_VENTING_FRUSTRATION_RE.search(text) or is_abusive(text)))


def is_abusive_to_assistant(text: str) -> bool:
    """True when clear abuse is directed at KALKI (not external venting)."""
    if not is_abusive(text):
        return False
    if _ASSISTANT_ATTACK_RE.search(text):
        return True
    return not is_venting(text)


def update(state, text):
    """Update the mood streak in ``state`` for one user message.

    An abusive message directed at KALKI adds one to the streak. Any other message
    takes one off, and the mood clears when the streak reaches zero. Returns "lock"
    when the streak reaches LOCK_THRESHOLD (the streak then resets), "warn" from
    WARN_THRESHOLD, "roast" while the mood is aggressive, and None otherwise.
    """
    streak = int(state.get("mood_aggressive_streak", 0) or 0)
    if is_abusive_to_assistant(text):
        streak += 1
        state["mood_aggressive"] = True
    elif streak > 0:
        streak -= 1
        if streak <= 0:
            state["mood_aggressive"] = False
    state["mood_aggressive_streak"] = streak

    if not state.get("mood_aggressive"):
        return None
    if streak >= LOCK_THRESHOLD:
        state["mood_aggressive_streak"] = 0
        state["mood_aggressive"] = False
        return "lock"
    if streak >= WARN_THRESHOLD:
        return "warn"
    return "roast"
