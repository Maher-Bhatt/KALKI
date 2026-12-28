"""Voice mode's two server jobs: turn speech into text, and text into audio the app plays.

The app records you, notices when you stop, and sends a short WAV here. The words go to
the same chat as typing (with a "keep it short, this is spoken" note), and the reply comes
back here to become audio. Because the app plays it, it can stop the moment you talk.

Speech to text, in order of preference:
  1. Groq Whisper (whisper-large-v3-turbo), when a Groq key is set: fast, good with
     Hindi, English and Hinglish.
  2. OpenAI Whisper, when an OpenAI key is set.
  3. Google's free speech recognition (the same one the background listener uses).
"""

import base64
import contextlib
import io
import json
import os
import subprocess
import tempfile
import urllib.error
import urllib.request
import uuid
import wave
from typing import Any, Callable, Dict, Optional, Tuple

import cloud_ai
import config

Result = Tuple[Dict[str, Any], int]
MAX_AUDIO_BYTES = 12 * 1024 * 1024
VOICE_STYLE = (
    "This is a spoken conversation. Use only the selected personality, including for a greeting or a one-line reply. "
    "Keep confirmations clear. Follow the requested detail level with zero artificial word caps. "
    "Never use markdown symbols, bullet lists, or code blocks unless asked, never add filler intros/outros or unrequested extra tips, "
    "and follow the conversation history seamlessly without repeating yourself."
)

_build_tts_file: Optional[Callable[[str], Tuple[str, str]]] = None
_build_tts_bytes: Optional[Callable[[str], Tuple[bytes, str, str]]] = None
_log: Callable[[str], None] = lambda m: None


def configure(
    build_tts_file: Callable[[str], Tuple[str, str]],
    log: Callable[[str], None],
    build_tts_bytes: Optional[Callable[[str], Tuple[bytes, str, str]]] = None,
) -> None:
    global _build_tts_file, _log, _build_tts_bytes
    _build_tts_file, _log, _build_tts_bytes = build_tts_file, log, build_tts_bytes


def _key(name: str) -> str:
    value = str(getattr(config, name, "") or "").strip()
    return "" if not value or value.upper().startswith(("PASTE_", "YOUR_")) else value


def _multipart(fields: Dict[str, str], filename: str, data: bytes, mime: str) -> Tuple[bytes, str]:
    boundary = "kalki" + uuid.uuid4().hex
    out = io.BytesIO()
    for name, value in fields.items():
        out.write(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode())
    out.write(f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
              f"Content-Type: {mime}\r\n\r\n".encode())
    out.write(data)
    out.write(f"\r\n--{boundary}--\r\n".encode())
    return out.getvalue(), f"multipart/form-data; boundary={boundary}"


def whisper_stt_params(language: str = "", prompt: str = "KALKI") -> Tuple[str, str]:
    """Return (whisper_iso_lang_or_empty, localized_prompt_hint) for configured STT_LANGUAGE."""
    raw = str(language or getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN").strip().replace("_", "-")
    low = raw.lower()
    custom_prompt = str(prompt or "").strip()
    is_default_prompt = custom_prompt.lower() in ("", "kalki", "hey kalki", "hey kalki.")

    if low in ("hi-latn", "hinglish", "hi-en", "hi-rom"):
        # Omit strict Whisper `language` so mixed Hindi + English stays Hinglish code-switched.
        return "", (custom_prompt if not is_default_prompt else "KALKI, bhai, kya haal hai, scene kya hai, sab set hai.")
    if low.startswith("hi"):
        return "hi", (custom_prompt if not is_default_prompt else "कल्कि, नमस्ते, क्या हाल है? सब बढ़िया।")
    if low.startswith("es"):
        return "es", (custom_prompt if not is_default_prompt else "KALKI, hola, ¿qué tal?")
    if low.startswith("fr"):
        return "fr", (custom_prompt if not is_default_prompt else "KALKI, salut, ça va ?")
    if low.startswith("de"):
        return "de", (custom_prompt if not is_default_prompt else "KALKI, hallo, wie geht's?")
    if low.startswith("nl"):
        return "nl", (custom_prompt if not is_default_prompt else "KALKI, open de Verkenner en speel muziek af.")
    if low.startswith("ja"):
        return "ja", (custom_prompt if not is_default_prompt else "KALKI、こんにちは、調子はどう？")
    if low.startswith("en"):
        hint = custom_prompt or "KALKI"
        if low == "en-in" and is_default_prompt:
            hint = "KALKI, yaar, acha, theek hai."
        return "en", hint
    base_iso = low.split("-", 1)[0][:3] if low else ""
    return (base_iso if len(base_iso) in (2, 3) and base_iso.isalpha() else ""), (custom_prompt or "KALKI")


def _recognition_locale(language: str = "") -> str:
    raw = str(language or getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN").strip().replace("_", "-")
    if raw.lower() in ("hi-latn", "hinglish", "hi-en", "hi-rom"):
        return "en-IN"
    return raw or "en-IN"


def _whisper(url: str, key: str, model: str, wav: bytes, prompt: str = "", language: str = "") -> str:
    fields: Dict[str, str] = {"model": model, "response_format": "json", "temperature": "0"}
    if language:
        fields["language"] = language
    if prompt:
        fields["prompt"] = prompt  # helps spell names like KALKI & keeps expected script
    body, ctype = _multipart(fields, "speech.wav", wav, "audio/wav")
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Authorization": f"Bearer {key}", "Content-Type": ctype,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI"})
    with urllib.request.urlopen(req, timeout=12) as r:
        return str(json.loads(r.read().decode("utf-8")).get("text", "")).strip()


