"""LLM provider routing, circuit breakers, Ollama/LM Studio, and web research runner."""
from __future__ import annotations

import hashlib
from email.utils import parsedate_to_datetime
import json
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import config
import persona


def _srv(name: str, fallback=None):
    mod = sys.modules.get("server")
    if mod is not None and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


NO_PROVIDER_MESSAGE = (
    "I can't reach KALKI Cloud right now. Sign in to your KALKI account (Plan page) and check "
    "your internet connection, then try again."
)

_PROVIDER_FAILURES: dict = {}
_CIRCUIT_BREAKER_SECONDS = 30
_RETRY_AFTER = {}
_DEAD_KEY_SECONDS = 6 * 3600
_PROVIDER_DEAD: dict = {}
_PROVIDER_KEY_NAMES = {
    "gemini": "GEMINI_API_KEY",
    "openai": "OPENAI_API_KEY",
    "groq": "GROQ_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
}
_NON_CHAT_GROQ_HINTS = ("whisper", "orpheus", "prompt-guard", "guard", "tts", "safeguard")

_ollama_status_lock = threading.Lock()
_ollama_status = {"model": None, "checked_at": 0.0, "checking": False}
_OLLAMA_STATUS_REFRESH_SEC = 10.0


def ask_groq(messages, model=None, use_tools=True):
    cfg = _srv("config", config)
    state = _srv("STATE", {})
    plugins = _srv("PLUGINS", {})
    model = model or state.get("model")
    temp_fn = _srv("_persona_temperature")
    exec_fn = _srv("execute_tool_call")
    strip_fn = _srv("_strip_think", lambda s: s)
    payload_dict = {
        "model": model,
        "messages": messages,
        "max_tokens": 4096,
        "temperature": temp_fn(with_tools=bool(use_tools)) if callable(temp_fn) else 0.7,
        "top_p": 0.92,
    }

    if use_tools and ("70b" in model.lower() or "120b" in model.lower() or "scout" in model.lower() or "versatile" in model.lower()):
        from tools import TOOLS_SCHEMA
        all_schemas = list(TOOLS_SCHEMA)
        for mod in plugins.values():
            all_schemas.append(mod.get_schema())
        payload_dict["tools"] = all_schemas
        payload_dict["tool_choice"] = "auto"

    payload = json.dumps(payload_dict).encode()
    api_url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "Accept": "application/json",
    }

    if (getattr(cfg, "MANAGED_AI_ENABLED", False)
            and getattr(cfg, "MANAGED_AI_URL", "").startswith(("https://", "http://"))
            and (not getattr(cfg, "GROQ_API_KEY", "") or cfg.GROQ_API_KEY == "PASTE_YOUR_GROQ_KEY_HERE")):
        api_url = getattr(cfg, "MANAGED_AI_URL", "http://api.kalki-managed.com/v1/chat/completions")
    else:
        headers["Authorization"] = f"Bearer {cfg.GROQ_API_KEY}"

    req = urllib.request.Request(api_url, data=payload, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read())
        msg = data["choices"][0]["message"]
        if msg.get("tool_calls"):
            if msg.get("content") is None:
                msg["content"] = ""
            messages.append(msg)
            for tc in msg["tool_calls"]:
                t_id = tc["id"]
                t_name = tc["function"]["name"]
                t_args = tc["function"]["arguments"]
                print(f"[TOOL USE] {t_name}({t_args})")
                t_res = exec_fn(t_name, t_args)
                messages.append({"role": "tool", "tool_call_id": t_id, "name": t_name, "content": str(t_res)})
            return _srv("ask_groq", ask_groq)(messages, model, use_tools=False)
        return strip_fn((msg.get("content") or "").strip())


def pick_ollama_model():
    cfg = _srv("config", config)
    try:
        with urllib.request.urlopen(f"{cfg.OLLAMA_URL}/api/tags", timeout=2) as r:
            data = json.loads(r.read())
        names = [m.get("name", "") for m in data.get("models", [])]
    except Exception:
        return None
    for p in ("qwen3.5:9b", "qwen2.5:9b", "qwen2.5:7b", "llama3.2:8b", "llama3.1:8b", "mistral:7b"):
        for n in names:
            if n.startswith(p):
                return n
    return names[0] if names else None


