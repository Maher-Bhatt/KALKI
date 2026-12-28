"""Speech synthesis, voice catalog, emotion prosody, SAPI worker and playback for KALKI."""
from __future__ import annotations

import asyncio
from collections import OrderedDict
from concurrent.futures import Future
import contextlib
import html
import io
import json
import logging
import os
from queue import Empty, Queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import wave
from typing import Optional

try:
    import edge_tts
except ImportError:
    edge_tts = None

if getattr(sys, "frozen", False):
    try:
        import certifi
        _ca = certifi.where()
        if _ca and os.path.isfile(_ca):
            os.environ.setdefault("SSL_CERT_FILE", _ca)
            os.environ.setdefault("REQUESTS_CA_BUNDLE", _ca)
    except Exception:
        pass

import config
from model_defaults import GROQ_FAST, current_groq_model
import locale_voices
import persona

_log = logging.getLogger("kalki.tts")


def _srv(name: str, fallback=None):
    """Resolve mutable/monkeypatchable hooks from server module when loaded."""
    mod = sys.modules.get("server")
    if mod is not None and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


def _text_script_tag(text: str) -> str:
    s = str(text or "")
    # Kana takes precedence over Han in mixed Japanese sentences.
    if any(0x3040 <= ord(ch) <= 0x30FF for ch in s):
        return "ja"
    for ch in s:
        o = ord(ch)
        if 0x0900 <= o <= 0x097F:
            return "deva"
        if 0x4E00 <= o <= 0x9FFF:
            return "zh"
        for start, end, tag in ((0x0600, 0x06FF, "ar"), (0x0980, 0x09FF, "bn"),
                                (0x0A80, 0x0AFF, "gu"), (0x0B80, 0x0BFF, "ta"),
                                (0x0C00, 0x0C7F, "te"), (0x0C80, 0x0CFF, "kn"),
                                (0x0D00, 0x0D7F, "ml"), (0xAC00, 0xD7AF, "ko"),
                                (0x0400, 0x04FF, "ru")):
            if start <= o <= end:
                return tag
        if ch.isalpha() and o > 0x024F:
            return "other"
    return "latin"


_SCRIPT_VOICES = {
    "zh": "zh-CN-YunxiNeural", "ar": "ar-SA-HamedNeural", "bn": "bn-IN-BashkarNeural",
    "gu": "gu-IN-NiranjanNeural", "ta": "ta-IN-ValluvarNeural", "te": "te-IN-MohanNeural",
    "kn": "kn-IN-GaganNeural", "ml": "ml-IN-MidhunNeural", "ko": "ko-KR-InJoonNeural",
    "ru": "ru-RU-DmitryNeural",
}


_EDGE_TOTAL_BUDGET = 9.0
_EDGE_HEDGE_AFTER = 1.8
_EDGE_WARM: dict = {}
_EDGE_TTS_CACHE = {"requested": None, "voice": None, "no_ssl": False}
_TTS_BYTES_CACHE: Optional[OrderedDict[tuple, tuple[bytes, str, str]]] = None
_TTS_BYTES_LOCK = threading.Lock()

_FAST_TWINS = {
    "en-US-AvaMultilingualNeural": "en-US-AvaNeural",
    "en-US-BrianMultilingualNeural": "en-US-BrianNeural",
    "en-US-EmmaMultilingualNeural": "en-US-EmmaNeural",
    "en-US-AndrewMultilingualNeural": "en-US-AndrewNeural",
}


def _tts_cache():
    global _TTS_BYTES_CACHE
    if _TTS_BYTES_CACHE is None:
        _TTS_BYTES_CACHE = OrderedDict()
    return _TTS_BYTES_CACHE


def _cache_tts_put(cache_key, audio: bytes, mime: str, provider: str = "edge") -> None:
    if cache_key is None or not audio:
        return
    with _TTS_BYTES_LOCK:
        cache = _tts_cache()
        cache[cache_key] = (audio, mime, provider)
        cache.move_to_end(cache_key)
        while len(cache) > 64 or sum(len(item[0]) for item in cache.values()) > 12 * 1024 * 1024:
            cache.popitem(last=False)


async def _collect_edge_bytes(communicate) -> bytes:
    buf = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            buf.extend(chunk["data"])
    return bytes(buf)


def _fast_twin_voices(voice: str, text: str, voices: list[str]) -> list[str]:
    twin = _FAST_TWINS.get(str(voice or ""))
    if not twin or _text_script_tag(text) != "latin":
        return voices
    return [twin] + [v for v in voices if v != twin]


def _edge_fallbacks_for(voice: str, text: str) -> list[str]:
    requested = str(voice or "").strip()
    if requested.lower() in ("", "david", "zira", "sapi-female", "en-us-andrewmultilingualneural"):
        requested = "en-US-AndrewNeural"
    script = _text_script_tag(text)
    candidates: list[str] = []

    if script in _SCRIPT_VOICES:
        candidates.append(requested if requested.lower().startswith(script + "-") else _SCRIPT_VOICES[script])
    elif script == "deva":
        if "Multilingual" in requested or requested.startswith("hi-"):
            candidates.append(requested)
        candidates.extend([
            "hi-IN-MadhurNeural",
            "hi-IN-SwaraNeural",
            "en-US-BrianMultilingualNeural",
            "en-US-AvaMultilingualNeural",
            "en-US-EmmaMultilingualNeural",
        ])
    elif script == "ja":
        if requested.startswith("ja-") or ("Multilingual" in requested and requested != "en-US-AndrewMultilingualNeural"):
            candidates.append(requested)
        candidates.extend([
            "ja-JP-KeitaNeural",
            "ja-JP-NanamiNeural",
            "en-US-BrianMultilingualNeural",
            "en-US-AvaMultilingualNeural",
        ])
    else:
        candidates.append(requested)
        if "Multilingual" in requested:
            alt = requested.replace("MultilingualNeural", "Neural")
            if alt not in candidates:
                candidates.append(alt)
        low = requested.lower()
        if low.startswith("es-"):
            candidates.extend(["es-ES-AlvaroNeural", "es-MX-JorgeNeural", "es-ES-ElviraNeural", "en-US-BrianMultilingualNeural"])
        elif low.startswith("fr-"):
            candidates.extend(["fr-FR-YvesNeural", "fr-FR-YvetteNeural", "en-US-BrianMultilingualNeural"])
        elif low.startswith("de-"):
            candidates.extend(["de-DE-ChristophNeural", "de-DE-TanjaNeural", "en-US-BrianMultilingualNeural"])
        elif low.startswith("nl-"):
            candidates.extend(["nl-NL-MaartenNeural", "nl-NL-FennaNeural", "en-US-BrianMultilingualNeural"])
        elif low.startswith("ja-"):
            candidates.extend(["ja-JP-KeitaNeural", "ja-JP-NanamiNeural", "en-US-BrianMultilingualNeural"])
        elif low.startswith("hi-"):
            candidates.extend(["hi-IN-MadhurNeural", "hi-IN-SwaraNeural", "en-IN-NeerjaNeural", "en-US-BrianMultilingualNeural", "en-US-AvaMultilingualNeural", "en-US-AndrewNeural"])
        elif low.startswith("en-in"):
            candidates.extend(["en-IN-NeerjaNeural", "hi-IN-MadhurNeural", "en-US-BrianMultilingualNeural", "en-US-AvaMultilingualNeural", "en-US-AndrewNeural"])
        elif low.startswith("en-gb"):
            candidates.extend(["en-GB-RyanNeural", "en-GB-SoniaNeural", "en-US-AndrewNeural"])
        for fallback_voice in ("en-US-AndrewNeural", "en-US-BrianMultilingualNeural", "en-US-GuyNeural", "en-US-AriaNeural"):
            candidates.append(fallback_voice)

    seen: set[str] = set()
    out: list[str] = []
    for c in candidates:
        if c and c not in seen and c.lower() != "en-in-prabhatneural":
            seen.add(c)
            out.append(c)
    return out