def _google(wav: bytes, language: str = "") -> str:
    import speech_recognition as sr  # optional: also used by the background listener
    with wave.open(io.BytesIO(wav)) as w:
        audio = sr.AudioData(w.readframes(w.getnframes()), w.getframerate(), w.getsampwidth())
    try:
        return sr.Recognizer().recognize_google(audio, language=_recognition_locale(language))
    except sr.UnknownValueError:
        return ""


def _windows_transcribe(wav: bytes, language: str) -> str:
    """Read a WAV with a Windows recognizer installed on this PC."""
    if os.name != "nt":
        raise RuntimeError("Windows speech recognition is unavailable.")
    script = r"""
      $ErrorActionPreference = 'Stop'
      [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
      Add-Type -AssemblyName System.Speech
      $language = $env:KALKI_LOCAL_STT_LANGUAGE
      $family = ($language -split '-')[0]
      $recognizers = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
      $selected = $recognizers | Where-Object { $_.Culture.Name -eq $language } | Select-Object -First 1
      if (-not $selected) {
        $selected = $recognizers | Where-Object { ($_.Culture.Name -split '-')[0] -eq $family } | Select-Object -First 1
      }
      if (-not $selected) { throw 'No matching offline speech recognizer is installed.' }
      $recognizer = [System.Speech.Recognition.SpeechRecognitionEngine]::new($selected)
      try {
        $recognizer.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
        $recognizer.SetInputToWaveFile($env:KALKI_LOCAL_STT_WAV)
        $result = $recognizer.Recognize([TimeSpan]::FromSeconds(8))
        if ($null -ne $result) { [Console]::Write($result.Text) }
      } finally { $recognizer.Dispose() }
    """
    with tempfile.TemporaryDirectory(prefix="kalki-local-stt-") as folder:
        path = os.path.join(folder, "recording.wav")
        with open(path, "wb") as stream:
            stream.write(wav)
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
            env={**os.environ, "KALKI_LOCAL_STT_WAV": path, "KALKI_LOCAL_STT_LANGUAGE": language},
            capture_output=True, encoding="utf-8", errors="replace", check=True, timeout=12,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    return result.stdout.strip()