def _refresh_ollama_status():
    try:
        model = _srv("pick_ollama_model", pick_ollama_model)()
        with _ollama_status_lock:
            _ollama_status["model"] = model
            _ollama_status["checked_at"] = time.time()
            _ollama_status["checking"] = False
    except Exception:
        with _ollama_status_lock:
            _ollama_status["checked_at"] = time.time()
            _ollama_status["checking"] = False


def cached_ollama_model():
    """Return the last Ollama result and refresh it outside the HTTP request."""
    now = time.time()
    with _ollama_status_lock:
        model = _ollama_status["model"]
        needs_refresh = now - _ollama_status["checked_at"] >= _OLLAMA_STATUS_REFRESH_SEC
        if needs_refresh and not _ollama_status["checking"]:
            _ollama_status["checking"] = True
            threading.Thread(target=_refresh_ollama_status, daemon=True).start()
    return model


def _lm_studio_base_url():
    cfg = _srv("config", config)
    return str(getattr(cfg, "LM_STUDIO_URL", "http://localhost:1234")).rstrip("/")


def pick_lm_studio_model():
    try:
        with urllib.request.urlopen(f"{_lm_studio_base_url()}/v1/models", timeout=1.5) as r:
            models = json.loads(r.read()).get("data", [])
        if models and isinstance(models[0], dict):
            return str(models[0].get("id") or "local-model")
    except Exception:
        return None
    return None


def _lm_studio_reachable():
    return pick_lm_studio_model() is not None


def ask_lm_studio(messages):
    strip_fn = _srv("_strip_think", lambda s: s)
    model = pick_lm_studio_model()
    if not model:
        raise RuntimeError("No LM Studio model available")
    payload = json.dumps({"model": model, "messages": messages, "stream": False}).encode()
    req = urllib.request.Request(
        f"{_lm_studio_base_url()}/v1/chat/completions",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.loads(r.read())
        return strip_fn(data["choices"][0]["message"]["content"].strip())


def ask_ollama(messages):
    cfg = _srv("config", config)
    strip_fn = _srv("_strip_think", lambda s: s)
    model = _srv("pick_ollama_model", pick_ollama_model)()
    if not model:
        raise RuntimeError("No Ollama model available")
    payload = json.dumps({"model": model, "messages": messages, "stream": False}).encode()
    req = urllib.request.Request(
        f"{cfg.OLLAMA_URL}/api/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.loads(r.read())
        return strip_fn(data["message"]["content"].strip())


def needs_mail(text):
    low = text.lower()
    return any(k in low for k in ("mail", "email", "inbox"))


def ask_openai(messages, model=None, use_tools=True):
    cfg = _srv("config", config)
    temp_fn = _srv("_persona_temperature")
    exec_fn = _srv("execute_tool_call")
    strip_fn = _srv("_strip_think", lambda s: s)
    api_key = getattr(cfg, "OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OpenAI API key is missing.")
    model = model or "gpt-4o-mini"
    payload_dict = {
        "model": model,
        "messages": messages,
        "max_tokens": 4096,
        "temperature": temp_fn(with_tools=bool(use_tools)) if callable(temp_fn) else 0.7,
    }
    if use_tools:
        from tools import TOOLS_SCHEMA
        payload_dict["tools"] = TOOLS_SCHEMA
        payload_dict["tool_choice"] = "auto"

    payload = json.dumps(payload_dict).encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read())
        msg = data["choices"][0]["message"]
        if msg.get("tool_calls"):
            if msg.get("content") is None:
                msg["content"] = ""
            messages.append(msg)
            for tc in msg["tool_calls"]:
                t_id = tc["id"]
                t_name = tc["function"]["name"]
                t_args = tc["function"]["arguments"]
                print(f"[TOOL USE] {t_name}({t_args})")
                t_res = exec_fn(t_name, t_args)
                messages.append({"role": "tool", "tool_call_id": t_id, "name": t_name, "content": str(t_res)})
            return _srv("ask_openai", ask_openai)(messages, model, use_tools=False)
        return strip_fn((msg.get("content") or "").strip())


def _build_gemini_native_payload(messages):
    """Translate OpenAI-style chat messages to native Gemini generateContent payload with safetySettings."""
    temp_fn = _srv("_persona_temperature")
    safety_fn = _srv("_gemini_native_safety_settings")
    sys_parts = []
    contents = []
    for m in (messages or []):
        role = m.get("role")
        txt = str(m.get("content") or "").strip()
        if not txt:
            continue
        if role == "system":
            sys_parts.append(txt)
        elif role == "assistant":
            contents.append({"role": "model", "parts": [{"text": txt}]})
        else:
            contents.append({"role": "user", "parts": [{"text": txt}]})
    if not contents:
        contents = [{"role": "user", "parts": [{"text": "Hello"}]}]
    payload = {
        "contents": contents,
        "generationConfig": {
            "temperature": temp_fn(with_tools=False) if callable(temp_fn) else 0.7,
            "maxOutputTokens": 4096,
        },
        "safetySettings": safety_fn() if callable(safety_fn) else [],
    }
    if sys_parts:
        payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(sys_parts)}]}
    return payload


