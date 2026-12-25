
"""
KALKI v2.0 — Backend Core & Fallback HTTP Server
Domain orchestrator, AI routing, TTS, media, hardware & fallback stdlib handler (served via FastAPI api_app.py)
"""

import os
import sys
import json
import base64
import contextlib
import time
import glob
import socket
import threading
import hashlib
import hmac
import traceback
import ssl
import re
import io
import wave

# Keep the platform certificate store and hostname verification enabled for
# every provider, OAuth, and telemetry request. If a packaged installation
# cannot locate certificates, surface that error instead of weakening TLS.
import subprocess
import urllib.request
import urllib.parse
import urllib.error
import webbrowser
import tempfile
import shutil
import asyncio
import concurrent.futures
import ctypes
from typing import Optional, Tuple

# Enable Per-Monitor DPI Awareness v2 on Windows so screen guide/vision pixel coordinates stay crisp at 125%/150% scaling
if sys.platform == "win32":
    try:
        # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 == -4
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except Exception:
        with contextlib.suppress(Exception):
            ctypes.windll.shcore.SetProcessDpiAwareness(2)

# Prevent Windows ProactorEventLoop issues with asyncio background workers
if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    except Exception as _policy_err:
        _ = _policy_err
from datetime import datetime, timezone
from http.server import HTTPServer, BaseHTTPRequestHandler
from socketserver import ThreadingMixIn

# Ensure local imports and external resources resolve when launched from any
# cwd. Packaged helper executables live below services/, while the web UI and
# assets live at the package root.
from runtime_paths import prepare_runtime
_runtime = prepare_runtime()
BASE_DIR = _runtime.entry_dir
APP_ROOT = _runtime.app_root

# Force UTF-8 stdout/stderr (pythonw.exe uses cp1252 by default — breaks on emoji/arrows)
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except (OSError, ValueError, AttributeError):
    pass

import config
_port_override = os.environ.get("KALKI_PORT", "").strip()
_launch_nonce = os.environ.pop("KALKI_LAUNCH_NONCE", "")
_launch_port = 0
import oversight
import notify
from core import api_vault
for _k, _v in api_vault.list_secrets().items():
    if _v:
        setattr(config, _k, _v)

_CONFIG_DEFAULTS = {
    "CURRENT_VERSION": getattr(config, "CURRENT_VERSION", "v1.3.0"),
    "TTS_PROVIDER": "edge",
    "TTS_GROQ_TIMEOUT_SEC": 3,
    "TTS_VOICE": "en-US-AndrewNeural",
    "TTS_SAPI_VOICE": "david",
    "TTS_EMOTIONS": True,
    "ACCOUNT_PLAN": "free",
    "ONBOARDING_SOURCE": "",
    "ONBOARDING_FOCUS": "",
    "TTS_RATE": "+0%",
    "TTS_PITCH": "+0Hz",
    "TTS_VOLUME": "+0%",
    "TTS_OUTPUT_DEVICE": "",
    "STYLE_PRESET": "",
    "PROACTIVE_INTERACTIONS": True,
    "CAMERA_ACCESS_ENABLED": False,
    "INTEGRATION_PERMISSIONS_STRICT": True,
    "DISCORD_CLIENT_ID": "",
    "DISCORD_DEFAULT_GUILD_ID": "",
    "DISCORD_DEFAULT_CHANNEL_ID": "",
    "TELEGRAM_DEFAULT_CHAT_ID": "",
    "IMAGE_PROVIDER": "auto",
    "LOCAL_IMAGE_URL": "http://127.0.0.1:8188",
}
for _cfg_key, _cfg_value in _CONFIG_DEFAULTS.items():
    if not hasattr(config, _cfg_key):
        setattr(config, _cfg_key, _cfg_value)
import github_mod
import vault
import vision
import coder
import cybertools
import tasks as taskmod
import mail as mailmod
import gcal
import spotify_mod
import media_mod
import whatsapp_mod
import notes as notesmod
import ytdl
import workflows
import webscan
import browser_url
import clipboard_mod
import watchdog
import runtime_log
import runtime_security
import semantic_memory
import settings_schema
import routes_productivity
import routes_memory
import routes_threads
import research
import skills as skillsmod  # "skills" is a local name in the request handler
import learning
import threads
import tool_policy
import activity
import undo
import screen_log
import approvals
import locale_voices
import lyrics
import action_registry
import integrations_hub
import image_gen
import scheduler_mod
import commands_assistant
import commands_chat
import commands_desktop
import commands_media
import commands_private
import routes_backup
import command_intent
import mood
import persona
import routes_calendar
import routes_pet
import routes_settings
import cloud_ai
import routes_setup
import events
import power
import search_fts
import http.client
import io
from types import SimpleNamespace
import briefing
import focus
import routes_screen_time
import app_launcher
import voice_turn
from core import location_provider
import commands_productivity
import db
import wifi_security
import shield_monitors
from core import api_vault

# Hydrate configured secrets from encrypted api_vault into config
try:
    for _vk, _vv in api_vault.list_secrets().items():
        if _vv and not str(_vv).startswith("PASTE_") and not str(_vv).startswith("your_"):
            setattr(config, _vk, _vv)
except Exception as exc:
    print(f"[api_vault] secret hydration failed: {exc}")

SETTINGS_PROBLEMS = settings_schema.apply_user_config(config, getattr(config, "_USER_CONFIG_PATH", ""))
if _port_override.isdigit() and 0 <= int(_port_override) <= 65535:
    config.PORT = int(_port_override)


def _migrate_legacy_tts_defaults() -> None:
    """Preserve explicit speech providers/voices and normalize legacy defaults to Neural HD."""
    saved_cfg, _ = settings_schema.read_raw_user_config(getattr(config, "_USER_CONFIG_PATH", ""))
    configured = str(getattr(config, "TTS_PROVIDER", "") or "").strip().lower()
    if not configured or (configured in ("sapi", "hybrid", "piper") and "TTS_PROVIDER" not in saved_cfg):
        config.TTS_PROVIDER = "edge"
    raw_voice = str(getattr(config, "TTS_VOICE", "") or "").strip()
    low_voice = raw_voice.lower()
    if low_voice in ("zira", "sapi-female") and "TTS_SAPI_VOICE" not in saved_cfg:
        config.TTS_SAPI_VOICE = "zira"
    if not raw_voice or low_voice in ("david", "zira", "sapi-female", "en-us-andrewmultilingualneural"):
        config.TTS_VOICE = "en-US-AndrewNeural"


_migrate_legacy_tts_defaults()

# ─────────────────────────────────────────────────────────────
# Optional dependencies — degrade gracefully if missing
# ─────────────────────────────────────────────────────────────
try:
    import pygame
    PYGAME_OK = True
    PYGAME_PROBE_ERROR = ""
    try:
        # Probe that the mixer works, then immediately release the audio device.
        # A transient boot-time mixer failure must not permanently disable TTS;
        # playback retries device init inside speak().
        pygame.mixer.init()
        pygame.mixer.quit()
    except Exception as _pygame_probe_error:
        PYGAME_PROBE_ERROR = str(_pygame_probe_error)
except Exception as _pygame_import_error:
    pygame = None
    PYGAME_OK = False
    PYGAME_PROBE_ERROR = str(_pygame_import_error)

# Serializes mixer open/close so overlapping speak() calls don't clash.
_audio_lock = __import__("threading").Lock()
_tts_executor = concurrent.futures.ThreadPoolExecutor(max_workers=2, thread_name_prefix="kalki-tts")
_stop_speaking_flag = threading.Event()

try:
    import psutil
except Exception:
    psutil = None

try:
    from PIL import ImageGrab
except Exception:
    ImageGrab = None

try:
    from ctypes import cast, POINTER
    from comtypes import CLSCTX_ALL
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    PYCAW_OK = True
except Exception:
    PYCAW_OK = False


# ─────────────────────────────────────────────────────────────
# State
# ─────────────────────────────────────────────────────────────
_is_store = os.path.exists(os.path.join(APP_ROOT, "store_build.txt"))
_sandbox_data_dir = os.environ.get("KALKI_SANDBOX_DATA_DIR", "").strip()
if _sandbox_data_dir:
    # The verification sandbox must never alter a user's real memories,
    # settings, backups, or task files.
    DATA_DIR = os.path.abspath(_sandbox_data_dir)
else:
    # All normal builds use the per-user runtime directory. Keeping mutable
    # state outside the source/install tree prevents app updates, parallel
    # instances, and antivirus scans from locking the project files.
    DATA_DIR = os.path.join(_runtime.user_data_dir, "data")

os.makedirs(DATA_DIR, exist_ok=True)
locale_voices.configure(DATA_DIR)
lyrics.configure(DATA_DIR)
WORKSPACE_DIR = os.path.join(DATA_DIR, 'workspace')
os.makedirs(WORKSPACE_DIR, exist_ok=True)

def _validate_safe_path(target_path, write=False):
    """Validates that a path is safe and strictly confined to allowed data/workspace directories.
    Rejects path traversal, symlinks pointing outside, and sensitive files."""
    if not target_path or not isinstance(target_path, str):
        return None, "Target path is required."
    if "\0" in target_path:
        return None, "Invalid path."
    abs_path = os.path.abspath(target_path)
    real_path = os.path.realpath(abs_path)
    basename = os.path.basename(real_path).lower()
    blocked_filenames = {
        "api_token.txt", "vault.json", "credentials.json", "token.json",
        "google_credentials.json", "google_token.pickle", "spotify_token.json",
        "user_config.json", "id_rsa", "id_ed25519", "known_hosts", ".env",
        "config.py", "secure_api_vault.json", "semantic_memory.json",
    }
    if basename in blocked_filenames:
        return None, f"Access to sensitive file '{basename}' is blocked for security."
    win_dir = os.environ.get("WINDIR", "C:\\Windows").lower()
    if real_path.lower().startswith(win_dir) or real_path.lower() == "c:\\":
        return None, "Access to system directories is forbidden."
    user_home = os.path.expanduser("~")
    ssh_dir = os.path.join(user_home, ".ssh").lower()
    if real_path.lower().startswith(ssh_dir):
        return None, "Access to SSH credentials is forbidden."
    allowed_roots = [
        os.path.realpath(DATA_DIR),
        os.path.realpath(WORKSPACE_DIR),
    ]
    inside_sandbox = any(
        real_path == root or real_path.startswith(root + os.sep)
        for root in allowed_roots
    )
    if not inside_sandbox:
        return None, f"Access denied: Path '{target_path}' is outside the sandboxed workspace."
    return real_path, None