async def _edge_once(text, voice, rate, volume, pitch) -> bytes:
    if edge_tts is None:
        raise RuntimeError("edge-tts is not installed")
    communicate = edge_tts.Communicate(text, voice, rate=rate, volume=volume, pitch=pitch)
    audio = await _collect_edge_bytes(communicate)
    if not audio:
        raise RuntimeError(f"Edge returned no audio for {voice}")
    return audio


async def _edge_hedged(text, voice, rate, volume, pitch, *, budget: float, hedge: bool) -> bytes:
    loop = asyncio.get_running_loop()
    end = loop.time() + max(0.5, budget)
    tasks = {asyncio.ensure_future(_edge_once(text, voice, rate, volume, pitch))}
    hedged = not hedge
    last_exc: Optional[Exception] = None
    try:
        while tasks:
            wait_for = end - loop.time()
            if not hedged:
                wait_for = min(wait_for, _EDGE_HEDGE_AFTER)
            if wait_for <= 0:
                break
            done, tasks = await asyncio.wait(tasks, timeout=wait_for, return_when=asyncio.FIRST_COMPLETED)
            for t in done:
                if t.exception() is None:
                    return t.result()
                last_exc = t.exception()
            if not hedged and loop.time() < end - 0.5:
                hedged = True
                tasks.add(asyncio.ensure_future(_edge_once(text, voice, rate, volume, pitch)))
            elif not done and hedged and not tasks:
                break
        raise last_exc or TimeoutError(f"Edge TTS timed out for {voice}")
    finally:
        for t in tasks:
            t.cancel()


def _is_network_down_error(exc: Exception) -> bool:
    msg = str(exc or "").lower()
    if isinstance(exc, OSError) and any(tok in msg for tok in ("getaddrinfo", "name resolution", "network is unreachable", "no address", "errno 11001")):
        return True
    return any(tok in msg for tok in (
        "getaddrinfo failed",
        "cannot connect to host",
        "temporary failure in name resolution",
        "network is unreachable",
        "failed to establish a new connection",
        "nodename nor servname",
        "no route to host",
    ))


async def _speak_async_bytes(text, voice, rate, volume, pitch="+0Hz") -> bytes:
    script = _text_script_tag(text)
    voices_to_try = _fast_twin_voices(voice, text, _edge_fallbacks_for(voice, text))
    cache_key = (voice, script)
    cached_v = _EDGE_TTS_CACHE.get("voice") if _EDGE_TTS_CACHE.get("requested") == cache_key else None
    if cached_v and cached_v in voices_to_try:
        voices_to_try = [cached_v] + [v for v in voices_to_try if v != cached_v]

    loop = asyncio.get_running_loop()
    deadline = loop.time() + _EDGE_TOTAL_BUDGET
    last_exc = None
    for idx, target_voice in enumerate(voices_to_try):
        remaining = deadline - loop.time()
        if remaining <= 0.4:
            break
        try:
            audio = await _edge_hedged(
                text, target_voice, rate, volume, pitch,
                budget=remaining if idx == 0 else min(remaining, 4.0),
                hedge=idx == 0,
            )
            if audio:
                _EDGE_TTS_CACHE["requested"] = cache_key
                _EDGE_TTS_CACHE["voice"] = target_voice
                _EDGE_TTS_CACHE["no_ssl"] = False
                _EDGE_WARM[target_voice] = time.time()
                return audio
        except Exception as exc:
            last_exc = exc
            if _is_network_down_error(exc):
                break
    raise last_exc or RuntimeError("Edge TTS failed for candidate voices")


def warm_tts_voice(force: bool = False) -> None:
    """Start only workers needed by the selected speech engine."""
    provider = _srv("_tts_provider", _tts_provider)()
    if os.name == "nt" and provider in ("hybrid", "piper", "sapi"):
        _srv("_ensure_sapi_worker", _ensure_sapi_worker)()
    if edge_tts is None or provider not in ("edge", "hybrid"):
        return
    try:
        voice = _resolve_tts_voice()
    except Exception:
        return
    if not voice:
        return
    voice = _FAST_TWINS.get(voice, voice)
    if not force and time.time() - _EDGE_WARM.get(voice, 0) < 240:
        return
    _EDGE_WARM[voice] = time.time()

    def _run():
        try:
            asyncio.run(_edge_hedged("Hi.", voice, "+0%", "+0%", "+0Hz", budget=8.0, hedge=False))
            _EDGE_WARM[voice] = time.time()
        except Exception as exc:
            _EDGE_WARM.pop(voice, None)
            _log.debug("Edge TTS warm-up failed for %s: %s", voice, exc)

    threading.Thread(target=_run, name="kalki-tts-warm", daemon=True).start()


# Strip formatting before synthesis.
_SPEECH_FILTERS = [
    (re.compile(r"\[(?:TASK|REMIND|NOTE|ACTION):[\s\S]*?\]", re.IGNORECASE), " "),
    (re.compile(r"\[[A-Z_]+:\s*[^\]]+\]"), " "),
    (re.compile(r"TOOL CALL:\s*.+"), " "),
    (re.compile(r"```[\s\S]*?```"), " "),                    # code blocks: skip entirely
    (re.compile(r"`([^`]+)`"), r"\1"),                       # `inline code`
    (re.compile(r"</?(?:speak|prosody|voice|break|say-as|emphasis|sub|p|s|br|span|div|code|pre|b|i|strong|em|a|li|ul|ol)\b[^>]*>", re.IGNORECASE), " "),
    (re.compile(r"https?://\S+"), " "),                      # URLs: skip raw links
    (re.compile(r"\|.*\|"), " "),                            # table lines
    (re.compile(r"\*\*([^*]+)\*\*"), r"\1"),                 # **bold**
    (re.compile(r"(?<!\w)\*([^*]+)\*(?!\w)"), r"\1"),        # *italic*
    (re.compile(r"__([^_]+)__"), r"\1"),                     # __bold__
    (re.compile(r"(?<!\w)_([^_]+)_(?!\w)"), r"\1"),          # _italic_
    (re.compile(r"^\s*#{1,6}\s+", re.M), ""),                # # headers
    (re.compile(r"^\s*[-•*]\s+", re.M), ""),                 # bullet markers
    (re.compile(r"^\s*\d+\.\s+", re.M), ""),                 # 1. 2. list markers
    (re.compile(r"^\s*>\s*", re.M), ""),                     # > quotes
    (re.compile(r"\[([^\]]+)\]\([^)]+\)"), r"\1"),           # [text](url)
    (re.compile(r"~~([^~]+)~~"), r"\1"),                     # ~~strike~~
]

_SENTENCE_SPLIT_RE = re.compile(r"(?:(?<=[.!?।॥])\s+|(?<=[。！？])\s*|\n+)")


def clean_for_speech(text):
    """Strip markdown / code / list noise so TTS speaks naturally."""
    if not text:
        return ""
    out = text
    for pat, repl in _SPEECH_FILTERS:
        out = pat.sub(repl, out)
    return re.sub(r"\s+", " ", out).strip()