def _ask_gemini_native(messages, model="gemini-2.5-flash"):
    cfg = _srv("config", config)
    strip_fn = _srv("_strip_think", lambda s: s)
    api_key = getattr(cfg, "GEMINI_API_KEY", "")
    if not api_key:
        raise ValueError("Gemini API key is missing.")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(api_key)}"
    req = urllib.request.Request(
        url,
        data=json.dumps(_build_gemini_native_payload(messages)).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read().decode("utf-8", "replace"))
    cands = data.get("candidates") or []
    txt = "".join(p.get("text", "") for p in ((cands[0].get("content") or {}).get("parts") or [])) if cands else ""
    return strip_fn(txt.strip())


def _stream_gemini_native(messages, model="gemini-2.5-flash"):
    cfg = _srv("config", config)
    api_key = getattr(cfg, "GEMINI_API_KEY", "")
    if not api_key:
        raise ValueError("Gemini API key is missing.")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:streamGenerateContent?alt=sse&key={urllib.parse.quote(api_key)}"
    req = urllib.request.Request(
        url,
        data=json.dumps(_build_gemini_native_payload(messages)).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        for raw_line in r:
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
            cands = chunk.get("candidates") or []
            if not cands:
                continue
            parts = (cands[0].get("content") or {}).get("parts") or []
            for p in parts:
                tok = p.get("text")
                if isinstance(tok, str) and tok:
                    yield tok


def ask_gemini(messages, model=None, use_tools=True):
    cfg = _srv("config", config)
    state = _srv("STATE", {})
    temp_fn = _srv("_persona_temperature")
    exec_fn = _srv("execute_tool_call")
    strip_fn = _srv("_strip_think", lambda s: s)
    api_key = getattr(cfg, "GEMINI_API_KEY", "")
    if not api_key:
        raise ValueError("Gemini API key is missing.")
    model = model or "gemini-2.5-flash"

    payload_dict = {
        "model": model,
        "messages": messages,
        "max_tokens": 4096,
        "temperature": temp_fn(with_tools=bool(use_tools)) if callable(temp_fn) else 0.7,
    }
    if use_tools:
        from tools import TOOLS_SCHEMA
        payload_dict["tools"] = TOOLS_SCHEMA
        payload_dict["tool_choice"] = "auto"

    payload = json.dumps(payload_dict).encode()
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        data=payload,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
        method="POST",
    )
    is_savage_ctx = persona.current(cfg) == "savage" or bool(state.get("mood_aggressive"))
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            data = json.loads(r.read())
            msg = data["choices"][0]["message"]
            if msg.get("tool_calls"):
                if msg.get("content") is None:
                    msg["content"] = ""
                messages.append(msg)
                for tc in msg["tool_calls"]:
                    t_id = tc["id"]
                    t_name = tc["function"]["name"]
                    t_args = tc["function"]["arguments"]
                    print(f"[TOOL USE] {t_name}({t_args})")
                    t_res = exec_fn(t_name, t_args)
                    messages.append({"role": "tool", "tool_call_id": t_id, "name": t_name, "content": str(t_res)})
                return _srv("ask_gemini", ask_gemini)(messages, model, use_tools=False)
            out = strip_fn((msg.get("content") or "").strip())
            if not out and is_savage_ctx:
                return _ask_gemini_native(messages, model=model)
            return out
    except urllib.error.HTTPError as e:
        if is_savage_ctx and e.code not in (401, 403):
            return _ask_gemini_native(messages, model=model)
        raise