VAULT_PATH   = os.path.join(DATA_DIR, "vault.json")
SCRIPTS_DIR  = os.path.join(DATA_DIR, "scripts")
TASKS_PATH   = os.path.join(DATA_DIR, "tasks.json")
REMINDERS_PATH = os.path.join(DATA_DIR, "reminders.json")
REPORTS_PATH = os.path.join(DATA_DIR, "ai_reports.jsonl")
LOG_PATH     = os.path.join(DATA_DIR, "kalki.log")
USER_CONFIG_PATH = getattr(config, "_USER_CONFIG_PATH", os.path.join(os.path.dirname(DATA_DIR), "user_config.json"))
os.makedirs(SCRIPTS_DIR, exist_ok=True)
vault.VAULT_PATH = VAULT_PATH
coder.SCRIPTS_DIR = SCRIPTS_DIR
gcal.CRED_PATH  = os.path.join(DATA_DIR, "google_credentials.json")
gcal.TOKEN_PATH = os.path.join(DATA_DIR, "google_token.pickle")
spotify_mod.CACHE_PATH = os.path.join(DATA_DIR, "spotify_token.json")
whatsapp_mod.CONTACTS_PATH = os.path.join(DATA_DIR, "contacts.json")
webscan.SCANS_DIR = os.path.join(DATA_DIR, "scans")
watchdog.WATCHLIST_PATH = os.path.join(DATA_DIR, "watchlist.json")
# All privileged state and API authentication live in the same writable runtime
# directory in both source and Store builds.
runtime_security.TOKEN_PATH = os.path.join(DATA_DIR, "api_token.txt")
API_TOKEN = runtime_security.get_api_token()
runtime_log.register_secret(API_TOKEN)
if not runtime_security.token_file_is_private():
    runtime_log.log_event(LOG_PATH, "warning", "token_file_not_private",
                          detail="Couldn't limit the local API token file to this user.")

for _problem in SETTINGS_PROBLEMS:
    runtime_log.log_event(LOG_PATH, "warning", "settings_problem", detail=_problem)
    oversight.record_alert("settings", _problem, "warning")

# Tasks, reminders and notes live in SQLite. A failure here must not stop the app
# starting: those features report the error, and everything else keeps working.
db.configure(os.path.join(DATA_DIR, "kalki.db"))
STORE_ERROR = ""
try:
    _store_report = db.open_store(DATA_DIR)
    for _name, _count in _store_report["imported"].items():
        runtime_log.log_event(LOG_PATH, "info", "legacy_import", name=_name, imported=_count,
                              skipped=_store_report["skipped"].get(_name, 0))
    for _name, _why in _store_report["failed"].items():
        runtime_log.log_event(LOG_PATH, "error", "legacy_import_failed", name=_name, detail=_why)
        oversight.record_alert("data", f"Couldn't import your old {_name}: the file is unreadable, and it was kept.", "warning")
    _memory_report = semantic_memory.memory.import_legacy()
    if _memory_report and _memory_report.get("failed"):
        runtime_log.log_event(LOG_PATH, "error", "legacy_import_failed", name="semantic_memory", detail=_memory_report["failed"])
        oversight.record_alert("data", "Couldn't read your old memories on this PC. The file was kept, and KALKI will try again next start.", "warning")
    if semantic_memory.memory.unreadable_count():
        oversight.record_alert("data", f"{semantic_memory.memory.unreadable_count()} memories can't be decrypted on this PC or account. They're kept, not deleted.", "warning")
    _unreadable_secrets = api_vault.unreadable_keys()
    if _unreadable_secrets:
        oversight.record_alert("data", f"{len(_unreadable_secrets)} saved API keys can't be decrypted here, so enter them again in Settings.", "warning")
except Exception as _store_exc:
    STORE_ERROR = str(_store_exc)
    runtime_log.log_event(LOG_PATH, "critical", "store_open_failed", detail=STORE_ERROR)
    oversight.record_alert("data", f"KALKI's data store has a problem: {STORE_ERROR}", "critical")
workflows.CUSTOM_ROUTINES_PATH = os.path.join(DATA_DIR, "custom_routines.json")
workflows.load_custom_routines()
persona.set_greeting_history_path(os.path.join(DATA_DIR, "recent_greetings.json"))


def _owner_addr(prefix: str = ", ", suffix: str = "") -> str:
    """Return formatted OWNER_TITLE (e.g. ', Sir') or '' when unset/blank."""
    title = str(getattr(config, "OWNER_TITLE", "") or "").strip()
    return f"{prefix}{title}{suffix}" if title else ""


def _clean_title_punct(text: str) -> str:
    """Strip dangling comma punctuation when OWNER_TITLE is empty."""
    if str(getattr(config, "OWNER_TITLE", "") or "").strip():
        return text
    out = re.sub(r",\s*([.:!?])", r"\1", str(text or ""))
    out = re.sub(r",\s{2,}", " ", out)
    return out


def log(msg):
    runtime_log.append_log(LOG_PATH, str(msg))

def update_location_from_ip():
    if not getattr(config, "AUTO_IP_LOCATION", False):
        return
    try:
        req = urllib.request.Request("https://ipapi.co/json/", headers={'User-Agent': 'KALKI-Assistant/1.5'})
        with urllib.request.urlopen(req, timeout=5) as r:
            data = json.loads(r.read())
            if not data.get("error"):
                configured_city = (getattr(config, "OWNER_CITY", "") or "").strip()
                if not configured_city or configured_city.lower() == "yourcity":
                    config.OWNER_CITY = data.get("city", config.OWNER_CITY)
                    config.OWNER_STATE = data.get("region", config.OWNER_STATE)
                    config.OWNER_COUNTRY = data.get("country_name", config.OWNER_COUNTRY)

                if getattr(config, "LATITUDE", None) is None:
                    config.LATITUDE = data.get("latitude")
                if getattr(config, "LONGITUDE", None) is None:
                    config.LONGITUDE = data.get("longitude")
                log(f"Auto-location updated: {config.OWNER_CITY} ({config.LATITUDE},{config.LONGITUDE})")
    except Exception as e:
        log(f"Auto-location failed: {e}")

# Geolocation is strictly opt-in only. Background IP query thread is disabled by default.
if getattr(config, "AUTO_IP_LOCATION", False) and not os.environ.get("KALKI_SANDBOX"):
    threading.Thread(target=update_location_from_ip, daemon=True).start()