def chunk_text_for_tts(text, max_chars=950):
    """Split long clean text into natural sentence/word chunks so no TTS provider truncates output."""
    clean = _srv("clean_for_speech", clean_for_speech)(text)
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]
    is_cjk = _text_script_tag(clean) == "ja"
    joiner = "" if is_cjk else " "
    out = []
    buf = ""
    for part in _SENTENCE_SPLIT_RE.split(clean):
        piece = part.strip()
        if not piece:
            continue
        if len(piece) > max_chars:
            if buf:
                out.append(buf)
                buf = ""
            words = list(piece) if is_cjk else piece.split()
            cur = ""
            for w in words:
                cand = (cur + ("" if is_cjk else " ") + w) if cur else w
                if len(cand) > max_chars and cur:
                    out.append(cur)
                    cur = w
                else:
                    cur = cand
            if cur:
                out.append(cur)
            continue
        cand = (buf + joiner + piece) if buf else piece
        if len(cand) > max_chars and buf:
            out.append(buf)
            buf = piece
        else:
            buf = cand
    if buf:
        out.append(buf)
    return out


def _concat_wav_bytes(segments):
    if not segments:
        return b""
    if len(segments) == 1:
        return segments[0]
    frames = []
    params = None
    for seg in segments:
        try:
            with wave.open(io.BytesIO(seg), "rb") as w:
                seg_params = (w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getcomptype(), w.getcompname())
                if params is None:
                    params = seg_params
                elif seg_params[:3] != params[:3]:
                    return segments[0]
                frames.append(w.readframes(w.getnframes()))
        except Exception:
            return b"".join(segments)
    if params is None:
        return segments[0]
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((*params[:3], 0, params[3], params[4]))
        for chunk in frames:
            out.writeframes(chunk)
    return buf.getvalue()


def _concat_mp3_bytes(segments):
    if not segments:
        return b""
    if len(segments) == 1:
        return segments[0]
    cleaned = [segments[0]]
    for seg in segments[1:]:
        if len(seg) > 10 and seg[:3] == b"ID3":
            size_bytes = seg[6:10]
            tag_size = (
                ((size_bytes[0] & 0x7F) << 21)
                | ((size_bytes[1] & 0x7F) << 14)
                | ((size_bytes[2] & 0x7F) << 7)
                | (size_bytes[3] & 0x7F)
            )
            offset = 10 + tag_size
            cleaned.append(seg[offset:] if offset < len(seg) else seg)
        else:
            cleaned.append(seg)
    return b"".join(cleaned)


def split_sentences_for_tts(text):
    """Splits conversational text into two chunks for instant pipelined playback:
    chunk 0 plays immediately, while chunk 1 synthesizes in the background."""
    clean = _srv("clean_for_speech", clean_for_speech)(text)
    if not clean:
        return []
    is_cjk = _text_script_tag(clean) == "ja"
    if len(clean) < (55 if is_cjk else 120) or (not is_cjk and len(clean.split()) < 18):
        return [clean]
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(clean) if p.strip()]
    if len(parts) <= 1:
        return chunk_text_for_tts(clean, max_chars=950)
    s0 = parts[0]
    idx = 1
    while idx < len(parts) and ((not is_cjk and len(s0.split()) < 4) or len(s0) < 20):
        s0 = s0 + ("" if is_cjk else " ") + parts[idx]
        idx += 1
    joiner = "" if is_cjk else " "
    s_rest = joiner.join(parts[idx:]).strip()
    if not s_rest:
        return chunk_text_for_tts(s0, max_chars=950)
    return chunk_text_for_tts(s0, max_chars=950) + chunk_text_for_tts(s_rest, max_chars=950)


def extract_conversational_lead(text, max_sentences=120, max_chars=24000):
    """Extracts full conversational text from AI responses for natural desktop speech."""
    if not text:
        return ""
    clean = _srv("clean_for_speech", clean_for_speech)(text)
    if len(clean) <= max_chars:
        return clean
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(clean) if p.strip()]
    lead = []
    total = 0
    for s in parts:
        s = s.strip()
        if not s:
            continue
        if total + len(s) > max_chars and lead:
            break
        lead.append(s)
        total += len(s)
        if len(lead) >= max_sentences:
            break
    res = " ".join(lead).strip()
    return res if res else clean[:max_chars]


def stop_speaking():
    """Hard-cut whatever KALKI is currently saying and free the audio device."""
    log = _srv("log", print)
    state = _srv("STATE", {})
    events = _srv("events")
    pygame = _srv("pygame")
    pygame_ok = bool(_srv("PYGAME_OK", False))
    stop_flag = _srv("_stop_speaking_flag")
    try:
        if stop_flag is not None:
            stop_flag.set()
        if pygame_ok and pygame is not None:
            try:
                pygame.mixer.music.stop()
                pygame.mixer.music.unload()
            except (OSError, RuntimeError) as exc:
                log(f"tts stop/unload warning: {exc}")
            try:
                pygame.mixer.quit()   # release the BT/audio device immediately
            except (OSError, RuntimeError) as exc:
                log(f"tts mixer quit warning: {exc}")
        state["speaking"] = False
        if events is not None:
            events.publish("speaking", {"speaking": False})
            events.notify_status()
        return True
    except Exception as e:
        log(f"stop_speaking error: {e}")
        return False


_TTS_DEV_RESOLVED = False
_TTS_DEV = None


def _tts_output_device():
    """Resolve config.TTS_OUTPUT_DEVICE (a name substring) to an exact SDL
    output-device name, cached. Empty config -> system default (None)."""
    global _TTS_DEV_RESOLVED, _TTS_DEV
    if _TTS_DEV_RESOLVED:
        return _TTS_DEV
    _TTS_DEV_RESOLVED = True
    cfg = _srv("config", config)
    log = _srv("log", print)
    pygame = _srv("pygame")
    want = (getattr(cfg, "TTS_OUTPUT_DEVICE", "") or "").strip().lower()
    if want and pygame is not None:
        try:
            import pygame._sdl2.audio as _a
            need_quit = not pygame.mixer.get_init()
            if need_quit:
                pygame.mixer.init()
            names = list(_a.get_audio_device_names(False))
            if need_quit:
                pygame.mixer.quit()
            _TTS_DEV = next((n for n in names if want in (n or "").lower()), None)
            log(f"TTS output device: {_TTS_DEV or 'default (no match for ' + want + ')'}")
        except Exception as e:
            log(f"TTS output device lookup failed: {e}")
    return _TTS_DEV


DEFAULT_NEURAL_VOICE = "en-US-AndrewNeural"

VOICE_CATALOG = (
    {"id": "en-US-AndrewNeural", "label": "Andrew", "accent": "US Warm", "tier": "free", "groq_voice": "troy", "sapi_voice": "david", "desc": "Warm, human, expressive default KALKI voice across every PC."},
    {"id": "en-US-AvaMultilingualNeural", "label": "Ava", "accent": "US Expressive", "tier": "free", "groq_voice": "autumn", "sapi_voice": "zira", "desc": "Bright, conversational multilingual female voice."},
    {"id": "en-US-BrianMultilingualNeural", "label": "Brian", "accent": "Multilingual Deep", "tier": "free", "groq_voice": "daniel", "sapi_voice": "david", "desc": "Grounded multilingual studio voice for English, Hindi & Hinglish."},
    {"id": "en-US-EmmaMultilingualNeural", "label": "Emma", "accent": "Multilingual Clear", "tier": "free", "groq_voice": "hannah", "sapi_voice": "zira", "desc": "Crisp, natural multilingual companion voice."},
    {"id": "en-US-AriaNeural", "label": "Aria", "accent": "US Lively", "tier": "free", "groq_voice": "diana", "sapi_voice": "zira", "desc": "Animated expressive voice for storytelling and punchy reactions."},
    {"id": "en-IN-NeerjaNeural", "label": "Neerja", "accent": "IN Natural", "tier": "free", "groq_voice": "autumn", "sapi_voice": "zira", "desc": "Natural Indian English pronunciation."},
    {"id": "en-US-SteffanNeural", "label": "Steffan", "accent": "US Studio", "tier": "free", "groq_voice": "troy", "sapi_voice": "david", "desc": "Clean, sharp broadcast voice."},
)
_VOICE_BY_ID = {item["id"]: item for item in VOICE_CATALOG}