def ask_anthropic(messages, model=None):
    """Retrieve completions from Anthropic Claude API."""
    cfg = _srv("config", config)
    strip_fn = _srv("_strip_think", lambda s: s)
    api_key = getattr(cfg, "ANTHROPIC_API_KEY", "")
    if not api_key:
        raise ValueError("Anthropic API key is missing.")
    model = model or "claude-3-5-sonnet-20241022"
    system_content = ""
    filtered_messages = []
    for m in messages:
        if m.get("role") == "system":
            system_content += m.get("content", "") + "\n"
        else:
            filtered_messages.append({"role": m.get("role"), "content": m.get("content", "")})
    payload = json.dumps({
        "model": model,
        "max_tokens": 4096,
        "system": system_content.strip(),
        "messages": filtered_messages,
        "temperature": 0.7,
    }).encode()
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=payload,
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read())
        reply = "".join(block.get("text", "") for block in data.get("content", []) if block.get("type") == "text")
        return strip_fn(reply.strip())


def ask_anthropic_stream(user_messages, model=None):
    """Yields AI tokens from Anthropic Claude streaming API."""
    cfg = _srv("config", config)
    api_key = getattr(cfg, "ANTHROPIC_API_KEY", "")
    if not api_key:
        raise ValueError("Anthropic API key is missing.")
    model = model or "claude-3-5-sonnet-20241022"
    system_content = ""
    filtered_messages = []
    for m in user_messages:
        if m.get("role") == "system":
            system_content += m.get("content", "") + "\n"
        else:
            filtered_messages.append({"role": m.get("role"), "content": m.get("content", "")})
    payload = json.dumps({
        "model": model,
        "max_tokens": 4096,
        "system": system_content.strip(),
        "messages": filtered_messages,
        "temperature": 0.7,
        "stream": True,
    }).encode()
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=payload,
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        for line in r:
            line_str = line.decode("utf-8").strip()
            if line_str.startswith("data:"):
                data_body = line_str[5:].strip()
                if not data_body or data_body == "[DONE]":
                    continue
                try:
                    chunk = json.loads(data_body)
                    if chunk.get("type") == "content_block_delta":
                        token = chunk["delta"].get("text", "")
                        if token:
                            yield token
                except (json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
                    _srv("log")(f"[llm_providers] skipped malformed Anthropic SSE chunk: {exc}")


def _chat_groq_models():
    avail = _srv("AVAILABLE_GROQ_MODELS", [])
    return [m for m in avail if not any(h in m.lower() for h in _NON_CHAT_GROQ_HINTS)]


def _pick_groq_model(fast=True):
    """Select an available Groq chat model, avoiding broken IDs & TTS/whisper/guard entries."""
    models = _srv("_chat_groq_models", _chat_groq_models)()
    if models:
        prefs = (
            ("llama-3.3-70b-versatile", "openai/gpt-oss-20b", "qwen/qwen3-32b", "llama-3.1-8b-instant", "openai/gpt-oss-120b")
            if fast
            else ("llama-3.3-70b-versatile", "qwen/qwen3-32b", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant")
        )
        for cand in prefs:
            if cand in models:
                return cand
        return models[0]
    return "llama-3.3-70b-versatile"


def _provider_key_tag(provider_name):
    cfg = _srv("config", config)
    key = str(getattr(cfg, _PROVIDER_KEY_NAMES.get(provider_name, ""), "") or "")
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:12] if key else ""


def _is_dead_key_error(err) -> bool:
    code = getattr(err, "code", None)
    if code in (401, 403, 404):
        return True
    text = str(err or "")
    return any(t in text for t in ("HTTP Error 401", "HTTP Error 403", "HTTP Error 404", "UNAUTHENTICATED", "invalid_api_key"))


def is_provider_healthy(provider_name):
    dead_map = _srv("_PROVIDER_DEAD", _PROVIDER_DEAD)
    fail_map = _srv("_PROVIDER_FAILURES", _PROVIDER_FAILURES)
    dead = dead_map.get(provider_name)
    if dead:
        if dead[1] != _provider_key_tag(provider_name):
            mark_provider_healthy(provider_name)
            return True
        if time.time() - dead[0] < _DEAD_KEY_SECONDS:
            return False
    last_fail = fail_map.get(provider_name)
    if last_fail is None:
        return True
    retry = _RETRY_AFTER.get(provider_name)
    delay = retry[1] if retry and retry[0] == last_fail else _CIRCUIT_BREAKER_SECONDS
    return (time.time() - last_fail) >= delay


def _retry_seconds(err):
    if getattr(err, "code", None) not in (429, 503):
        return _CIRCUIT_BREAKER_SECONDS
    value = str((getattr(err, "headers", None) or {}).get("Retry-After", "")).strip()
    try:
        if value.isdecimal():
            return max(1, int(value))
        if value:
            return max(1, int(parsedate_to_datetime(value).timestamp() - time.time()) + 1)
    except (TypeError, ValueError, OverflowError):
        pass
    return 45 if err.code == 429 else _CIRCUIT_BREAKER_SECONDS


def mark_provider_failed(provider_name, err=None):
    if getattr(err, "code", None) in (400, 413, 422):
        return
    fail_map = _srv("_PROVIDER_FAILURES", _PROVIDER_FAILURES)
    dead_map = _srv("_PROVIDER_DEAD", _PROVIDER_DEAD)
    log = _srv("log", print)
    now = time.time()
    delay = _retry_seconds(err)
    fail_map[provider_name] = now
    _RETRY_AFTER[provider_name] = (now, delay)
    if err is not None and _is_dead_key_error(err):
        dead_map[provider_name] = (time.time(), _provider_key_tag(provider_name))
        log(f"[CircuitBreaker] Provider '{provider_name}' rejected the key or model; skipping it for {_DEAD_KEY_SECONDS // 3600}h or until the key changes")
        return
    log(f"[CircuitBreaker] Provider '{provider_name}' marked unhealthy for {delay}s")


def mark_provider_healthy(provider_name):
    _RETRY_AFTER.pop(provider_name, None)
    _srv("_PROVIDER_DEAD", _PROVIDER_DEAD).pop(provider_name, None)
    _srv("_PROVIDER_FAILURES", _PROVIDER_FAILURES).pop(provider_name, None)


def resolve_auto_model(last_user):
    cfg = _srv("config", config)
    cloud_m = _srv("cloud_ai")
    learn_m = _srv("learning")
    log = _srv("log", print)
    hints = _srv("_HARD_HINTS", ())
    healthy = _srv("is_provider_healthy", is_provider_healthy)
    has_gemini = bool(getattr(cfg, "GEMINI_API_KEY", "") and not getattr(cfg, "GEMINI_API_KEY", "").startswith("PASTE_")) and healthy("gemini")
    has_openai = bool(getattr(cfg, "OPENAI_API_KEY", "") and not getattr(cfg, "OPENAI_API_KEY", "").startswith("PASTE_")) and healthy("openai")
    has_groq = bool(getattr(cfg, "GROQ_API_KEY", "") and not getattr(cfg, "GROQ_API_KEY", "").startswith("PASTE_")) and healthy("groq")
    has_anthropic = bool(getattr(cfg, "ANTHROPIC_API_KEY", "") and not getattr(cfg, "ANTHROPIC_API_KEY", "").startswith("PASTE_")) and healthy("anthropic")

    low_prompt = (last_user or "").lower()
    if str(getattr(cfg, "MODEL_CHAT", "auto") or "auto").strip().lower() == "local":
        return "ollama"

    cloud_ok = bool(cloud_m is not None and cloud_m.configured())
    if not (has_gemini or has_openai or has_groq or has_anthropic):
        return "kalki-cloud" if cloud_ok else "ollama"

    best_groq = _srv("_pick_groq_model", _pick_groq_model)(fast=False)
    fast_groq = _srv("_pick_groq_model", _pick_groq_model)(fast=True)

    if "gemini" in low_prompt and has_gemini:
        return "gemini-2.5-flash"
    if ("gpt" in low_prompt or "openai" in low_prompt) and has_openai:
        return "gpt-4o-mini"
    if ("groq" in low_prompt or "llama" in low_prompt) and has_groq:
        return best_groq

    route = str(getattr(cfg, "MODEL_CHAT", "auto") or "auto").strip().lower()
    if route == "smart":
        is_complex = True
    elif route == "fast":
        is_complex = False
    else:
        is_complex = any(k in low_prompt for k in hints) or "```" in (last_user or "") or len(low_prompt.split()) > 14

    candidates = (["gemini-2.5-flash"] if has_gemini else []) + ([best_groq] if has_groq else []) \
        + (["gpt-4o-mini"] if has_openai else []) + ([fast_groq] if has_groq and not is_complex and fast_groq != best_groq else [])
    try:
        learned = learn_m.preferred_model(candidates, is_complex) if (learn_m and route not in ("fast", "smart")) else None
    except Exception as e:
        learned = None
        log(f"learned routing skipped: {e}")
    if learned:
        return learned
    if is_complex:
        if has_gemini:
            return "gemini-2.5-flash"
        if has_openai:
            return "gpt-4o"
        if has_groq:
            return best_groq
        return "kalki-cloud" if cloud_ok else "ollama"
    if has_gemini:
        return "gemini-2.5-flash"
    if has_groq:
        return fast_groq
    if has_openai:
        return "gpt-4o-mini"
    return "kalki-cloud" if cloud_ok else "ollama"


def _note_card(label, detail="", status="done", tool="info"):
    tc = _srv("_tool_cards")
    cards = getattr(tc, "pending", None)
    if cards is None:
        cards = tc.pending = []
    cards.append({"tool": tool, "label": label, "status": status, "detail": str(detail or "")[:200]})


def _skills_and_lessons(query):
    skills_m = _srv("skillsmod")
    learn_m = _srv("learning")
    log = _srv("log", print)
    block = ""
    try:
        text, names = skills_m.prompt_block(query)
        if names:
            _note_card("Used a skill", ", ".join(names), tool="skill")
            block += text
    except Exception as e:
        log(f"skills skipped: {e}")
    try:
        block += learn_m.lessons_block()
    except Exception as e:
        log(f"lessons skipped: {e}")
    return block


def _has_key(name):
    cfg = _srv("config", config)
    value = getattr(cfg, name, "") or ""
    return bool(value) and not value.startswith("PASTE_")


def _has_own_cloud_key():
    return any(_has_key(k) for k in ("GEMINI_API_KEY", "GROQ_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"))


def _ask_model(model, msgs):
    cloud_m = _srv("cloud_ai")
    learn_m = _srv("learning")
    strip_fn = _srv("_strip_think", lambda s: s)
    start = time.time()
    try:
        if model == "kalki-cloud":
            reply = cloud_m.ask_chat(msgs)
        elif model.startswith("gemini-"):
            reply = _srv("ask_gemini", ask_gemini)(msgs, model=model, use_tools=False)
        elif model.startswith("gpt-"):
            reply = _srv("ask_openai", ask_openai)(msgs, model=model, use_tools=False)
        elif model.startswith("claude-"):
            reply = _srv("ask_anthropic", ask_anthropic)(msgs, model=model)
        elif model == "ollama":
            reply = _srv("ask_ollama", ask_ollama)(msgs)
        elif model == "lm_studio":
            reply = _srv("ask_lm_studio", ask_lm_studio)(msgs)
        else:
            reply = _srv("ask_groq", ask_groq)(msgs, model=model, use_tools=False)
        if learn_m is not None:
            learn_m.record_call(model, True, (time.time() - start) * 1000)
        return strip_fn(reply or "")
    except Exception:
        if learn_m is not None:
            learn_m.record_call(model, False, (time.time() - start) * 1000)
        raise


def _ask_plain(msgs, hint=""):
    state = _srv("STATE", {})
    log = _srv("log", print)
    first = state.get("model", "auto") if state.get("model", "auto") != "auto" else _srv("resolve_auto_model", resolve_auto_model)(hint)
    order = [first] + [m["model"] for m in _srv("_bench_models", _bench_models)() if m["model"] != first]
    last = None
    for model in order:
        try:
            return _ask_model(model, msgs)
        except Exception as e:
            last = e
            log(f"[plain ask] {model} failed: {e}")
    raise RuntimeError(f"No AI could answer ({str(last)[:120]})" if last else NO_PROVIDER_MESSAGE)


def _bench_models():
    avail = _srv("AVAILABLE_GROQ_MODELS", [])
    cloud_m = _srv("cloud_ai")
    out = []
    if _has_key("GEMINI_API_KEY"):
        out.append({"model": "gemini-2.5-flash", "label": "Gemini 2.5 Flash"})
    if _has_key("GROQ_API_KEY"):
        best = "qwen/qwen3.8-27b" if "qwen/qwen3.8-27b" in avail else (avail[0] if avail else "llama-3.3-70b-versatile")
        out.append({"model": best, "label": f"Groq · {best.split('/')[-1]}"})
        if best != "llama-3.1-8b-instant":
            out.append({"model": "llama-3.1-8b-instant", "label": "Groq · Llama 3.1 8B"})
    if _has_key("OPENAI_API_KEY"):
        out.append({"model": "gpt-4o-mini", "label": "OpenAI GPT-4o mini"})
    if _has_key("ANTHROPIC_API_KEY"):
        out.append({"model": "claude-3-5-sonnet-20241022", "label": "Claude 3.5 Sonnet"})
    if not _has_own_cloud_key() and cloud_m is not None and cloud_m.configured():
        out.append({"model": "kalki-cloud", "label": "KALKI Cloud"})
    if _ollama_reachable():
        out.append({"model": "ollama", "label": "Ollama (offline)"})
    if _lm_studio_reachable():
        out.append({"model": "lm_studio", "label": "LM Studio (offline)"})
    return out


def _ollama_reachable():
    cfg = _srv("config", config)
    try:
        urllib.request.urlopen(f"{cfg.OLLAMA_URL}/api/tags", timeout=1.5).read()
        return True
    except Exception:
        return False


def _research_fetch(url):
    if not _srv("_safe_public_url")(url):
        raise ValueError("not a public address")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI-research"})
    with _srv("_open_public_url")(req, 7) as resp:
        ctype = (resp.headers.get("Content-Type") or "text/html").lower()
        if "html" not in ctype and "text" not in ctype:
            raise ValueError("not a web page")
        return resp.read(1_500_000).decode("utf-8", "ignore")


def _research_search(query, n):
    return _srv("web_search")(query, n=n).get("results", [])


def run_research(topic, progress=lambda label, detail: None):
    res_m = _srv("research")
    notes_m = _srv("notesmod")
    return res_m.run(
        topic,
        ask=lambda msgs: _ask_plain(msgs, topic),
        search=_research_search,
        fetch=_research_fetch,
        notes=lambda q: notes_m.search(q)[:3],
        progress=progress,
    )


def _research_stream(user_text):
    """Research as a reply stream: progress lines while it works, then the cited answer."""
    res_m = _srv("research")
    add_act = _srv("add_activity")
    tc = _srv("_tool_cards")
    topic = res_m.topic_of(user_text) or user_text
    _note_card("Researching", topic, tool="research")
    yield ""
    result_box = {}
    cards_seen = 0
    worker_cards = []

    def progress_from_worker(label, detail):
        worker_cards.append({"tool": "research", "label": label, "status": "done", "detail": str(detail)[:200]})

    worker = threading.Thread(
        target=lambda: result_box.update(_srv("run_research", run_research)(topic, progress_from_worker) or {}),
        daemon=True,
    )
    worker.start()
    while worker.is_alive():
        worker.join(0.4)
        while cards_seen < len(worker_cards):
            pending = getattr(tc, "pending", None)
            if pending is None:
                pending = tc.pending = []
            pending.append(worker_cards[cards_seen])
            cards_seen += 1
            yield ""
    while cards_seen < len(worker_cards):
        tc.pending = (getattr(tc, "pending", None) or []) + [worker_cards[cards_seen]]
        cards_seen += 1
    answer = result_box.get("answer") or "The research didn't finish. Check the internet connection and try again."
    if callable(add_act):
        add_act(f"Researched: {topic[:80]}", "ai", kind="research")
    for i in range(0, len(answer), 400):
        yield answer[i:i + 400]
