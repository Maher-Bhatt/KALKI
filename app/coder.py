"""
KALKI Code Engine — generate code via Groq, save, execute.
Supports Python, PowerShell, Batch, Node.js, and Bash.
"""

import hashlib
import hmac
import logging
import os
import re
import secrets
import sys
import subprocess
import threading
import time
from datetime import datetime
from typing import Optional, Dict, Any, Tuple, Callable, List

_log = logging.getLogger("kalki.coder")
SCRIPTS_DIR: Optional[str] = None  # set by server.py

HOST_EXEC_WARNING: str = (
    "WARNING: Host code execution runs unsandboxed with your Windows user privileges. "
    "Only execute code you wrote or audited."
)

_EXEC_TOKEN_LOCK = threading.Lock()
_CONSUMED_EXEC_NONCES: Dict[str, float] = {}


def code_digest(code: str, lang: str = "python") -> str:
    """Return canonical SHA-256 hex digest binding language and source payload."""
    canonical = f"{str(lang or 'python').strip().lower()}\n{str(code or '')}"
    return hashlib.sha256(canonical.encode("utf-8", errors="replace")).hexdigest()


def _exec_hmac_key() -> bytes:
    import runtime_security
    return runtime_security.get_api_token().encode("utf-8")


def issue_exec_confirmation_token(payload_digest: str, ttl_sec: int = 120) -> str:
    """Issue a short-lived, single-use HMAC confirmation token bound to payload_digest."""
    exp = int(time.time()) + max(15, min(int(ttl_sec), 600))
    nonce = secrets.token_hex(12)
    body = f"{payload_digest}:{exp}:{nonce}"
    sig = hmac.new(_exec_hmac_key(), body.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{exp}.{nonce}.{sig}"


def verify_exec_confirmation_token(token: str, payload_digest: str, *, consume: bool = True) -> Tuple[bool, str]:
    """Verify a signed execution confirmation token against expiry, payload digest, and replay."""
    raw = str(token or "").strip()
    parts = raw.split(".")
    if len(parts) != 3:
        return False, "Missing or malformed signed confirmation token."
    exp_s, nonce, sig = parts
    try:
        exp = int(exp_s)
    except ValueError:
        return False, "Invalid execution token expiry."
    now = time.time()
    if exp < now or exp > now + 660:
        return False, "Execution confirmation token expired or invalid window; request a fresh confirmation."
    body = f"{payload_digest}:{exp}:{nonce}"
    expected_sig = hmac.new(_exec_hmac_key(), body.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return False, "Invalid signed execution confirmation token."
    with _EXEC_TOKEN_LOCK:
        for k, k_exp in list(_CONSUMED_EXEC_NONCES.items()):
            if k_exp < now:
                _CONSUMED_EXEC_NONCES.pop(k, None)
        if nonce in _CONSUMED_EXEC_NONCES:
            return False, "Execution confirmation token was already used."
        if consume:
            if len(_CONSUMED_EXEC_NONCES) > 1000:
                _CONSUMED_EXEC_NONCES.clear()
            _CONSUMED_EXEC_NONCES[nonce] = float(exp)
    return True, ""


def host_execution_enabled() -> bool:
    """Return whether the user explicitly enabled host code execution.

    The default is fail-closed. A timeout is not a security sandbox, so callers
    should only enable this in a deliberately isolated development environment.
    """
    try:
        import config
        return bool(getattr(config, "ALLOW_HOST_CODE_EXECUTION", False))
    except Exception:
        return False


# Extension map
LANG_EXT: Dict[str, str] = {
    "python": "py", "py": "py",
    "powershell": "ps1", "ps": "ps1", "ps1": "ps1",
    "batch": "bat", "bat": "bat", "cmd": "bat",
    "javascript": "js", "js": "js", "node": "js",
    "html": "html",
    "bash": "sh", "sh": "sh",
}


def _safe_name(name: Optional[str]) -> str:
    """Sanitize a string to be used as a safe filename."""
    s = re.sub(r"[^A-Za-z0-9_-]+", "_", (name or "script")).strip("_")
    return s[:40] or "script"


def strip_code_fence(text: str) -> str:
    """
    Pull out the first fenced code block (e.g. ```python ... ```).
    If no code block is found, returns the original text.
    
    Args:
        text (str): The raw text potentially containing a code block.
        
    Returns:
        str: The extracted raw code.
    """
    if not text:
        return ""
    m = re.search(r"```[a-zA-Z0-9_+\-]*\s*\n(.*?)```", text, re.DOTALL)
    if m:
        return m.group(1).strip()
    return text.strip()


def save_script(name: str, code: str, lang: str = "python") -> str:
    """
    Save the given code to a uniquely timestamped file in the SCRIPTS_DIR.
    
    Args:
        name (str): The logical name of the script.
        code (str): The code content to write.
        lang (str): The programming language (determines extension).
        
    Returns:
        str: The absolute path to the saved script file.
    """
    ext = LANG_EXT.get(lang.lower(), "txt")
    if SCRIPTS_DIR is None:
        raise RuntimeError("SCRIPTS_DIR is not set")
    os.makedirs(SCRIPTS_DIR, exist_ok=True)
    path = os.path.join(
        SCRIPTS_DIR,
        f"{_safe_name(name)}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.{ext}",
    )
    with open(path, "w", encoding="utf-8") as f:
        f.write(code)
    return path


def run_script(
    path: str,
    lang: str = "python",
    timeout: int = 60,
    *,
    confirm_token: str = "",
    native_approved: bool = False,
) -> Dict[str, Any]:
    """
    Execute a script file locally as a subprocess (requires ALLOW_HOST_CODE_EXECUTION
    plus signed confirmation token or interactive user approval).
    """
    if not host_execution_enabled():
        return {
            "error": "host code execution is disabled; use an isolated runner",
            "blocked": "host_execution_disabled",
            "warning": HOST_EXEC_WARNING,
        }
    if not native_approved:
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                script_src = f.read()
        except OSError as exc:
            return {"error": f"Could not read script for verification: {exc}"}
        ok, reason = verify_exec_confirmation_token(confirm_token, code_digest(script_src, lang))
        if not ok:
            return {"error": reason, "blocked": "confirmation_required", "warning": HOST_EXEC_WARNING}
    lang = lang.lower()
    if lang in ("python", "py"):
        cmd = [sys.executable, path]
    elif lang in ("powershell", "ps", "ps1"):
        cmd = ["powershell", "-NoProfile", "-File", path]
    elif lang in ("batch", "bat", "cmd"):
        cmd = [path]
    elif lang in ("javascript", "js", "node"):
        cmd = ["node", path]
    else:
        return {"error": f"can't execute {lang} scripts here"}
    _log.warning("Executing unsandboxed host script (%s): %s", lang, path)
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, shell=False)
        return {
            "stdout": (p.stdout or "")[:6000],
            "stderr": (p.stderr or "")[:2000],
            "code": p.returncode,
            "warning": HOST_EXEC_WARNING,
        }
    except subprocess.TimeoutExpired:
        return {"error": f"timeout after {timeout}s"}
    except Exception as e:
        return {"error": str(e)}


def run_inline(
    code: str,
    lang: str = "python",
    name: str = "inline",
    timeout: int = 60,
    *,
    confirm_token: str = "",
    native_approved: bool = False,
) -> Dict[str, Any]:
    """
    Convenience method to save an inline code snippet and execute it when
    host execution is enabled and explicitly confirmed.
    """
    if not host_execution_enabled():
        return {
            "error": "host code execution is disabled; use an isolated runner",
            "blocked": "host_execution_disabled",
            "warning": HOST_EXEC_WARNING,
        }
    if not native_approved:
        ok, reason = verify_exec_confirmation_token(confirm_token, code_digest(code, lang))
        if not ok:
            return {"error": reason, "blocked": "confirmation_required", "warning": HOST_EXEC_WARNING}
    stripped = strip_code_fence(code)
    path = save_script(name, stripped, lang)
    out = run_script(path, lang, timeout, native_approved=True)
    out["path"] = path
    return out


# ─── Groq-driven code generation ────────────────────────
CODE_SYSTEM_PROMPT: str = (
    "You are KALKI — the user's personal coding engine. "
    "Write production-quality {LANG} code that does exactly what the user asks. "
    "Output ONLY the code in a single fenced block (```{LANG} ... ```). "
    "No prose before or after. No explanations unless explicitly requested. "
    "Code must be self-contained and runnable. "
    "For Python: stdlib only unless the user names a package. "
    "Include print statements so output is visible when run."
)


def generate_code(ask_ai_fn: Callable[[List[Dict[str, str]]], str], prompt: str, lang: str = "python") -> Tuple[str, str]:
    """
    Generate executable code using the central AI model by passing a specialized system prompt.
    
    Args:
        ask_ai_fn (Callable): The function used to call the LLM backend (e.g. from server.py).
        prompt (str): The user's code generation request.
        lang (str): The requested programming language.
        
    Returns:
        Tuple[str, str]: A tuple of (stripped_code, raw_llm_response).
    """
    sys_msg = CODE_SYSTEM_PROMPT.replace("{LANG}", lang)
    raw = ask_ai_fn([
        {"role": "system", "content": sys_msg},
        {"role": "user", "content": prompt},
    ])
    return strip_code_fence(raw), raw