_LOCALE_DEFAULT_VOICES = {
    "hi-Latn": "en-US-BrianMultilingualNeural",
    "hi-IN": "hi-IN-MadhurNeural",
    "es-ES": "es-ES-AlvaroNeural",
    "fr-FR": "fr-FR-YvesNeural",
    "de-DE": "de-DE-ChristophNeural",
    "ja-JP": "ja-JP-KeitaNeural",
    "nl-NL": "nl-NL-MaartenNeural",
    "en-GB": "en-GB-RyanNeural",
}


def _active_plan() -> str:
    cfg = _srv("config", config)
    raw = str(getattr(cfg, "ACCOUNT_PLAN", "free") or "free").strip().lower()
    return raw if raw in ("pro", "ultra") else "free"


def _resolve_tts_voice(plan: str | None = None) -> str:
    """Resolve active neural voice without paywall barriers."""
    _ = plan
    cfg = _srv("config", config)
    raw = str(getattr(cfg, "TTS_VOICE", "") or "").strip()
    low = raw.lower()
    if not raw or low in ("david", "zira", "sapi-female", "en-us-andrewmultilingualneural", "en-in-prabhatneural"):
        return DEFAULT_NEURAL_VOICE
    return raw


def _select_speech_voice(text: str, base_voice: Optional[str] = None) -> str:
    """Adapt the effective cloud voice automatically for non-Latin scripts or non-US active locales."""
    cfg = _srv("config", config)
    voice = str(base_voice or _srv("_resolve_tts_voice", _resolve_tts_voice)() or DEFAULT_NEURAL_VOICE).strip()
    script = _text_script_tag(text)
    if script in _SCRIPT_VOICES:
        return voice if voice.lower().startswith(script + "-") else _SCRIPT_VOICES[script]
    if script == "deva":
        picked = locale_voices.chosen("hi-IN")
        if picked:
            return picked
        if "Multilingual" in voice or voice.lower().startswith("hi-"):
            return voice
        return locale_voices.voice_for("hi-IN", voice)
    if script == "ja":
        picked = locale_voices.chosen("ja-JP")
        if picked:
            return picked
        if voice.lower().startswith("ja-") or ("Multilingual" in voice and voice.lower() != "en-us-andrewmultilingualneural"):
            return voice
        return locale_voices.voice_for("ja-JP", voice)
    lang = persona.normalize_language_code(getattr(cfg, "STT_LANGUAGE", "en-IN"))
    native = locale_voices.voice_for("hi-Latn" if lang == "hi-IN" else lang, voice)
    if native != voice:
        return native
    if voice == DEFAULT_NEURAL_VOICE and lang in _LOCALE_DEFAULT_VOICES:
        return _LOCALE_DEFAULT_VOICES[lang]
    return voice


def tts_voices_payload() -> dict:
    cfg = _srv("config", config)
    plan = _srv("_active_plan", _active_plan)()
    active = _srv("_resolve_tts_voice", _resolve_tts_voice)(plan)
    return {
        "ok": True,
        "plan": plan,
        "activeVoice": active,
        "defaultVoice": DEFAULT_NEURAL_VOICE,
        "language": locale_voices.language_key(getattr(cfg, "STT_LANGUAGE", "en-IN")),
        "languageVoice": locale_voices.chosen(getattr(cfg, "STT_LANGUAGE", "en-IN")),
        "languageVoiceAuto": locale_voices.voice_for(getattr(cfg, "STT_LANGUAGE", "en-IN"), active),
        "languageVoices": locale_voices.options(getattr(cfg, "STT_LANGUAGE", "en-IN")),
        "voices": [
            {
                "id": v["id"],
                "label": v["label"],
                "accent": v["accent"],
                "tier": "free",
                "locked": False,
                "desc": v["desc"],
            }
            for v in VOICE_CATALOG
        ],
    }


def _shift_percent(base_str: str, delta: int) -> str:
    try:
        base = int(str(base_str or "0").replace("%", "").replace("+", "").strip() or 0)
    except Exception:
        base = 0
    val = max(-25, min(35, base + delta))
    return f"+{val}%" if val >= 0 else f"{val}%"


def _shift_hz(base_str: str, delta: int) -> str:
    try:
        base = int(str(base_str or "0").lower().replace("hz", "").replace("+", "").strip() or 0)
    except Exception:
        base = 0
    val = max(-20, min(18, base + delta))
    return f"+{val}Hz" if val >= 0 else f"{val}Hz"


def analyze_speech_emotion(text: str, persona_name: str | None = None) -> tuple[str, str, str]:
    """Compute persona- and emotion-matched (rate, pitch, volume) strings for expressive neural & SAPI delivery."""
    cfg = _srv("config", config)
    state = _srv("STATE", {})
    base_rate = str(getattr(cfg, "TTS_RATE", "+0%") or "+0%")
    base_pitch = str(getattr(cfg, "TTS_PITCH", "+0Hz") or "+0Hz")
    base_volume = str(getattr(cfg, "TTS_VOLUME", "+0%") or "+0%")
    if not getattr(cfg, "TTS_EMOTIONS", True):
        return _shift_percent(base_rate, 0), _shift_hz(base_pitch, 0), _shift_percent(base_volume, 0)

    raw_s = str(text or "").strip()
    low = raw_s.lower()
    active_persona = (persona_name or persona.current(cfg) or "buddy").lower()
    agg_streak = int(state.get("mood_aggressive_streak", 0) or 0) if persona_name is None else 0
    is_savage = active_persona == "savage"
    has_caps_shout = bool(re.search(r"\b[A-Z]{3,}\b", raw_s))
    anger_cues = (
        "warning", "critical", "crashed", "error", "alert", "blocked", "furious", "angry",
        "pathetic", "useless", "garbage", "trash", "idiot", "stupid", "moron", "wtf",
        "damn", "hell", "shut up", "stop it", "enough", "nonsense", "clown", "excuse",
        "pagal", "bewakoof", "ghatiya", "bakwaas", "dimag", "aukat", "chup", "chetaavni",
        "चेतावनी", "खतरा", "लॉक", "बकवास", "दिमाग", "चुप",
    )
    is_angry_heat = any(w in low for w in anger_cues) or "?!" in raw_s or "!?" in raw_s or low.count("!") >= 2
    d_rate = 0
    d_pitch = 0
    d_vol = 0

    if active_persona == "calm":
        d_rate, d_pitch = -5, -2
    elif is_savage or agg_streak > 0:
        if any(w in low for w in ("warning", "critical", "crashed", "error", "alert", "blocked", "चेतावनी", "खतरा", "लॉक")):
            d_rate, d_pitch, d_vol = 11, -6, 10
        elif is_angry_heat or has_caps_shout:
            d_rate, d_pitch, d_vol = 13, -7, 12
        elif "!" in low or low.count("?") >= 2 or any(w in low for w in ("bro", "bhai", "seriously", "roast", "dumbass", "shit", "fuck")):
            d_rate, d_pitch, d_vol = 11, -4, 10
        elif low.endswith(("?", "？")):
            d_rate, d_pitch, d_vol = 8, -2, 8
        else:
            d_rate, d_pitch, d_vol = 9, -5, 8
    elif any(w in low for w in ("warning", "critical", "crashed", "error", "alert", "careful", "blocked")):
        d_rate, d_pitch = 7, 2
    elif is_angry_heat or has_caps_shout:
        d_rate, d_pitch, d_vol = 9, -4, 8
    elif any(w in low for w in ("sorry", "don't worry", "dont worry", "take a breath", "you got this", "apolog", "unfortunately", "maaf")):
        d_rate, d_pitch, d_vol = -5, -2, -4
    elif any(w in low for w in ("awesome", "let's go", "lets go", "boom", "nailed it", "hell yeah", "congrats", "amazing", "incredible", "shabaash", "kamaal", "zabardast", "माशाअल्लाह", "बढ़िया", "genial", "super")) or low.count("!") >= 2:
        d_rate, d_pitch, d_vol = 7, 4, 5
    elif low.endswith(("?", "？")):
        d_rate, d_pitch = 2, 3
    elif low.endswith(("!", "！")):
        d_rate, d_pitch, d_vol = 5, 3, 4

    return _shift_percent(base_rate, d_rate), _shift_hz(base_pitch, d_pitch), _shift_percent(base_volume, d_vol)