def fetch_weather_line(timeout=5, location=""):
    """Short weather string from wttr.in, for a place or else by IP location."""
    try:
        place = urllib.parse.quote(location.strip()) if location else ""
        req = urllib.request.Request(f"https://wttr.in/{place}?format=3", headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            w = r.read().decode('utf-8').strip()
            # Errors come back as a whole web page, which isn't a weather report.
            return w if w and len(w) < 200 and "<" not in w else None
    except Exception:
        return None

PLUGINS = {}
def load_plugins():
    global PLUGINS
    plugins_dir = os.path.join(APP_ROOT, "plugins")
    if not os.path.exists(plugins_dir):
        return
    import importlib.util
    for filename in os.listdir(plugins_dir):
        if filename.endswith(".py") and not filename.startswith("__"):
            filepath = os.path.join(plugins_dir, filename)
            module_name = filename[:-3]
            try:
                spec = importlib.util.spec_from_file_location(module_name, filepath)
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                if hasattr(mod, "get_schema") and hasattr(mod, "execute"):
                    schema = mod.get_schema()
                    PLUGINS[schema["function"]["name"]] = mod
                    log(f"Loaded plugin: {module_name}")
            except Exception as e:
                log(f"Failed to load plugin {filename}: {e}")

load_plugins()

AVAILABLE_GROQ_MODELS = []

# Settings rules now live in routes_settings.py. These names are kept for older code.
SECRET_SETTING_KEYS = routes_settings.SECRET_SETTING_KEYS
PLACEHOLDER_VALUES = routes_settings.PLACEHOLDER_VALUES
_is_configured_secret = routes_settings.is_configured_secret
_public_settings_value = routes_settings.public_value
_settings_status = routes_settings.secret_status
_sanitize_theme_updates = routes_settings.sanitize_theme


STATE = {
    "speaking": False,
    "last_tts_error": "",
    "last_tts_provider": "",
    "last_tts_at": 0.0,
    "last_tts_latency_ms": 0,
    "model": getattr(config, "DEFAULT_MODEL", "auto"),
    "started_at": time.time(),
    # ── UI presence + voice-driven exchange tracking ──
    "ui_last_ping": 0.0,         # last time /api/status was hit by a UI
    "wake_pending": False,        # set when /api/wake fires → UI engages listening
    "conversation_seq": 0,        # bumped on every voice-driven exchange
    "recent_exchange": None,      # {seq, user, reply, ts}
    "listener_paused": False,     # toggled to release the mic for other apps
    "listener_mic_muted": None,   # tracks actual hardware mic state from listener.py
    "last_joke_offer": 0.0,
    "joke_offer_pending": False,
    "mood_aggressive": False,
    "mood_aggressive_streak": 0,
}

_state_lock = threading.RLock()

# Kept under their old names: other code and the tests still use them.
_pending_lock = approvals.lock
_pending_approvals = approvals.pending

# Activity now lives in activity.py. These names are kept for older code and tests.
activity.log = log
_activity_log = activity.items
_activity_lock = activity.lock
add_activity = activity.record
undo.publish = lambda event_type, data: events.publish(event_type, data)
screen_log.publish = lambda event_type, data: events.publish(event_type, data)
screen_log.window_title = lambda: __import__("orchestrator").active_window_title()
_public_activity = activity.public


def _queue_confirmation(description, action, source="chat", always=False, ttl=None):
    """Hold an action until the user approves it. `always` is for AI-requested actions,
    which the "ask before risky actions" setting can't switch off."""
    ttl = ttl or approvals.DEFAULT_TTL
    if not always and not getattr(config, "REQUIRE_DANGEROUS_CONFIRMATION", True):
        return action()
    approvals.queue(description, action, source=source, ttl=ttl)
    cnt = approvals.count()
    events.publish("approvals", {"pending": cnt, "count": cnt, "description": description})
    events.notify_status()
    return True, f"{description}? Say yes to go ahead or no to cancel (within {ttl} seconds), or approve it in the Notch or Notifications."


def ask_native_permission(description, always=False):
    """Native Yes/No prompt shown by the server, so a client can't approve itself.

    `always=True` is for credential and destructive actions: it ignores the
    REQUIRE_DANGEROUS_CONFIRMATION setting. Any failure counts as "no"."""
    if not always and not getattr(config, "REQUIRE_DANGEROUS_CONFIRMATION", True):
        return True
    if sys.platform != "win32":
        return not always
    try:
        MB_YESNO = 0x04
        MB_ICONWARNING = 0x30
        MB_TOPMOST = 0x40000
        MB_SETFOREGROUND = 0x10000
        IDYES = 6
        res = ctypes.windll.user32.MessageBoxW(
            0, f"KALKI wants to {description}.\n\nAllow this action?", "KALKI Security",
            MB_YESNO | MB_ICONWARNING | MB_TOPMOST | MB_SETFOREGROUND)
        return res == IDYES
    except Exception:
        return False


_APP_NAME_RE = re.compile(r"^\w[\w .+\-]{0,63}$")


def _open_app_by_name(name):
    """Open an installed app by plain name (StartApps UWP / Start Menu / Windows shell)."""
    if sys.platform != "win32" or not _APP_NAME_RE.match(name or ""):
        return False
    if app_launcher.launch(name):
        return True
    try:
        os.startfile(name)
        return True
    except OSError:
        return False


def _reveal_in_explorer(path):
    subprocess.Popen(["explorer", f"/select,{path}"])


def _copy_secret_briefly(secret, seconds=60):
    """Copy to the clipboard, then clear it unless the user has copied something else."""
    if not clipboard_mod.set_text(secret):
        return False

    def _clear():
        if clipboard_mod.read_text() == secret:
            clipboard_mod.set_text("")

    timer = threading.Timer(seconds, _clear)
    timer.daemon = True
    timer.start()
    return True

def _consume_confirmation(command):
    return approvals.answer_spoken(command)


def _is_sensitive_command(text):
    low = (text or "").lower()
    return any(phrase in low for phrase in (
        " password", "password ", "wifi password", "clipboard",
        "api key", "access token", "refresh token",
    ))


def _recordable_exchange(user_text, reply):
    if _is_sensitive_command(user_text):
        return "[sensitive local command]", "[sensitive result hidden]"
    return user_text, reply

def _get_recent_logs():
    try:
        if not os.path.exists(LOG_PATH): return []
        with open(LOG_PATH, "r", encoding="utf-8") as f:
            lines = f.readlines()
            return [l.strip() for l in lines[-12:] if l.strip()]
    except Exception:
        return []

UI_ALIVE_GRACE = 8.0  # seconds — if no /api/status in this long, UI is "dead"


def is_ui_alive():
    return (time.time() - STATE.get("ui_last_ping", 0.0)) < UI_ALIVE_GRACE

# ─────────────────────────────────────────────────────────────
# APP MAP
# ─────────────────────────────────────────────────────────────
APP_MAP = {
    "apple music": "music:",
    "music": "music:",
    "apple tv": "appletv:",
    "valorant": "riotclient:",
    "davinci": "resolve.exe",
    "davinci resolve": "resolve.exe",
    "brave": "brave.exe",
    "chrome": "chrome.exe",
    "google chrome": "chrome.exe",
    "edge": "msedge.exe",
    "spotify": "spotify.exe",
    "discord": "discord.exe",
    "steam": "steam.exe",
    "vs code": "code.exe",
    "code": "code.exe",
    "notepad": "notepad.exe",
    "calculator": "calc.exe",
    "explorer": "explorer.exe",
    "file explorer": "explorer.exe",
    "terminal": "wt.exe",
    "windows terminal": "wt.exe",
    "powershell": "powershell.exe",
    "cmd": "cmd.exe",
    "task manager": "taskmgr.exe",
    "paint": "mspaint.exe",
    "word": "winword.exe",
    "excel": "excel.exe",
    "teams": "teams.exe",
    "telegram": "telegram.exe",
    "vlc": "vlc.exe",
    "obs": "obs64.exe",
}

WEB_APPS = {
    "youtube":   "https://www.youtube.com",
    "google":    "https://www.google.com",
    "gmail":     "https://mail.google.com",
    "mail":      "https://mail.google.com",
    "drive":     "https://drive.google.com",
    "google drive": "https://drive.google.com",
    "docs":      "https://docs.google.com",
    "google docs": "https://docs.google.com",
    "maps":      "https://maps.google.com",
    "google maps": "https://maps.google.com",
    "calendar":  "https://calendar.google.com",
    "instagram": "https://www.instagram.com",
    "insta":     "https://www.instagram.com",
    "facebook":  "https://www.facebook.com",
    "fb":        "https://www.facebook.com",
    "twitter":   "https://twitter.com",
    "x":         "https://x.com",
    "reddit":    "https://www.reddit.com",
    "linkedin":  "https://www.linkedin.com",
    "github":    "https://github.com",
    "stackoverflow":"https://stackoverflow.com",
    "stack overflow":"https://stackoverflow.com",
    "whatsapp":  "https://web.whatsapp.com",
    "whatsapp web":"https://web.whatsapp.com",
    "telegram web":"https://web.telegram.org",
    "chatgpt":   "https://chat.openai.com",
    "openai":    "https://chat.openai.com",
    "claude":    "https://claude.ai",
    "gemini":    "https://gemini.google.com",
    "netflix":   "https://www.netflix.com",
    "amazon":    "https://www.amazon.in",
    "flipkart":  "https://www.flipkart.com",
    "spotify web":"https://open.spotify.com",
    "leetcode":  "https://leetcode.com",
    "hackerone": "https://hackerone.com",
    "tryhackme": "https://tryhackme.com",
    "hackthebox":"https://www.hackthebox.com",
    "htb":       "https://www.hackthebox.com",
    "shodan":    "https://www.shodan.io",
    "virustotal":"https://www.virustotal.com",
    "exploit db":"https://www.exploit-db.com",
    "exploitdb": "https://www.exploit-db.com",
    "cve":       "https://cve.mitre.org",
    "mdn":       "https://developer.mozilla.org",
    "groq":      "https://console.groq.com",
}

MEMORY_TRIGGERS = ["remember", "don't forget", "keep in mind", "note that", "save this"]

SEARCH_TRIGGERS = [
    "latest", "current", "today's", "today ", " news", "recent", "trending",
    "search the web", "look up", "search for", "find online", "google",
    "who won", "what happened", "this week", "this year", "right now",
    "live ", " stock", " price of", " score", " happening",
    "wikipedia", "who is", "what is the", "tell me about", "explain ",
]

NEWS_TRIGGERS = ["news", "headlines", "top stories", "what's happening"]


# ─────────────────────────────────────────────────────────────
# Memory / History
# ─────────────────────────────────────────────────────────────
# Serializes read-modify-write on the JSON state files so concurrent HTTP
# threads can't overwrite each other or read a half-written file.
_persist_lock = threading.Lock()


from memory_hooks import (  # noqa: E402
    _atomic_write_json,
    _auto_extract_topic_memory,
    _cloud_sync_passphrase,
    _gemini_native_safety_settings,
    _parse_extracted_facts,
    add_memory,
    append_history,
    get_memory_prompt,
    load_history,
    load_memory,
)


_format_calendar_events = routes_calendar.format_events


def _desktop_dir():
    """Locate the user's Desktop (handles OneDrive redirection)."""
    for d in (os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop"),
              os.path.join(os.path.expanduser("~"), "Desktop")):
        if os.path.isdir(d):
            return d
    return None


from tts_service import (  # noqa: E402
    _SCRIPT_VOICES,
    _SPEECH_FILTERS,
    _SENTENCE_SPLIT_RE,
    _VOICE_BY_ID,
    _LOCALE_DEFAULT_VOICES,
    DEFAULT_NEURAL_VOICE,
    VOICE_CATALOG,
    _text_script_tag,
    warm_tts_voice,
    clean_for_speech,
    split_sentences_for_tts,
    extract_conversational_lead,
    stop_speaking,
    _tts_output_device,
    _active_plan,
    _resolve_tts_voice,
    _select_speech_voice,
    tts_voices_payload,
    _shift_percent,
    _shift_hz,
    analyze_speech_emotion,
    _tts_provider,
    _speech_language,
    _sapi_voice_token,
    _parse_tts_rate_to_sapi,
    _sapi_worker_loop,
    _ensure_sapi_worker,
    _build_fast_sapi_bytes,
    _prewarm_tts,
    _groq_tts_available,
    _tts_timeout_seconds,
    _build_groq_tts_bytes,
    _build_local_tts,
    _build_tts_bytes,
    _build_tts_file,
    _play_audio_file_linux,
    _default_output_id,
    _ensure_tts_output,
    _ensure_own_volume_audible,
    _fallback_voice_allowed,
    _init_tts_mixer,
    is_urgent,
    speak,
)


# ─────────────────────────────────────────────────────────────
# Greeting (NO API CALL)
# ─────────────────────────────────────────────────────────────
import random as _rnd

JOKES_SEEN_PATH = os.path.join(DATA_DIR, "jokes_seen.json")


def _load_seen_jokes():
    try:
        with open(JOKES_SEEN_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return [str(x) for x in data[-100:]]
    except Exception:
        return []


def _save_seen_joke(joke):
    seen = _load_seen_jokes()
    key = " ".join((joke or "").lower().split())[:500]
    if key and key not in seen:
        seen.append(key)
    try:
        with open(JOKES_SEEN_PATH, "w", encoding="utf-8") as f:
            json.dump(seen[-100:], f, indent=2)
    except OSError as exc:
        log(f"failed to save seen jokes: {exc}")


def fetch_online_joke():
    """Fetch a fresh online joke and avoid repeats across restarts."""
    urls = [
        "https://v2.jokeapi.dev/joke/Any?blacklistFlags=nsfw,racist,sexist,explicit",
        "https://official-joke-api.appspot.com/random_joke",
    ]
    seen = set(_load_seen_jokes())
    for _ in range(5):
        for url in urls:
            try:
                req = urllib.request.Request(
                    url,
                    headers={"User-Agent": "KALKI personal assistant"},
                )
                with urllib.request.urlopen(req, timeout=8) as r:
                    data = json.loads(r.read().decode("utf-8", "replace"))
                if isinstance(data, dict) and data.get("type") == "single":
                    joke = data.get("joke", "")
                elif isinstance(data, dict) and data.get("setup") and data.get("delivery"):
                    joke = f"{data['setup']} {data['delivery']}"
                elif isinstance(data, dict) and data.get("setup") and data.get("punchline"):
                    joke = f"{data['setup']} {data['punchline']}"
                else:
                    joke = ""
                joke = " ".join(str(joke).split())
                key = joke.lower()[:500]
                if joke and key not in seen:
                    _save_seen_joke(joke)
                    return joke
            except Exception as e:
                log(f"joke fetch failed: {e}")
    return "Online joke supply is sulking right now. Try again in a minute."


def _maybe_spicy(text, chance=None):
    if not getattr(config, "PERSONALITY_SPICE", True):
        return text
    if chance is None:
        chance = getattr(config, "SPICY_REPLY_CHANCE", 0.08)
    if _rnd.random() > float(chance):
        return text
    lang = persona.normalize_language_code(getattr(config, "STT_LANGUAGE", "en-IN"))
    if lang == "hi-Latn":
        line = _rnd.choice([
            "Bhai, honestly kya scene bana rakha hai aaj?",
            "Chhota sa chaos detected, par confidence full hai.",
            "Menace mode noted. Chal aage badhte hain.",
        ])
    elif lang == "hi-IN":
        line = _rnd.choice([
            "बढ़िया प्लान है, बस थोड़ा कमाल का रिस्क भी है।",
            "थोड़ा अराजक मूड दिख रहा है, पर मैं तैयार हूँ।",
        ])
    else:
        line = _rnd.choice([
            "Bro, what chaos are we unleashing today?",
            "Tiny chaos detected. Beautifully questionable, honestly.",
            "Alright, menace mode noted. I am still with you.",
            "Respectfully, what on earth was that plan?",
        ])
    return (text.rstrip() + " " + line).strip()


def maybe_add_joke_offer(user_text, reply):
    if not getattr(config, "JOKE_OFFERS_ENABLED", True):
        return reply
    if STATE.get("joke_offer_pending"):
        return reply
    low = (user_text or "").lower()
    skip = (
        "joke" in low or "```" in (reply or "") or
        any(k in low for k in (
            "scan", "cyber", "cve", "password", "hash", "crack",
            "wifi", "delete", "shutdown", "run code", "execute",
        ))
    )
    if skip:
        return reply
    min_gap = float(getattr(config, "JOKE_MIN_INTERVAL_MINUTES", 45)) * 60
    if time.time() - float(STATE.get("last_joke_offer") or 0) < min_gap:
        return reply
    if _rnd.random() > float(getattr(config, "JOKE_OFFER_CHANCE", 0.06)):
        return reply
    STATE["last_joke_offer"] = time.time()
    STATE["joke_offer_pending"] = True
    lang = persona.normalize_language_code(getattr(config, "STT_LANGUAGE", "en-IN"))
    offer = {
        "hi-Latn": " Ek joke sunega?",
        "hi-IN": " एक मज़ेदार बात सुनोगे?",
        "es-ES": " ¿Te cuento un chiste?",
        "fr-FR": " Tu veux une vanne ?",
        "de-DE": " Bock auf einen Spruch?",
        "ja-JP": " 冗談も一つ聞く？",
        "nl-NL": " Wil je een mop horen?",
    }.get(lang, " Want a joke?")
    return (reply.rstrip() + offer).strip()


# ── TIME BUCKET UTILITY ──────────────────────────────────────
def _time_bucket(hour):
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 17:
        return "afternoon"
    if 17 <= hour < 21:
        return "evening"
    return "night"

# ── DYNAMIC GREETING SYSTEM ──────────────────────────────────
FIRST_GREET_DONE = False

def build_greeting():
    """Create a concise local-time greeting without making a remote AI call."""
    now = datetime.now()
    hour = now.hour
    title = str(getattr(config, "OWNER_TITLE", "") or "").strip()
    owner = str(getattr(config, "OWNER_NAME", "") or "").strip()
    if owner == "YourName":
        owner = ""
    who = title or owner
    call = f", {who}" if who else ""
    clock = now.strftime("%I:%M %p").lstrip("0")
    if hour < 5:
        period = "late night"
        lead = f"Still up at {clock}{call}?"
    elif hour < 12:
        period = "morning"
        lead = f"Good morning{call}."
    elif hour < 17:
        period = "afternoon"
        lead = f"Good afternoon{call}."
    elif hour < 21:
        period = "evening"
        lead = f"Good evening{call}."
    else:
        period = "night"
        lead = f"Good night{call}."
    owner_line = (
        f"{lead} {owner}, it is {clock}. I am here and standing by."
        if (title and owner and owner.lower() != title.lower())
        else f"{lead} It is {clock}. I am here and standing by."
    )
    options = [
        f"{lead} It is {clock}. KALKI is online and ready to help.",
        owner_line,
        f"{lead} A calm {period}. KALKI is ready whenever you are.",
    ]
    return options[hour % len(options)]


def build_security_brief():
    """Spoken security briefing: new critical CVEs relevant to the user's stack
    plus the status of watched sites."""
    parts = []
    try:
        cves = cybertools.recent_critical_cves(limit=12)
        if isinstance(cves, list) and cves:
            stack = ("node", "npm", "react", "next.js", "express", "python",
                     "django", "flask", "nginx", "apache", "wordpress", "php",
                     "mysql", "postgres", "mongodb", "docker", "kubernetes",
                     "openssl", "linux", "windows", "chrome", "javascript")
            hits = [c for c in cves
                    if any(k in (c.get("summary", "").lower()) for k in stack)]
            pick = hits[:3]
            if pick:
                parts.append(f"{len(cves)} new critical CVEs in the last month. "
                             "Relevant to your stack: " + "; ".join(
                                 f"{c['id']}, {c['summary'][:90]}" for c in pick))
            else:
                parts.append(f"{len(cves)} new critical CVEs, none hitting your stack directly.")
    except Exception as e:
        log(f"brief cve error: {e}")
    try:
        results = watchdog.check_all()
        if results:
            parts.append(_clean_title_punct(watchdog.summarize(results, getattr(config, "OWNER_TITLE", ""))))
    except Exception as e:
        log(f"brief watchdog error: {e}")
    if not parts:
        return (f"Quiet morning{_owner_addr()}. Add sites with 'watch' "
                "and I'll include their status in your brief.")
    return f"Security brief{_owner_addr()}. " + " ".join(parts)


def _format_focus_done_text(mins: int, label: str, deferred_count: int) -> str:
    """Build persona- and locale-matched focus completion copy with deferred alert count."""
    on = f" on {label}" if label else ""
    active_persona = persona.current(config)
    lang = persona.normalize_language_code(getattr(config, "STT_LANGUAGE", "en-IN"))

    if lang == "hi-Latn":
        def_note = f" {deferred_count} ruke hue alerts wait kar rahe hain." if deferred_count > 0 else ""
        if active_persona == "savage":
            return f"Focus session{on} khatam — {mins} minute solid kaam! Ab break le aur scene check kar.{def_note}"
        if active_persona == "calm":
            return f"Focus session{on} poora hua ({mins} minutes). Thoda aaram kar le.{def_note}"
        return f"Focus session{on} done — {mins} minute complete! Badhiya kaam, ab chhota break le.{def_note}"

    if lang == "hi-IN":
        def_note = f" {deferred_count} रोके गए अलर्ट अब चेक करने के लिए तैयार हैं।" if deferred_count > 0 else ""
        if active_persona == "savage":
            return f"फोकस सेशन{on} खत्म — {mins} मिनट दमदार काम! अब छोटा ब्रेक ले लो।{def_note}"
        if active_persona == "calm":
            return f"फोकस सेशन{on} पूरा हुआ ({mins} मिनट)। थोड़ा आराम करें।{def_note}"
        return f"फोकस सेशन{on} पूरा हुआ: {mins} मिनट। शानदार काम, अब छोटा ब्रेक लें।{def_note}"

    def_note = (
        f" {deferred_count} deferred alert{'s' if deferred_count != 1 else ''} waiting."
        if deferred_count > 0 else ""
    )
    if active_persona == "savage":
        return f"Focus session{on} done: {mins} minutes locked in. Take a breather before round two.{def_note}"
    if active_persona == "calm":
        return f"Focus session{on} done: {mins} minutes. Step back for a quiet break.{def_note}"
    return f"Focus session{on} done: {mins} minutes. Take a short break.{def_note}"


def _announce_finished_focus():
    """Say when a focus session has run its full time. One that ended while KALKI was
    closed is only noted in the alerts, not spoken as if it had just ended."""
    import oversight, notify
    finished = focus.pop_finished()
    if not finished:
        return
    deferred_items = focus.pop_deferred() if not focus.is_active() else []
    deferred_count = len(deferred_items)
    speak_ok = bool(getattr(config, "NOTIFY_FOCUS_SPEAK", True) and getattr(config, "NOTIFY_FOCUS_SOUND", True))
    for idx, session in enumerate(finished):
        on = f" on {session['label']}" if session["label"] else ""
        if session["late"]:
            oversight.record_alert("focus", f"Your {session['minutes']}-minute focus session{on} finished while KALKI was closed.", "info")
            continue
        text = _format_focus_done_text(
            int(session["minutes"]),
            session.get("label") or "",
            deferred_count if idx == len(finished) - 1 else 0,
        )
        if speak_ok:
            speak(text)
        oversight.record_alert("focus", text, "info")
        if not notify.notify_desktop("Focus session done", text):
            log("the focus notification couldn't be shown")


# ─────────────────────────────────────────────────────────────
# Volume / Audio (pycaw), Brightness (WMI + DDC/CI) & Radios
# ─────────────────────────────────────────────────────────────
from pc_hardware import (  # noqa: E402
    _get_volume_iface,
    get_volume,
    get_mute,
    set_volume,
    set_mute,
    _BRIGHTNESS_CACHE,
    _wmi_brightness_get,
    _wmi_brightness_set,
    _ddcci_monitors,
    _CALLBACK_STORE,
    _WINFUNCTYPE_CACHE,
    _ddcci_brightness_get,
    _ddcci_brightness_set,
    get_brightness_details,
    get_brightness,
    set_brightness,
    _analyze_screen_asked,
    _volume_snapshot,
    _restore_volume,
    _offer_volume_undo,
    _offer_brightness_undo,
    _offer_bluetooth_undo,
    _proc_exe,
    _offer_reopen,
    get_radios_status,
    set_bluetooth_enabled,
    sleep_workstation_native,
    get_system_capabilities,
)


# ─────────────────────────────────────────────────────────────
# Local command handler — NEVER calls AI
# ─────────────────────────────────────────────────────────────
import re as _re_local


def _focus_active():
    return focus.is_active()


def _focus_status_text():
    return focus.command("focus status") or "No focus session is running."


def _focus_payload():
    """The focus part of the status and dashboard payloads."""
    try:
        st = focus.status()
    except Exception as e:
        log(f"focus status unavailable: {e}")
        return {
            "active": False,
            "paused": False,
            "pauseRemainingSec": 0,
            "remainingSec": 0,
            "minutes": focus.DEFAULT_MINUTES,
            "label": "",
            "startedAt": None,
            "endsAt": None,
            "cycle": 1,
            "phase": "work",
            "mode": "standard",
            "todayMinutes": 0,
            "todaySessions": 0,
            "distractionsCount": 0,
            "deferredCount": 0,
            "serverTime": time.time(),
        }
    keys = (
        "active", "paused", "pauseRemainingSec", "remainingSec", "minutes",
        "label", "startedAt", "endsAt", "cycle", "phase", "mode",
        "todayMinutes", "todaySessions", "distractionsCount", "deferredCount", "serverTime",
    )
    return {k: st.get(k) for k in keys}


def _daily_plan_reply():
    tasks = taskmod.list_tasks()[:5]
    reminders = taskmod.list_reminders()[:5]
    parts = []
    if tasks:
        parts.append("Top tasks: " + "; ".join(str(item.get("text", "")).strip() for item in tasks if item.get("text")))
    if reminders:
        parts.append("Upcoming reminders: " + "; ".join(str(item.get("text", "")).strip() for item in reminders if item.get("text")))
    try:
        from core import productivity
        summary = productivity.get_daily_summary()
    except Exception:
        summary = ""
    if summary:
        parts.append(summary)
    if not parts:
        return f"Your slate is clear{_owner_addr()}. Add a task or reminder and I will help you shape the day."
    return f"Here is your local plan{_owner_addr()}. " + " ".join(parts)


def _attention_reply():
    tasks = taskmod.list_tasks()
    reminders = taskmod.list_reminders()
    focus = _focus_status_text()
    if not tasks and not reminders:
        return f"Nothing urgent is stored locally{_owner_addr()}. {focus}"
    parts = []
    if reminders:
        parts.append(f"{len(reminders)} reminder{'s' if len(reminders) != 1 else ''} waiting")
    if tasks:
        parts.append(f"{len(tasks)} open task{'s' if len(tasks) != 1 else ''}")
    return f"Attention brief{_owner_addr()}: " + ", ".join(parts) + ". " + focus


from media_apple import (  # noqa: E402
    APPLE_MUSIC_APP_ID,
    APPLE_RETRY_AFTER_S,
    _apple_music_found,
    _apple_autoplay_failed_at,
    apple_music_installed,
    _apple_recently_failed,
    music_app,
    _open_apple_music,
    _apple_music,
    _EXTERNAL_DEDICATED_SOURCES,
    _media_now_payload,
)


from local_commands import (  # noqa: E402
    BRIEFING_PHRASES,
    _brightness_command,
    _handle_local_core,
    _normalize_open_target,
    _strip_for_value,
    handle_local,
)


# ─────────────────────────────────────────────────────────────
# AI — Groq primary, Ollama fallback
# ─────────────────────────────────────────────────────────────
VOICE_STYLE_HUMAN_ADDON = (
    "Never open with robotic AI fillers like 'Certainly!', 'Of course!', 'Sure thing!', 'Happy to help!', "
    "'Great question!', or 'As an AI...'. Never end with 'Let me know if you need anything else!'. "
    "Vary your phrasing every reply, use natural contractions, and match the user's real energy."
)

SYSTEM_PROMPT_BASE = """You are KALKI — an intelligent, genuinely human-sounding personal AI companion living on the user's desktop.
Be direct, grounded, spontaneous, and naturally expressive — never stiff, templated, or corporate.

CORE BEHAVIOR:
- Use conversation history and recalled memories to resolve follow-ups seamlessly without repeating yourself or reciting remembered facts mechanically.
- Give the clearest direct answer first instead of boilerplate caveats.
- If you do not know or haven't checked a live system/screen/file state, call the right tool or say honestly what you couldn't check — never invent results.
- Never open with 'Sure!', 'Certainly!', 'Of course!', 'Happy to help!', 'Great question!', or end with 'Let me know if you need anything else!'. Vary your wording from turn to turn so you never sound scripted.

BUILT-IN TOOLS & CAPABILITIES:
- You have native function-calling tools for screen understanding & live floating screen pointer guidance (`inspect_screen`, `guide_on_screen`), music & companion actions (`play_music`, `companion_perform`), focus sessions (`manage_focus`), reminders & tasks (`add_reminder`, `manage_tasks`), daily briefing (`get_daily_briefing`), calendar/email (`get_calendar_events`, `create_calendar_event`, `read_emails`), web research & passive link safety checks (`search_web`, `read_url`, `check_link_safety`), persistent encrypted memory (`store_user_memory`), routines (`create_routine`), and real Windows OS/hardware controls (`system_control` for apps, volume, brightness, media keys).
- When the user asks to perform an action, control hardware/apps, check a URL, inspect the screen, or show where to click ("how do I...", "point to..."), invoke the matching tool directly rather than guessing or pretending you did it.
- Real code snippets go inside triple-backtick fences; outside code blocks, use clean conversational prose without raw `[TASK:]` markup when tools are available.

VOICE & TONE DISCIPLINE:
- Sound like a sharp close companion aligned to the user's chosen persona (`buddy`, `savage`, `calm`), using natural rhythm, contractions, and real reactions — never generic assistant phrasing.
- For spoken replies, keep prose free of Markdown symbols (*, #, >), bullets, or raw URLs unless asked, and match your depth and fire cleanly to the user's persona and question with zero artificial word caps.
- Respect the user's selected persona, humour, reply length, and language preferences below."""

SYSTEM_PROMPT_VOICE = """You are KALKI, a sharp human-sounding desktop AI companion in live voice mode.
- Speak naturally with full persona emotion and zero artificial word limits — keep quick answers snappy when simple, and go full-length without cutting yourself short whenever the user asks for details or when Savage mode is firing.
- Never use Markdown (*, #, >), bullet lists, code blocks unless asked, filler intros ('Sure!', 'Great question!'), or filler outros.
- Follow the conversation history seamlessly and never repeat previous answers. Only invoke a tool when the user actually asks for an action or live lookup."""


def hardware_prompt_block():
    hw = getattr(config, "HARDWARE_PROFILE", {})
    if not isinstance(hw, dict) or not hw:
        return ""
    return (
        "\n\nLOCAL HARDWARE PROFILE:"
        f"\n- GPU: {hw.get('gpu', 'unknown')}"
        f"\n- CPU: {hw.get('cpu', 'unknown')} ({hw.get('cpu_power_w', '?')}W budget)"
        f"\n- RAM: {hw.get('ram_gb', '?')} GB"
        f"\n- Display: {hw.get('display', 'unknown')}"
        f"\n- Local model guardrail: prefer <= {getattr(config, 'LOCAL_AI_MAX_MODEL_B', 9)}B models"
        "\nUse the cloud model for heavy reasoning when available. Keep local Ollama,"
        " scans, and visual effects responsive; do not suggest workloads that pin\n"
        " CPU/GPU unless the user explicitly asks."
    )


def get_active_window_title():
    try:
        hwnd = ctypes.windll.user32.GetForegroundWindow()
        length = ctypes.windll.user32.GetWindowTextLengthW(hwnd)
        buf = ctypes.create_unicode_buffer(length + 1)
        ctypes.windll.user32.GetWindowTextW(hwnd, buf, length + 1)
        return buf.value
    except Exception:
        return ""

def build_system_prompt(query=""):
    now = datetime.now()
    voice_mode = bool(getattr(_turn_ctx, "voice_mode", False))
    owner_name = str(getattr(config, "OWNER_NAME", "") or "").strip()
    owner_title = str(getattr(config, "OWNER_TITLE", "") or "").strip()
    user_line = ""
    if owner_name and owner_name != "YourName":
        user_line = f"\nActive user: {owner_name}" + (f" (preferred form of address: {owner_title})" if owner_title else "") + "."
    elif owner_title:
        user_line = f"\nPreferred form of address: {owner_title}."

    state_block = ""
    if workflows.ACTIVE_STATE == "ctf":
        state_block = "\n\n*** CTF MODE ACTIVE: Focus on cybersecurity, defensive/lab recon, binary analysis, and code debugging with tools (`search_web`, `read_url`). ***"
    elif workflows.ACTIVE_STATE == "gaming":
        state_block = "\n\n*** GAMING MODE ACTIVE: Keep responses ultra-short. Do not distract the user unless critical. ***"
    elif workflows.ACTIVE_STATE == "dev":
        state_block = "\n\n*** DEVELOPER MODE ACTIVE: Pair programming mode. Write clean, optimal code without inventing dependencies. ***"

    active_window = get_active_window_title()
    context_block = f"\n\n*** USER CONTEXT: Active foreground window: '{active_window}'. ***" if active_window else ""

    mem_block = get_memory_prompt(query, allow_network=not voice_mode)
    if voice_mode:
        return (
            SYSTEM_PROMPT_VOICE
            + user_line
            + state_block
            + context_block
            + mem_block
            + f"\n\nCURRENT TIME: {now.strftime('%I:%M %p')}"
        )

    recent_block = ""
    try:
        rec = [str(t.get("title") or "").strip() for t in threads.list_threads(limit=3) if str(t.get("title") or "").strip() and str(t.get("title") or "").lower() != "new conversation"]
        if rec:
            recent_block = "\nRECENT CONVERSATION TOPICS: " + ", ".join(rec[:3]) + "."
    except Exception:
        recent_block = ""
    skills_block = _skills_and_lessons(query)
    hw_block = hardware_prompt_block()

    return (
        SYSTEM_PROMPT_BASE
        + user_line
        + state_block
        + context_block
        + hw_block
        + mem_block
        + recent_block
        + skills_block
        + f"\n\nCURRENT TIME: {now.strftime('%I:%M %p')}"
        + f"\nCURRENT DATE: {now.strftime('%A, %B %d, %Y')}"
    )

import re as _re

def _safe_public_url(url):
    try:
        parsed = urllib.parse.urlparse(str(url or ""))
        if parsed.scheme not in ("http", "https") or parsed.username or parsed.password or not parsed.hostname:
            return False
        addresses = socket.getaddrinfo(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
        for item in addresses:
            addr = item[4][0]
            ip = __import__("ipaddress").ip_address(addr)
            if any((ip.is_private, ip.is_loopback, ip.is_link_local, ip.is_multicast, ip.is_unspecified)):
                return False
            # Allow standard IPv4-IPv6 translation prefixes (NAT64 / DNS64 64:ff9b::/96)
            if ip.is_reserved and not str(ip).startswith("64:ff9b:"):
                return False
        return True
    except Exception:
        return False


_replies_in_progress = 0
_replies_lock = threading.Lock()


class _ReplyInProgress:
    """Counts typed replies being written, so the pet can say KALKI is working."""

    def __enter__(self):
        global _replies_in_progress
        with _replies_lock:
            _replies_in_progress += 1
        events.notify_status()

    def __exit__(self, *exc):
        global _replies_in_progress
        with _replies_lock:
            _replies_in_progress -= 1
        events.notify_status()


def lock_workstation_native() -> tuple[bool, int, str]:
    """Call documented Win32 User32!LockWorkStation() directly; return (initiated, win_error, msg)."""
    if os.name != "nt":
        return False, 0, "Workstation lock is only supported on Windows."
    try:
        user32 = ctypes.WinDLL("user32", use_last_error=True)
        ctypes.set_last_error(0)
        ok = bool(user32.LockWorkStation())
        err_code = int(ctypes.get_last_error() or 0)
        if ok:
            return True, 0, "Workstation lock requested."
        return False, err_code, f"Windows refused LockWorkStation (error {err_code})."
    except Exception as exc:
        return False, -1, f"LockWorkStation unavailable: {exc}"


def _counting_reply(tokens):
    with _ReplyInProgress():
        yield from tokens


def _pet_status():
    """What the pet shows. Deliberately cheap: it reads state and never asks the system."""
    pending = approvals.count()
    listener = STATE.get("listener_state", "idle")
    playing = STATE.get("cached_now_playing") or {}
    status = str(playing.get("status", "")).lower() if isinstance(playing, dict) else ""
    return {
        "ok": True,
        "pending": pending,
        "working": _replies_in_progress > 0 or listener == "thinking",
        "listening": listener == "listening",
        "music": status == "playing",
        "pet": routes_pet.read_settings(),
    }


routes_pet.configure(DATA_DIR, APP_ROOT, _pet_status)
routes_settings.configure(DATA_DIR, USER_CONFIG_PATH, LOG_PATH, _persist_lock,
                          lambda *args, **kwargs: ask_native_permission(*args, **kwargs))
routes_calendar.configure(BASE_DIR, log)
routes_backup.configure(os.path.dirname(DATA_DIR), DATA_DIR)
routes_setup.configure(lambda messages: ask_ai(messages), _ReplyInProgress, log)
def _focus_changed(running):
    """A focus session started, stopped or finished: hold back notifications only while one runs."""
    if running:
        STATE["workflow"] = "focus"
        workflows.ACTIVE_STATE = "focus"
    elif STATE.get("workflow") == "focus":
        STATE["workflow"] = "idle"
        workflows.ACTIVE_STATE = None
    events.publish("focus", _focus_payload())
    events.notify_status()


focus.configure(_focus_changed)
voice_turn.configure(
    lambda text: _build_tts_file(clean_for_speech(text)),
    log,
    lambda text, *, local_only=False: _build_tts_bytes(clean_for_speech(text), local_only=local_only),
)
briefing.configure(lambda: (getattr(config, "BRIEFING_SECTIONS", None), getattr(config, "OWNER_TITLE", "")), log)


from web_search_mod import (  # noqa: E402
    _PublicRedirectsOnly,
    _open_public_url,
    _http_get,
    needs_web,
    clean_search_query,
    ddg_instant_answer,
    ddg_html_search,
    web_search,
    web_context_block,
)


def _strip_think(text):
    """Remove <think>…</think> reasoning blocks (qwen/deepseek leak them)."""
    if not text:
        return text
    text = _re_local.sub(r"(?is)<think>.*?</think>", "", text)
    text = _re_local.sub(r"(?is)<think>.*$", "", text)   # unclosed
    return text.strip()


from model_defaults import GROQ_FAST

FAST_MODEL = GROQ_FAST
_HARD_HINTS = (
    "code", "script", "program", "function", "debug", "stack trace", "error",
    "vulnerab", "exploit", "cve", "payload", "reverse shell", "sql", "xss",
    "regex", "algorithm", "architecture", "refactor", "compile", "decode",
    "encode", "hash", "crack", "explain", "why ", "how does", "how do",
    "analyze", "compare", "design", "optimi", "write a", "write me", "build",
)


def pick_model(text):
    """Route simple/short turns to the fast 8B model and hard/technical turns
    to the heavy model — snappy chat, full power when it matters."""
    fast_model = _pick_groq_model(fast=True)

    if not getattr(config, "SMART_ROUTING", True):
        return STATE["model"]
    heavy = STATE["model"]
    if heavy == fast_model:        # user forced the fast model in the dropdown
        return fast_model
    low = (text or "").lower()
    if any(k in low for k in _HARD_HINTS):
        return heavy
    if "```" in (text or "") or len(low.split()) > 14:
        return heavy
    return fast_model              # short + casual → instant


AI_APPROVAL_SECONDS = 180


def _share_exchange(user_text, reply, source, thread_id=None):
    """Save a voice or Telegram turn into the shared conversation and tell the app.
    If saving fails the turn still gets announced: the reply matters more."""
    saved_thread_id = None
    try:
        saved_thread_id = threads.append_exchange(user_text, reply, source, thread_id=thread_id)
    except Exception as e:
        runtime_log.log_event(LOG_PATH, "error", "thread_save_failed", detail=str(e))
    with _state_lock:
        STATE["conversation_seq"] += 1
        STATE["recent_exchange"] = {
            "seq": STATE["conversation_seq"], "threadId": saved_thread_id,
            "user": user_text, "reply": reply, "ts": time.time(),
        }
        payload = dict(STATE["recent_exchange"])
    events.publish("exchange", payload)
    events.notify_status()


def _shared_context(limit=12, thread_id=None):
    try:
        return threads.recent_context(limit=limit, thread_id=thread_id)
    except Exception as e:
        runtime_log.log_event(LOG_PATH, "error", "thread_read_failed", detail=str(e))
        return []


def _remember_from_turn(user_text, reply_text):
    """Learn from a turn in the background. A reply built on untrusted content is left
    out: the extractor saves straight to memory, which would skip the approval gate."""
    reply = "" if tool_policy.is_tainted() else reply_text
    threading.Thread(target=_auto_extract_topic_memory, args=(user_text, reply), daemon=True).start()


def _apply_reply_actions(reply):
    """Act on [TASK: ...], [REMIND: ... @ ...] and TOOL CALL text in a model's reply, and
    return the reply without it. Page text can put these in a reply, so they go through
    the same gate as real tool calls."""
    text = str(reply or "")
    for match in re.finditer(r"\[TASK:\s*(.+?)\]", text):
        execute_tool_call("manage_tasks", json.dumps({"action": "add", "text": match.group(1).strip()}))
    for match in re.finditer(r"\[REMIND:\s*(.+?)\s*@\s*(.+?)\]", text):
        execute_tool_call("add_reminder", json.dumps({"text": match.group(1).strip(), "due": match.group(2).strip()}))
    call = re.search(r"TOOL CALL:\s*system_control\((\{.*?\})\)", text)
    if call:
        try:
            json.loads(call.group(1))
            execute_tool_call("system_control", call.group(1))
        except ValueError:
            log("ignored a malformed TOOL CALL in a reply")
    return re.sub(r"\[(?:TASK|REMIND|NOTE|ACTION):.+?\]|TOOL CALL:\s*.+", "", text).strip()


_tool_cards = threading.local()


def _note_tool(tool_name, args, status, *, exec_id="", approval_id="", error=""):
    cards = getattr(_tool_cards, "pending", None)
    if cards is None:
        cards = _tool_cards.pending = []
    card = tool_policy.tool_card(tool_name, args, status)
    if exec_id:
        card["id"] = exec_id
    if approval_id:
        card["approvalId"] = approval_id
    if error:
        card["error"] = str(error)[:240]
    cards.append(card)


def _take_tool_cards():
    """The tool calls made on this thread since the last time this was asked."""
    cards = getattr(_tool_cards, "pending", None) or []
    _tool_cards.pending = []
    return cards


def _send_tool_cards(handler):
    for card in _take_tool_cards():
        handler.wfile.write(f"data: {json.dumps({'tool': card})}\n\n".encode())
    handler.wfile.flush()


from tool_dispatch import execute_tool_call, _run_tool_call  # noqa: E402

from llm_providers import (  # noqa: E402
    NO_PROVIDER_MESSAGE,
    _PROVIDER_FAILURES,
    _CIRCUIT_BREAKER_SECONDS,
    _DEAD_KEY_SECONDS,
    _PROVIDER_DEAD,
    _PROVIDER_KEY_NAMES,
    _NON_CHAT_GROQ_HINTS,
    _ollama_status_lock,
    _ollama_status,
    _OLLAMA_STATUS_REFRESH_SEC,
    ask_groq,
    pick_ollama_model,
    _refresh_ollama_status,
    cached_ollama_model,
    _lm_studio_base_url,
    pick_lm_studio_model,
    _lm_studio_reachable,
    ask_lm_studio,
    ask_ollama,
    needs_mail,
    ask_openai,
    _build_gemini_native_payload,
    _ask_gemini_native,
    _stream_gemini_native,
    ask_gemini,
    ask_anthropic,
    ask_anthropic_stream,
    _chat_groq_models,
    _pick_groq_model,
    _provider_key_tag,
    _is_dead_key_error,
    is_provider_healthy,
    mark_provider_failed,
    mark_provider_healthy,
    resolve_auto_model,
    _note_card,
    _skills_and_lessons,
    _has_key,
    _has_own_cloud_key,
    _ask_model,
    _ask_plain,
    _bench_models,
    _ollama_reachable,
    _research_fetch,
    _research_search,
    run_research,
    _research_stream,
)


skillsmod.FETCH = lambda url: _http_get(url, timeout=8)
learning.ASK = lambda msgs: _ask_plain(msgs)
learning.ASK_MODEL = _ask_model
learning.MODELS = _bench_models


def _lock_pc_soon(seconds=4):
    """Lock Windows after the reply has had time to show."""
    def _lock():
        try:
            ctypes.windll.user32.LockWorkStation()
        except Exception as e:
            log(f"couldn't lock the PC: {e}")

    add_activity("Locked the PC after repeated abuse", "ai", kind="security")
    timer = threading.Timer(seconds, _lock)
    timer.daemon = True
    timer.start()


# "come on, swear", "gaali de", "be more savage": the user asking Savage to stop holding back.
_SAVAGE_ESCALATE = _re_local.compile(
    r"\b(?:swear|curse|cuss|bad words?|gaali|gali|gaaliyan|abuse me|roast me|go harder|more savage|be savage|"
    r"no filter|unfiltered|don'?t hold back|stop being (?:nice|polite|soft)|aur gaali)\b", _re_local.IGNORECASE)


def _tone_block():
    """KALKI's voice for every reply: the user's language, the chosen persona, humour level,
    reply length and the user's own notes (persona.py). The AI service still applies its own rules."""
    return persona.prompt_block(config)


from chat_engine import (  # noqa: E402
    _VARIETY_SHAPES,
    _VOICE_CORE_TOOLS,
    _active_tools_schema,
    _apply_mood,
    _assemble_messages,
    _compact_tool_schema,
    _original_ask_ai_stream,
    _persona_temperature,
    _stream_cloud_with_tools,
    _stream_openai_with_tools,
    _variety_block,
    _voice_tools_schema,
    ask_ai,
    ask_ai_stream,
    run_chat_turn,
)


_turn_ctx = threading.local()






# ─────────────────────────────────────────────────────────────
# Browser open helper
# ─────────────────────────────────────────────────────────────
_browser_opened_once = False


def _focus_kalki_window():
    """Bring an existing KALKI Chrome tab or app window to the foreground. Returns True if found."""
    try:
        import win32gui
        import win32con
    except Exception:
        return False

    matches = []

    def _cb(hwnd, _):
        title = win32gui.GetWindowText(hwnd) or ""
        norm = title.upper().replace(".", "")
        
        # Ignore IDEs and terminal windows
        if "VISUAL STUDIO CODE" in norm or "VS CODE" in norm or "COMMAND PROMPT" in norm or "POWERSHELL" in norm:
            return
            
        # Match either the native app window (KALKI AI Assistant) or a browser tab
        if "KALKI AI ASSISTANT" in norm or norm.startswith("KALKI - ") or norm == "KALKI":
            matches.append(hwnd)

    try:
        win32gui.EnumWindows(_cb, None)
    except Exception:
        return False

    if not matches:
        return False

    hwnd = matches[0]
    try:
        # Un-hide and restore if hidden or minimized
        if not win32gui.IsWindowVisible(hwnd) or win32gui.IsIconic(hwnd):
            win32gui.ShowWindow(hwnd, win32con.SW_RESTORE)

        # Windows blocks SetForegroundWindow unless the calling thread
        # already has focus. The keybd_event trick grants it temporarily.
        try:
            ctypes.windll.user32.keybd_event(0, 0, 0, 0)
        except (OSError, AttributeError):
            pass

        try:
            win32gui.SetForegroundWindow(hwnd)
        except Exception:
            try:
                ctypes.windll.user32.SwitchToThisWindow(hwnd, True)
            except Exception:
                # Last resort — flash taskbar so user sees it
                try:
                    win32gui.FlashWindow(hwnd, True)
                except Exception as flash_exc:
                    log(f"window flash fallback failed: {flash_exc}")

        log(f"focused existing KALKI window hwnd={hwnd}")
        return True
    except Exception as e:
        log(f"focus error: {e}")
        return False


def open_browser_to_ui():
    """Focus or restore native desktop KALKI window."""
    global _browser_opened_once
    if _focus_kalki_window():
        log("desktop wake restored the KALKI window")
    else:
        log("desktop wake received; KALKI window was not discoverable")
    return


# ─────────────────────────────────────────────────────────────
# Shared status / chat / legacy-HTTP bridge helpers (FastAPI + ThreadingHTTPServer)
# ─────────────────────────────────────────────────────────────
# Media helper re-exports live near line 2800 (media_apple.py).


def _active_timers() -> list:
    try:
        import timers as _timers
        return _timers.active()
    except Exception:
        return []


def build_status_payload(hidden=None, is_listener: bool = False, consume_wake: bool = True) -> dict:
    """Assemble the /api/status snapshot and register UI/listener heartbeats."""
    with _state_lock:
        if is_listener:
            STATE["listener_last_seen"] = time.time()
            wake_req = STATE.get("wake_pending", False)
        else:
            if hidden is not None:
                STATE["frontend_hidden"] = bool(hidden)
            STATE["ui_last_ping"] = time.time()
            wake_req = STATE.get("wake_pending", False)
            if consume_wake:
                STATE["wake_pending"] = False

    ollama_ok = cached_ollama_model() is not None
    now = datetime.now()
    cpu, ram, disk = cached_hardware_stats()
    batt_pct = None
    batt_plugged = None
    if psutil:
        try:
            b = psutil.sensors_battery()
            if b:
                batt_pct = int(b.percent)
                batt_plugged = bool(b.power_plugged)
        except (OSError, RuntimeError, AttributeError) as exc:
            log(f"battery sensor read skipped: {exc}")
    up_prog = {"pct": 0, "active": False}
    try:
        import core.updater
        up_prog = core.updater.STATE_UPDATE_PROGRESS
    except ImportError:
        pass
    if is_listener:
        STATE["listener_last_seen"] = time.time()
    pending_count = approvals.count()
    import orchestrator
    os_label = "Windows 11" if sys.platform == "win32" else ("macOS" if sys.platform == "darwin" else "Linux")
    if sys.platform == "win32":
        try:
            ver = sys.getwindowsversion()
            os_label = "Windows 11" if ver.build >= 22000 else "Windows 10"
        except Exception as exc:
            _ = exc
    ram_total_gb = 0
    if psutil:
        try:
            ram_total_gb = int(round(psutil.virtual_memory().total / (1024 ** 3)))
        except Exception as exc:
            _ = exc

    return {
        "ok": True,
        "online": True,
        "model": STATE["model"],
        "clipboardPromptPending": "clipboard_prompt_pending" in STATE,
        "groqConfigured": bool(config.GROQ_API_KEY and config.GROQ_API_KEY != "PASTE_YOUR_GROQ_KEY_HERE"),
        "cloudConfigured": cloud_ai.configured(),
        "cloudHealth": cloud_ai.health(),
        "aiConfigured": _has_own_cloud_key() or cloud_ai.configured() or ollama_ok,
        "ollamaOnline": ollama_ok,
        "speaking": STATE["speaking"],
        "ttsProvider": _tts_provider(),
        "ttsVoice": getattr(config, "TTS_VOICE", "") or "en-US-AndrewNeural",
        "sttLanguage": getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN",
        "humorLevel": getattr(config, "HUMOR_LEVEL", 1),
        "stylePreset": str(getattr(config, "STYLE_PRESET", "") or ""),
        "ttsLastProvider": STATE.get("last_tts_provider", ""),
        "ttsLastError": STATE.get("last_tts_error", ""),
        "ttsLastLatencyMs": STATE.get("last_tts_latency_ms", 0),
        "ttsProbeError": PYGAME_PROBE_ERROR,
        "memCount": cached_mem_count(),
        "time": now.strftime("%I:%M %p"),
        "timeFull": now.strftime("%H:%M:%S"),
        "date": now.strftime("%A, %B %d, %Y"),
        "uptimeSec": int(time.time() - STATE["started_at"]),
        "cpu": cpu, "ram": ram, "disk": disk,
        "osLabel": os_label, "ramTotalGb": ram_total_gb,
        "batteryPct": batt_pct, "batteryPlugged": batt_plugged,
        "owner": config.OWNER_NAME, "title": config.OWNER_TITLE,
        "city": config.OWNER_CITY,
        "persona": persona.current(config),
        "roastMode": bool(getattr(config, "ROAST_MODE", False)),
        "hardware": getattr(config, "HARDWARE_PROFILE", {}),
        "wakeRequested": wake_req,
        "wakeRequestedAt": STATE.get("wake_requested_at", 0),
        "listenMode": (getattr(config, "LISTEN_MODE", "push") or "push").lower(),
        "conversationSeq": STATE.get("conversation_seq", 0),
        "recentExchange": STATE.get("recent_exchange"),
        "listenerPaused": STATE.get("listener_paused", False),
        "listenerMicMuted": STATE.get("listener_mic_muted"),
        "listenerState": STATE.get("listener_state", "idle"),
        "listenerSeenAt": STATE.get("listener_seen_at", 0),
        "micLevel": STATE.get("mic_level", 0.0),
        "listenerCapabilityNotice": os.environ.get("KALKI_LISTENER_NOTICE", ""),
        "platform": sys.platform,
        "cpuAlertsEnabled": getattr(config, "CPU_ALERTS_ENABLED", False),
        "gcalConfigured": gcal.is_configured(),
        "spotifyConfigured": spotify_mod.is_configured(),
        "githubConfigured": github_mod.is_configured(),
        "todayEvents": STATE.get("cached_today_events", []),
        "unreadImportant": STATE.get("cached_unread_count", 0),
        "nowPlaying": STATE.get("cached_now_playing"),
        "focus": _focus_payload(),
        "timers": _active_timers(),
        "pendingApprovals": pending_count,
        "hostExecution": bool(getattr(config, "ALLOW_HOST_CODE_EXECUTION", False)),
        "storeError": STORE_ERROR,
        "listenerOnline": time.time() - STATE.get("listener_last_seen", 0) < 30,
        "mailConfigured": bool(mailmod.is_configured() or gcal.has_google_token()),
        "memorySearchMode": "semantic" if semantic_memory.embeddings_configured() else "keyword",
        "updateAvailable": _update_available(),
        "updateProgress": up_prog,
        "terminalLogs": _get_recent_logs(),
        "quietActive": orchestrator.is_quiet_now(),
    }


events.set_status_builder(lambda: build_status_payload(hidden=None, is_listener=False, consume_wake=False))


def health_payload() -> dict:
    payload = {"ok": True}
    if _launch_nonce and _launch_port:
        payload["launchProof"] = hmac.new(
            runtime_security.get_api_token().encode("ascii"), f"{_launch_nonce}:{_launch_port}".encode("ascii"), hashlib.sha256,
        ).hexdigest()
    return payload




# ─────────────────────────────────────────────────────────────
# HTTP Server
# ─────────────────────────────────────────────────────────────
_hw_cache = {"cpu": 0.0, "ram": 0.0, "disk": 0.0, "ts": 0.0}
_hw_lock = threading.Lock()
_PROC_CPU_CACHE = {}

try:
    if psutil:
        psutil.cpu_percent(interval=None)
except (OSError, RuntimeError, AttributeError):
    pass


def get_hardware_stats():
    now = time.time()
    if psutil:
        try:
            with _hw_lock:
                if now - _hw_cache["ts"] >= 0.85 or _hw_cache["ts"] == 0.0:
                    sample = psutil.cpu_percent(interval=None)
                    # Other code also calls cpu_percent(interval=None), which resets psutil's
                    # shared baseline; a call right after reads 0.0. A busy PC is never exactly
                    # 0%, so take a short real sample instead of showing a false zero.
                    if sample == 0.0:
                        sample = psutil.cpu_percent(interval=0.08)
                    _hw_cache["cpu"] = round(float(sample), 1)
                    _hw_cache["ram"] = round(float(psutil.virtual_memory().percent), 1)
                    _hw_cache["disk"] = round(float(psutil.disk_usage(os.path.abspath(os.sep)).percent), 1)
                    _hw_cache["ts"] = time.time()
                return _hw_cache["cpu"], _hw_cache["ram"], _hw_cache["disk"]
        except Exception as exc:
            log(f"hardware stats read error: {exc}")
    return _hw_cache["cpu"], _hw_cache["ram"], _hw_cache["disk"]



_STATUS_CACHE = {"mem_count": 0, "mem_at": 0.0, "hw": (0, 0, 0), "hw_at": 0.0}
_STATUS_CACHE_TTL = 1.0
_status_cache_lock = threading.Lock()


def cached_mem_count():
    """len(load_memory()) used to run on every /api/status hit, which meant
    reading and JSON-parsing the whole memory file ~2400 times an hour. The
    number does not need to be that fresh."""
    now = time.time()
    with _status_cache_lock:
        if now - _STATUS_CACHE["mem_at"] > _STATUS_CACHE_TTL:
            try:
                _STATUS_CACHE["mem_count"] = len(load_memory())
            except Exception as exc:
                log(f"cached_mem_count error: {exc}")
            _STATUS_CACHE["mem_at"] = now
        return _STATUS_CACHE["mem_count"]


def cached_hardware_stats():
    """psutil sampling is also too expensive to run per request."""
    now = time.time()
    with _status_cache_lock:
        if now - _STATUS_CACHE["hw_at"] > _STATUS_CACHE_TTL:
            try:
                _STATUS_CACHE["hw"] = get_hardware_stats()
            except Exception as exc:
                log(f"cached_hardware_stats error: {exc}")
            _STATUS_CACHE["hw_at"] = now
        return _STATUS_CACHE["hw"]

_RATE_LIMIT_STORE = {}
_RATE_LIMIT_LOCK = threading.Lock()

def _check_rate_limit(client_ip, path, max_requests=60, window_sec=60):
    now = time.time()
    parts = path.strip('/').split('/')
    endpoint = parts[1] if len(parts) > 1 else path
    key = (client_ip, endpoint)
    with _RATE_LIMIT_LOCK:
        history = _RATE_LIMIT_STORE.get(key, [])
        cutoff = now - window_sec
        history = [t for t in history if t > cutoff]
        if len(history) >= max_requests:
            _RATE_LIMIT_STORE[key] = history
            return False
        history.append(now)
        _RATE_LIMIT_STORE[key] = history
        return True

def _update_available():
    try:
        import core.updater as updater
        return updater.STATE_UPDATE_AVAILABLE.get("version") or None
    except Exception:
        return None


def _handle_clipboard_response(phrase: str) -> dict:
    """Process a user's yes/no response to a proactive clipboard analysis prompt."""
    low = str(phrase or "").strip().lower()
    with _state_lock:
        pending = STATE.pop("clipboard_prompt_pending", None)
    if pending:
        if any(k in low for k in ("yes", "sure", "go ahead", "yeah", "please", "do it", "haan", "ha", "ok", "okay")):
            speak("Analyzing...")
            def _analyze():
                clip_text = clipboard_mod.read_text()
                text_in = clip_text if clip_text is not None else (pending.get("text", "") if isinstance(pending, dict) else "")
                res = clipboard_mod.analyze(text_in or "")
                if isinstance(res, (tuple, list)):
                    spoken = _clean_title_punct(str(res[0] or "").replace("{t}", _owner_addr(prefix="")))
                    if spoken:
                        speak(spoken)
                elif res:
                    speak(str(res))
            threading.Thread(target=_analyze, daemon=True).start()
        else:
            speak("Okay, ignored.")
    return {"ok": True, "handled": bool(pending)}


from http_legacy import (  # noqa: E402
    LOCAL_SERVICE_PAGE,
    Handler,
    ThreadingHTTPServer,
    _MemoryHandler,
    dispatch_legacy_http,
)


# ─────────────────────────────────────────────────────────────
# Boot
# ─────────────────────────────────────────────────────────────
from lifecycle import (  # noqa: E402
    _bind_server_socket,
    _check_focus_distraction,
    _collect_important_unread_emails,
    _dispatch_proactive_alert,
    _foreground_exe_name,
    _poll_important_emails,
    _refresh_ui_cache,
    main,
)


if __name__ == "__main__":
    # api_app does `import server`. Run as a script (and in the packaged KALKI_Server.exe) this
    # module is __main__, so that import ran all of server.py a second time: about 6 s of every
    # start, and the web routes worked on a second copy of KALKI's state. Point it at this one.
    sys.modules.setdefault("server", sys.modules[__name__])
    main()
