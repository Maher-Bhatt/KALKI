"""Local authentication helpers for the KALKI server and listener."""

import hmac
import os
import secrets
import subprocess
import sys


def _resolve_data_dir() -> str:
    sandbox = str(os.environ.get("KALKI_SANDBOX_DATA_DIR") or "").strip()
    if sandbox:
        return os.path.abspath(sandbox)
    try:
        import runtime_paths
        return os.path.join(runtime_paths.prepare_runtime().user_data_dir, "data")
    except Exception:
        return os.path.join(BASE_DIR, "data")


BASE_DIR = os.path.dirname(os.path.abspath(
    sys.executable if getattr(sys, "frozen", False) else __file__
))
TOKEN_PATH = os.path.join(_resolve_data_dir(), "api_token.txt")
TOKEN_HEADER = "X-KALKI-Token"
TOKEN_COOKIE = "kalki_session"


def _restrict_file(path):
    """Limit a file to this user and SYSTEM. Returns whether that worked."""
    if os.name != "nt":
        try:
            os.chmod(path, 0o600)
            return True
        except OSError:
            return False
    user = os.environ.get("USERNAME")
    if not user:
        return False
    try:
        result = subprocess.run(
            [
                "icacls",
                path,
                "/inheritance:r",
                "/grant:r",
                f"{user}:(R,W)",
                "/grant:r",
                "SYSTEM:(F)",
            ],
            capture_output=True,
            timeout=10,
            check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return result.returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def token_file_is_private():
    """Lock the token file down again. Returns whether that worked."""
    get_api_token()
    return _restrict_file(TOKEN_PATH)


def get_api_token():
    os.makedirs(os.path.dirname(TOKEN_PATH), exist_ok=True)
    try:
        with open(TOKEN_PATH, "r", encoding="ascii") as f:
            token = f.read().strip()
        if len(token) >= 32:
            return token
    except OSError:
        pass

    token = secrets.token_urlsafe(48)
    tmp = TOKEN_PATH + ".tmp"
    with open(tmp, "w", encoding="ascii") as f:
        f.write(token)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, TOKEN_PATH)
    _restrict_file(TOKEN_PATH)
    return token


def rotate_auth_token():
    """Invalidate the current token. Sessions must reload to get the new one."""
    try:
        os.remove(TOKEN_PATH)
    except OSError:
        pass
    return get_api_token()


def token_matches(candidate):
    return isinstance(candidate, str) and hmac.compare_digest(
        candidate, get_api_token()
    )