def _tts_provider():
    cfg = _srv("config", config)
    raw = str(getattr(cfg, "TTS_PROVIDER", "edge") or "edge").strip().lower()
    return raw if raw in ("edge", "hybrid", "piper", "sapi", "groq", "elevenlabs", "openai") else "edge"


def _speech_language(text: str) -> str:
    cfg = _srv("config", config)
    chosen = str(getattr(cfg, "STT_LANGUAGE", "en-IN") or "en-IN").replace("_", "-")
    script = _text_script_tag(text)
    if script == "deva":
        if locale_voices.language_key(chosen) == "hi-Latn":
            return "hi-IN"
        return chosen if chosen.split("-")[0].lower() in ("hi", "mr", "ne") else "hi-IN"
    return chosen if script == "latin" else script


def _sapi_voice_token(voice, language: str, preference: str):
    from locale import windows_locale

    eff_lang = "en-IN" if language.strip().lower().replace("_", "-") == "hi-latn" else language
    family = eff_lang.split("-")[0].lower()
    normalized = eff_lang.replace("-", "_").lower()
    candidates = []
    tokens = voice.GetVoices()
    for index in range(tokens.Count):
        token = tokens.Item(index)
        try:
            locales = [
                windows_locale.get(int(value, 16), "").lower()
                for value in str(token.GetAttribute("Language")).split(";") if value.strip()
            ]
        except (ValueError, OSError):
            continue
        if family and not any(tag.split("_")[0] == family for tag in locales):
            continue
        label = str(token.GetDescription() or "").lower()
        candidates.append(((normalized in locales, bool(preference and preference in label)), token))
    if not candidates:
        if family:
            raise RuntimeError(f"No Windows speech voice is installed for {language}.")
        return voice.Voice
    return max(candidates, key=lambda candidate: candidate[0])[1]


_SAPI_REQ_Q = None
_SAPI_Q_LOCK = threading.Lock()
_SAPI_WORKER = None
_SAPI_STARTUP = None


def _parse_tts_rate_to_sapi(rate_str: str) -> int:
    """Convert percentage '+15%' / '-10%' rate string into SAPI Rate (-6..8)."""
    try:
        pct = int(str(rate_str or "0").replace("%", "").replace("+", "").strip() or 0)
        return max(-6, min(8, round((pct + 10) / 12.0)))
    except Exception:
        return 1


def _build_sapi_xml(text: str, pitch_str: str) -> Optional[str]:
    """Return SAPI5 XML wrapped with pitch shift when non-zero; None for plain text."""
    try:
        hz = int(str(pitch_str or "0").lower().replace("hz", "").replace("+", "").strip() or 0)
    except ValueError:
        hz = 0
    absmiddle = max(-8, min(8, round(hz / 2)))
    if absmiddle == 0:
        return None
    return f'<pitch absmiddle="{absmiddle}">{html.escape(text)}</pitch>'


