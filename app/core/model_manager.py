import os
import json
import time
import socket
import urllib.request
from typing import Dict, Any, List, Optional

import config
import safe_json
from model_defaults import GROQ_FAST, GROQ_REASONING, GROQ_VISION, current_groq_model

_has_gemini = bool(getattr(config, "GEMINI_API_KEY", "") and not getattr(config, "GEMINI_API_KEY", "").startswith("PASTE_"))

# Default routing roles
ROLE_MODELS = {
    "chat": "gemini-2.5-flash" if _has_gemini else GROQ_REASONING,
    "vision": "gemini-2.5-flash" if _has_gemini else GROQ_VISION,
    "coding": "gemini-2.5-pro" if _has_gemini else GROQ_REASONING,
    "voice": "gemini-2.5-flash" if _has_gemini else GROQ_FAST
}

# Cost estimate sheet per 1k tokens (input, output) in USD
MODEL_PRICING = {
    GROQ_FAST: (0.00017, 0.00036),
    GROQ_REASONING: (0.00033, 0.00071),
    GROQ_VISION: (0.00080, 0.004),
    "llama-3.3-70b-versatile": (0.00059, 0.00079),
    "llama-3.1-8b-instant": (0.00005, 0.00008),
    "gpt-4o-mini": (0.00015, 0.0006),
    "gpt-4o": (0.0025, 0.010),
    "gemini-2.5-flash": (0.000075, 0.0003),
    "gemini-2.5-pro": (0.00125, 0.005),
    "ollama": (0.0, 0.0),
    "lm_studio": (0.0, 0.0)
}

def _default_usage_path() -> str:
    sandbox = str(os.environ.get("KALKI_SANDBOX_DATA_DIR") or "").strip()
    if sandbox:
        return os.path.join(os.path.abspath(sandbox), "ai_usage.json")
    try:
        import runtime_paths
        return os.path.join(runtime_paths.prepare_runtime().user_data_dir, "data", "ai_usage.json")
    except Exception:
        return os.path.join(os.environ.get("APPDATA", os.path.expanduser("~")), "KALKI", "data", "ai_usage.json")


# Track token usage, cost, and latency locally
USAGE_LOG_PATH = _default_usage_path()
_metrics_lock = socket.getaddrinfo # just generic token lock, we can use threading.Lock()
import threading
_metrics_lock = threading.Lock()


def get_role_model(role: str) -> str:
    """Retrieve the model routed for a specific role (chat, vision, coding, voice)."""
    return current_groq_model(ROLE_MODELS.get(role, GROQ_REASONING))


def set_role_model(role: str, model_name: str) -> None:
    """Assign a model to a specific role."""
    if role in ROLE_MODELS:
        ROLE_MODELS[role] = model_name


_NET_LOCK = threading.Lock()
_NET_CACHE: Dict[str, Any] = {"ok": True, "ts": 0.0}
_NET_TTL_SEC = 15.0


def check_internet(force: bool = False) -> bool:
    """Verify internet connectivity with a short 15s cache to avoid blocking turns."""
    import time as _time
    now = _time.monotonic()
    with _NET_LOCK:
        if not force and _NET_CACHE["ts"] > 0.0 and (now - _NET_CACHE["ts"]) < _NET_TTL_SEC:
            return bool(_NET_CACHE["ok"])
    try:
        sock = socket.create_connection(("8.8.8.8", 53), timeout=1.2)
        try:
            sock.close()
        except OSError:
            pass
        ok = True
    except OSError:
        ok = False
    with _NET_LOCK:
        _NET_CACHE["ok"] = ok
        _NET_CACHE["ts"] = _time.monotonic()
    return ok


def check_service_health(url: str) -> bool:
    """Checks if a local model endpoint is active."""
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=1.5) as r:
            return r.status == 200 or r.status == 204
    except Exception:
        return False


def get_local_providers_status() -> Dict[str, bool]:
    """Retrieve status (online/offline) of local LLM providers."""
    return {
        "Ollama": check_service_health(f"{getattr(config, 'OLLAMA_URL', 'http://localhost:11434')}/api/tags"),
        "LM Studio": check_service_health("http://localhost:1234/v1/models"),
        "llama.cpp": check_service_health("http://localhost:8080/v1/models")
    }


def route_request(requested_model: str) -> tuple[str, bool]:
    """
    Checks connection health and routes requested model.
    Returns (resolved_model_name, is_offline_fallback)
    """
    is_offline = not check_internet()
    if is_offline:
        # Check if local Ollama or LM Studio is running, otherwise fall back to Ollama default
        providers = get_local_providers_status()
        if providers.get("LM Studio"):
            return "lm_studio", True
        return "ollama", True
    
    return requested_model, False


def track_usage(model_name: str, prompt_tokens: int, completion_tokens: int, latency_ms: float) -> None:
    """Update local token metrics and cost log."""
    prices = MODEL_PRICING.get(model_name, (0.0, 0.0))
    cost = ((prompt_tokens / 1000.0) * prices[0]) + ((completion_tokens / 1000.0) * prices[1])

    with _metrics_lock:
        try:
            data = safe_json.read_json(USAGE_LOG_PATH, {})
        except OSError:
            return  # usage numbers aren't worth overwriting a locked file for
        
        # Increment total metrics
        data["total_prompt_tokens"] = data.get("total_prompt_tokens", 0) + prompt_tokens
        data["total_completion_tokens"] = data.get("total_completion_tokens", 0) + completion_tokens
        data["total_cost_usd"] = data.get("total_cost_usd", 0.0) + cost
        
        # Add latency tracking
        count = data.get("total_calls", 0) + 1
        data["total_calls"] = count
        data["avg_latency_ms"] = ((data.get("avg_latency_ms", 0.0) * (count - 1)) + latency_ms) / count
        
        # Daily logs
        today = time.strftime("%Y-%m-%d")
        daily = data.setdefault("daily", {})
        day_data = daily.setdefault(today, {"cost": 0.0, "tokens": 0, "calls": 0, "avg_latency": 0.0})
        day_data["cost"] += cost
        day_data["tokens"] += (prompt_tokens + completion_tokens)
        day_data["calls"] += 1
        day_data["avg_latency"] = ((day_data["avg_latency"] * (day_data["calls"] - 1)) + latency_ms) / day_data["calls"]
        
        try:
            safe_json.write_json(USAGE_LOG_PATH, data)
        except OSError as exc:
            print(f"[model_manager] couldn't save usage: {exc}")


def get_usage_metrics() -> Dict[str, Any]:
    """Retrieve full AI usage logs."""
    if not os.path.exists(USAGE_LOG_PATH):
        return {
            "total_prompt_tokens": 0,
            "total_completion_tokens": 0,
            "total_cost_usd": 0.0,
            "total_calls": 0,
            "avg_latency_ms": 0.0,
            "daily": {}
        }
    try:
        with open(USAGE_LOG_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}
