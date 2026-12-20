"""Default Groq models and migration of saved desktop preferences."""

GROQ_FAST = "openai/gpt-oss-20b"
GROQ_REASONING = "openai/gpt-oss-120b"
GROQ_VISION = "qwen/qwen3.8-27b"

_RETIRED_GROQ_CHAT = {
    "llama-3.1-8b-instant": GROQ_FAST,
    "llama-3.3-70b-versatile": GROQ_REASONING,
    "qwen/qwen3-32b": GROQ_REASONING,
    "qwen/qwen3.6-27b": GROQ_VISION,
    "meta-llama/llama-4-scout-17b-16e-instruct": GROQ_VISION,
    "meta-llama/llama-4-maverick-17b-128e-instruct": GROQ_VISION,
}


def current_groq_model(model: str) -> str:
    return _RETIRED_GROQ_CHAT.get(str(model or "").lower(), model)