def _sapi_worker_loop(req_q, startup: Future | None = None) -> None:
    try:
        import comtypes
        import comtypes.client

        comtypes.CoInitialize()
    except Exception as exc:
        if startup is not None:
            startup.set_exception(RuntimeError(f"Windows SAPI could not initialize ({type(exc).__name__}): {exc}"))
        else:
            raise
        return
    if startup is not None:
        startup.set_result(None)
    voice = None
    last_voice_choice = None
    try:
        while True:
            item = req_q.get()
            if item is None:
                break
            text, voice_pref, language, sapi_rate, reply_q = item
            try:
                if voice is None:
                    voice = comtypes.client.CreateObject("SAPI.SpVoice")
                    last_voice_choice = None
                preference = str(voice_pref or "").strip().lower()
                if not preference:
                    picked_lang_voice = locale_voices.chosen(language)
                    if picked_lang_voice:
                        preference = "zira" if locale_voices.gender_of(picked_lang_voice) == "f" else "david"
                if preference in ("sapi-female", "female"):
                    preference = "zira"
                choice = (language, preference)
                if choice != last_voice_choice:
                    try:
                        voice.Voice = _srv("_sapi_voice_token", _sapi_voice_token)(voice, language, preference)
                    except (comtypes.COMError, RuntimeError):
                        if language and language.split("-")[0].lower() != "en":
                            raise RuntimeError(f"Windows could not select a speech voice for {language}.") from None
                        if last_voice_choice is not None:
                            voice = comtypes.client.CreateObject("SAPI.SpVoice")
                    last_voice_choice = choice
                stream = comtypes.client.CreateObject("SAPI.SpMemoryStream")
                wf = stream.Format.GetWaveFormatEx()
                rate_str, pitch_str, vol_str = analyze_speech_emotion(text)
                emo_rate = _parse_tts_rate_to_sapi(rate_str)
                try:
                    vol_pct = int(str(vol_str or "0").replace("%", "").replace("+", "").strip() or 0)
                except ValueError:
                    vol_pct = 0
                voice.Rate = max(-6, min(8, emo_rate if rate_str != "+0%" else sapi_rate))
                voice.Volume = max(65, min(100, 92 + vol_pct))
                voice.AudioOutputStream = stream
                cfg_cur = _srv("config", config)
                spoke_xml = False
                if getattr(cfg_cur, "TTS_EMOTIONS", True):
                    sapi_xml = _build_sapi_xml(text, pitch_str)
                    if sapi_xml:
                        try:
                            # Use SVSFIsXML (8) alone; mixing SVSFIsNotXML (16) reads XML tags aloud.
                            voice.Speak(sapi_xml, 8)
                            spoke_xml = bool(stream.GetData())
                        except Exception:
                            spoke_xml = False
                if not spoke_xml:
                    voice.Speak(text, 16)
                pcm = bytes(stream.GetData() or b"")
                buf = io.BytesIO()
                with wave.open(buf, "wb") as wav_out:
                    wav_out.setnchannels(int(getattr(wf, "Channels", 1) or 1))
                    wav_out.setsampwidth(max(1, int(getattr(wf, "BitsPerSample", 16) or 16) // 8))
                    wav_out.setframerate(int(getattr(wf, "SamplesPerSec", 22050) or 22050))
                    wav_out.writeframes(pcm)
                reply_q.put((True, buf.getvalue()))
            except Exception as exc:
                voice = None
                reply_q.put((False, exc))
    finally:
        with contextlib.suppress(Exception):
            comtypes.CoUninitialize()


def _ensure_sapi_worker():
    global _SAPI_REQ_Q, _SAPI_WORKER, _SAPI_STARTUP
    with _SAPI_Q_LOCK:
        if _SAPI_WORKER is None or not _SAPI_WORKER.is_alive():
            _SAPI_REQ_Q = Queue()
            _SAPI_STARTUP = Future()
            _SAPI_WORKER = _srv("threading", threading).Thread(
                target=_srv("_sapi_worker_loop", _sapi_worker_loop),
                args=(_SAPI_REQ_Q, _SAPI_STARTUP), daemon=True, name="kalki-sapi-tts",
            )
            _SAPI_WORKER.start()
        return _SAPI_REQ_Q, _SAPI_STARTUP


def _build_fast_sapi_bytes(text: str, language: str = "") -> bytes:
    """Synthesize a WAV in memory with a persistent Windows SAPI worker."""
    if os.name != "nt":
        raise RuntimeError("Windows SAPI is unavailable on this platform")
    cfg = _srv("config", config)
    req_q, startup = _srv("_ensure_sapi_worker", _ensure_sapi_worker)()
    try:
        startup.result(timeout=12.0)
    except TimeoutError as exc:
        raise RuntimeError("Windows SAPI did not initialize within 12 seconds") from exc
    reply_q = Queue(maxsize=1)
    voice_pref = str(getattr(cfg, "TTS_SAPI_VOICE", "") or getattr(cfg, "TTS_VOICE", "") or "")
    sapi_rate = _parse_tts_rate_to_sapi(getattr(cfg, "TTS_RATE", "+0%"))
    req_q.put((text, voice_pref, language, sapi_rate, reply_q))
    try:
        ok, payload = reply_q.get(timeout=12.0)
    except Empty as exc:
        raise RuntimeError("Windows SAPI did not synthesize speech within 12 seconds") from exc
    if not ok:
        raise payload
    if not payload or len(payload) <= 44:
        raise RuntimeError("Windows SAPI returned empty audio")
    return payload


def _prewarm_tts() -> None:
    warm_tts_voice()


def _groq_tts_available():
    cfg = _srv("config", config)
    is_secret = _srv("_is_configured_secret")
    key = getattr(cfg, "GROQ_API_KEY", "")
    if callable(is_secret):
        return is_secret(key)
    return bool(str(key or "").strip() and not str(key).startswith(("PASTE_", "your_")))


def _tts_timeout_seconds():
    cfg = _srv("config", config)
    try:
        return max(1, min(10, float(getattr(cfg, "TTS_GROQ_TIMEOUT_SEC", 3))))
    except Exception:
        return 3


def _build_groq_tts_bytes(text: str) -> bytes:
    if not _srv("_groq_tts_available", _groq_tts_available)():
        raise RuntimeError("Groq API key is not configured")
    cfg = _srv("config", config)
    voice_meta = _VOICE_BY_ID.get(_srv("_resolve_tts_voice", _resolve_tts_voice)(), {})
    groq_voice = voice_meta.get("groq_voice") or ("daniel" if persona.current(cfg) == "savage" else "troy")
    limit = 200  # Orpheus provider request limit.
    chunks = chunk_text_for_tts(text, max_chars=limit) or [str(text or "").strip()]
    segments = [chunk[start:start + limit] for chunk in chunks for start in range(0, len(chunk), limit)]
    wav_parts = []
    for seg in segments:
        payload = json.dumps({
            "model": "canopylabs/orpheus-v1-english",
            "input": seg,
            "voice": groq_voice,
            "response_format": "wav",
        }).encode("utf-8")
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/audio/speech",
            data=payload,
            headers={
                "Authorization": f"Bearer {cfg.GROQ_API_KEY}",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI/2.0",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=max(10.0, _srv("_tts_timeout_seconds", _tts_timeout_seconds)() * 2.5)) as r:
            data = r.read()
        if not data:
            raise RuntimeError("Groq TTS returned empty audio")
        wav_parts.append(data)
    return _concat_wav_bytes(wav_parts)


def _build_local_tts(text: str, language: str, provider: str) -> tuple[bytes, str, str]:
    cfg = _srv("config", config)
    runtime_mod = _srv("_runtime")
    piper_error = None
    if provider == "piper":
        import piper_speech

        voice_home = os.path.join(runtime_mod.user_data_dir, "voices") if runtime_mod is not None else ""
        try:
            return piper_speech.synthesize(
                text, language, getattr(cfg, "TTS_PIPER_MODEL_DIR", ""), voice_home=voice_home,
            )
        except (RuntimeError, OSError, ValueError) as exc:
            piper_error = exc
    if os.name == "nt":
        if provider == "sapi" or _srv("_fallback_voice_allowed", _fallback_voice_allowed)():
            return _srv("_build_fast_sapi_bytes", _build_fast_sapi_bytes)(text, language), "audio/wav", "windows-sapi"
    else:
        executable = shutil.which("espeak-ng") or shutil.which("espeak")
        if executable:
            result = subprocess.run(
                [executable, "--stdout", "-v", language, "--stdin"],
                input=text.encode("utf-8"), capture_output=True, check=True, timeout=15,
            )
            if result.stdout.startswith(b"RIFF"):
                return result.stdout, "audio/wav", "linux-local"
    if piper_error is not None:
        raise piper_error
    raise RuntimeError("No local speech engine is installed for this language.")


def _build_tts_bytes(text: str, *, local_only: bool = False) -> tuple[bytes, str, str]:
    """Render WAV or MP3 using the selected engine with full expression and multi-voice support."""
    cfg = _srv("config", config)
    log = _srv("log", print)
    clean_text = str(text or "").strip()
    if not clean_text:
        raise ValueError("empty text")
    provider = _srv("_tts_provider", _tts_provider)()
    language = _speech_language(clean_text)
    if local_only:
        return _srv("_build_local_tts", _build_local_tts)(clean_text, language, "sapi" if provider == "sapi" else "piper")
    if provider in ("elevenlabs", "openai"):
        from speech_providers import synthesize

        vault_mod = _srv("api_vault")
        key_name = "ELEVENLABS_API_KEY" if provider == "elevenlabs" else "OPENAI_API_KEY"
        key = getattr(cfg, key_name, "") or (vault_mod.get_secret(key_name) if vault_mod else "")
        return synthesize(provider, clean_text, key, timeout=_srv("_tts_timeout_seconds", _tts_timeout_seconds)())
    if provider in ("piper", "sapi"):
        return _srv("_build_local_tts", _build_local_tts)(clean_text, language, provider)
    if provider == "groq" and language.split("-", 1)[0].lower() != "en":
        return _srv("_build_local_tts", _build_local_tts)(clean_text, language, "piper")

    voice = _srv("_select_speech_voice", _select_speech_voice)(clean_text, _srv("_resolve_tts_voice", _resolve_tts_voice)())
    rate, pitch, volume = analyze_speech_emotion(clean_text)
    cache_key = (provider, voice, language, persona.current(cfg), rate, pitch, volume, clean_text) if len(clean_text) <= 160 else None
    if cache_key is not None:
        with _TTS_BYTES_LOCK:
            hit = _tts_cache().get(cache_key)
            if hit:
                _tts_cache().move_to_end(cache_key)
                return hit[0], hit[1], f"{hit[2]}-cache"

    if provider == "groq":
        cloud_mod = _srv("cloud_ai")
        try:
            if _srv("_groq_tts_available", _groq_tts_available)():
                audio = _srv("_build_groq_tts_bytes", _build_groq_tts_bytes)(clean_text)
                _cache_tts_put(cache_key, audio, "audio/wav", "groq")
                return audio, "audio/wav", "groq"
            if cloud_mod is not None and cloud_mod.configured():
                return cloud_mod.speak_bytes(
                    clean_text,
                    voice=voice,
                    language=language,
                    persona=persona.current(cfg),
                )
        except Exception as exc:
            if not _srv("_fallback_voice_allowed", _fallback_voice_allowed)():
                raise
            log(f"[tts] edge/local fallback after groq error: {exc}")

    if edge_tts is not None:
        try:
            segments = chunk_text_for_tts(clean_text, max_chars=1200) or [clean_text]
            if len(segments) == 1:
                audio = asyncio.run(_speak_async_bytes(segments[0], voice, rate, volume, pitch))
            else:
                mp3_parts = []
                for seg in segments:
                    s_rate, s_pitch, s_vol = analyze_speech_emotion(seg)
                    mp3_parts.append(asyncio.run(_speak_async_bytes(seg, voice, s_rate, s_vol, s_pitch)))
                audio = _concat_mp3_bytes(mp3_parts)
            _cache_tts_put(cache_key, audio, "audio/mpeg", "edge")
            return audio, "audio/mpeg", "edge"
        except Exception as e_edge:
            log(f"[tts] Edge Neural failed ({voice}), trying fallback: {e_edge}")

    if language.split("-", 1)[0].lower() == "en" and _srv("_groq_tts_available", _groq_tts_available)() and _text_script_tag(clean_text) == "latin":
        try:
            audio = _srv("_build_groq_tts_bytes", _build_groq_tts_bytes)(clean_text)
            _cache_tts_put(cache_key, audio, "audio/wav", "groq")
            return audio, "audio/wav", "groq"
        except Exception as e_groq_fb:
            log(f"[tts] Groq fallback failed: {e_groq_fb}")

    if provider != "groq":
        cloud_mod = _srv("cloud_ai")
        if cloud_mod is not None and cloud_mod.configured():
            try:
                audio, mime, cprov = cloud_mod.speak_bytes(
                    clean_text,
                    voice=voice,
                    language=language,
                    persona=persona.current(cfg),
                )
                _cache_tts_put(cache_key, audio, mime, cprov)
                return audio, mime, cprov
            except Exception as e_cloud:
                log(f"[tts] KALKI Cloud TTS fallback failed: {e_cloud}")

    if provider == "edge":
        raise RuntimeError("Neural HD is unavailable. Check your connection or select Hybrid for offline fallback.")
    return _srv("_build_local_tts", _build_local_tts)(clean_text, language, "piper")


def _build_tts_file(text):
    audio, mime, provider = _srv("_build_tts_bytes", _build_tts_bytes)(text)
    fd, path = tempfile.mkstemp(suffix=".wav" if mime == "audio/wav" else ".mp3")
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(audio)
        return path, provider
    except Exception:
        with contextlib.suppress(OSError):
            os.unlink(path)
        raise


def _play_audio_file_linux(path: str) -> None:
    """Play a synthesized audio file through a desktop Linux player."""
    if os.name == "nt":
        raise RuntimeError("Linux audio fallback is not available on Windows")
    for command, args in (
        ("ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet"]),
        ("mpv", ["--no-video", "--really-quiet"]),
        ("mpg123", ["-q"]),
    ):
        executable = shutil.which(command)
        if not executable:
            continue
        subprocess.run(
            [executable, *args, path],
            check=True,
            timeout=45,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return
    raise RuntimeError("No Linux audio player found; install ffmpeg, mpv, or mpg123")


def _default_output_id():
    """Windows' current default speaker or headset, so speech can follow it when it changes."""
    if not _srv("PYCAW_OK", False):
        return None
    audio_utils = _srv("AudioUtilities")
    if audio_utils is None:
        return None
    com_uninit = None
    try:
        import comtypes
        comtypes.CoInitialize()
        com_uninit = comtypes.CoUninitialize
    except (ImportError, OSError):
        pass
    try:
        device = audio_utils.GetSpeakers()
        get_id = getattr(device, "GetId", None)
        return get_id() if callable(get_id) else getattr(device, "id", None)
    except Exception:
        return None
    finally:
        if com_uninit is not None:
            with contextlib.suppress(Exception):
                com_uninit()


def _ensure_tts_output():
    """Open audio output, or reopen it if Windows' default device changed since it was opened."""
    state = _srv("STATE", {})
    pygame = _srv("pygame")
    current = None if _srv("_tts_output_device", _tts_output_device)() else _srv("_default_output_id", _default_output_id)()
    if (pygame is not None and not pygame.mixer.get_init()) or (current and current != state.get("tts_output_id")):
        _srv("_init_tts_mixer", _init_tts_mixer)()
        state["tts_output_id"] = current


def _ensure_own_volume_audible():
    """Ensure KALKI's own session in Windows Volume Mixer isn't muted or near 0."""
    cfg = _srv("config", config)
    state = _srv("STATE", {})
    log = _srv("log", print)
    audio_utils = _srv("AudioUtilities")
    if not _srv("PYCAW_OK", False) or audio_utils is None or not getattr(cfg, "TTS_FIX_APP_VOLUME", True):
        return ""
    com_uninit = None
    try:
        import comtypes
        comtypes.CoInitialize()
        com_uninit = comtypes.CoUninitialize
    except (ImportError, OSError):
        pass
    changed = []
    target_pids = {os.getpid()}
    try:
        ppid = os.getppid()
        if ppid > 1:
            target_pids.add(ppid)
    except OSError:
        pass
    try:
        for session in audio_utils.GetAllSessions():
            proc = session.Process
            if not proc or proc.pid not in target_pids:
                continue
            volume = session.SimpleAudioVolume
            if volume.GetMute():
                volume.SetMute(0, None)
                changed.append("unmuted")
            if volume.GetMasterVolume() < 0.05:
                volume.SetMasterVolume(1.0, None)
                changed.append("set to 100%")
    except Exception as e:
        log(f"couldn't check KALKI's own volume: {e}")
        return ""
    finally:
        if com_uninit is not None:
            with contextlib.suppress(Exception):
                com_uninit()
    if changed:
        note = "KALKI's volume in the Windows Volume Mixer was off, so it was " + " and ".join(changed) + "."
        state["last_tts_notice"] = note
        log(note)
    return " and ".join(changed)


def _fallback_voice_allowed():
    cfg = _srv("config", config)
    return bool(getattr(cfg, "TTS_WINDOWS_FALLBACK", True))


def _init_tts_mixer():
    pygame = _srv("pygame")
    if not _srv("PYGAME_OK", False) or pygame is None:
        raise RuntimeError(f"pygame audio is unavailable: {_srv('PYGAME_PROBE_ERROR', 'unavailable')}")
    errors = []
    preferred = _srv("_tts_output_device", _tts_output_device)()
    candidates = [preferred] if preferred else []
    candidates.append(None)
    for dev in candidates:
        try:
            try:
                if pygame.mixer.get_init():
                    pygame.mixer.quit()
            except (OSError, RuntimeError):
                pass
            if dev:
                pygame.mixer.init(devicename=dev)
            else:
                pygame.mixer.init()
            return dev or "default"
        except Exception as e:
            errors.append(f"{dev or 'default'}: {e}")
    raise RuntimeError("audio output init failed: " + "; ".join(errors))


def is_urgent(text):
    text_lower = text.lower()
    if any(k in text_lower for k in ("urgent", "emergency", "asap", "boss", "critical", "down")):
        return True
    cfg = _srv("config", config)
    groq_key = getattr(cfg, "GROQ_API_KEY", "") or ""
    if not groq_key or groq_key.startswith(("PASTE_", "your_")):
        return False
    try:
        picker = _srv("_pick_groq_model")
        active_fast = picker(fast=True) if callable(picker) else GROQ_FAST
        payload = {
            "model": current_groq_model(active_fast or GROQ_FAST),
            "messages": [{"role": "user", "content": f"Is this notification urgent (e.g., meeting starting, server down) or low-priority (e.g., newsletter, casual message)? Reply with ONLY the word 'URGENT' or 'LOW'. Notification: {text}"}],
            "temperature": 0.0,
            "max_completion_tokens": 256,
        }
        if payload["model"] == GROQ_FAST:
            payload["reasoning_effort"] = "low"
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {groq_key}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=3) as res:
            ans = json.loads(res.read().decode("utf-8"))
            reply = ans["choices"][0]["message"]["content"].strip().upper()
            if "URGENT" in reply:
                return True
    except Exception as exc:
        _srv("log", print)(f"urgency check fallback: {exc}")
    return False


def speak(text, is_notification=False, preloaded_first=None, first_chunk=None):
    """Non-blocking TTS using the configured neural voice. Markdown stripped first."""
    state = _srv("STATE", {})
    log = _srv("log", print)
    events = _srv("events")
    pygame = _srv("pygame")
    time_mod = _srv("time", time)
    threading_mod = _srv("threading", threading)
    focus_fn = _srv("_focus_active")
    if is_notification and (state.get("gaming") or state.get("workflow") == "gaming" or (callable(focus_fn) and focus_fn())):
        if not _srv("is_urgent", is_urgent)(text):
            log(f"Suppressed non-urgent notification due to DND: {text}")
            return False

    clean_fn = _srv("clean_for_speech", clean_for_speech)
    text = clean_fn(text)
    if not text:
        return False

    stop_flag = _srv("_stop_speaking_flag")
    audio_lock = _srv("_audio_lock")
    tts_executor = _srv("_tts_executor")

    def _play_one_file(path):
        global _TTS_DEV_RESOLVED, _TTS_DEV
        if not path or not os.path.exists(path) or (stop_flag and stop_flag.is_set()):
            return
        if os.name != "nt" and not _srv("PYGAME_OK", False):
            _play_audio_file_linux(path)
        elif pygame is not None:
            for attempt in range(2):
                try:
                    _srv("_ensure_tts_output", _ensure_tts_output)()
                    _srv("_ensure_own_volume_audible", _ensure_own_volume_audible)()
                    pygame.mixer.music.load(path)
                    pygame.mixer.music.play()
                    break
                except Exception as play_err:
                    if attempt == 1:
                        raise
                    log(f"TTS playback device lost ({play_err}); reopening on the default device")
                    with contextlib.suppress(Exception):
                        pygame.mixer.quit()
                    _TTS_DEV_RESOLVED, _TTS_DEV = True, None
            while pygame.mixer.music.get_busy() and not (stop_flag and stop_flag.is_set()):
                time_mod.sleep(0.04)

    def _run():
        if stop_flag is not None:
            stop_flag.clear()
        started_at = time_mod.perf_counter()
        temp_files = []
        lock_ctx = audio_lock if audio_lock is not None else contextlib.nullcontext()
        with lock_ctx:
            try:
                state["speaking"] = True
                state["last_tts_error"] = ""
                if events is not None:
                    events.publish("speaking", {"speaking": True})
                    events.notify_status()

                chunks = _srv("split_sentences_for_tts", split_sentences_for_tts)(text)
                if not chunks:
                    return

                first_file = None
                provider = _srv("_tts_provider", _tts_provider)()
                build_fn = _srv("_build_tts_file", _build_tts_file)

                if preloaded_first and first_chunk and clean_fn(first_chunk) == chunks[0]:
                    try:
                        first_file, provider = preloaded_first.result(timeout=4.0)
                        temp_files.append(first_file)
                    except Exception as pe:
                        log(f"Preloaded TTS error, regenerating: {pe}")
                        first_file = None

                if not first_file:
                    try:
                        first_file, provider = build_fn(chunks[0])
                        temp_files.append(first_file)
                    except Exception as first_error:
                        log(f"TTS first attempt failed, retrying: {first_error}")
                        time_mod.sleep(0.3)
                        first_file, provider = build_fn(chunks[0])
                        temp_files.append(first_file)

                state["last_tts_provider"] = provider
                state["last_tts_at"] = time_mod.time()
                state["last_tts_latency_ms"] = int((time_mod.perf_counter() - started_at) * 1000)

                def _build_chunk_safe(txt: str):
                    try:
                        return build_fn(txt)
                    except Exception as err:
                        log(f"TTS chunk synthesis error: {err}")
                        return None, ""

                next_future = None
                if len(chunks) > 1 and not (stop_flag and stop_flag.is_set()) and tts_executor is not None:
                    try:
                        next_future = tts_executor.submit(_build_chunk_safe, chunks[1])
                    except RuntimeError as exc:
                        log(f"tts chunk submit skipped: {exc}")

                _play_one_file(first_file)

                for idx in range(1, len(chunks)):
                    if stop_flag and stop_flag.is_set():
                        break
                    chunk_text = chunks[idx]
                    fut = next_future
                    next_future = None
                    if idx + 1 < len(chunks) and tts_executor is not None and not (stop_flag and stop_flag.is_set()):
                        try:
                            next_future = tts_executor.submit(_build_chunk_safe, chunks[idx + 1])
                        except RuntimeError as exc:
                            log(f"tts next chunk submit skipped: {exc}")
                    chunk_file = None
                    if fut is not None:
                        timeout_s = max(35.0, min(120.0, len(chunk_text) * 0.08))
                        try:
                            chunk_file, _ = fut.result(timeout=timeout_s)
                        except Exception as re_err:
                            log(f"TTS chunk {idx} error: {re_err}")
                    else:
                        chunk_file, _ = _build_chunk_safe(chunk_text)
                    if chunk_file and not (stop_flag and stop_flag.is_set()):
                        temp_files.append(chunk_file)
                        _play_one_file(chunk_file)

            except Exception as e:
                state["last_tts_error"] = str(e)
                log(f"TTS error: {e}")
            finally:
                if pygame is not None:
                    with contextlib.suppress(Exception):
                        pygame.mixer.music.unload()
                for tf in temp_files:
                    if tf:
                        with contextlib.suppress(Exception):
                            os.unlink(tf)
                time_mod.sleep(0.4)
                state["speaking"] = False
                if events is not None:
                    events.publish("speaking", {"speaking": False})
                    events.notify_status()

    threading_mod.Thread(target=_run, daemon=True).start()
    return True
