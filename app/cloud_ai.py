"""Hosted KALKI Cloud AI client (chat, Whisper STT, TTS fallback).

The desktop main process provides the account URL and desktop bearer token in memory
only via POST /api/cloud/session and clears them on sign-out. Neither is ever written
to disk or logged. Users with their own API keys or Ollama never call this module.
"""

import base64
import contextlib
import json
import os
import tempfile
import threading
import urllib.error
import urllib.request
from typing import Any, Dict, Iterator, List, Tuple

import runtime_log

Result = Tuple[Dict[str, Any], int]
_turn_opts = threading.local()


@contextlib.contextmanager
def chat_temperature(temp: float | None):
    """Scoped thread-local temperature hint picked up by stream_chat_events without breaking mock signatures."""
    prev = getattr(_turn_opts, "temperature", None)
    _turn_opts.temperature = temp
    try:
        yield
    finally:
        _turn_opts.temperature = prev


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
        changed = _account_url != clean_url or _token != clean_tok
        _account_url = clean_url
        _token = clean_tok
        if changed:
            _health.update(ready=None, detail="", checked=0.0, checking=False)
    return True


def clear_session() -> None:
    global _account_url, _token
    with _lock:
        _account_url = ""
        _token = ""
        _health.update(ready=None, detail="", checked=0.0, checking=False)


def configured() -> bool:
    with _lock:
        return bool(_account_url and _token)


# Whether the hosted AI can actually answer right now, not just whether we're signed in.
# Periodic UI snapshots read local state. Only the first check and an explicit
# foreground refresh can probe the network. Normal cloud calls also update it.
HEALTH_TTL = 120.0
UNHEALTHY_HEALTH_TTL = 15.0
_health: Dict[str, Any] = {"ready": None, "detail": "", "checked": 0.0, "checking": False}


def note_outcome(ok: bool, detail: str = "") -> None:
    """Record what a real cloud call just did, so the status chip tells the truth."""
    import time as _time
    with _lock:
        _health.update(ready=bool(ok), detail="" if ok else str(detail)[:160], checked=_time.time())


def _check_health(session: tuple[str, str] | None = None) -> None:
    import time as _time
    url, token = session or _session()
    started = _time.time()
    ready: Any = None
    detail = ""
    for attempt in range(2):
        try:
            req = urllib.request.Request(f"{url}/api/desktop/ai/usage?health=1", headers=_headers(token))
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8") or "{}")
            ready = bool(data.get("configured"))
            detail = "" if ready else "KALKI Cloud AI isn't configured on the server yet."
            break
        except urllib.error.HTTPError as exc:
            ready, detail = False, str(_parse_http_error(exc))
            if exc.code < 500:
                break
        except Exception:
            ready, detail = False, "Can't reach KALKI Cloud."
        if attempt == 0:
            _time.sleep(0.35)
    with _lock:
        if (url, token) == (_account_url, _token):
            _health["checking"] = False
            if _health["checked"] <= started:
                _health.update(ready=ready, detail=detail, checked=_time.time())


def health(*, foreground: bool = False) -> Dict[str, Any]:
    """Return the last observed outcome without turning status broadcasts into polling."""
    import time as _time
    with _lock:
        session = (_account_url, _token)
        if not all(session):
            return {"ready": None, "detail": ""}
        ttl = UNHEALTHY_HEALTH_TTL if _health["ready"] is False else HEALTH_TTL
        stale = _time.time() - _health["checked"] > ttl
        start = (not _health["checked"] or (foreground and stale)) and not _health["checking"]
        if start:
            _health["checking"] = True
        snapshot = {"ready": _health["ready"], "detail": _health["detail"]}
    if start:
        threading.Thread(target=_check_health, args=(session,), name="cloud-health", daemon=True).start()
    return snapshot


def _session() -> Tuple[str, str]:
    with _lock:
        return _account_url, _token


def _parse_http_error(exc: urllib.error.HTTPError) -> Exception:
    raw = ""
    try:
        raw = exc.read().decode("utf-8", "replace")
    except (OSError, ValueError, UnicodeDecodeError):
        raw = ""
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
    if exc.code == 413:
        return ValueError("Request too large. Shorten the message or split this task into steps.")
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


def _units(text: str) -> int:
    """The gateway measures content in JavaScript UTF-16 code units."""
    return len(text.encode("utf-16-le", "replace")) // 2


