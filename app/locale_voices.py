"""Native speaking voices for every KALKI language.

All voices here are Microsoft neural voices served free through the Edge read-aloud service
(the same no-key engine KALKI already uses). Each language lists its own native voices, and
every KALKI catalog voice maps to the same-gender native voice, so switching the app to German
never reads German in an American accent. The person can also pick a specific native voice per
language; that choice is remembered separately for each language.
"""
from __future__ import annotations

import json
import os
import threading
from typing import Dict, List, Optional

# (voice id, display name, gender "m"/"f", note). First voice of each gender is the default.
NATIVE_VOICES: Dict[str, List[tuple]] = {
    "en-IN": [
        ("en-IN-NeerjaNeural", "Neerja", "f", "Indian English"),
        ("en-IN-NeerjaExpressiveNeural", "Neerja Expressive", "f", "Indian English, more animated"),
    ],
    "en-GB": [
        ("en-GB-RyanNeural", "Ryan", "m", "British"),
        ("en-GB-ThomasNeural", "Thomas", "m", "British"),
        ("en-GB-SoniaNeural", "Sonia", "f", "British"),
        ("en-GB-LibbyNeural", "Libby", "f", "British"),
        ("en-GB-MaisieNeural", "Maisie", "f", "British, young"),
    ],
    "hi-IN": [
        ("hi-IN-MadhurNeural", "Madhur", "m", "Hindi"),
        ("hi-IN-SwaraNeural", "Swara", "f", "Hindi"),
    ],
    # Romanised Hindi reads best with the multilingual voices, which handle Hinglish code-mixing.
    "hi-Latn": [
        ("en-US-BrianMultilingualNeural", "Brian", "m", "Hinglish, multilingual"),
        ("en-US-AvaMultilingualNeural", "Ava", "f", "Hinglish, multilingual"),
        ("en-US-EmmaMultilingualNeural", "Emma", "f", "Hinglish, multilingual"),
    ],
    "es-ES": [
        ("es-ES-AlvaroNeural", "Álvaro", "m", "Spain"),
        ("es-MX-JorgeNeural", "Jorge", "m", "Mexico"),
        ("es-ES-ElviraNeural", "Elvira", "f", "Spain"),
        ("es-ES-XimenaNeural", "Ximena", "f", "Spain"),
        ("es-MX-DaliaNeural", "Dalia", "f", "Mexico"),
    ],
    "fr-FR": [
        ("fr-FR-YvesNeural", "Yves", "m", "France"),
        ("fr-FR-YvetteNeural", "Yvette", "f", "France"),
    ],
    "de-DE": [
        ("de-DE-ChristophNeural", "Christoph", "m", "Germany"),
        ("de-DE-TanjaNeural", "Tanja", "f", "Germany"),
    ],
    "ja-JP": [
        ("ja-JP-KeitaNeural", "Keita", "m", "Japan"),
        ("ja-JP-NanamiNeural", "Nanami", "f", "Japan"),
    ],
    "nl-NL": [
        ("nl-NL-MaartenNeural", "Maarten", "m", "Netherlands"),
        ("nl-BE-ArnaudNeural", "Arnaud", "m", "Belgium (Flemish)"),
        ("nl-NL-FennaNeural", "Fenna", "f", "Netherlands"),
        ("nl-NL-ColetteNeural", "Colette", "f", "Netherlands"),
        ("nl-BE-DenaNeural", "Dena", "f", "Belgium (Flemish)"),
    ],
}

# Multilingual voices also speak every language above; offered as an extra choice.
_MULTILINGUAL = (
    ("en-US-AvaMultilingualNeural", "Ava (multilingual)", "f", "Same voice in every language"),
    ("en-US-BrianMultilingualNeural", "Brian (multilingual)", "m", "Same voice in every language"),
    ("en-US-EmmaMultilingualNeural", "Emma (multilingual)", "f", "Same voice in every language"),
)

# Gender of each KALKI catalog voice (and other English voices people may have saved).
VOICE_GENDER = {
    "en-US-AndrewNeural": "m", "en-US-AndrewMultilingualNeural": "m", "en-US-BrianMultilingualNeural": "m",
    "en-US-BrianNeural": "m", "en-US-SteffanNeural": "m", "en-US-GuyNeural": "m", "en-US-ChristopherNeural": "m",
    "en-US-EricNeural": "m", "en-US-RogerNeural": "m", "en-IN-PrabhatNeural": "m",
    "en-US-AvaMultilingualNeural": "f", "en-US-AvaNeural": "f", "en-US-EmmaMultilingualNeural": "f",
    "en-US-EmmaNeural": "f", "en-US-AriaNeural": "f", "en-US-JennyNeural": "f", "en-US-MichelleNeural": "f",
    "en-IN-NeerjaNeural": "f", "en-IN-NeerjaExpressiveNeural": "f",
}