def transcribe(wav: bytes, prompt: str = "KALKI", language: str = "", *, local_only: bool = False) -> Dict[str, Any]:
    """Text for a short WAV recording, from the first engine that works across the active language."""
    raw_lang = str(language or getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN").strip()
    if local_only:
        try:
            return {"ok": True, "text": _windows_transcribe(wav, _recognition_locale(raw_lang)), "engine": "windows-local"}
        except (OSError, RuntimeError, subprocess.SubprocessError):
            return {"ok": False, "error": "Offline recognition is unavailable. Install Windows speech for your language or type the command."}
    w_lang, w_prompt = whisper_stt_params(raw_lang, prompt)
    tried = []
    engines = []
    if _key("GROQ_API_KEY"):
        engines.append(("groq-whisper", lambda: _whisper("https://api.groq.com/openai/v1/audio/transcriptions",
                                                         _key("GROQ_API_KEY"), "whisper-large-v3-turbo", wav, w_prompt, w_lang)))
    if _key("OPENAI_API_KEY"):
        engines.append(("openai-whisper", lambda: _whisper("https://api.openai.com/v1/audio/transcriptions",
                                                           _key("OPENAI_API_KEY"), "whisper-1", wav, w_prompt, w_lang)))
    if not _key("GROQ_API_KEY") and not _key("OPENAI_API_KEY") and cloud_ai.configured():
        engines.append(("kalki-cloud", lambda: cloud_ai.transcribe(wav, w_prompt, language=raw_lang)))
    engines.append(("google", lambda: _google(wav, raw_lang)))
    for idx, (name, run) in enumerate(engines):
        try:
            text = str(run() or "").strip()
            if text or idx == len(engines) - 1:
                return {"ok": True, "text": text, "engine": name}
            tried.append(f"{name}: empty transcript")
        except cloud_ai.QuotaExceededError as e:
            return {"ok": False, "error": str(e), "code": "QUOTA_EXCEEDED"}
        except ImportError:
            tried.append(f"{name}: not installed")
        except urllib.error.HTTPError as e:
            tried.append(f"{name}: HTTP {e.code}")
        except Exception as e:  # try the next engine
            tried.append(f"{name}: {e}")
    _log("voice transcription failed: " + "; ".join(tried))
    return {"ok": False, "error": "KALKI couldn't turn that into text (" + "; ".join(tried) + ")."}


def speech_audio_bytes(text: str, *, local_only: bool = False) -> Tuple[Optional[bytes], str, str, str]:
    """Raw audio bytes for KALKI's voice saying `text` -> (bytes|None, mime, provider, error)."""
    clean = str(text or "").strip()[:12000]
    if not clean:
        return None, "audio/mpeg", "", "text required"
    if _build_tts_bytes:
        try:
            data, mime, provider = _build_tts_bytes(clean, local_only=True) if local_only else _build_tts_bytes(clean)
            return data, mime, provider, ""
        except Exception as e:
            _log(f"voice TTS bytes failed: {e}")
            return None, "audio/mpeg", "", str(e)
    if local_only or not _build_tts_file:
        return None, "audio/mpeg", "", "Speech isn't set up."
    path = None
    try:
        path, provider = _build_tts_file(clean)
        with open(path, "rb") as f:
            data = f.read()
        mime = "audio/wav" if path.lower().endswith(".wav") else "audio/mpeg"
        return data, mime, provider, ""
    except Exception as e:
        return None, "audio/mpeg", "", str(e)
    finally:
        if path:
            with contextlib.suppress(OSError):
                os.unlink(path)


def speech_audio(text: str, *, local_only: bool = False) -> Dict[str, Any]:
    """Base64 MP3/WAV JSON payload for legacy callers."""
    clean = str(text or "").strip()[:12000]
    if not clean:
        return {"ok": False, "error": "text required"}
    if _build_tts_file and not local_only:
        path = None
        try:
            path, provider = _build_tts_file(clean)
            with open(path, "rb") as f:
                data = f.read()
            mime = "audio/wav" if path.lower().endswith(".wav") else "audio/mpeg"
            return {"ok": True, "audio": base64.b64encode(data).decode("ascii"), "mime": mime, "provider": provider}
        except Exception as e:
            return {"ok": False, "error": str(e)}
        finally:
            if path:
                with contextlib.suppress(OSError):
                    os.unlink(path)
    data, mime, provider, err = speech_audio_bytes(clean, local_only=local_only)
    if data is None:
        return {"ok": False, "error": err or "Speech isn't set up."}
    return {"ok": True, "audio": base64.b64encode(data).decode("ascii"), "mime": mime, "provider": provider}


# ── Routes ────────────────────────────────────────────────────────────────

def transcribe_route(body: Dict[str, Any]) -> Result:
    try:
        wav = base64.b64decode(str(body.get("audio") or ""), validate=True)
    except (ValueError, TypeError):
        return {"ok": False, "error": "audio must be base64 WAV"}, 400
    if not wav:
        return {"ok": False, "error": "no audio"}, 400
    if len(wav) > MAX_AUDIO_BYTES:
        return {"ok": False, "error": "That recording is too long."}, 413
    if wav[:4] != b"RIFF":
        return {"ok": False, "error": "audio must be WAV"}, 400
    prompt = str(body.get("prompt") or "KALKI")[:120]
    language = str(body.get("language") or getattr(config, "STT_LANGUAGE", "") or "")[:20]
    return transcribe(wav, prompt, language=language, local_only=body.get("localOnly") is True), 200


def speak_route(body: Dict[str, Any]) -> Result:
    text = str(body.get("text") or "").strip()
    if not text:
        return {"ok": False, "error": "text required"}, 400
    return speech_audio(text[:12000], local_only=body.get("localOnly") is True), 200


POST_ROUTES = {"/api/voice/transcribe": transcribe_route, "/api/voice/speak": speak_route}
