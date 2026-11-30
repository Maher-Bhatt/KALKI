"""Hosted KALKI Cloud AI client (chat, Whisper STT, TTS fallback).

The desktop main process provides the account URL and desktop bearer token in memory
only via POST /api/cloud/session and clears them on sign-out. Neither is ever written
to disk or logged. Users with their own API keys or Ollama never call this module.
"""

import base64
import json
import os
import tempfile
import threading
import urllib.error
import urllib.request
from typing import Any, Dict, Iterator, List, Tuple

import runtime_log

Result = Tuple[Dict[str, Any], int]


class QuotaExceededError(RuntimeError):
    """Raised when the user's daily hosted AI or voice quota is exhausted."""


class CloudAuthError(RuntimeError):
    """Raised when the hosted account rejects the desktop token."""


_lock = threading.Lock()
_account_url = ""
_token = ""


def set_session(url: str, token: str) -> bool:
    """Keep the hosted account URL and token in memory for this run."""
    global _account_url, _token
    clean_url = str(url or "").strip().rstrip("/")
    clean_tok = str(token or "").strip()
    if not clean_url.startswith(("http://", "https://")) or not clean_tok:
        clear_session()
        return False
    runtime_log.register_secret(clean_tok)
    with _lock:
        _account_url = clean_url
        _token = clean_tok
    return True


def clear_session() -> None:
    global _account_url, _token
    with _lock:
        _account_url = ""
        _token = ""


def configured() -> bool:
    with _lock:
        return bool(_account_url and _token)


def _session() -> Tuple[str, str]:
    with _lock:
        return _account_url, _token


def _parse_http_error(exc: urllib.error.HTTPError) -> Exception:
    raw = ""
    try:
        raw = exc.read().decode("utf-8", "replace")
    except Exception:
        pass
    msg = f"KALKI Cloud error (HTTP {exc.code})."
    code = ""
    try:
        data = json.loads(raw) if raw else {}
        if isinstance(data, dict):
            msg = str(data.get("error") or msg)
            code = str(data.get("code") or "")
    except ValueError:
        if raw.strip():
            msg = raw.strip()[:200]
    if exc.code == 429 or code == "QUOTA_EXCEEDED":
        return QuotaExceededError(msg)
    if exc.code == 401:
        return CloudAuthError(msg)
    return RuntimeError(msg)


def _headers(token: str) -> Dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {token}",
        "User-Agent": "KALKI-Desktop/2.0",
    }


def stream_chat(messages: List[Dict[str, Any]], fast: bool = False, max_tokens: int = 1024) -> Iterator[str]:
    """Stream tokens from /api/desktop/ai/chat."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use KALKI Cloud.")

    payload = json.dumps({
        "messages": [{"role": m.get("role", "user"), "content": str(m.get("content") or "")} for m in messages],
        "fast": bool(fast),
        "maxTokens": int(max_tokens),
    }).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/chat", data=payload, headers=_headers(token), method="POST")

    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            for raw_line in resp:
                line = raw_line.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                body = line[5:].strip()
                if not body or body == "[DONE]":
                    continue
                try:
                    chunk = json.loads(body)
                except ValueError:
                    continue
                if chunk.get("error"):
                    raise RuntimeError(str(chunk["error"]))
                token_text = chunk.get("token")
                if isinstance(token_text, str) and token_text:
                    yield token_text
    except urllib.error.HTTPError as exc:
        raise _parse_http_error(exc) from exc


def ask_chat(messages: List[Dict[str, Any]], fast: bool = False, max_tokens: int = 1024) -> str:
    """Return a full reply from KALKI Cloud."""
    return "".join(stream_chat(messages, fast=fast, max_tokens=max_tokens))


def transcribe(wav: bytes, prompt: str = "KALKI") -> str:
    """Transcribe WAV audio via hosted Groq Whisper."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use hosted speech.")

    payload = json.dumps({
        "audio": base64.b64encode(wav).decode("ascii"),
        "prompt": str(prompt or "KALKI")[:120],
    }).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/transcribe", data=payload, headers=_headers(token), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=35) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return str(data.get("text") or "").strip()
    except urllib.error.HTTPError as exc:
        raise _parse_http_error(exc) from exc


def speak_to_file(text: str) -> Tuple[str, str]:
    """Synthesize speech via hosted TTS fallback and save to a temporary WAV file."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use hosted voice.")

    payload = json.dumps({"text": str(text or "").strip()[:1500]}).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/tts", data=payload, headers=_headers(token), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise _parse_http_error(exc) from exc

    audio_b64 = data.get("audio")
    if not isinstance(audio_b64, str) or not audio_b64:
        raise RuntimeError("Hosted voice returned empty audio.")
    wav_bytes = base64.b64decode(audio_b64)
    fd, path = tempfile.mkstemp(suffix=".wav")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(wav_bytes)
    except Exception:
        try:
            os.unlink(path)
        except OSError:
            pass
        raise
    return path, "kalki-cloud"


def usage() -> Dict[str, Any]:
    """Fetch current daily quota usage from the account site."""
    url, token = _session()
    if not url or not token:
        return {"ok": True, "configured": False}
    req = urllib.request.Request(f"{url}/api/desktop/ai/usage", headers=_headers(token), method="GET")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data if isinstance(data, dict) else {"ok": False}
    except urllib.error.HTTPError as exc:
        err = _parse_http_error(exc)
        return {"ok": False, "configured": True, "error": str(err)}
    except Exception as exc:
        return {"ok": False, "configured": True, "error": str(exc)}


def session_route(body: Dict[str, Any]) -> Result:
    url = str(body.get("url") or "").strip()
    token = str(body.get("token") or "").strip()
    if not url or not token:
        clear_session()
        return {"ok": True, "configured": False}, 200
    ok = set_session(url, token)
    return {"ok": ok, "configured": configured()}, 200 if ok else 400


def usage_route(_body: Dict[str, Any]) -> Result:
    return usage(), 200


POST_ROUTES = {
    "/api/cloud/session": session_route,
    "/api/cloud/usage": usage_route,
}