_lock = threading.Lock()
_path: Optional[str] = None
_choices: Optional[Dict[str, str]] = None


def configure(data_dir: str) -> None:
    """Where per-language choices are stored (the service's data folder)."""
    global _path, _choices
    with _lock:
        _path = os.path.join(data_dir, "locale_voices.json")
        _choices = None


def language_key(lang: str) -> str:
    """Map any tag ("de", "de-AT", "nl_BE") to a key in NATIVE_VOICES, or "" if unknown."""
    clean = str(lang or "").strip().replace("_", "-")
    if clean in NATIVE_VOICES:
        return clean
    low = clean.lower()
    if low in ("hinglish", "hi-latn", "hi-en", "hi-rom"):
        return "hi-Latn"
    for key in NATIVE_VOICES:
        if key.lower() == low:
            return key
    prefix = low.split("-", 1)[0]
    for key in NATIVE_VOICES:
        if key.lower().split("-", 1)[0] == prefix and key != "hi-Latn" and not key.startswith("en-"):
            return key
    return ""


def options(lang: str) -> List[dict]:
    """The voices someone can pick for this language: native ones first, then multilingual."""
    key = language_key(lang)
    if not key:
        return []
    native = [{"id": v, "label": n, "gender": g, "note": note, "native": True} for v, n, g, note in NATIVE_VOICES[key]]
    if key.startswith("en-") or key == "hi-Latn":
        return native
    ids = {o["id"] for o in native}
    extra = [{"id": v, "label": n, "gender": g, "note": note, "native": False} for v, n, g, note in _MULTILINGUAL if v not in ids]
    return native + extra


def gender_of(voice: str) -> str:
    voice = str(voice or "")
    if voice in VOICE_GENDER:
        return VOICE_GENDER[voice]
    for entries in NATIVE_VOICES.values():
        for v, _n, g, _note in entries:
            if v == voice:
                return g
    return "m"


def _load() -> Dict[str, str]:
    global _choices
    if _choices is not None:
        return _choices
    data: Dict[str, str] = {}
    if _path and os.path.isfile(_path):
        try:
            with open(_path, "r", encoding="utf-8") as f:
                raw = json.load(f)
            if isinstance(raw, dict):
                data = {str(k): str(v) for k, v in raw.items() if isinstance(v, str)}
        except Exception:
            data = {}
    _choices = data
    return data


def chosen(lang: str) -> str:
    """The voice picked for this language, or "" for automatic."""
    key = language_key(lang)
    with _lock:
        return _load().get(key, "") if key else ""


def choose(lang: str, voice: str) -> str:
    """Remember a voice for one language ("" goes back to automatic). Returns the stored id."""
    key = language_key(lang)
    if not key:
        raise ValueError("unsupported language")
    voice = str(voice or "").strip()
    if voice and voice not in {o["id"] for o in options(key)}:
        raise ValueError("that voice isn't offered for this language")
    with _lock:
        data = dict(_load())
        if voice:
            data[key] = voice
        else:
            data.pop(key, None)
        if _path:
            os.makedirs(os.path.dirname(_path), exist_ok=True)
            tmp = _path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
            os.replace(tmp, _path)
        global _choices
        _choices = data
    return voice


def voice_for(lang: str, base_voice: str) -> str:
    """The voice to speak `lang` with, given the person's main KALKI voice.

    English locales keep the person's chosen voice unless they picked a regional one. Every
    other language uses their pick for it, else the native voice of the same gender.
    """
    key = language_key(lang)
    if not key:
        return base_voice
    pick = chosen(key)
    if pick:
        return pick
    if key.startswith("en-"):
        return base_voice
    if key == "hi-Latn" and "Multilingual" in str(base_voice):
        return base_voice
    gender = gender_of(base_voice)
    for v, _n, g, _note in NATIVE_VOICES[key]:
        if g == gender:
            return v
    return NATIVE_VOICES[key][0][0]