def _excerpt(text: str, limit: int) -> str:
    if _units(text) <= limit:
        return text
    marker = "\n[shortened]\n"
    budget = limit - len(marker)
    raw = text.encode("utf-16-le", "replace")
    return (raw[:2 * (budget * 3 // 4)].decode("utf-16-le", "ignore") + marker
            + raw[-2 * (budget // 4):].decode("utf-16-le", "ignore"))


def fit_messages(messages: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Retain the current turn and whole prior turns. Never orphan tool replies."""
    system, turns = [], []
    for msg in messages:
        if msg.get("role") == "system":
            system.append(dict(msg))
        else:
            if msg.get("role") == "user" or not turns:
                turns.append([])
            turns[-1].append(dict(msg))
    current = turns.pop() if turns else []
    if len(system) + len(current) > 40:
        raise ValueError("Too many tool results for one turn. Split the task into smaller steps.")
    for msg in system:
        msg["content"] = _excerpt(str(msg.get("content") or ""), 16_000)
    tools = [m for m in current if m.get("role") == "tool"]
    for msg in current:
        text = str(msg.get("content") or "")
        if msg.get("role") == "user" and _units(text) > 16_000:
            raise ValueError("This message exceeds 16,000 characters. Split it into smaller parts.")
        msg["content"] = _excerpt(text, 16_000)
    remaining = 48_000 - sum(_units(m["content"]) for m in system + current if m.get("role") != "tool")
    if remaining < len(tools) * 64:
        raise ValueError("This turn is too large. Split the task into smaller steps.")
    for msg in tools:
        msg["content"] = _excerpt(msg["content"], min(6000, remaining // len(tools)))
    remaining -= sum(_units(m["content"]) for m in tools)
    for turn in reversed(turns):
        if len(system) + len(current) + len(turn) > 40:
            break
        for msg in turn:
            msg["content"] = _excerpt(str(msg.get("content") or ""), 2500)
        size = sum(_units(m["content"]) for m in turn)
        if size > remaining:
            break
        current = turn + current
        remaining -= size
    return system + current


def _clean_messages(messages: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    out = []
    for m in messages:
        entry: Dict[str, Any] = {"role": m.get("role", "user"), "content": str(m.get("content") or "")}
        if isinstance(m.get("tool_calls"), list):
            entry["tool_calls"] = m["tool_calls"]
        if m.get("tool_call_id"):
            entry["tool_call_id"] = str(m["tool_call_id"])
        if m.get("name"):
            entry["name"] = str(m["name"])
        out.append(entry)
    return fit_messages(out)


def stream_chat_events(
    messages: List[Dict[str, Any]],
    fast: bool = False,
    max_tokens: int = 4096,
    tools: Any = None,
    tool_continuation: bool = False,
) -> Iterator[Dict[str, Any]]:
    """Stream structured events ({'token': ...} or {'tool_calls': [...]}) from /api/desktop/ai/chat."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use KALKI Cloud.")

    body_dict: Dict[str, Any] = {
        "messages": _clean_messages(messages),
        "fast": bool(fast),
        "maxTokens": int(max_tokens),
        "supportsGeminiSignatures": True,
    }
    temp = getattr(_turn_opts, "temperature", None)
    if temp is not None:
        body_dict["temperature"] = float(temp)
    if tool_continuation:
        body_dict["toolContinuation"] = True
    if tools:
        body_dict["tools"] = tools
        body_dict["tool_choice"] = "auto"

    payload = json.dumps(body_dict).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/chat", data=payload, headers=_headers(token), method="POST")

    answered = False
    http_timeout = 35 if fast else 65
    try:
        with urllib.request.urlopen(req, timeout=http_timeout) as resp:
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
                tool_calls = chunk.get("tool_calls")
                if isinstance(tool_calls, list) and tool_calls:
                    note_outcome(True)
                    yield {"tool_calls": tool_calls}
                token_text = chunk.get("token")
                if isinstance(token_text, str) and token_text:
                    if not answered:
                        answered = True
                        note_outcome(True)
                    yield {"token": token_text}
    except urllib.error.HTTPError as exc:
        err = _parse_http_error(exc)
        # Quota and sign-in problems don't mean the service is down.
        if exc.code >= 500 and not isinstance(err, (QuotaExceededError, CloudAuthError)):
            note_outcome(False, str(err))
        raise err from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        note_outcome(False, "Can't reach KALKI Cloud.")
        raise RuntimeError("Can't reach KALKI Cloud. Check your internet and try again.") from exc
    except (QuotaExceededError, CloudAuthError):
        raise
    except RuntimeError:
        raise


def stream_chat(messages: List[Dict[str, Any]], fast: bool = False, max_tokens: int = 4096) -> Iterator[str]:
    """Stream text tokens from /api/desktop/ai/chat."""
    for ev in stream_chat_events(messages, fast=fast, max_tokens=max_tokens):
        tok = ev.get("token")
        if isinstance(tok, str) and tok:
            yield tok


def ask_chat(messages: List[Dict[str, Any]], fast: bool = False, max_tokens: int = 4096) -> str:
    """Return a full reply from KALKI Cloud."""
    return "".join(stream_chat(messages, fast=fast, max_tokens=max_tokens))


def transcribe(wav: bytes, prompt: str = "KALKI", language: str = "") -> str:
    """Transcribe WAV audio via hosted Groq Whisper with active language awareness."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use hosted speech.")

    body: Dict[str, Any] = {
        "audio": base64.b64encode(wav).decode("ascii"),
        "prompt": str(prompt or "KALKI")[:120],
    }
    if str(language or "").strip():
        body["language"] = str(language).strip()[:20]
    payload = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/transcribe", data=payload, headers=_headers(token), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return str(data.get("text") or "").strip()
    except urllib.error.HTTPError as exc:
        raise _parse_http_error(exc) from exc


def speak_bytes(
    text: str,
    *,
    voice: str = "",
    language: str = "",
    persona: str = "",
) -> Tuple[bytes, str, str]:
    """Synthesize speech via hosted TTS fallback and return raw (bytes, mime, provider)."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use hosted voice.")

    body: Dict[str, Any] = {"text": str(text or "").strip()[:6000]}
    if voice:
        body["voice"] = str(voice).strip()[:80]
    if language:
        body["language"] = str(language).strip()[:20]
    if persona:
        body["persona"] = str(persona).strip()[:20]
    payload = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/tts", data=payload, headers=_headers(token), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise _parse_http_error(exc) from exc

    audio_b64 = data.get("audio")
    if not isinstance(audio_b64, str) or not audio_b64:
        raise RuntimeError("Hosted voice returned empty audio.")
    mime = str(data.get("mime") or "audio/wav")
    return base64.b64decode(audio_b64), mime, "kalki-cloud"


def ask_vision(
    prompt: str,
    img_b64: str,
    *,
    system: str = "",
    mime_type: str = "image/jpeg",
    json_mode: bool = False,
    max_tokens: int = 900,
) -> Tuple[str, str]:
    """Analyze a screenshot via /api/desktop/ai/vision -> (content, model)."""
    url, token = _session()
    if not url or not token:
        raise RuntimeError("Sign in to use hosted vision.")

    payload = json.dumps({
        "image": str(img_b64 or "").strip(),
        "prompt": str(prompt or "").strip(),
        "system": str(system or "")[:4000],
        "mimeType": mime_type,
        "jsonMode": bool(json_mode),
        "maxTokens": int(max_tokens),
    }).encode("utf-8")
    req = urllib.request.Request(f"{url}/api/desktop/ai/vision", data=payload, headers=_headers(token), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=35) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return str(data.get("content") or "").strip(), str(data.get("model") or "kalki-cloud")
    except urllib.error.HTTPError as exc:
        raise _parse_http_error(exc) from exc


def speak_to_file(text: str) -> Tuple[str, str]:
    """Synthesize speech via hosted TTS fallback and save to a temporary WAV file."""
    wav_bytes, _mime, provider = speak_bytes(text)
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
    return path, provider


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


def fetch_live_token() -> Dict[str, Any]:
    """Mint a short-lived single-use Gemini Live ephemeral token from KALKI Cloud."""
    url, token = _session()
    if not url or not token:
        return {"ok": False, "code": "CLOUD_SIGN_IN_REQUIRED", "error": "Sign in to start hosted Live Copilot."}
    req = urllib.request.Request(f"{url}/api/desktop/ai/live-token", data=b"{}", headers=_headers(token), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, dict) and data.get("ok") and data.get("token"):
                return data
            return {"ok": False, "error": "Hosted Live token response was invalid."}
    except urllib.error.HTTPError as exc:
        err = _parse_http_error(exc)
        return {"ok": False, "error": str(err)}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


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
