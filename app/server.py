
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
from collections import OrderedDict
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
except Exception:
    pass

import config
if os.environ.get("KALKI_PORT", "").strip().isdigit():
    config.PORT = int(os.environ["KALKI_PORT"].strip())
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
import shodan_mod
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
import deepscan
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
except Exception:
    pass

SETTINGS_PROBLEMS = settings_schema.apply_user_config(config, getattr(config, "_USER_CONFIG_PATH", ""))


def _migrate_legacy_tts_defaults() -> None:
    """Promote older beta.3-5 hardcoded 'sapi'/'AndrewMultilingual' template defaults to live Neural."""
    saved_cfg, _ = settings_schema.read_raw_user_config(getattr(config, "_USER_CONFIG_PATH", ""))
    if "TTS_PROVIDER" not in saved_cfg and str(getattr(config, "TTS_PROVIDER", "") or "").lower() == "sapi":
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
    import edge_tts
except Exception:
    edge_tts = None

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
deepscan.SCANS_DIR = os.path.join(DATA_DIR, "scans")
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
    return True, f"{description}? Say yes to go ahead or no to cancel (within {ttl} seconds), or approve it in Activity."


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


def _atomic_write_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    for attempt in range(5):
        try:
            os.replace(tmp, path)
            break
        except (PermissionError, OSError):
            if attempt == 4:
                raise
            time.sleep(0.05)


def load_memory():
    semantic_memory.memory.migrate_simple_memories()
    return [
        {"fact": d["text"], "date": (d.get("created_at") or "")[:10]}
        for d in semantic_memory.memory.list_all()
        if d.get("text")
    ]


def _cloud_sync_passphrase():
    return getattr(config, "CLOUD_SYNC_PASSPHRASE", "")


def add_memory(fact):
    clean = str(fact or "").strip()
    if clean:
        semantic_memory.memory.migrate_simple_memories()
        existing = {str(d.get("text") or "").strip().lower() for d in semantic_memory.memory.list_all()}
        if clean.lower() not in existing:
            semantic_memory.memory.add_memory(clean, tags=["Personal"], importance=5, memory_type="fact", metadata={"source": "asked"})
    memories = load_memory()
    try:
        from core import cloud_sync
        cloud_sync.sync_memory_to_cloud(getattr(config, "OWNER_NAME", "default_user"), memories, _cloud_sync_passphrase())
    except Exception as e:
        log(f"cloud memory sync failed: {e}")
    return len(memories)


def get_memory_prompt(query="", allow_network: bool = True):
    try:
        mems = semantic_memory.memory.search(query, top_k=10, allow_network=allow_network) if query else []
        if not mems:
            all_docs = [d for d in semantic_memory.memory.list_all() if d.get("type", "fact") != "project"]
            all_docs.sort(
                key=lambda d: (
                    1 if d.get("type") == "pinned" else 0,
                    int(d.get("importance", 5) or 5),
                    str(d.get("last_accessed") or d.get("created_at") or ""),
                    int(d.get("id") or 0) if str(d.get("id") or "").isdigit() else 0,
                ),
                reverse=True,
            )
            mems = all_docs[:10]
        if not mems:
            return ""
        lines = "\n".join(f"- {m['text']}" for m in mems)
        return f"\n\nMEMORY BANK - known user context:\n{lines}"
    except Exception as e:
        log(f"get_memory_prompt error: {e}")
        return ""

def load_history():
    """The recent exchanges the model sees, oldest first."""
    with db.connect() as conn:
        rows = conn.execute("SELECT role, content FROM history ORDER BY id DESC LIMIT ?", (int(config.MAX_HISTORY),)).fetchall()
    return [{"role": row["role"], "content": row["content"]} for row in reversed(rows)]


def append_history(user_text, assistant_text):
    """Save one exchange and trim to MAX_HISTORY, the same limit as before."""
    stamp = datetime.now().isoformat(timespec="seconds")
    with db.connect() as conn:
        conn.executemany("INSERT INTO history (role, content, ts) VALUES (?, ?, ?)",
                         [("user", user_text, stamp), ("assistant", assistant_text, stamp)])
        conn.execute("DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT ?)",
                     (int(config.MAX_HISTORY),))
    try:
        from core import cloud_sync
        cloud_sync.sync_history_to_cloud(getattr(config, "OWNER_NAME", "default_user"), load_history(), _cloud_sync_passphrase())
    except Exception as e:
        log(f"cloud history sync failed: {e}")


def _gemini_native_safety_settings():
    """Permissive non-hate/non-harm safety thresholds for native Gemini calls."""
    return [
        {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_NONE"},
        {"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_LOW_AND_ABOVE"},
        {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_ONLY_HIGH"},
        {"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
    ]


def _parse_extracted_facts(raw_content: str) -> list[tuple[str, str]]:
    """Parse JSON list of {'topic', 'fact'} pairs from an LLM extractor response."""
    txt = str(raw_content or "").strip()
    if not txt:
        return []
    if "```" in txt:
        txt = txt.split("```")[1]
        if txt.startswith("json"):
            txt = txt[4:]
    s_idx, e_idx = txt.find("["), txt.rfind("]")
    if s_idx == -1 or e_idx == -1:
        return []
    parsed = json.loads(txt[s_idx:e_idx + 1])
    if not isinstance(parsed, list):
        return []
    out: list[tuple[str, str]] = []
    for item in parsed:
        if isinstance(item, dict) and item.get("topic") and item.get("fact"):
            out.append((str(item["topic"]).strip(), str(item["fact"]).strip()))
    return out


def _auto_extract_topic_memory(user_text, reply_text=""):
    """
    Asynchronously extract topics ('Preferences', 'Projects', 'Personal', 'Work', 'Music', 'Tech')
    and key facts from conversation turns and store them into semantic_memory with tags=[topic] and metadata.
    """
    try:
        if not user_text or not isinstance(user_text, str):
            return
        user_text = user_text.strip()
        if len(user_text) < 4:
            return

        low_user = user_text.lower()
        ephemeral = {
            "hello", "hi", "hey", "hey kalki", "kalki", "ok", "okay", "thanks", "thank you",
            "yes", "no", "stop", "pause", "resume", "next", "prev", "previous", "mute", "unmute",
            "what time is it", "what's the time", "current time", "what day is it",
            "tell me a joke", "joke", "status", "who are you", "what can you do", "help",
            "clear", "exit", "quit", "reload"
        }
        if low_user in ephemeral or low_user.startswith(("volume ", "set volume ", "brightness ")):
            return

        extracted = []

        # 1. Fast LLM extraction using first available API key (Groq, OpenAI, Gemini, KALKI Cloud)
        groq_key = getattr(config, "GROQ_API_KEY", "") or api_vault.get_secret("GROQ_API_KEY")
        openai_key = getattr(config, "OPENAI_API_KEY", "") or api_vault.get_secret("OPENAI_API_KEY")
        gemini_key = getattr(config, "GEMINI_API_KEY", "") or api_vault.get_secret("GEMINI_API_KEY")
        extract_prompt = (
            "Extract lasting personal facts, user preferences, project details, work info, "
            "music tastes, or tech stack mentions from this conversation turn as concise facts with their topic category.\n"
            "Allowed topics strictly: 'Preferences', 'Projects', 'Personal', 'Work', 'Music', 'Tech'.\n"
            "If there are no lasting facts or preferences to remember (e.g. casual chit-chat, simple command), "
            "return strictly an empty JSON list: []\n"
            "Otherwise return ONLY valid JSON array: [{\"topic\": \"...\", \"fact\": \"...\"}]\n\n"
            f"User: {user_text}\n"
            f"Assistant: {reply_text[:400] if reply_text else ''}\n"
            "JSON:"
        )

        if groq_key and not groq_key.startswith("PASTE_") and not groq_key.startswith("your_") and is_provider_healthy("groq"):
            try:
                payload = json.dumps({
                    "model": _pick_groq_model(fast=True),
                    "messages": [
                        {"role": "system", "content": "You are a concise fact extractor that outputs raw JSON only."},
                        {"role": "user", "content": extract_prompt}
                    ],
                    "temperature": 0.1,
                    "max_tokens": 200
                }).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.groq.com/openai/v1/chat/completions",
                    data=payload,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {groq_key}",
                        "User-Agent": "KALKI/2.0"
                    },
                    method="POST"
                )
                with urllib.request.urlopen(req, timeout=3.5) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        extracted.extend(_parse_extracted_facts(data["choices"][0]["message"]["content"]))
            except Exception as e:
                log(f"memory extraction returned unreadable data: {e}")
                if _is_dead_key_error(e):
                    mark_provider_failed("groq", e)

        if not extracted and openai_key and not openai_key.startswith("PASTE_") and not openai_key.startswith("your_") and is_provider_healthy("openai"):
            try:
                payload = json.dumps({
                    "model": "gpt-4o-mini",
                    "messages": [
                        {"role": "system", "content": "You are a concise fact extractor that outputs raw JSON only."},
                        {"role": "user", "content": extract_prompt}
                    ],
                    "temperature": 0.1,
                    "max_tokens": 200
                }).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.openai.com/v1/chat/completions",
                    data=payload,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {openai_key}",
                        "User-Agent": "KALKI/2.0"
                    },
                    method="POST"
                )
                with urllib.request.urlopen(req, timeout=4.0) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        extracted.extend(_parse_extracted_facts(data["choices"][0]["message"]["content"]))
            except Exception as e:
                log(f"memory extraction returned unreadable data: {e}")

        # 1b. Gemini extraction fallback if only Gemini key is available
        if not extracted and gemini_key and not gemini_key.startswith("PASTE_") and not gemini_key.startswith("your_"):
            try:
                g_prompt = (
                    "Extract lasting facts, preferences, projects, work, music tastes, or tech stack from this turn. "
                    "Allowed topics strictly: Preferences, Projects, Personal, Work, Music, Tech. "
                    "Return ONLY a JSON array [{\"topic\": \"...\", \"fact\": \"...\"}] or [].\n"
                    f"User: {user_text}\nAssistant: {reply_text[:300] if reply_text else ''}"
                )
                g_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={urllib.parse.quote(gemini_key)}"
                g_payload = json.dumps({
                    "contents": [{"parts": [{"text": g_prompt}]}],
                    "generationConfig": {"temperature": 0.1, "maxOutputTokens": 200},
                    "safetySettings": _gemini_native_safety_settings(),
                }).encode("utf-8")
                g_req = urllib.request.Request(g_url, data=g_payload, headers={"Content-Type": "application/json"}, method="POST")
                with urllib.request.urlopen(g_req, timeout=4.0) as g_resp:
                    if g_resp.status == 200:
                        g_data = json.loads(g_resp.read().decode("utf-8", errors="ignore"))
                        cands = g_data.get("candidates") or []
                        txt = "".join(p.get("text", "") for p in ((cands[0].get("content") or {}).get("parts") or [])) if cands else ""
                        extracted.extend(_parse_extracted_facts(txt))
            except Exception as exc:
                _ = exc

        # 1c. KALKI Cloud extraction fallback when no own API key succeeded
        if not extracted and cloud_ai.configured():
            try:
                cloud_raw = cloud_ai.ask_chat(
                    [
                        {"role": "system", "content": "You are a concise fact extractor that outputs raw JSON only."},
                        {"role": "user", "content": extract_prompt},
                    ],
                    fast=True,
                    max_tokens=200,
                )
                extracted.extend(_parse_extracted_facts(cloud_raw))
            except Exception as exc:
                log(f"cloud memory extraction skipped: {exc}")

        # 2. Heuristic extraction fallback / enhancement (English + Hinglish)
        if not extracted:
            # Identity / name / study / goals
            m = re.search(r"(?:my name is|call me|i am called|you can call me)\s+([a-zA-Z][a-zA-Z0-9 .'-]{1,40})", user_text, re.I)
            if m:
                extracted.append(("Personal", f"User prefers to be called: {m.group(1).strip()}"))
            m = re.search(
                r"(?:mera\s+naam|mera\s+name)\s+([a-zA-Z\u0900-\u097F][a-zA-Z0-9\u0900-\u097F .'-]{1,35}?)(?:\s+(?:hai|h)\b|[.,;?!]|$)"
                r"|(?:mujhe|mere\s+ko)\s+([a-zA-Z\u0900-\u097F][a-zA-Z0-9\u0900-\u097F .'-]{1,35}?)\s+(?:bulao|bol|kaho|kehna)\b",
                user_text, re.I,
            )
            if m:
                nm = (m.group(1) or m.group(2) or "").strip()
                if nm:
                    extracted.append(("Personal", f"User prefers to be called: {nm}"))

            m = re.search(r"(?:i(?:'m| am)\s+(?:studying|learning|preparing for)|my goal is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Projects", f"Goal/Study focus: {m.group(1).strip()}"))

            # Music (English + Hinglish)
            m = re.search(r"(?:my favorite (?:song|music|band|artist|singer|track) is|i (?:love|like|enjoy) listening to|my jam is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Music", f"Favorite music/artist: {m.group(1).strip()}"))
            m = re.search(
                r"(?:mera\s+fav(?:ourite|orite)?\s+(?:song|gaana|singer|artist|music|band)\s+(?:is\s+)?([^.,;?!]+?)(?:\s+hai\b|[.,;?!]|$)"
                r"|mujhe\s+([^.,;?!]+?)\s+(?:ke\s+gaane|gaana|gaane|songs?|music)\s+(?:bahut\s+)?(?:pasand|achh?a)\b"
                r"|main\s+(?:mostly\s+|roz\s+)?([^.,;?!]+?)\s+(?:sunta|sunti)\s+(?:hoon|hu|hun)\b)",
                user_text, re.I,
            )
            if m:
                fav_m = (m.group(1) or m.group(2) or m.group(3) or "").strip()
                if fav_m:
                    extracted.append(("Music", f"Favorite music/artist: {fav_m}"))

            # General likes / hobbies
            m = re.search(r"(?:my favorite (?:food|game|movie|anime|color|language|editor|ide|hobby) is|i really love|my hobby is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Preferences", f"Preference: {m.group(0).strip()}"))

            # Preferences (English + Hinglish)
            m = re.search(r"(?:i prefer|my preference is|i (?:always|really) prefer|i hate|i dislike|don't use|never use)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                matched = m.group(0).strip()
                extracted.append(("Preferences", f"Preference: {matched}"))
            m = re.search(
                r"(?:mujhe|mere\s+ko)\s+([^.,;?!]+?)\s+(?:bahut\s+)?(?:pasand\s+nahi|nahi\s+pasand|pasand\s+hai|achh?a\s+lagta\s+hai)\b",
                user_text, re.I,
            )
            if m and not any(t == "Music" for t, _ in extracted):
                extracted.append(("Preferences", f"Preference: {m.group(0).strip()}"))

            # Tech
            m = re.search(r"(?:i use|my tech stack is|i code in|i program in|my stack is|i develop with)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Tech", f"Tech stack: {m.group(1).strip()}"))
            m = re.search(r"main\s+([^.,;?!]+?)\s+(?:pe|par|mein)\s+(?:code|coding|develop|kaam)\s+(?:karta|karti)\s+(?:hoon|hu|hun)\b", user_text, re.I)
            if m:
                extracted.append(("Tech", f"Tech stack: {m.group(1).strip()}"))

            # Work (English + Hinglish)
            m = re.search(r"(?:i work (?:at|for|as)|my job is|my company is|i am an? [a-z0-9_\- ]+ at)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Work", f"Work context: {m.group(0).strip()}"))
            m = re.search(
                r"(?:main\s+([^.,;?!]+?)\s+(?:mein|me|ke\s+saath)\s+(?:job|kaam)\s+(?:karta|karti)\s+(?:hoon|hu|hun)"
                r"|meri\s+company\s+(?:ka\s+naam\s+)?([^.,;?!]+?)(?:\s+hai\b|[.,;?!]|$)"
                r"|main\s+(?:ek\s+)?([a-zA-Z][a-zA-Z0-9_\- ]{1,35}?)\s+(?:engineer|developer|designer|manager|freelancer|student)\s+(?:hoon|hu|hun)\b)",
                user_text, re.I,
            )
            if m:
                wk = (m.group(1) or m.group(2) or m.group(3) or "").strip()
                if wk:
                    extracted.append(("Work", f"Work context: {m.group(0).strip()}"))

            # Personal
            m = re.search(r"(?:my birthday is|my wife|my husband|my dog|my cat|i live in|my hometown is)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Personal", f"Personal info: {m.group(0).strip()}"))
            m = re.search(r"main\s+([^.,;?!]+?)\s+(?:mein|me)\s+(?:rehta|rehti)\s+(?:hoon|hu|hun)\b", user_text, re.I)
            if m:
                extracted.append(("Personal", f"Personal info: {m.group(0).strip()}"))

            # Projects
            m = re.search(r"(?:i'm building|i am building|i'm working on|i am working on|my project is|the repo for)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Projects", f"Project: {m.group(0).strip()}"))
            m = re.search(r"(?:mera\s+project|main\s+(?:ek\s+)?project\s+bana\s+raha)\s+([^.,;?!]+)", user_text, re.I)
            if m:
                extracted.append(("Projects", f"Project: {m.group(0).strip()}"))

            # Explicit remember triggers
            for trig in ("remember that", "remember", "don't forget that", "note that", "keep in mind that", "yaad rakhna"):
                if low_user.startswith(trig):
                    fact_body = user_text[len(trig):].strip(" :,-")
                    if fact_body:
                        cat = "Preferences" if any(w in fact_body.lower() for w in ["like", "prefer", "want", "hate", "pasand"]) else \
                              "Music" if any(w in fact_body.lower() for w in ["music", "song", "band", "album", "artist", "gaana"]) else \
                              "Tech" if any(w in fact_body.lower() for w in ["code", "python", "javascript", "react", "docker", "fastapi", "linux"]) else \
                              "Projects" if any(w in fact_body.lower() for w in ["build", "project", "repo", "git", "kalki"]) else \
                              "Work" if any(w in fact_body.lower() for w in ["work", "office", "job", "client", "boss", "kaam"]) else \
                              "Personal"
                        extracted.append((cat, fact_body))
                    break

        if not extracted:
            return

        valid_topics = {"Preferences", "Projects", "Personal", "Work", "Music", "Tech"}

        existing = set()
        for d in getattr(semantic_memory.memory, "documents", []):
            if isinstance(d, dict) and "text" in d:
                existing.add(d["text"].strip().lower())

        for topic, fact in extracted:
            clean_fact = fact.strip()
            if not clean_fact or len(clean_fact) < 3 or clean_fact.lower() in existing:
                continue

            clean_topic = topic.strip().capitalize()
            if clean_topic not in valid_topics:
                low_t = topic.lower()
                if "pref" in low_t or "like" in low_t: clean_topic = "Preferences"
                elif "proj" in low_t or "build" in low_t: clean_topic = "Projects"
                elif "work" in low_t or "job" in low_t: clean_topic = "Work"
                elif "music" in low_t or "song" in low_t: clean_topic = "Music"
                elif "tech" in low_t or "code" in low_t: clean_topic = "Tech"
                else: clean_topic = "Personal"

            meta = {
                "topic": clean_topic,
                "auto_extracted": True,
                "source": "conversation",
                "extracted_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "context_user": user_text[:200]
            }
            semantic_memory.memory.add_memory(
                text=clean_fact,
                tags=[clean_topic],
                importance=6,
                memory_type="fact",
                topic=clean_topic,
                metadata=meta
            )
            existing.add(clean_fact.lower())
            log(f"[TopicMemory] Auto-extracted [{clean_topic}]: {clean_fact}")
    except Exception as ex:
        log(f"[TopicMemory] Extraction error: {ex}")


_format_calendar_events = routes_calendar.format_events


def _desktop_dir():
    """Locate the user's Desktop (handles OneDrive redirection)."""
    for d in (os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop"),
              os.path.join(os.path.expanduser("~"), "Desktop")):
        if os.path.isdir(d):
            return d
    return None


def copy_scan_to_desktop(result):
    """Copy a scan's report (and the captured source/inspect, if any) to
    Desktop\\Kalki data\\. Returns the report copy path or None."""
    import shutil
    desk = _desktop_dir()
    if not desk:
        return None
    out = os.path.join(desk, "Kalki data")
    try:
        os.makedirs(out, exist_ok=True)
    except Exception:
        return None
    report = result.get("report_path")
    dst = None
    if report and os.path.exists(report):
        try:
            dst = os.path.join(out, os.path.basename(report))
            shutil.copy2(report, dst)
        except Exception:
            dst = None
            
    # Also copy the captured source file if it exists (from web scans)
    source = result.get("source_path")
    if source and os.path.exists(source):
        try:
            shutil.copy2(source, os.path.join(out, os.path.basename(source)))
        except Exception:
            pass
            
    # Deep-scan also drops a folder of the captured "inside files".
    fd = result.get("files_dir")
    if fd and os.path.isdir(fd):
        try:
            tgt = os.path.join(out, os.path.basename(fd))
            if os.path.isdir(tgt):
                shutil.rmtree(tgt, ignore_errors=True)
            shutil.copytree(fd, tgt)
        except Exception:
            pass
    return dst


# ─────────────────────────────────────────────────────────────
# TTS — edge-tts (non-blocking)
# ─────────────────────────────────────────────────────────────
_EDGE_TTS_CACHE = {"requested": None, "voice": None, "no_ssl": False}
_TTS_BYTES_CACHE: Optional[OrderedDict[tuple, Tuple[bytes, str, str]]] = None
_TTS_BYTES_LOCK = threading.Lock()


def _tts_cache():
    global _TTS_BYTES_CACHE
    if _TTS_BYTES_CACHE is None:
        _TTS_BYTES_CACHE = OrderedDict()
    return _TTS_BYTES_CACHE


async def _collect_edge_bytes(communicate) -> bytes:
    buf = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            buf.extend(chunk["data"])
    return bytes(buf)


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


def _edge_fallbacks_for(voice: str, text: str) -> list[str]:
    requested = str(voice or "").strip()
    if requested.lower() in ("", "david", "zira", "sapi-female", "en-us-andrewmultilingualneural"):
        requested = "en-US-AndrewNeural"
    script = _text_script_tag(text)
    candidates: list[str] = []

    if script in _SCRIPT_VOICES:
        candidates.append(requested if requested.lower().startswith(script + "-") else _SCRIPT_VOICES[script])
    elif script == "deva":
        # Monolingual en-US-AndrewNeural & en-IN-PrabhatNeural fail on Devanagari; Multilingual & hi-IN voices work natively.
        if "Multilingual" in requested or requested.startswith("hi-"):
            candidates.append(requested)
        candidates.extend([
            "hi-IN-MadhurNeural",
            "hi-IN-SwaraNeural",
            "en-US-BrianMultilingualNeural",
            "en-US-AvaMultilingualNeural",
            "en-US-EmmaMultilingualNeural",
            "hi-IN-MadhurNeural",
            "hi-IN-SwaraNeural",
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
    if requested.lower() == "en-in-prabhatneural":
        # Broken upstream on Bing Edge readaloud; prefer working Indian/Multilingual neural first.
        out = [v for v in out]
    return out


_EDGE_TOTAL_BUDGET = 9.0   # seconds for one sentence across every Edge voice tried
_EDGE_HEDGE_AFTER = 1.8    # start a second, parallel request if the first hasn't finished by now
_EDGE_WARM: dict = {}      # voice -> last time it produced audio (Edge is slow on a voice's first call)


async def _edge_once(text, voice, rate, volume, pitch) -> bytes:
    communicate = edge_tts.Communicate(text, voice, rate=rate, volume=volume, pitch=pitch)
    audio = await _collect_edge_bytes(communicate)
    if not audio:
        raise RuntimeError(f"Edge returned no audio for {voice}")
    return audio


async def _edge_hedged(text, voice, rate, volume, pitch, *, budget: float, hedge: bool) -> bytes:
    """Synthesize with Edge; if `hedge`, race a second request when the first is slow."""
    loop = asyncio.get_running_loop()
    end = loop.time() + max(0.5, budget)
    tasks = {asyncio.ensure_future(_edge_once(text, voice, rate, volume, pitch))}
    hedged = not hedge
    last_exc: Exception | None = None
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


def warm_tts_voice(force: bool = False) -> None:
    """Make Edge load the chosen voice before it's needed (its first call can take 2 to 7 s).
    Runs in the background; called at startup, when the voice changes and when the mic opens."""
    if edge_tts is None or _tts_provider() not in ("edge", "hybrid"):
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
            log(f"TTS warm-up failed for {voice}: {exc}")

    threading.Thread(target=_run, name="kalki-tts-warm", daemon=True).start()


# Edge's Multilingual voices take 1 to 6 s per sentence; the same speaker's English-only model
# answers in about 1 s. For English text use the fast twin first; the Multilingual voice stays
# the fallback and is still used for Hindi, Japanese and other scripts.
_FAST_TWINS = {
    "en-US-AvaMultilingualNeural": "en-US-AvaNeural",
    "en-US-BrianMultilingualNeural": "en-US-BrianNeural",
    "en-US-EmmaMultilingualNeural": "en-US-EmmaNeural",
    "en-US-AndrewMultilingualNeural": "en-US-AndrewNeural",
}


def _fast_twin_voices(voice: str, text: str, voices: list[str]) -> list[str]:
    twin = _FAST_TWINS.get(str(voice or ""))
    if not twin or _text_script_tag(text) != "latin":
        return voices
    return [twin] + [v for v in voices if v != twin]


async def _speak_async_bytes(text, voice, rate, volume, pitch="+0Hz") -> bytes:
    script = _text_script_tag(text)
    voices_to_try = _fast_twin_voices(voice, text, _edge_fallbacks_for(voice, text))
    cache_key = (voice, script)
    cached_v = _EDGE_TTS_CACHE.get("voice") if _EDGE_TTS_CACHE.get("requested") == cache_key else None
    if cached_v and cached_v in voices_to_try:
        voices_to_try = [cached_v] + [v for v in voices_to_try if v != cached_v]

    # One overall budget that stays well under the app's 15 s request timeout. The chosen voice
    # gets a hedged request (a second copy starts if the first is slow, since Edge often stalls on
    # one connection); fallback voices only get what's left. No nested retries: a sentence that
    # can't be voiced fails fast so the next one, or another engine, can speak instead.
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
    raise last_exc or RuntimeError("Edge TTS failed for candidate voices")


async def _speak_async(text, voice, rate, volume, pitch="+0Hz"):
    audio = await _speak_async_bytes(text, voice, rate, volume, pitch)
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as f:
        f.write(audio)
        return f.name


# Strip markdown so edge-tts doesn't pronounce "asterisk asterisk"
_SPEECH_FILTERS = [
    (re.compile(r"\[(?:TASK|REMIND|NOTE|ACTION):[\s\S]*?\]", re.IGNORECASE), " "),
    (re.compile(r"\[[A-Z_]+:\s*[^\]]+\]"), " "),
    (re.compile(r"TOOL CALL:\s*.+"), " "),
    (re.compile(r"```[\s\S]*?```"), " "),                    # code blocks: skip entirely
    (re.compile(r"`([^`]+)`"), r"\1"),                       # `inline code`
    (re.compile(r"https?://\S+"), " "),                      # URLs: skip raw links
    (re.compile(r"\|.*\|"), " "),                            # table lines
    (re.compile(r"\*\*([^*]+)\*\*"), r"\1"),                 # **bold**
    (re.compile(r"(?<!\w)\*([^*]+)\*(?!\w)"), r"\1"),        # *italic*
    (re.compile(r"__([^_]+)__"), r"\1"),                     # __bold__
    (re.compile(r"(?<!\w)_([^_]+)_(?!\w)"), r"\1"),          # _italic_
    (re.compile(r"^\s*#{1,6}\s+", re.M), ""),        # # headers
    (re.compile(r"^\s*[-•*]\s+", re.M), ""),         # bullet markers
    (re.compile(r"^\s*\d+\.\s+", re.M), ""),         # 1. 2. list markers
    (re.compile(r"^\s*>\s*", re.M), ""),             # > quotes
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
    # Collapse whitespace
    out = re.sub(r"\s+", " ", out).strip()
    return out


def split_sentences_for_tts(text):
    """Splits conversational text into two chunks for instant pipelined playback:
    chunk 0 plays immediately, while chunk 1 synthesizes in the background."""
    clean = clean_for_speech(text)
    if not clean:
        return []
    is_cjk = _text_script_tag(clean) == "ja"
    # If text is relatively short (under 120 chars / 18 words, or < 55 CJK chars), keep as 1 chunk.
    if len(clean) < (55 if is_cjk else 120) or (not is_cjk and len(clean.split()) < 18):
        return [clean]
    parts = [p.strip() for p in _SENTENCE_SPLIT_RE.split(clean) if p.strip()]
    if len(parts) <= 1:
        return [clean]
    # First chunk should have at least 4 words / 20 chars for natural rhythm
    s0 = parts[0]
    idx = 1
    while idx < len(parts) and ((not is_cjk and len(s0.split()) < 4) or len(s0) < 20):
        s0 = s0 + ("" if is_cjk else " ") + parts[idx]
        idx += 1
    joiner = "" if is_cjk else " "
    s_rest = joiner.join(parts[idx:]).strip()
    return [s0, s_rest] if s_rest else [s0]


def extract_conversational_lead(text, max_sentences=25, max_chars=3000):
    """Extracts full conversational text from AI responses for natural desktop speech."""
    if not text:
        return ""
    clean = clean_for_speech(text)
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
    try:
        _stop_speaking_flag.set()
        if PYGAME_OK:
            try:
                pygame.mixer.music.stop()
                pygame.mixer.music.unload()
            except Exception:
                pass
            try:
                pygame.mixer.quit()   # release the BT/audio device immediately
            except Exception:
                pass
        STATE["speaking"] = False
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
    want = (getattr(config, "TTS_OUTPUT_DEVICE", "") or "").strip().lower()
    if want:
        try:
            import pygame._sdl2.audio as _a
            need_quit = not pygame.mixer.get_init()
            if need_quit:
                pygame.mixer.init()          # SDL audio must be up to enumerate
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
    {"id": "en-US-AndrewNeural", "label": "Andrew", "accent": "US Warm", "tier": "free", "groq_voice": "troy", "sapi_voice": "david", "desc": "Warm, human, default KALKI voice across every PC."},
    {"id": "en-US-AvaMultilingualNeural", "label": "Ava", "accent": "US Expressive", "tier": "pro", "groq_voice": "autumn", "sapi_voice": "zira", "desc": "Bright, conversational multilingual female voice."},
    {"id": "en-US-BrianMultilingualNeural", "label": "Brian", "accent": "Multilingual Deep", "tier": "pro", "groq_voice": "daniel", "sapi_voice": "david", "desc": "Grounded multilingual studio voice for English, Hindi & Hinglish."},
    {"id": "en-US-EmmaMultilingualNeural", "label": "Emma", "accent": "Multilingual Clear", "tier": "pro", "groq_voice": "hannah", "sapi_voice": "zira", "desc": "Crisp, natural multilingual companion voice."},
    {"id": "en-US-AriaNeural", "label": "Aria", "accent": "US Lively", "tier": "pro", "groq_voice": "diana", "sapi_voice": "zira", "desc": "Animated expressive voice for storytelling."},
    {"id": "en-IN-NeerjaNeural", "label": "Neerja", "accent": "IN Natural", "tier": "pro", "groq_voice": "autumn", "sapi_voice": "zira", "desc": "Natural Indian English pronunciation."},
    {"id": "en-US-SteffanNeural", "label": "Steffan", "accent": "US Studio", "tier": "pro", "groq_voice": "troy", "sapi_voice": "david", "desc": "Clean, sharp broadcast voice."},
)
_VOICE_BY_ID = {item["id"]: item for item in VOICE_CATALOG}

_LOCALE_DEFAULT_VOICES = {
    "hi-Latn": "en-US-BrianMultilingualNeural",
    "hi-IN": "en-US-BrianMultilingualNeural",
    "es-ES": "es-ES-AlvaroNeural",
    "fr-FR": "fr-FR-YvesNeural",
    "de-DE": "de-DE-ChristophNeural",
    "ja-JP": "ja-JP-KeitaNeural",
    "en-GB": "en-GB-RyanNeural",
}


def _active_plan() -> str:
    raw = str(getattr(config, "ACCOUNT_PLAN", "free") or "free").strip().lower()
    return raw if raw in ("pro", "ultra") else "free"


def _resolve_tts_voice(plan: str | None = None) -> str:
    """Resolve active neural voice, keeping one consistent free baseline and Pro tier gate."""
    raw = str(getattr(config, "TTS_VOICE", "") or "").strip()
    low = raw.lower()
    if not raw or low in ("david", "zira", "sapi-female", "en-us-andrewmultilingualneural", "en-in-prabhatneural"):
        candidate = DEFAULT_NEURAL_VOICE
    else:
        candidate = raw
    entry = _VOICE_BY_ID.get(candidate)
    tier = _active_plan() if plan is None else str(plan).strip().lower()
    # Ultra includes everything in Pro, so only Free falls back to the baseline voice.
    if entry and entry["tier"] == "pro" and tier not in ("pro", "ultra"):
        return DEFAULT_NEURAL_VOICE
    return candidate


def _select_speech_voice(text: str, base_voice: Optional[str] = None) -> str:
    """Adapt the effective Edge voice automatically for non-Latin scripts or non-US active locales."""
    voice = str(base_voice or _resolve_tts_voice() or DEFAULT_NEURAL_VOICE).strip()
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
    lang = persona.normalize_language_code(getattr(config, "STT_LANGUAGE", "en-IN"))
    # Latin-script text while Hindi is selected is Hinglish: the multilingual voices read it best.
    native = locale_voices.voice_for("hi-Latn" if lang == "hi-IN" else lang, voice)
    if native != voice:
        return native
    if voice == DEFAULT_NEURAL_VOICE and lang in _LOCALE_DEFAULT_VOICES:
        return _LOCALE_DEFAULT_VOICES[lang]
    return voice


def tts_voices_payload() -> dict:
    plan = _active_plan()
    active = _resolve_tts_voice(plan)
    return {
        "ok": True,
        "plan": plan,
        "activeVoice": active,
        "defaultVoice": DEFAULT_NEURAL_VOICE,
        # Native voices for the current language (all free), and the one picked for it ("" = auto).
        "language": locale_voices.language_key(getattr(config, "STT_LANGUAGE", "en-IN")),
        "languageVoice": locale_voices.chosen(getattr(config, "STT_LANGUAGE", "en-IN")),
        "languageVoiceAuto": locale_voices.voice_for(getattr(config, "STT_LANGUAGE", "en-IN"), active),
        "languageVoices": locale_voices.options(getattr(config, "STT_LANGUAGE", "en-IN")),
        "voices": [
            {
                "id": v["id"],
                "label": v["label"],
                "accent": v["accent"],
                "tier": v["tier"],
                "locked": (v["tier"] == "pro" and plan == "free"),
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
    """Compute persona- and emotion-matched (rate, pitch, volume) strings for expressive neural delivery."""
    base_rate = str(getattr(config, "TTS_RATE", "+0%") or "+0%")
    base_pitch = str(getattr(config, "TTS_PITCH", "+0Hz") or "+0Hz")
    base_volume = str(getattr(config, "TTS_VOLUME", "+0%") or "+0%")
    if not getattr(config, "TTS_EMOTIONS", True):
        return _shift_percent(base_rate, 0), _shift_hz(base_pitch, 0), _shift_percent(base_volume, 0)

    low = str(text or "").strip().lower()
    active_persona = (persona_name or persona.current(config) or "buddy").lower()
    is_savage = active_persona == "savage" or (persona_name is None and int(STATE.get("mood_aggressive_streak", 0) or 0) > 0)
    d_rate = 0
    d_pitch = 0
    d_vol = 0

    if is_savage:
        # Badass Pro Max delivery: smooth <= 4Hz chest-voice contour across chunks, zero -9Hz -> +3Hz whiplash.
        if any(w in low for w in ("warning", "critical", "crashed", "error", "alert", "blocked", "चेतावनी", "खतरा", "लॉक")):
            d_rate, d_pitch, d_vol = 11, -6, 10
        elif "!" in low or low.count("?") >= 2 or any(w in low for w in ("bro", "bhai", "seriously", "roast", "dumbass", "shit", "fuck", "bakwaas")):
            d_rate, d_pitch, d_vol = 11, -4, 10
        elif low.endswith(("?", "？")):
            d_rate, d_pitch, d_vol = 8, -2, 8
        else:
            d_rate, d_pitch, d_vol = 9, -5, 8
    elif any(w in low for w in ("warning", "critical", "crashed", "error", "alert", "careful", "blocked")):
        d_rate, d_pitch = 7, 2
    elif any(w in low for w in ("sorry", "don't worry", "dont worry", "take a breath", "you got this", "apolog")):
        d_rate, d_pitch = -4, -1
    elif any(w in low for w in ("awesome", "let's go", "lets go", "boom", "nailed it", "hell yeah", "congrats", "माशाअल्लाह", "बढ़िया", "genial", "super")) or low.count("!") >= 2:
        d_rate, d_pitch = 6, 3
    elif active_persona == "calm":
        d_rate, d_pitch = -5, -2
    elif low.endswith(("?", "？")):
        d_rate, d_pitch = 2, 3
    elif low.endswith(("!", "！")):
        d_rate, d_pitch = 4, 2

    return _shift_percent(base_rate, d_rate), _shift_hz(base_pitch, d_pitch), _shift_percent(base_volume, d_vol)


def _tts_provider():
    raw = str(getattr(config, "TTS_PROVIDER", "edge") or "edge").strip().lower()
    if raw in ("edge", "hybrid", "sapi", "groq", "elevenlabs", "openai", "piper"):
        return raw
    return "edge"


_SAPI_REQ_Q = None
_SAPI_Q_LOCK = threading.Lock()
_SAPI_WORKER_STARTED = False


def _parse_tts_rate_to_sapi(rate_str: str) -> int:
    """Convert Edge-style '+15%' / '-10%' rate string into SAPI Rate (-6..8)."""
    try:
        pct = int(str(rate_str or "0").replace("%", "").replace("+", "").strip() or 0)
        return max(-6, min(8, round((pct + 10) / 12.0)))
    except Exception:
        return 1


def _sapi_worker_loop(req_q) -> None:
    import comtypes
    import comtypes.client

    comtypes.CoInitialize()
    voice = None
    last_voice_pref = None
    try:
        while True:
            item = req_q.get()
            if item is None:
                break
            text, voice_pref, sapi_rate, reply_q = item
            try:
                if voice is None:
                    voice = comtypes.client.CreateObject("SAPI.SpVoice")
                want_low = str(voice_pref or "").lower()
                if want_low != last_voice_pref:
                    last_voice_pref = want_low
                    try:
                        tokens = voice.GetVoices()
                        chosen = None
                        for idx in range(tokens.Count):
                            tok = tokens.Item(idx)
                            desc = str(tok.GetDescription() or "").lower()
                            if want_low in ("sapi-female", "zira", "female") and "zira" in desc:
                                chosen = tok
                                break
                            if "david" in desc:
                                chosen = tok
                        if chosen is not None:
                            voice.Voice = chosen
                    except Exception as exc:
                        _ = exc
                stream = comtypes.client.CreateObject("SAPI.SpMemoryStream")
                wf = stream.Format.GetWaveFormatEx()
                voice.Rate = sapi_rate
                voice.AudioOutputStream = stream
                # 16 == SVSFIsNotXML: prevent literal '<' / '&' from being parsed as SSML markup
                voice.Speak(text, 16)
                voice.AudioOutputStream = None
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
    global _SAPI_REQ_Q, _SAPI_WORKER_STARTED
    import queue as _q
    with _SAPI_Q_LOCK:
        if not _SAPI_WORKER_STARTED or _SAPI_REQ_Q is None:
            _SAPI_REQ_Q = _q.Queue()
            t = threading.Thread(target=_sapi_worker_loop, args=(_SAPI_REQ_Q,), daemon=True, name="kalki-sapi-tts")
            t.start()
            _SAPI_WORKER_STARTED = True
        return _SAPI_REQ_Q


def _build_fast_sapi_bytes(text: str) -> bytes:
    """In-memory Windows SAPI synthesis (~10-15ms warm, zero subprocess spawn)."""
    if os.name != "nt":
        raise RuntimeError("Windows SAPI is unavailable on this platform")
    import queue as _q
    req_q = _ensure_sapi_worker()
    reply_q = _q.Queue(maxsize=1)
    voice_pref = str(getattr(config, "TTS_SAPI_VOICE", "") or getattr(config, "TTS_VOICE", "") or "")
    sapi_rate = _parse_tts_rate_to_sapi(getattr(config, "TTS_RATE", "+0%"))
    req_q.put((text, voice_pref, sapi_rate, reply_q))
    ok, payload = reply_q.get(timeout=8.0)
    if not ok:
        raise payload
    if not payload or len(payload) <= 44:
        raise RuntimeError("Windows SAPI returned empty audio")
    return payload


def _prewarm_tts() -> None:
    if edge_tts is not None and _tts_provider() in ("edge", "hybrid"):
        with contextlib.suppress(Exception):
            _ = asyncio.run(_speak_async_bytes("Ready.", _resolve_tts_voice(), "+0%", "+0%", "+0Hz"))
    if os.name == "nt":
        with contextlib.suppress(Exception):
            _build_fast_sapi_bytes(" ")


def _groq_tts_available():
    return _is_configured_secret(getattr(config, "GROQ_API_KEY", ""))


def _tts_timeout_seconds():
    try:
        return max(1, min(10, float(getattr(config, "TTS_GROQ_TIMEOUT_SEC", 3))))
    except Exception:
        return 3


def _build_edge_tts_file(text):
    if edge_tts is None:
        raise RuntimeError("edge-tts is not installed")
    voice = _select_speech_voice(text, _resolve_tts_voice())
    rate, pitch, volume = analyze_speech_emotion(text)
    return asyncio.run(_speak_async(
        text,
        voice,
        rate,
        volume,
        pitch,
    ))


def _build_groq_tts_bytes(text: str) -> bytes:
    if not _groq_tts_available():
        raise RuntimeError("Groq API key is not configured")
    voice_meta = _VOICE_BY_ID.get(_resolve_tts_voice(), {})
    groq_voice = voice_meta.get("groq_voice") or ("daniel" if persona.current(config) == "savage" else "troy")
    payload = json.dumps({
        "model": "canopylabs/orpheus-v1-english",
        "input": str(text or "").strip()[:1500],
        "voice": groq_voice,
        "response_format": "wav",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/audio/speech",
        data=payload,
        headers={
            "Authorization": f"Bearer {config.GROQ_API_KEY}",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI/2.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=_tts_timeout_seconds()) as r:
        data = r.read()
    if not data:
        raise RuntimeError("Groq TTS returned empty audio")
    return data


def _build_groq_tts_file(text):
    data = _build_groq_tts_bytes(text)
    fd, tmp = tempfile.mkstemp(suffix=".wav")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        return tmp
    except Exception:
        with contextlib.suppress(OSError):
            os.unlink(tmp)
        raise


def _build_windows_sapi_wav(text):
    if os.name != "nt":
        raise RuntimeError("Windows SAPI fallback is unavailable on this platform")
    try:
        wav_bytes = _build_fast_sapi_bytes(text)
        fd, tmp = tempfile.mkstemp(suffix=".wav")
        with os.fdopen(fd, "wb") as f:
            f.write(wav_bytes)
        return tmp
    except Exception:
        pass
    tmp = tempfile.mktemp(suffix=".wav")
    encoded = base64.b64encode(text.encode("utf-16le")).decode("ascii")
    tmp_escaped = tmp.replace("'", "''")
    script = (
        "Add-Type -AssemblyName System.Speech; "
        "$v = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        f"$v.SetOutputToWaveFile('{tmp_escaped}'); "
        f"$v.Speak([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('{encoded}'))); "
        "$v.Dispose()"
    )
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        check=True,
        timeout=25,
        creationflags=flags,
    )
    return tmp


def _cache_tts_put(cache_key, audio: bytes, mime: str, provider: str = "edge") -> None:
    if cache_key is None or not audio:
        return
    with _TTS_BYTES_LOCK:
        c = _tts_cache()
        c[cache_key] = (audio, mime, provider)
        while len(c) > 48:
            c.popitem(last=False)


def _build_tts_bytes(text: str) -> tuple[bytes, str, str]:
    """Synthesize expressive neural speech first; fall back to Groq/Cloud/SAPI offline -> (bytes, mime, provider)."""
    clean_text = str(text or "").strip()
    if not clean_text:
        raise ValueError("empty text")
    provider = _tts_provider()
    if provider == "piper":
        import piper_speech
        script = _text_script_tag(clean_text)
        language = str(getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN")
        if script == "deva":
            language = language if language.startswith(("hi", "mr", "ne")) else "hi-IN"
        elif script != "latin":
            language = script
        return piper_speech.synthesize(clean_text, language, getattr(config, "TTS_PIPER_MODEL_DIR", ""))
    if provider in ("elevenlabs", "openai"):
        # Explicit paid providers never silently send speech to another vendor.
        from speech_providers import synthesize
        key_name = "ELEVENLABS_API_KEY" if provider == "elevenlabs" else "OPENAI_API_KEY"
        key = getattr(config, key_name, "") or api_vault.get_secret(key_name)
        return synthesize(provider, clean_text, key, timeout=_tts_timeout_seconds())
    voice = _select_speech_voice(clean_text, _resolve_tts_voice())
    rate, pitch, volume = analyze_speech_emotion(clean_text)
    cache_key = (provider, voice, rate, pitch, volume, clean_text) if len(clean_text) <= 160 else None
    if cache_key is not None:
        with _TTS_BYTES_LOCK:
            hit = _tts_cache().get(cache_key)
            if hit:
                _tts_cache().move_to_end(cache_key)
                return hit[0], hit[1], f"{hit[2]}-cache"

    if provider == "sapi" and os.name == "nt":
        try:
            audio = _build_fast_sapi_bytes(clean_text)
            _cache_tts_put(cache_key, audio, "audio/wav", "windows-sapi")
            return audio, "audio/wav", "windows-sapi"
        except Exception as e_sapi:
            log(f"Fast Windows SAPI bytes failed, trying fallback: {e_sapi}")

    is_english_latin = _text_script_tag(clean_text) == "latin" and persona.normalize_language_code(getattr(config, "STT_LANGUAGE", "en-IN")) in ("", "en-IN", "en-US", "en-GB")
    if provider == "groq" and is_english_latin and _groq_tts_available():
        try:
            audio = _build_groq_tts_bytes(clean_text)
            _cache_tts_put(cache_key, audio, "audio/wav", "groq")
            return audio, "audio/wav", "groq"
        except Exception as e_groq:
            log(f"Groq Orpheus bytes failed, falling back to Edge Neural: {e_groq}")

    last_err = None
    if edge_tts is not None:
        try:
            audio = asyncio.run(_speak_async_bytes(clean_text, voice, rate, volume, pitch))
            _cache_tts_put(cache_key, audio, "audio/mpeg")
            return audio, "audio/mpeg", "edge"
        except Exception as e_edge:
            last_err = e_edge
            log(f"Edge TTS failed ({voice}): {e_edge}")

    if _groq_tts_available() and provider != "groq" and is_english_latin:
        try:
            audio = _build_groq_tts_bytes(clean_text)
            _cache_tts_put(cache_key, audio, "audio/wav", "groq")
            return audio, "audio/wav", "groq"
        except Exception as e_groq_fb:
            log(f"Groq TTS fallback failed: {e_groq_fb}")

    if cloud_ai.configured() and _text_script_tag(clean_text) == "latin":
        try:
            audio, mime, cloud_provider = cloud_ai.speak_bytes(
                clean_text,
                voice=voice,
                language=str(getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN"),
                persona=persona.current(config),
            )
            return audio, mime, cloud_provider
        except Exception as e_cloud:
            log(f"KALKI Cloud TTS fallback failed: {e_cloud}")

    if _fallback_voice_allowed() and os.name == "nt" and is_english_latin:
        path = _build_windows_sapi_wav(clean_text)
        try:
            with open(path, "rb") as f:
                return f.read(), "audio/wav", "windows-sapi"
        finally:
            with contextlib.suppress(OSError):
                os.unlink(path)

    if last_err is not None:
        raise last_err
    raise RuntimeError("No TTS engine available")


def _build_tts_file(text):
    provider = _tts_provider()
    if provider in ("elevenlabs", "openai", "piper"):
        audio, mime, used_provider = _build_tts_bytes(text)
        fd, tmp = tempfile.mkstemp(suffix=".wav" if mime == "audio/wav" else ".mp3")
        with os.fdopen(fd, "wb") as f:
            f.write(audio)
        return tmp, used_provider
    is_english_latin = _text_script_tag(text) == "latin" and persona.normalize_language_code(getattr(config, "STT_LANGUAGE", "en-IN")) in ("", "en-IN", "en-US", "en-GB")
    if provider == "sapi" and os.name == "nt":
        try:
            return _build_windows_sapi_wav(text), "windows-sapi"
        except Exception as e_sapi:
            STATE["last_tts_error"] = f"Windows SAPI failed, falling back to Edge: {e_sapi}"
            log(STATE["last_tts_error"])
    if provider == "groq" and is_english_latin:
        try:
            return _build_groq_tts_file(text), "groq"
        except Exception as e:
            STATE["last_tts_error"] = f"Groq TTS failed, falling back to Edge: {e}"
            log(STATE["last_tts_error"])
    try:
        return _build_edge_tts_file(text), "edge"
    except Exception as e_edge:
        STATE["last_tts_error"] = f"Edge TTS failed: {e_edge}"
        if _groq_tts_available() and provider != "groq" and is_english_latin:
            try:
                return _build_groq_tts_file(text), "groq"
            except Exception as e_g:
                log(f"Groq TTS fallback failed: {e_g}")
        if cloud_ai.configured() and _text_script_tag(text) == "latin":
            try:
                audio, mime, used_provider = cloud_ai.speak_bytes(
                    text,
                    language=str(getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN"),
                    persona=persona.current(config),
                )
                suffix = ".wav" if "wav" in mime else ".mp3"
                fd, tmp = tempfile.mkstemp(suffix=suffix)
                with os.fdopen(fd, "wb") as f:
                    f.write(audio)
                return tmp, used_provider
            except Exception as e_cloud:
                log(f"KALKI Cloud TTS fallback failed: {e_cloud}")
        if _fallback_voice_allowed() and os.name == "nt" and is_english_latin:
            return _build_windows_sapi_wav(text), "windows-sapi"
        raise e_edge


def _play_audio_file_linux(path: str) -> None:
    """Play an Edge-generated MP3 through a desktop Linux player."""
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
    raise RuntimeError("No Linux MP3 player found; install ffmpeg, mpv, or mpg123")


def _speak_local_linux(text: str) -> bool:
    """Use an installed local synthesizer when Edge TTS is unavailable."""
    if os.name == "nt":
        return False
    executable = shutil.which("espeak-ng") or shutil.which("espeak")
    if not executable:
        return False

    def _run_local():
        try:
            subprocess.run(
                [executable, "-v", "en", text],
                check=True,
                timeout=30,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except Exception as exc:
            log(f"Linux local TTS failed: {exc}")

    threading.Thread(target=_run_local, name="kalki-linux-tts", daemon=True).start()
    return True


def _default_output_id():
    """Windows' current default speaker or headset, so speech can follow it when it changes."""
    if not PYCAW_OK:
        return None
    try:
        import comtypes
        comtypes.CoInitialize()
    except Exception:
        pass
    try:
        device = AudioUtilities.GetSpeakers()
        get_id = getattr(device, "GetId", None)
        return get_id() if callable(get_id) else getattr(device, "id", None)
    except Exception:
        return None


def _ensure_tts_output():
    """Open audio output, or reopen it if Windows' default device changed since it was opened.
    KALKI often starts with Windows before the speakers or a Bluetooth headset are ready, and
    a mixer left on the old device plays into nothing without any error."""
    current = None if _tts_output_device() else _default_output_id()
    if not pygame.mixer.get_init() or (current and current != STATE.get("tts_output_id")):
        _init_tts_mixer()
        STATE["tts_output_id"] = current


def _ensure_own_volume_audible():
    """Windows remembers a volume for each app. If KALKI's own is muted or near 0 in the
    Volume Mixer, every reply is "spoken" into silence with no error. Turn only KALKI's
    own volume back up, and say so. Returns what was changed, or "" if nothing was."""
    if not PYCAW_OK or not getattr(config, "TTS_FIX_APP_VOLUME", True):
        return ""
    try:
        import comtypes
        comtypes.CoInitialize()
    except Exception:
        pass
    changed = []
    target_pids = {os.getpid()}
    try:
        ppid = os.getppid()
        if ppid > 1:
            target_pids.add(ppid)
    except Exception as _ppid_err:
        _ = _ppid_err
    try:
        for session in AudioUtilities.GetAllSessions():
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
    if changed:
        note = "KALKI's volume in the Windows Volume Mixer was off, so it was " + " and ".join(changed) + "."
        STATE["last_tts_notice"] = note
        log(note)
    return " and ".join(changed)


def _fallback_voice_allowed():
    return bool(getattr(config, "TTS_WINDOWS_FALLBACK", True))


def _init_tts_mixer():
    if not PYGAME_OK:
        raise RuntimeError(f"pygame audio is unavailable: {PYGAME_PROBE_ERROR}")
    errors = []
    preferred = _tts_output_device()
    candidates = [preferred] if preferred else []
    candidates.append(None)
    for dev in candidates:
        try:
            try:
                if pygame.mixer.get_init():
                    pygame.mixer.quit()
            except Exception:
                pass
            if dev:
                pygame.mixer.init(devicename=dev)
            else:
                pygame.mixer.init()
            return dev or "default"
        except Exception as e:
            errors.append(f"{dev or 'default'}: {e}")
    raise RuntimeError("audio output init failed: " + "; ".join(errors))


def _speak_with_windows_sapi(text):
    """Use Windows' built-in voice when cloud TTS or pygame playback fails."""
    if os.name != "nt":
        raise RuntimeError("Windows SAPI fallback is unavailable on this platform")
    try:
        # Calling SpeechSynthesizer through Windows PowerShell avoids a
        # pywin32/comtypes runtime dependency in the frozen server bundle.
        # Base64 keeps user-provided text out of the PowerShell command line.
        encoded = base64.b64encode(text.encode("utf-16le")).decode("ascii")
        script = (
            "Add-Type -AssemblyName System.Speech; "
            "$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            f"$voice.Speak([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('{encoded}')))"
        )
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            check=True,
            timeout=30,
            creationflags=flags,
        )
    except Exception as e:
        raise RuntimeError(f"Windows SAPI fallback failed: {e}") from e


def is_urgent(text):
    text_lower = text.lower()
    # 1. Zero-delay keywords
    if any(k in text_lower for k in ["urgent", "emergency", "asap", "boss", "critical", "down"]):
        return True
    
    # 2. Fast LLM check if uncertain
    groq_key = getattr(config, "GROQ_API_KEY", "") or ""
    if not groq_key or groq_key.startswith(("PASTE_", "your_")):
        return False
    try:
        active_fast = _pick_groq_model(fast=True) if "_pick_groq_model" in globals() else "llama-3.1-8b-instant"
        payload = {
            "model": active_fast or "llama-3.1-8b-instant",
            "messages": [{"role": "user", "content": f"Is this notification urgent (e.g., meeting starting, server down) or low-priority (e.g., newsletter, casual message)? Reply with ONLY the word 'URGENT' or 'LOW'. Notification: {text}"}],
            "temperature": 0.0,
            "max_tokens": 10
        }
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {groq_key}"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=3) as res:
            ans = json.loads(res.read().decode("utf-8"))
            reply = ans["choices"][0]["message"]["content"].strip().upper()
            if "URGENT" in reply:
                return True
    except Exception:
        pass
    return False


def speak(text, is_notification=False, preloaded_first=None, first_chunk=None):
    """Non-blocking TTS using the configured neural voice. Markdown stripped first."""
    if is_notification and (STATE.get("gaming") or STATE.get("workflow") == "gaming" or _focus_active()):
        if not is_urgent(text):
            log(f"Suppressed non-urgent notification due to DND: {text}")
            return False
            
    text = clean_for_speech(text)
    if not text:
        return False
    if edge_tts is None and _tts_provider() == "edge":
        if _speak_local_linux(text):
            STATE["last_tts_provider"] = "linux-local"
            STATE["last_tts_error"] = ""
            return True
        STATE["last_tts_error"] = "edge-tts is not installed and no local Linux synthesizer is available"
        log(f"[TTS missing] {text} ({STATE['last_tts_error']})")
        return False

    def _play_one_file(path):
        if not path or not os.path.exists(path) or _stop_speaking_flag.is_set():
            return
        if os.name != "nt" and not PYGAME_OK:
            _play_audio_file_linux(path)
        else:
            global _TTS_DEV_RESOLVED, _TTS_DEV
            for attempt in range(2):
                try:
                    _ensure_tts_output()
                    _ensure_own_volume_audible()
                    pygame.mixer.music.load(path)
                    pygame.mixer.music.play()
                    break
                except Exception as play_err:
                    # The output device went away (headset switched, Bluetooth dropped):
                    # reopen on the current default device instead of falling back to the
                    # robotic Windows voice or staying silent.
                    if attempt == 1:
                        raise
                    log(f"TTS playback device lost ({play_err}); reopening on the default device")
                    with contextlib.suppress(Exception):
                        pygame.mixer.quit()
                    _TTS_DEV_RESOLVED, _TTS_DEV = True, None
            while pygame.mixer.music.get_busy() and not _stop_speaking_flag.is_set():
                time.sleep(0.04)

    def _run():
        _stop_speaking_flag.clear()
        started_at = time.perf_counter()
        temp_files = []
        with _audio_lock:
            try:
                STATE["speaking"] = True
                STATE["last_tts_error"] = ""
                events.publish("speaking", {"speaking": True})
                events.notify_status()
                
                chunks = split_sentences_for_tts(text)
                if not chunks:
                    return

                first_file = None
                provider = "edge"
                
                # Check if we have preloaded first chunk
                if preloaded_first and first_chunk and clean_for_speech(first_chunk) == chunks[0]:
                    try:
                        first_file, provider = preloaded_first.result(timeout=4.0)
                        temp_files.append(first_file)
                    except Exception as pe:
                        log(f"Preloaded TTS error, regenerating: {pe}")
                        first_file = None

                if not first_file:
                    try:
                        first_file, provider = _build_tts_file(chunks[0])
                        temp_files.append(first_file)
                    except Exception as first_error:
                        # The natural voice service sometimes drops a request; one retry usually works.
                        log(f"TTS first attempt failed, retrying: {first_error}")
                        time.sleep(0.3)
                        first_file, provider = _build_tts_file(chunks[0])
                        temp_files.append(first_file)

                STATE["last_tts_provider"] = provider
                STATE["last_tts_at"] = time.time()
                STATE["last_tts_latency_ms"] = int((time.perf_counter() - started_at) * 1000)

                # Synthesize rest chunk in background while playing chunk 0
                rest_future = None
                if len(chunks) > 1 and not _stop_speaking_flag.is_set():
                    rest_text = " ".join(chunks[1:])
                    try:
                        rest_future = _tts_executor.submit(_build_tts_file, rest_text)
                    except Exception as err:
                        _ = err

                # Play chunk 0 immediately
                _play_one_file(first_file)

                # Play rest chunk seamlessly
                if rest_future and not _stop_speaking_flag.is_set():
                    try:
                        rest_file, _ = rest_future.result(timeout=20.0)
                        temp_files.append(rest_file)
                        _play_one_file(rest_file)
                    except Exception as re_err:
                        log(f"TTS rest chunk error: {re_err}")

            except Exception as e:
                edge_error = str(e)
                log(f"TTS primary provider failed: {edge_error}")
                # Silence is worse than a plainer voice: unless the user turned it off
                # (TTS_WINDOWS_FALLBACK), the Windows voice says it instead.
                configured_voice = (getattr(config, "TTS_VOICE", "") or "").lower()
                use_sapi = configured_voice in ("sapi", "windows", "david", "zira") or _fallback_voice_allowed()
                use_sapi = use_sapi and _tts_provider() not in ("elevenlabs", "openai", "piper") and _text_script_tag(text) == "latin"
                if use_sapi and not _stop_speaking_flag.is_set():
                    try:
                        if os.name != "nt" and temp_files:
                            _play_audio_file_linux(temp_files[0])
                            STATE["last_tts_provider"] = "edge-linux-player"
                            STATE["last_tts_error"] = ""
                            return
                        _speak_with_windows_sapi(text)
                        STATE["last_tts_provider"] = "windows-sapi"
                        STATE["last_tts_error"] = ""
                        STATE["last_tts_latency_ms"] = int((time.perf_counter() - started_at) * 1000)
                        STATE["last_tts_notice"] = f"The natural voice failed ({edge_error}), so the Windows voice was used."
                        log("TTS fallback: Windows SAPI")
                    except Exception as fallback_error:
                        STATE["last_tts_error"] = f"{edge_error}; {fallback_error}"
                        log(f"TTS error: {STATE['last_tts_error']}")
                else:
                    STATE["last_tts_error"] = f"Neural TTS notice: {edge_error}"
            finally:
                # Release the audio device so a shared BT headset can switch
                # back to the phone the moment KALKI stops talking.
                try:
                    pygame.mixer.music.unload()
                except Exception as err:
                    _ = err
                for tf in temp_files:
                    if tf:
                        try:
                            os.unlink(tf)
                        except Exception as err:
                            _ = err
                # Echo Protection Delay: Wait 400ms before releasing the speaking lock
                # so the microphone doesn't pick up room reverb/echo of the TTS.
                time.sleep(0.4)
                STATE["speaking"] = False
                events.publish("speaking", {"speaking": False})
                events.notify_status()

    threading.Thread(target=_run, daemon=True).start()
    return True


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
    except Exception:
        pass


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
def _get_volume_iface():
    if not PYCAW_OK:
        return None
    try:
        import comtypes
        try:
            comtypes.CoInitialize()
        except OSError:
            pass
    except Exception as exc:
        _ = exc
    devices = AudioUtilities.GetSpeakers()
    if not devices:
        return None
    endpoint = getattr(devices, "EndpointVolume", None)
    if endpoint is not None:
        return endpoint
    interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
    return cast(interface, POINTER(IAudioEndpointVolume))


def get_volume():
    try:
        iface = _get_volume_iface()
        if not iface:
            return None
        return max(0, min(100, round(float(iface.GetMasterVolumeLevelScalar()) * 100)))
    except Exception as exc:
        _ = exc
        return None


def get_mute():
    try:
        iface = _get_volume_iface()
        if not iface:
            return None
        return bool(iface.GetMute())
    except Exception as exc:
        _ = exc
        return None


def set_volume(level_0_100):
    try:
        iface = _get_volume_iface()
        if not iface:
            return False
        lvl = max(0.0, min(1.0, float(level_0_100) / 100.0))
        iface.SetMasterVolumeLevelScalar(lvl, None)
        return True
    except Exception as exc:
        log(f"set_volume error: {exc}")
        return False


def set_mute(mute):
    try:
        iface = _get_volume_iface()
        if not iface:
            return False
        iface.SetMute(1 if mute else 0, None)
        return True
    except Exception as exc:
        _ = exc
        return False


_BRIGHTNESS_CACHE = {"ts": 0.0, "val": None, "supported": None, "backend": "", "reason": ""}


def _wmi_brightness_get():
    try:
        import wmi
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except Exception:
            pass
        c = wmi.WMI(namespace="root\\wmi")
        items = c.WmiMonitorBrightness()
        if items:
            return max(0, min(100, int(items[0].CurrentBrightness)))
    except Exception:
        pass
    return None


def _wmi_brightness_set(level: int) -> bool:
    try:
        import wmi
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except Exception:
            pass
        c = wmi.WMI(namespace="root\\wmi")
        methods = c.WmiMonitorBrightnessMethods()
        if methods:
            methods[0].WmiSetBrightness(int(level), 1)
            return True
    except Exception:
        pass
    return False


def _ddcci_monitors():
    """Yield open DXVA2 physical monitor handles (caller must destroy)."""
    if os.name != "nt":
        return []
    from ctypes import byref, Structure, POINTER, WINFUNCTYPE
    from ctypes.wintypes import BOOL, HMONITOR, HDC, RECT, LPARAM, DWORD, WCHAR, HANDLE

    class _PHYSICAL_MONITOR(Structure):
        _fields_ = [("handle", HANDLE), ("description", WCHAR * 128)]

    monitors = []

    @_WINFUNCTYPE_CACHE("ddcci_enum", WINFUNCTYPE(BOOL, HMONITOR, HDC, POINTER(RECT), LPARAM))
    def _cb(hmon, _hdc, _rect, _lp):
        monitors.append(HMONITOR(hmon))
        return True

    user32 = ctypes.windll.user32
    dxva2 = ctypes.windll.dxva2
    if not user32.EnumDisplayMonitors(None, None, _cb, 0):
        return []
    handles = []
    for hm in monitors:
        cnt = DWORD()
        if not dxva2.GetNumberOfPhysicalMonitorsFromHMONITOR(hm, byref(cnt)) or cnt.value <= 0:
            continue
        arr = (_PHYSICAL_MONITOR * cnt.value)()
        if dxva2.GetPhysicalMonitorsFromHMONITOR(hm, cnt.value, arr):
            for phys in arr:
                handles.append(phys.handle)
    return handles


_CALLBACK_STORE = {}


def _WINFUNCTYPE_CACHE(name, ctype_fn):
    def _wrap(py_fn):
        cb = ctype_fn(py_fn)
        _CALLBACK_STORE[name] = cb
        return cb
    return _wrap


def _ddcci_brightness_get():
    if os.name != "nt":
        return None
    try:
        from ctypes import byref
        from ctypes.wintypes import DWORD
        dxva2 = ctypes.windll.dxva2
        handles = _ddcci_monitors()
        val = None
        for h in handles:
            try:
                lo, cur, hi = DWORD(), DWORD(), DWORD()
                if val is None and dxva2.GetMonitorBrightness(h, byref(lo), byref(cur), byref(hi)):
                    span = max(1, hi.value - lo.value)
                    val = max(0, min(100, round(((cur.value - lo.value) / span) * 100)))
            finally:
                try:
                    dxva2.DestroyPhysicalMonitor(h)
                except Exception as exc:
                    _ = exc
        return val
    except Exception:
        return None


def _ddcci_brightness_set(level: int) -> bool:
    if os.name != "nt":
        return False
    try:
        from ctypes import byref
        from ctypes.wintypes import DWORD
        dxva2 = ctypes.windll.dxva2
        handles = _ddcci_monitors()
        ok_count = 0
        for h in handles:
            try:
                lo, cur, hi = DWORD(), DWORD(), DWORD()
                if dxva2.GetMonitorBrightness(h, byref(lo), byref(cur), byref(hi)):
                    target = int(lo.value + (hi.value - lo.value) * (level / 100.0))
                    if dxva2.SetMonitorBrightness(h, target):
                        ok_count += 1
            finally:
                try:
                    dxva2.DestroyPhysicalMonitor(h)
                except Exception as exc:
                    _ = exc
        return ok_count > 0
    except Exception:
        return False


def get_brightness_details():
    if os.name != "nt":
        return {"supported": False, "level": None, "backend": "", "reason": "Windows only"}
    now = time.time()
    if now - _BRIGHTNESS_CACHE["ts"] < 4.0 and _BRIGHTNESS_CACHE["supported"] is not None:
        return {
            "supported": bool(_BRIGHTNESS_CACHE["supported"]),
            "level": _BRIGHTNESS_CACHE["val"],
            "backend": _BRIGHTNESS_CACHE["backend"],
            "reason": _BRIGHTNESS_CACHE["reason"],
        }
    val = _wmi_brightness_get()
    if val is not None:
        _BRIGHTNESS_CACHE.update({"ts": now, "val": val, "supported": True, "backend": "wmi", "reason": ""})
        return {"supported": True, "level": val, "backend": "wmi", "reason": ""}
    ddcci_val = _ddcci_brightness_get()
    if ddcci_val is not None:
        _BRIGHTNESS_CACHE.update({"ts": now, "val": ddcci_val, "supported": True, "backend": "ddcci", "reason": ""})
        return {"supported": True, "level": ddcci_val, "backend": "ddcci", "reason": ""}
    reason = "Monitor does not expose WMI internal backlight or DDC/CI brightness."
    _BRIGHTNESS_CACHE.update({"ts": now, "val": None, "supported": False, "backend": "", "reason": reason})
    return {"supported": False, "level": None, "backend": "", "reason": reason}


def get_brightness():
    return get_brightness_details().get("level")


def set_brightness(level_0_100):
    if os.name != "nt":
        return False, "Brightness control requires Windows."
    level = max(0, min(100, int(level_0_100)))
    if _wmi_brightness_set(level):
        _BRIGHTNESS_CACHE.update({"ts": time.time(), "val": level, "supported": True, "backend": "wmi", "reason": ""})
        return True, f"Brightness set to {level}%."
    if _ddcci_brightness_set(level):
        _BRIGHTNESS_CACHE.update({"ts": time.time(), "val": level, "supported": True, "backend": "ddcci", "reason": ""})
        return True, f"External display brightness set to {level}% (DDC/CI)."
    return False, "Display brightness unavailable (monitor may have DDC/CI disabled in its OSD)."


def _analyze_screen_asked(question: str = ""):
    with screen_log.reason(f"you asked \"{(question or 'about the screen')[:60]}\"", "voice"):
        return vision.analyze_screen(question)


# ── Undo for PC changes (see undo.py) ─────────────────────────
def _volume_snapshot() -> dict:
    return {"level": get_volume(), "muted": get_mute()}


def _restore_volume(prev: dict) -> None:
    if prev.get("muted") is not None:
        set_mute(bool(prev["muted"]))
    if prev.get("level") is not None and not set_volume(int(prev["level"])):
        raise RuntimeError("Windows didn't accept the volume change.")


def _offer_volume_undo(before: dict, action: str, source: str = "user") -> None:
    if before.get("level") is None and before.get("muted") is None:
        return
    undo.offer("volume", action, _restore_volume, before, source=source)


def _offer_brightness_undo(before, action: str, source: str = "user") -> None:
    if before is None:
        return

    def _restore(prev: dict) -> None:
        ok, msg = set_brightness(int(prev["level"]))
        if not ok:
            raise RuntimeError(msg)

    undo.offer("brightness", action, _restore, {"level": before}, source=source)


def _offer_bluetooth_undo(before, action: str, source: str = "user") -> None:
    if before is None:
        return

    def _restore(prev: dict) -> None:
        ok, msg = set_bluetooth_enabled(bool(prev["on"]))
        if not ok:
            raise RuntimeError(msg)

    undo.offer("bluetooth", action, _restore, {"on": bool(before)}, source=source)


def _proc_exe(p) -> str:
    try:
        return p.exe() or ""
    except Exception:
        return ""


def _offer_reopen(name: str, paths: list, source: str = "user") -> None:
    paths = [x for x in paths if x]
    if not paths:
        return
    undo.offer(f"close:{name.lower()}", f"Closed {name}", lambda prev: undo.relaunch(prev["paths"]),
               {"paths": paths}, source=source)


def get_radios_status() -> dict:
    """Inspect real Windows Wi-Fi and Bluetooth radio states via WinRT Radios API."""
    if os.name != "nt":
        return {"supported": False, "radios": [], "bluetoothOn": None, "wifiOn": None}
    try:
        from winrt.windows.devices.radios import Radio
        import asyncio

        async def _q():
            rs = await asyncio.wait_for(Radio.get_radios_async(), timeout=1.8)
            items = []
            bt = None
            wf = None
            for r in rs:
                k_val = int(getattr(r, "kind", 0))
                s_val = int(getattr(r, "state", 0))
                kind = "wifi" if k_val == 1 else "bluetooth" if k_val == 3 else "other"
                state = "on" if s_val == 1 else "off" if s_val == 2 else "disabled" if s_val == 3 else "unknown"
                if kind == "bluetooth":
                    bt = state == "on"
                elif kind == "wifi":
                    wf = state == "on"
                items.append({"name": str(getattr(r, "name", "") or kind), "kind": kind, "state": state})
            return {"supported": True, "radios": items, "bluetoothOn": bt, "wifiOn": wf}

        return media_mod._run_coro(_q(), timeout=2.5)
    except Exception as exc:
        return {"supported": False, "radios": [], "bluetoothOn": None, "wifiOn": None, "reason": str(exc)}


def set_bluetooth_enabled(enabled: bool) -> tuple[bool, str]:
    """Toggle Windows Bluetooth radio cleanly via WinRT Radio API."""
    if os.name != "nt":
        return False, "Bluetooth control requires Windows."
    try:
        from winrt.windows.devices.radios import Radio, RadioState
        import asyncio

        async def _set():
            await asyncio.wait_for(Radio.request_access_async(), timeout=2.0)
            rs = await asyncio.wait_for(Radio.get_radios_async(), timeout=2.0)
            target = RadioState.ON if enabled else RadioState.OFF
            found = False
            for r in rs:
                if int(getattr(r, "kind", 0)) == 3:  # Bluetooth
                    found = True
                    await asyncio.wait_for(r.set_state_async(target), timeout=2.0)
            return found

        ok = bool(media_mod._run_coro(_set(), timeout=3.0))
        if ok:
            return True, f"Bluetooth turned {'on' if enabled else 'off'}."
        return False, "No Bluetooth radio found on this PC."
    except Exception as exc:
        return False, f"Bluetooth toggle failed: {exc}"


def sleep_workstation_native() -> tuple[bool, str]:
    """Sleep the PC (power.sleep: returns right away, suspends a moment later)."""
    return power.sleep()


def get_system_capabilities() -> dict:
    """Real live OS/hardware capability readiness for Hardware Control & Settings."""
    vol = get_volume()
    mute = get_mute()
    bright = get_brightness_details()
    radios = get_radios_status()
    sessions = media_mod.get_sessions_summary()
    hw = getattr(config, "HARDWARE_PROFILE", {}) or {}
    if not hw or hw.get("gpu") == "Integrated Graphics" or hw.get("display") == "unknown":
        try:
            import hardware_detect
            hw = hardware_detect.detect_hardware()
            config.HARDWARE_PROFILE = hw
        except Exception:
            pass
    try:
        import wifi_security
        # Only the current connection is needed here; the full profile export is slow.
        wifi = {"connection": wifi_security.current_connection()} if wifi_security.is_supported() else {}
    except Exception as exc:
        wifi = {"ok": False, "error": str(exc)}
    bat = None
    try:
        b = psutil.sensors_battery() if psutil else None
        if b:
            bat = {"present": True, "percent": round(b.percent), "plugged": bool(b.power_plugged)}
        else:
            bat = {"present": False, "reason": "Desktop AC power (no battery sensor)"}
    except Exception:
        bat = {"present": False}
    return {
        "ok": True,
        "hardware": hw,
        "volume": {"supported": vol is not None, "level": vol, "muted": mute, "backend": "pycaw" if PYCAW_OK else ""},
        "brightness": bright,
        "mediaSession": sessions,
        "radios": radios,
        "wifi": {
            "available": bool((wifi.get("connection") or wifi.get("current") or {}).get("ssid")),
            "ssid": (wifi.get("connection") or wifi.get("current") or {}).get("ssid") or "",
            "error": wifi.get("error") or "",
        },
        "battery": bat,
        "screenAwareness": bool(getattr(config, "ALLOW_SCREEN_AWARENESS", True)),
    }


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


def _strip_for_value(raw, anchors):
    """Pull the value after the first matching anchor word."""
    low = raw.lower()
    for a in anchors:
        i = low.find(a)
        if i >= 0:
            return raw[i + len(a):].strip(" :=,.\t\"'")
    return ""


APPLE_MUSIC_APP_ID = "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"
_apple_music_found = None


def apple_music_installed():
    """Whether the Apple Music app from the Microsoft Store is installed. Checked once."""
    global _apple_music_found
    if _apple_music_found is None:
        _apple_music_found = False
        if sys.platform == "win32":
            try:
                import winreg
                key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\Local Settings\Software\Microsoft"
                                     r"\Windows\CurrentVersion\AppModel\Repository\Packages")
                with key:
                    i = 0
                    while True:
                        try:
                            name = winreg.EnumKey(key, i)
                        except OSError:
                            break
                        if name.startswith("AppleInc.AppleMusicWin_"):
                            _apple_music_found = True
                            break
                        i += 1
            except OSError:
                pass
    return _apple_music_found


# When Apple Music last failed to start playing on its own. Windows gives no reliable way to
# press play in a freshly opened Apple Music, so after one failure KALKI stops reopening it.
_apple_autoplay_failed_at = 0.0
APPLE_RETRY_AFTER_S = 30 * 60


def _apple_recently_failed() -> bool:
    return time.time() - _apple_autoplay_failed_at < APPLE_RETRY_AFTER_S


def music_app():
    """Which app plays music: the MUSIC_APP setting, or on "auto" Spotify if it's connected,
    otherwise KALKI's own player ("youtube"), which can always start playback itself.

    Auto used to pick Apple Music whenever it was installed: every "play" opened it, waited,
    couldn't press play, and fell back anyway, so Apple Music kept popping up with nothing
    playing. Apple Music is now used only when chosen in Settings, and not again for 30 minutes
    after it failed to start."""
    choice = (getattr(config, "MUSIC_APP", "auto") or "auto").lower()
    if choice == "spotify" and spotify_mod.is_configured():
        return "spotify"
    if choice == "apple_music" and apple_music_installed() and not _apple_recently_failed():
        return "apple_music"
    if choice == "youtube":
        return "youtube"
    if spotify_mod.is_configured():
        return "spotify"
    return "youtube"


def _open_apple_music():
    """Launch the Apple Music app if installed via StartApps AppID, or website fallback."""
    if app_launcher.launch("apple music"):
        return
    if apple_music_installed():
        try:
            subprocess.Popen(["explorer.exe", "shell:AppsFolder\\" + APPLE_MUSIC_APP_ID])
            return
        except OSError as exc:
            _ = exc
    webbrowser.open("https://music.apple.com")


def _apple_music(query=None, wait_seconds=7.5):
    """Play music in Apple Music using GSMTC and real UI Automation Play/Shuffle clicking."""
    global _apple_autoplay_failed_at
    if query:
        term = urllib.parse.quote(query)
        try:
            if not apple_music_installed():
                raise OSError("not installed")
            os.startfile("musics://music.apple.com/search?term=" + term)  # opens in the Apple Music app
            time.sleep(3.2)
            if media_mod.play_app("AppleMusic") or media_mod.uia_play_app("Apple Music"):
                return f"Opened Apple Music and started '{query}'."
            _apple_autoplay_failed_at = time.time()
        except (OSError, AttributeError):
            webbrowser.open("https://music.apple.com/search?term=" + term)
        return f"Opened an Apple Music search for '{query}'. Pick a result to play it."
    if media_mod.play_app("AppleMusic") or media_mod.uia_play_app("Apple Music"):
        return "Playing Apple Music."
    _open_apple_music()
    deadline = time.time() + wait_seconds
    while time.time() < deadline:
        time.sleep(1.0)
        if media_mod.play_app("AppleMusic") is True:
            return "Opened Apple Music and started playing."
        if media_mod.uia_play_app("Apple Music"):
            return "Opened Apple Music and started playing."
    _apple_autoplay_failed_at = time.time()
    return "Opened Apple Music. It didn't start playing on its own, so press play there."


def _normalize_open_target(raw: str) -> str:
    """Strip conversational articles and suffixes from an 'open ...' target."""
    s = str(raw or "").strip(" ,.!?\"'")
    for _ in range(3):
        updated = _re_local.sub(r"^(?:please|up|the|my|a|an)\s+", "", s, flags=_re_local.IGNORECASE).strip()
        if updated == s:
            break
        s = updated
    for _ in range(3):
        updated = _re_local.sub(
            r"\s+(?:website|site|page|app|application|program|software|please|for me|now|in browser|in the browser)$",
            "",
            s,
            flags=_re_local.IGNORECASE,
        ).strip()
        if updated == s:
            break
        s = updated
    return s.strip(" ,.!?\"'")


BRIEFING_PHRASES = frozenset((
    "morning brief", "morning briefing", "daily brief", "daily briefing", "brief me", "give me a brief",
    "give me my briefing", "my briefing", "read morning briefing", "read my briefing", "read the briefing",
    "what's my day", "what's my day like", "how does my day look", "brief me in",
))


def handle_local(text):
    """
    Returns (handled: bool, reply_text: str)
    If handled is True, server should NOT call the AI.

    Hinglish and Hindi commands ("awaaz 40 kar do", "notepad kholo", "चुप हो जाओ") are rewritten
    to the English command they mean (command_normalize.py). "<thing> bajao / kholo / band karo"
    is only tried when nothing handled the original words.
    """
    if not text:
        return False, ""
    import command_normalize
    rewritten = command_normalize.normalize(text)
    result = _handle_local_core(rewritten or text)
    if not result[0] and not rewritten:
        alt = command_normalize.fallback(text)
        if alt:
            alt_result = _handle_local_core(alt)
            if alt_result[0]:
                return alt_result
    return result


_BRIGHTNESS_SET = _re_local.compile(
    r"^(?:set\s+)?(?:the\s+)?(?:screen\s+|display\s+)?brightness\s+(?:to\s+|at\s+)?(\d{1,3})\s*(?:%|percent)?$"
    r"|^(?:set\s+)?(?:the\s+)?(?:screen\s+|display\s+)?brightness\s+(up|down)$"
    r"|^(increase|raise|decrease|lower|reduce|dim)\s+(?:the\s+)?(?:screen\s+|display\s+)?brightness$"
)


def _brightness_command(t):
    """'brightness 60', 'brightness up', 'lower the brightness': changes it and offers Undo."""
    m = _BRIGHTNESS_SET.match(t)
    if not m:
        return None
    before = get_brightness()
    if m.group(1):
        level = int(m.group(1))
    else:
        step = 15 if (m.group(2) == "up" or m.group(3) in ("increase", "raise")) else -15
        if before is None:
            return True, "I can't read this display's brightness, so I can't step it."
        level = int(before) + step
    level = max(0, min(100, level))
    ok, msg = set_brightness(level)
    if ok:
        _offer_brightness_undo(before, f"Set the brightness to {level}%")
    return True, msg


def _handle_local_core(text):
    if not text:
        return False, ""
    import clipboard_mod, cybertools
    import notes as notesmod
    t = text.lower().strip()
    raw = text.strip()
    # Ordinary sentences or multi-action / companion / screen requests go to the AI orchestrator.
    if not STATE.get("pending_note_capture") and command_intent.is_conversation(raw):
        return False, ""
    import orchestrator
    if not STATE.get("pending_note_capture") and orchestrator.has_compound_or_orchestrated_intent(raw):
        if _has_own_cloud_key() or cloud_ai.configured() or pick_ollama_model():
            return False, ""
        # Deterministic offline multi-action fallback
        cards_done = []
        replies = []
        if any(w in t for w in ("music", "song", "play", "playlist")):
            import music_taste, yt_resolver
            clean_q = yt_resolver.normalize_music_query(t, augment=False)
            plain_q = _re_local.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", clean_q, flags=_re_local.IGNORECASE).strip()
            if not plain_q or plain_q.lower() in ("music", "song", "songs", "track", "tracks", "audio", "playlist", "something"):
                clean_q = music_taste.pick_generic_query()
            tr = orchestrator.play_builtin(query=clean_q)
            _note_tool("play_music", {"query": tr.get("title", "music")}, "done")
            replies.append(f"Playing {tr['title']}.")
            cards_done.append("music")
        if any(w in t for w in ("dance", "celebrate", "wave", "stretch", "pet", "companion")):
            pose = "celebrate" if "celebrate" in t else "wave" if "wave" in t else "stretch" if "stretch" in t else "dance"
            orchestrator.companion_perform(pose=pose, message="On it!")
            _note_tool("companion_perform", {"pose": pose}, "done")
            replies.append(f"Companion is {pose}ing.")
            cards_done.append("pet")
        if cards_done:
            return True, " ".join(replies)
    reply = commands_chat.pc_command(t, WORKSPACE_DIR)
    if reply is not None:
        return True, reply

    pending_result = _consume_confirmation(t)
    if pending_result is not None:
        return pending_result

    if STATE.get("joke_offer_pending"):
        if t in ("yes", "yeah", "yep", "sure", "ok", "okay", "haan", "ha",
                 "tell me", "tell me a joke", "go on", "do it"):
            STATE["joke_offer_pending"] = False
            return True, fetch_online_joke()
        if t in ("no", "nope", "nah", "not now", "later", "chup", "stop"):
            STATE["joke_offer_pending"] = False
            return True, _rnd.choice([
                "Alright, no joke.",
                "Fine, serious mode.",
                "Saved you from my comedy.",
            ])

    # ════════════════════════════════════════════════════
    # STOP — interrupt KALKI speaking
    # ════════════════════════════════════════════════════
    if t in ("stop", "stop talking", "shut up", "quiet", "be quiet",
             "silence", "shush", "cancel", "stop it", "enough"):
        stop_speaking()
        return True, ""

    # ════════════════════════════════════════════════════
    # FOCUS + PERSONAL PLANNING (local and deterministic)
    # ════════════════════════════════════════════════════
    if t in BRIEFING_PHRASES:
        speak("One moment.")
        return True, briefing.current()["text"]

    if t in ("plan my day", "daily plan", "plan the day"):
        return True, _daily_plan_reply()

    if t in ("what needs my attention", "attention brief", "what needs attention", "anything urgent"):
        return True, _attention_reply()

    # Timers come before Focus and music: "how much time is left" means the timer when one is running,
    # and "stop the timer" isn't a music command.
    # "Undo that" puts back the most recent change KALKI made (volume, brightness, closed app...).
    undo_reply = undo.voice_undo(t)
    if undo_reply is not None:
        return True, undo_reply

    import timers as _timers
    result = _timers.timer_command(t)
    if result is not None:
        return result

    reply = focus.command(t)
    if reply is not None:
        return True, reply

    result = _brightness_command(t)
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # SMALL TALK & PERSONALITY (instant, no API call)
    # ════════════════════════════════════════════════════
    try:
        import tools as _tools
        _tool_names = [f["function"]["name"] for f in _tools.TOOLS_SCHEMA]
    except Exception:
        _tool_names = []
    reply = commands_chat.smalltalk_command(t, tools=_tool_names, modes=list(workflows.MODES.keys()), spice=_maybe_spicy)
    if reply is not None:
        return True, reply

    if t in ("tell me a joke", "tell a joke", "joke", "make me laugh",
             "say something funny", "another joke"):
        STATE["joke_offer_pending"] = False
        return True, fetch_online_joke()

    # Music and WhatsApp live in commands_media.py.
    import orchestrator as _orch_local
    _media_deps = {
        "spotify": spotify_mod, "media": media_mod, "open_url": webbrowser.open,
        "set_volume": set_volume, "open_apple_music": _open_apple_music,
        "music_app": music_app, "apple_music": _apple_music,
        "play_builtin": _orch_local.play_builtin,
    }
    # Liked songs, playlists by name, "what was that song?" and the queue come before "play <anything>".
    import music_lists
    import music_taste as _taste_local
    lib = music_lists.library_command(t, {
        "now_playing": lambda: (lambda b: b if b and b.get("status") == "Playing" else media_mod.now_playing_json())(_orch_local.current_builtin_track()),
        "play_list": _orch_local.play_list, "playlists": _orch_local.load_playlists,
        "save_playlists": _orch_local.save_playlists, "resolve": _orch_local.resolve_builtin_track,
        "set_feedback": _taste_local.set_feedback, "queue": _orch_local.current_queue_state,
    })
    if lib is not None:
        return lib
    result = (commands_media.music_command(t, _media_deps)
              or commands_media.whatsapp_command(t, raw, whatsapp_mod, _queue_confirmation))
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # NOTES
    # ════════════════════════════════════════════════════
    reply = commands_productivity.notes_command(t, raw)
    if reply is not None:
        return True, reply

    result = commands_media.youtube_command(t, raw, ytdl, speak)
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # WORKFLOW MODES (fuzzy match — handles STT mishearings)
    # ════════════════════════════════════════════════════
    # Explicit commands must win over fuzzy mode-matching. A URL, a domain, or a
    # clear action verb means "do this command", not "enter a mode" — otherwise
    # "scan ctf.example.com" wrongly triggers CTF mode.
    _explicit = ("://" in t
                 or _re_local.search(r"\b[a-z0-9][a-z0-9-]*\.[a-z]{2,}\b", t)
                 or _re_local.search(
                     r"^(scan|analyz|analys|inspect|audit|play|open|remind|"
                     r"download|decode|encode|hash|crack|watch|search|send|add|"
                     r"show|set|take|lookup|find|check|what|when|where|who|how)\b",
                     t))
    mode_matched = None if _explicit else workflows.find_mode(t)
    if mode_matched:
        def _run_workflow():
            res = workflows.run_mode(
                mode_matched,
                speak_fn=speak,
                set_volume_fn=set_volume,
                open_url_fn=webbrowser.open,
                trigger_type="voice",
                # "restart gaming mode" / "run focus mode again" runs it even if it's still on
                force=bool(_re_local.search(r"^(restart|rerun|re-run)\b|\bagain\b", t)),
            )
            msg = str(res.get("message") or res.get("error") or f"Started {mode_matched}.")
            return bool(res.get("ok")), msg
        if workflows.requires_confirmation(mode_matched):
            return _queue_confirmation(
                f"Run the workflow {mode_matched}", _run_workflow
            )
        return _run_workflow()

    # ════════════════════════════════════════════════════
    # WEB VULNERABILITY SCAN (authorized, non-destructive)
    # ════════════════════════════════════════════════════
    scan_intent = (any(k in t for k in ("scan", "vulnerab", "audit",
                                        "security", "secure", "analyz", "analys",
                                        "inspect", "deep scan"))
                   or ("bug" in t and any(w in t for w in
                       ("site", "website", "page", "url", "web"))))
    # Deep = drive a real headless browser (DevTools-level: all loaded files,
    # rendered DOM, cookies, storage). Triggered by analyze/inspect/deep/"all".
    deep = deepscan.available() and any(k in t for k in (
        "analyz", "analys", "inspect", "deep", "all the vuln", "all vulnerab",
        "everything", "inside file", "find all", "all the file"))
    target = None
    # "scan THIS website / find vulnerabilities on this page / scan the current tab"
    if scan_intent and _re_local.search(
            r"\b(this|current|the)\s+(web\s*site|website|site|page|web\s*page|tab|url)\b",
            t, _re_local.IGNORECASE):
        target = browser_url.get_active_url()
        if not target:
            return True, ("I couldn't read your browser's address bar"
                          f"{_owner_addr()}. Say scan, then the website name.")
    if target is None:
        m = _re_local.search(
            r"(?:scan|audit|security\s*scan|check|analy\w+|inspect|find\s+(?:vulnerabilit|bug|issue)\w*\s+(?:in|on|of))"
            r"\s+(?:the\s+)?(?:website\s+|site\s+|web\s*site\s+|url\s+)?"
            r"([a-z0-9.\-]+\.[a-z]{2,}(?:/\S*)?|https?://\S+)"
            r"(?:\s+for\s+(?:vulnerabilit|bug|issue|security)\w*)?",
            t, _re_local.IGNORECASE,
        )
        if not m:
            m = _re_local.search(
                r"(?:is\s+)?([a-z0-9.\-]+\.[a-z]{2,}|https?://\S+)\s+"
                r"(?:secure|vulnerable|safe)\b",
                t, _re_local.IGNORECASE,
            )
        if m and scan_intent:
            target = m.group(1).strip().rstrip(".?!")
    if target:
        host = target.replace("https://", "").replace("http://", "").split("/")[0]
        try:
            if deep:
                speak(f"Deep-inspecting {host}{_owner_addr()}. Loading it in "
                      f"a real browser and reading every file — give me a moment.")
                result = deepscan.deep_scan(target)
                spoken = _clean_title_punct(deepscan.summarize(result, getattr(config, "OWNER_TITLE", "")))
            else:
                speak(f"Scanning {host} now{_owner_addr()}. Give me a minute: encryption, "
                      f"exposed files, cookies, and injection points.")
                result = webscan.scan(target)
                spoken = _clean_title_punct(webscan.summarize_for_speech(result, getattr(config, "OWNER_TITLE", "")))
                if result.get("source_path"):
                    spoken += " Source code saved too."
        except Exception as e:
            return True, f"Scan failed{_owner_addr()}: {e}"
        STATE["last_scan"] = result
        if result.get("files_dir"):
            spoken += f" I saved all {result.get('resource_count', 0)} loaded files."
        # Always drop a copy on the Desktop.
        if copy_scan_to_desktop(result):
            spoken += " A copy is on your Desktop."
        # Append the full report fenced: clean_for_speech strips fenced blocks,
        # so the voice says only the summary while the HUD shows every finding.
        report_txt = ""
        try:
            if result.get("report_path"):
                with open(result["report_path"], "r", encoding="utf-8") as fh:
                    report_txt = fh.read()
        except OSError as e:
            log(f"couldn't read the scan report: {e}")
        if report_txt:
            return True, f"{spoken}\n\n```\n{report_txt}\n```"
        return True, spoken

    result = commands_desktop.clipboard_and_sites_command(t, raw, {
        "clipboard": clipboard_mod, "watchdog": watchdog, "browser_url": browser_url, "speak": speak})
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # MORNING SECURITY BRIEF
    # ════════════════════════════════════════════════════
    if t in ("security brief", "security briefing", "cyber security brief"):
        speak(f"Pulling your briefing{_owner_addr()}. One moment.")
        return True, build_security_brief()

    # Defensive attack-surface brief: passive DNS, headers, TLS, and quick ports.
    surface_intent = any(k in t for k in (
        "attack surface", "surface brief", "exposure brief", "defensive recon",
        "cyber brief", "threat brief", "security posture"))
    if surface_intent:
        target = None
        if _re_local.search(
                r"\b(this|current|the)\s+(web\s*site|website|site|page|tab|url)\b",
                t, _re_local.IGNORECASE):
            target = browser_url.get_active_url()
            if not target:
                return True, ("I couldn't read your browser's address bar"
                              f"{_owner_addr()}. Say attack surface, then the domain.")
        if not target:
            m = _re_local.search(
                r"(?:attack\s+surface|surface\s+brief|exposure\s+brief|"
                r"defensive\s+recon|cyber\s+brief|threat\s+brief|"
                r"security\s+posture)(?:\s+(?:for|of|on))?\s+"
                r"([a-z0-9.\-]+\.[a-z]{2,}(?:/\S*)?|https?://\S+)",
                t, _re_local.IGNORECASE)
            if m:
                target = m.group(1).strip().rstrip(".?!")
        if not target:
            return True, f"Give me a domain for the surface brief{_owner_addr()}."
        include_subs = any(k in t for k in ("deep", "full", "subdomain", "everything"))
        host = target.replace("https://", "").replace("http://", "").split("/")[0]
        speak(f"Building a passive attack-surface brief for {host}{_owner_addr()}.")
        result = cybertools.attack_surface_brief(
            target,
            include_subdomains=include_subs,
            timeout=getattr(config, "CYBER_SCAN_TIMEOUT_SEC", 0.45),
        )
        spoken = _clean_title_punct(cybertools.summarize_attack_surface(result, getattr(config, "OWNER_TITLE", "")))
        return True, f"{spoken}\n\n```\n{cybertools.render_attack_surface(result)}\n```"

    result = commands_desktop.capture_command(t, text, STATE, {
        "notes": notesmod, "memory": semantic_memory.memory, "clipboard": clipboard_mod, "log": log})
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # CYBER: CVE, subdomain, reverse shell, github dorks
    # ════════════════════════════════════════════════════
    m = _re_local.search(
        r"(?:lookup|search|find|tell me about)\s+(cve[-\s]?\d{4}[-\s]?\d{4,})",
        t, _re_local.IGNORECASE,
    )
    if m:
        cve_id = m.group(1).upper().replace(" ", "-")
        r = cybertools.cve_lookup(cve_id)
        if "error" in r:
            return True, f"CVE lookup failed: {r['error']}"
        return True, (f"{r['id']}, severity {r.get('severity','?')}, "
                      f"score {r.get('score','?')}. {r['summary'][:300]}")

    if t in ("recent critical cves", "latest critical cves",
             "any new critical cves", "critical cves"):
        r = cybertools.recent_critical_cves(limit=4)
        if isinstance(r, dict) and "error" in r:
            return True, f"CVE feed error: {r['error']}"
        lines = [f"{c['id']}: {c['summary'][:160]}" for c in r]
        return True, ". Next: ".join(lines) if lines else "No new critical CVEs."

    m = _re_local.search(
        r"(?:find|enumerate|enum|list)\s+subdomains?\s+(?:of\s+|for\s+)?(\S+)",
        t, _re_local.IGNORECASE,
    )
    if m:
        domain = m.group(1).strip().lstrip("https://").lstrip("http://").rstrip("/")
        r = cybertools.subdomain_enum(domain, limit=30)
        if "error" in r:
            return True, f"Subdomain enum failed: {r['error']}"
        return True, (f"Found {r['count']} subdomains for {domain}. "
                      f"Top: {', '.join(r['subdomains'][:6])}")

    # "reverse shell python 10.10.14.5 4444"
    m = _re_local.match(
        r"(?:generate\s+|make\s+|give\s+me\s+)?reverse\s+shell\s+"
        r"(\w+)\s+(\S+)\s+(\d+)$",
        t, _re_local.IGNORECASE,
    )
    if m:
        return True, "Reverse shell payload generation is disabled in KALKI for endpoint defense compliance."

    # "github dorks for X"
    m = _re_local.search(
        r"github\s+dorks?\s+(?:for\s+)?(.+)$", t, _re_local.IGNORECASE)
    if m:
        target = m.group(1).strip()
        dorks = cybertools.github_dorks(target)
        return True, f"{len(dorks)} dorks generated for {target}. First: {dorks[0]['name']}."

    # ════════════════════════════════════════════════════
    # TASKS
    # ════════════════════════════════════════════════════
    reply = commands_productivity.tasks_command(t, raw)
    if reply is not None:
        return True, reply
    # ════════════════════════════════════════════════════
    # REMINDERS  ("remind me to X in 10 minutes" / "at 5pm")
    # ════════════════════════════════════════════════════
    reply = commands_productivity.reminders_command(t, raw)
    if reply is not None:
        return True, reply

    # ════════════════════════════════════════════════════
    # MAIL
    # ════════════════════════════════════════════════════
    reply = commands_chat.mail_command(t, mailmod)
    if reply is not None:
        return True, reply

    # PC control and clipboard coding live in commands_desktop.py.
    result = commands_desktop.pc_control_command(t, {
        "lock": lambda: ctypes.windll.user32.LockWorkStation(), "queue": _queue_confirmation,
        "clipboard": clipboard_mod,
        "fix_code": lambda prompt: ask_ai([{"role": "user", "content": prompt}])})
    if result is not None:
        return result

    # ── GITHUB & SHODAN ──
    if t in ("check my github", "check github", "any github notifications", "github notifications", "read my github"):
        return True, github_mod.check_notifications(limit=5)
    
    if t.startswith("scan ip ") or t.startswith("shodan scan ip "):
        ip = t.replace("shodan scan ip ", "").replace("scan ip ", "").strip()
        return True, shodan_mod.scan_ip(ip)

    # Calendar, microphone and "who am I" live in commands_assistant.py.
    reply = (commands_assistant.calendar_command(t) or commands_assistant.listener_command(t, STATE)
             or commands_assistant.owner_command(t, load_memory))
    if reply is not None:
        return True, reply

    result = commands_private.vault_command(t, raw, {
        "vault": vault, "copy_briefly": _copy_secret_briefly, "queue": _queue_confirmation,
        "random_password": cybertools.random_password})
    if result is not None:
        return result

    result = commands_private.screen_command(t, raw, {
        "analyze_screen": _analyze_screen_asked, "ask": lambda messages: ask_ai(messages)})
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # HASH / CRYPTO
    # ════════════════════════════════════════════════════
    # "md5 of X" / "sha256 of X"
    m = _re_local.search(r"^(md5|md4|sha1|sha224|sha256|sha384|sha512|ntlm)\s+of\s+(.+)$",
                          t, flags=_re_local.IGNORECASE)
    if m:
        algo, payload = m.group(1), raw.split(None, 2)[2]
        h = cybertools.hash_text(payload, algo)
        return True, f"{algo.upper()}: {h}"

    # "hash X with sha256"
    m = _re_local.search(r"^hash\s+(.+?)\s+with\s+(md5|sha1|sha256|sha512|ntlm)$",
                          t, flags=_re_local.IGNORECASE)
    if m:
        return True, f"{m.group(2).upper()}: {cybertools.hash_text(m.group(1), m.group(2))}"

    # "identify hash X"
    m = _re_local.search(r"identify(?:\s+the)?\s+hash\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        guesses = cybertools.identify_hash(m.group(1))
        return True, f"Possible hash types: {', '.join(guesses)}."

    # "crack hash X" / "crack this hash X"
    m = _re_local.search(r"crack(?:\s+this)?\s+hash\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        h = m.group(1)
        result = cybertools.crack_hash_dict(h)
        if "password" in result:
            return True, (f"Cracked. {result['algo']} → {result['password']}. "
                          f"Tried {result['tried']} words.")
        if "error" in result:
            return True, f"Crack failed: {result['error']}"
        return True, f"Not in wordlist after {result.get('tried',0)} tries."

    # ════════════════════════════════════════════════════
    # ENCODE / DECODE
    # ════════════════════════════════════════════════════
    m = _re_local.search(r"^(?:encode|encoded?\s+as)\s+(\S+)\s+(.+)$", t, flags=_re_local.IGNORECASE)
    if m:
        fmt, payload = m.group(1), raw.split(None, 2)[2]
        try: return True, f"{fmt}: {cybertools.encode(payload, fmt)}"
        except Exception as e: return True, f"Encode failed: {e}"

    m = _re_local.search(r"^(base64|hex|url|rot13|morse|binary)\s+(?:encode\s+)?(.+)$",
                          t, flags=_re_local.IGNORECASE)
    if m:
        fmt, payload = m.group(1), raw.split(None, 1)[1].split(None, 1)
        if len(payload) > 1:
            try: return True, f"{fmt}: {cybertools.encode(payload[1], fmt)}"
            except Exception: pass

    m = _re_local.search(r"^decode\s+(\S+)\s+(.+)$", t, flags=_re_local.IGNORECASE)
    if m:
        fmt, payload = m.group(1), raw.split(None, 2)[2]
        try: return True, f"Decoded: {cybertools.decode(payload, fmt)}"
        except Exception as e: return True, f"Decode failed: {e}"

    # ════════════════════════════════════════════════════
    # NETWORK / RECON
    # ════════════════════════════════════════════════════
    m = _re_local.search(r"^(?:port\s*scan|scan\s+ports?\s+on)\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        host = m.group(1)
        ports = cybertools.port_scan(host)
        if not ports: return True, f"No common ports open on {host}."
        return True, f"Open ports on {host}: {', '.join(str(p) for p in ports)}."

    m = _re_local.search(r"^(?:dns|resolve|ip\s+of)\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        r = cybertools.dns_lookup(m.group(1))
        if "ip" in r: return True, f"{r['host']} resolves to {r['ip']}."
        return True, f"DNS lookup failed: {r.get('error','unknown')}"

    if t in ("what's my ip", "what is my ip", "my ip", "my public ip", "public ip"):
        return True, f"Your public IP is {cybertools.public_ip()}."

    if t in ("ip info", "ipinfo", "where am i"):
        info = cybertools.ip_info()
        if "error" in info: return True, f"IP info failed: {info['error']}"
        return True, (f"You appear to be in {info.get('city','?')}, "
                      f"{info.get('region','?')}, {info.get('country_name','?')}. "
                      f"ISP: {info.get('org','?')}. IP: {info.get('ip','?')}.")

    m = _re_local.search(r"^(?:headers?\s+(?:for|of)|http\s+headers?\s+for?)\s+(\S+)",
                          t, flags=_re_local.IGNORECASE)
    if m:
        r = cybertools.http_headers(m.group(1))
        if "error" in r: return True, f"Header fetch failed: {r['error']}"
        srv = r["headers"].get("Server", "?")
        return True, f"{r['url']} → {r['status']}. Server: {srv}. {len(r['headers'])} headers."

    m = _re_local.search(r"^ping\s+(\S+)$", t, flags=_re_local.IGNORECASE)
    if m and command_intent.looks_like_host(m.group(1)):
        r = cybertools.ping(m.group(1))
        if "error" in r: return True, f"Ping failed: {r['error']}"
        lines = [l for l in r["output"].splitlines() if "time" in l.lower() or "loss" in l.lower()]
        return True, "Ping: " + " | ".join(lines[:3]) if lines else "Ping complete."

    # ════════════════════════════════════════════════════
    # WIFI (own networks)
    # ════════════════════════════════════════════════════
    if t in ("list wifi", "list my wifi", "wifi profiles", "saved wifi"):
        if not wifi_security.is_supported():
            return True, "Wi-Fi security is only available on Windows."
        names = [p.get("ssid") for p in wifi_security.export_profiles() if p.get("ssid")]
        if not names:
            return True, "There are no saved Wi-Fi networks on this PC."
        return True, f"Saved Wi-Fi networks: {', '.join(names[:15])}."

    if t in ("wifi check", "wifi audit", "audit wifi", "audit my wifi", "check wifi", "check my wifi",
             "wifi security", "is my wifi safe", "is my wifi secure"):
        return True, wifi_security.spoken_summary()

    if t in ("nearby wifi", "scan wifi", "scan for wifi", "wifi nearby", "wifi networks nearby"):
        result = wifi_security.scan_nearby()
        if not result.get("ok"):
            return True, result.get("error", "I couldn't scan for Wi-Fi networks.")
        reply = f"I can see {len(result['networks'])} Wi-Fi networks nearby."
        risky = [n["ssid"] for n in result["networks"] if n["risk"] in ("critical", "high") and n["ssid"]]
        if risky:
            reply += f" Weak or open: {', '.join(risky[:6])}."
        for item in result["impostors"][:2]:
            reply += " " + item["message"]
        return True, reply

    m = _re_local.search(r"wi-?fi\s+password(?:\s+(?:for|of))?\s+(.+)$", raw, flags=_re_local.IGNORECASE)
    if m:
        ssid = m.group(1).strip().strip("\"'")
        if not ask_native_permission(f"copy the saved password for Wi-Fi network '{ssid}'", always=True):
            return True, f"OK{_owner_addr(prefix=' ')}, I won't touch that password."
        result = wifi_security.reveal_password(ssid)
        if not result.get("ok"):
            return True, result.get("error", "I couldn't read that password.")
        add_activity(f"Copied the Wi-Fi password for {ssid}", "voice", kind="security")
        if _copy_secret_briefly(result["password"]):
            return True, (f"The password for {ssid} is on your clipboard{_owner_addr()}, and clears in a minute. "
                          "I never say passwords aloud.")
        return True, "I read it, but couldn't reach the clipboard. Open Security, then Wi-Fi, to view it."

    # ════════════════════════════════════════════════════
    # CODE — generate & optionally run
    # ════════════════════════════════════════════════════
    # "write/make a python script that ..." → generate, save
    # "write and run / run a python script that ..." → generate, save, RUN
    m = _re_local.search(
        r"^(?:make|write|create|generate)(?:\s+and\s+(?P<run>run|execute))?"
        r"\s+(?:a\s+)?(?P<lang>python|py|powershell|ps|batch|bat|js|node|javascript|html|bash)?"
        r"\s*(?:script|code|program)\s+(?:that|to|which)\s+(?P<task>.+)$",
        t, flags=_re_local.IGNORECASE,
    )
    if m:
        lang = (m.group("lang") or "python").lower()
        should_run = bool(m.group("run"))
        task = raw[-len(m.group("task")):].strip() if m.group("task") else raw
        try:
            code, raw_resp = coder.generate_code(ask_ai, task, lang=lang)
            path = coder.save_script(task.replace(" ", "_")[:30] or "script", code, lang)
            msg = f"Code saved to {os.path.basename(path)}."
            if should_run:
                def _run_generated():
                    out = coder.run_script(path, lang)
                    if "error" in out:
                        return True, f"Run error: {out['error']}"
                    stdout = (out.get("stdout") or "").strip()
                    short = stdout.splitlines()[-1][:200] if stdout else "no output"
                    return True, f"Exit {out['code']}. Output: {short}"
                return _queue_confirmation(
                    f"Run generated {lang} code", _run_generated
                )
            return True, msg
        except Exception as e:
            return True, f"Code generation failed: {e}"

    # "run this code: ..." / "execute python: ..."
    m = _re_local.search(
        r"^(?:run|execute)\s+(?:this\s+)?(?P<lang>python|py|powershell|ps|batch|bat)?"
        r"\s*(?:code|script)?\s*[:\-]\s*(?P<code>.+)$",
        raw, flags=_re_local.IGNORECASE | _re_local.DOTALL,
    )
    if m and len(m.group("code").strip()) > 4:
        lang = (m.group("lang") or "python").lower()
        code = m.group("code")
        def _run_inline():
            out = coder.run_inline(code, lang=lang)
            if "error" in out:
                return True, f"Run error: {out['error']}"
            short = ((out.get("stdout") or out.get("stderr") or "")
                     .strip().splitlines()[-1:] or ["no output"])[0]
            return True, f"Exit {out.get('code')}. Output: {short[:200]}"
        return _queue_confirmation(f"Run this {lang} code", _run_inline)

    # ── Time / Date ─────────────────────────────────────
    if "what time" in t or "current time" in t or t == "time":
        now = datetime.now().strftime("%I:%M %p").lstrip("0")
        return True, f"It is {now}{_owner_addr()}."

    if "what date" in t or "what's the date" in t or t == "date" or "today's date" in t:
        d = datetime.now().strftime("%A, %B %d, %Y")
        return True, f"Today is {d}{_owner_addr()}."

    if t in ("today", "what day is it", "what day"):
        d = datetime.now().strftime("%A")
        return True, f"It is {d}{_owner_addr()}."

    def _play_youtube_music_query(raw_q: str):
        import music_taste, orchestrator as _orch_yt, yt_resolver
        cleaned = _re_local.sub(r"^(?:play|listen\s+to|put\s+on|stream)\s+", "", raw_q.strip(), flags=_re_local.IGNORECASE)
        cleaned = _re_local.sub(r"\s+(?:on|via|from)\s+youtube(?:\s+music)?(?:\s+please)?$", "", cleaned, flags=_re_local.IGNORECASE)
        cleaned = _re_local.sub(r"\byoutube(?:\s+music)?\b", "", cleaned, flags=_re_local.IGNORECASE).strip()
        norm_q = yt_resolver.normalize_music_query(cleaned, augment=False)
        plain_q = _re_local.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", norm_q, flags=_re_local.IGNORECASE).strip()
        is_generic = not plain_q or plain_q.lower() in {"music", "song", "songs", "track", "tracks", "audio", "playlist", "something"}
        if is_generic:
            seed = music_taste.pick_generic_query()
            try:
                tr = _orch_yt.play_builtin(query=seed)
                return True, f"Playing {tr['title']} ({tr['artist']}) in KALKI Music{_owner_addr()}."
            except Exception:
                url = yt_resolver.resolve_youtube_music_url(seed)
                webbrowser.open(url)
                return True, f"Playing {seed} on YouTube{_owner_addr()}."
        play_q = norm_q or cleaned
        url = yt_resolver.resolve_youtube_music_url(play_q)
        webbrowser.open(url)
        return True, f"Playing {play_q} on YouTube{_owner_addr()}."

    # ── Play X on YouTube (must come BEFORE plain "open youtube") ──
    m = _re_local.match(
        r"^play\s+(.+?)\s+on\s+youtube(?:\s+music)?$", t, _re_local.IGNORECASE)
    if m:
        return _play_youtube_music_query(m.group(1).strip())

    # ── Open / Close app ────────────────────────────────
    _open_cmd = _re_local.match(
        r"^(?:(?:hey|hi|ok|okay|kalki|please|can\s+you|could\s+you|would\s+you)\s+)*open\s+(.+)$",
        t,
    )
    _open_non_cmd = bool(
        _open_cmd and _re_local.match(
            r"^(?:source\b|questions?\b|mind(?:ed)?\b|(?:a|an|the|this|that)\s+"
            r"(?:pr|pull\s+request|issue|ticket|branch|discussion|chapter|debate|conversation|topic|tab\s+about)\b)",
            _open_cmd.group(1).strip(),
        )
    )
    if _open_cmd and not _open_non_cmd:
        # Special folders
        if "open downloads" in t or t.endswith("downloads") and "open" in t:
            os.startfile(os.path.join(os.path.expanduser("~"), "Downloads"))
            return True, "Opening Downloads."
        if "open documents" in t:
            os.startfile(os.path.join(os.path.expanduser("~"), "Documents"))
            return True, "Opening Documents."
        if "open desktop" in t:
            os.startfile(os.path.join(os.path.expanduser("~"), "Desktop"))
            return True, "Opening Desktop."
        if "open pictures" in t:
            os.startfile(os.path.join(os.path.expanduser("~"), "Pictures"))
            return True, "Opening Pictures."
        if "open music" in t:
            os.startfile(os.path.join(os.path.expanduser("~"), "Music"))
            return True, "Opening Music."
        if "open videos" in t:
            os.startfile(os.path.join(os.path.expanduser("~"), "Videos"))
            return True, "Opening Videos."

        # What comes after "open"
        after = _normalize_open_target(_open_cmd.group(1))
        if not after:
            return True, "Open what?"

        # 0) Direct URL / domain first
        if after.startswith(("http://", "https://", "www.")):
            url = after if after.startswith("http") else "https://" + after
            webbrowser.open(url)
            return True, "Opening that link."
        if "." in after and " " not in after and not after.endswith(".") and not after.endswith(".exe"):
            webbrowser.open("https://" + after)
            return True, f"Opening {after}."

        # 1) Known web apps (before launcher so "open the youtube" never stalls on desktop search)
        for name in sorted(WEB_APPS.keys(), key=len, reverse=True):
            if after == name or after.startswith(name + " "):
                webbrowser.open(WEB_APPS[name])
                return True, f"Opening {name}{_owner_addr()}."

        # 2) Any installed app, found the way the Start menu finds it (Store apps included)
        opened = app_launcher.launch(after)
        if opened:
            def _dash_local_app(name=after):
                time.sleep(0.85)
                win = media_mod.find_app_window(name)
                if win:
                    _, (l, t_top, r, b), wtitle = win
                    events.publish("pet", {"pose": "dash", "targetRect": {"x": int(l), "y": int(t_top), "width": int(r - l), "height": int(b - t_top), "title": wtitle}})
            threading.Thread(target=_dash_local_app, daemon=True).start()
            return True, f"Opening {opened}."

        # 3) Native app map (best match — longest first)
        for name in sorted(APP_MAP.keys(), key=len, reverse=True):
            if after == name or after.startswith(name + " "):
                try:
                    target = APP_MAP[name]
                    if target.endswith(":"):  # a link like music:, not a program
                        os.startfile(target)
                    else:
                        subprocess.Popen([target])
                    return True, f"Opening {name}{_owner_addr()}."
                except Exception as e:
                    return True, f"I couldn't open {name}. {e}"

        # 4) Direct Windows Shell execution (open any installed app by name)
        clean_app = _re_local.sub(r"\b(app|application|program|software)\b", "", after).strip()
        if clean_app:
            if _open_app_by_name(clean_app):
                return True, f"Opening {clean_app}{_owner_addr()}."

        # 5) Fallback: Google search for what they said
        webbrowser.open(f"https://www.google.com/search?q={urllib.parse.quote(after)}")
        return True, f"Searching for {after}{_owner_addr()}."

    if t.startswith("close "):
        target = t.replace("close ", "").strip()
        exe = APP_MAP.get(target, target if target.endswith(".exe") else target + ".exe")
        if psutil:
            killed = 0
            paths = []
            for p in psutil.process_iter(["name"]):
                try:
                    if p.info["name"] and p.info["name"].lower() == exe.lower():
                        paths.append(_proc_exe(p))
                        p.kill()
                        killed += 1
                except Exception:
                    pass
            if killed:
                _offer_reopen(target, paths, "voice")
                return True, f"Closed {target}{_owner_addr()}."
            return True, f"{target} was not running."
        return True, "Process control unavailable."

    # ── Volume ──────────────────────────────────────────
    step = commands_media.volume_step(t)
    if step:
        current = get_volume()
        if current is None:
            return True, "I couldn't read the volume on this PC."
        lvl = max(0, min(100, current + step))
        before = _volume_snapshot()
        if get_mute() and step > 0:
            set_mute(False)
        if set_volume(lvl):
            _offer_volume_undo(before, f"Turned the volume {'up' if step > 0 else 'down'} to {lvl}%", "voice")
            return True, f"Volume {'up' if step > 0 else 'down'} to {lvl} percent{_owner_addr()}."
        return True, "I couldn't change the volume."
    if t.startswith("volume") or "set volume" in t:
        digits = "".join(c for c in t if c.isdigit())
        if digits:
            lvl = int(digits)
            before = _volume_snapshot()
            if 0 <= lvl <= 100 and set_volume(lvl):
                _offer_volume_undo(before, f"Set the volume to {lvl}%", "voice")
                return True, f"Volume set to {lvl} percent{_owner_addr()}."
        return True, "Please specify a volume between zero and one hundred."

    if t == "mute" or "mute audio" in t or "mute the volume" in t:
        before = _volume_snapshot()
        set_mute(True)
        _offer_volume_undo(before, "Muted the PC", "voice")
        return True, "Muted."
    if t == "unmute" or "unmute audio" in t:
        before = _volume_snapshot()
        set_mute(False)
        _offer_volume_undo(before, "Unmuted the PC", "voice")
        return True, "Unmuted."

    # ── Screenshot ──────────────────────────────────────
    if "screenshot" in t or "screen shot" in t:
        if ImageGrab is None:
            return True, "Pillow is not installed yet."
        desktop = os.path.join(os.path.expanduser("~"), "Desktop")
        fname = "screenshot_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".png"
        path = os.path.join(desktop, fname)
        try:
            img = ImageGrab.grab()
            with screen_log.reason("you asked for a screenshot", "voice"):
                screen_log.note_capture(kind="file")
            img.save(path)
            return True, f"Screenshot saved to your desktop{_owner_addr()}."
        except Exception as e:
            return True, f"Screenshot failed. {e}"

    # ── Lock / Sleep / Restart / Shutdown ──────────────
    # Natural phrasing ("put my computer on sleep", "shut down my laptop")
    # varies a lot more than a handful of exact phrases can cover. If none of
    # these match, the message falls through to the chat LLM — which has no
    # tool to actually run these, so it just talks about doing it. Matching
    # on verb + PC-ish noun (or a bare one-word command) covers this properly.
    _PC_NOUNS = ("pc", "computer", "laptop", "system", "machine")

    def _power_cmd(t, verbs):
        if t in verbs:
            return True
        return any(v in t for v in verbs) and any(n in t for n in _PC_NOUNS)

    # "Cancel shutdown" must be checked first: it contains "shutdown" too.
    if _re_local.search(r"\b(cancel|abort|stop|undo)\b.*\b(shut ?down|restart|reboot|turn(?:ing)? off|power(?:ing)? off)\b", t):
        return True, power.cancel()[1]

    if _power_cmd(t, ("lock", "lock screen")):
        return _queue_confirmation("Lock your PC", power.lock)

    if _power_cmd(t, ("sleep", "hibernate")):
        return _queue_confirmation("Put your PC to sleep", power.sleep)

    if _power_cmd(t, ("restart", "reboot")):
        return _queue_confirmation("Restart your PC", power.restart)

    if _power_cmd(t, ("shutdown", "shut down", "turn off", "power off")):
        return _queue_confirmation("Shut down your PC", power.shutdown)

    # ── Battery / System info ──────────────────────────
    _battery_cmd = (
        t in ("battery", "battery?", "battery status", "battery level", "battery percentage", "battery percent", "check battery", "check my battery")
        or bool(_re_local.fullmatch(
            r"(?:(?:what(?:'s|\s+is)|how(?:'s|\s+is|\s+much)|check|show|tell\s+me)\s+)?"
            r"(?:my\s+|the\s+|this\s+)?(?:laptop\s+|pc\s+|system\s+|computer\s+)?"
            r"battery(?:\s+(?:level|status|percent|percentage|left|remaining))?\??",
            t,
        ))
    )
    if _battery_cmd:
        if not psutil:
            return True, "psutil is not installed."
        b = psutil.sensors_battery()
        if b is None:
            return True, "No battery detected."
        plug = "plugged in" if b.power_plugged else "on battery"
        return True, f"Battery is at {int(b.percent)} percent and {plug}{_owner_addr()}."

    if "system info" in t or "system status" in t or t == "status":
        if not psutil:
            return True, "psutil is not installed."
        cpu = psutil.cpu_percent(interval=0.4)
        ram = psutil.virtual_memory().percent
        disk = psutil.disk_usage(os.path.abspath(os.sep)).percent
        b = psutil.sensors_battery()
        batt = f" Battery {int(b.percent)} percent." if b else ""
        return True, f"CPU at {cpu} percent. Memory at {ram} percent. Disk at {disk} percent.{batt}"

    # ── Weather (free wttr.in) ─────────────────────────
    weather = _re_local.fullmatch(r"(?:what(?:'s| is) the )?weather(?: (?:today|now|like|outside))?(?: in (.+?))?\??", t)
    if weather:
        w = fetch_weather_line(location=weather.group(1) or "")
        if w:
            return True, f"{w}{_owner_addr()}."
        return True, "I couldn't reach the weather service."

    # ── Search ─────────────────────────────────────────
    # "google X" → open Google; "search the web for X" / "look up X" → handled by AI w/ injected context
    if t.startswith("google "):
        q = t[len("google "):].strip()
        if q:
            webbrowser.open(f"https://www.google.com/search?q={urllib.parse.quote(q)}")
            return True, f"Opening Google results for {q}."

    # Quick web look-ups (return summary spoken aloud, no AI cost)
    if t.startswith("define ") or t.startswith("definition of "):
        q = t.split(" ", 1)[1] if t.startswith("define ") else t[len("definition of "):]
        q = q.strip()
        try:
            data = web_search(q + " definition", n=3)
            ab = (data.get("abstract") or "").strip()
            if ab:
                return True, ab
            if data.get("results"):
                return True, data["results"][0]["snippet"] or data["results"][0]["title"]
        except Exception as e:
            log(f"quick web answer failed: {e}")
        return True, "I couldn't find a definition right now."

    if t.startswith("wiki ") or t.startswith("wikipedia "):
        q = t.split(" ", 1)[1].strip()
        try:
            data = web_search(q + " wikipedia", n=3)
            ab = (data.get("abstract") or "").strip()
            if ab:
                return True, ab
        except Exception as e:
            log(f"wikipedia lookup failed: {e}")
        return True, "I couldn't reach Wikipedia right now."

    if t in ("news", "headlines", "top news") or t.startswith("news about "):
        topic = t.replace("news about ", "").strip()
        if topic in ("news", "headlines", "top news"): topic = ""
        try:
            data = web_search(("top news headlines " + topic).strip(), n=4)
            lines = [r["title"] for r in data.get("results", [])[:4] if r.get("title")]
            if lines:
                return True, "Top headlines: " + ". Next: ".join(lines[:4]) + "."
        except Exception as e:
            log(f"news lookup failed: {e}")
        return True, "I couldn't fetch the news right now."

    if t.startswith("play ") and "youtube" in t:
        return _play_youtube_music_query(t)

    # ── Find file ──────────────────────────────────────
    if t.startswith("find file") or t.startswith("find a file") or t.startswith("find files"):
        name = t.split("file", 1)[1].strip(" .-:") if "file" in t else ""
        if not name:
            return True, "What file should I look for?"
        home = os.path.expanduser("~")
        matches = []
        for pat in (f"**/*{name}*", f"**/*{name}*.*"):
            matches.extend(glob.glob(os.path.join(home, pat), recursive=True))
            if len(matches) > 5:
                break
        matches = matches[:5]
        if not matches:
            return True, f"No files found matching {name}."
        first = os.path.basename(matches[0])
        return True, f"Found {len(matches)} file{'s' if len(matches)!=1 else ''}, starting with {first}."

    # ── Memory ─────────────────────────────────────────
    for trig in MEMORY_TRIGGERS:
        if t.startswith(trig + " ") or f" {trig} " in (" " + t):
            fact = text
            for kw in MEMORY_TRIGGERS:
                fact = fact.replace(kw, "")
                fact = fact.replace(kw.capitalize(), "")
            fact = fact.strip(" ,.:;-")
            if fact:
                add_memory(fact)
                return True, _rnd.choice([
                    "I'll remember that.",
                    "Filed under things to remember.",
                    "Got it. Won't forget.",
                    "Locked in.",
                ])

    if "what do you remember" in t or "what do you know about me" in t or t == "memory":
        mems = load_memory()
        if not mems:
            return True, "I have no memories saved yet."
        last = mems[-1]["fact"]
        return True, f"I have {len(mems)} memories. The latest: {last}."

    # Imperative multi-step UI goal ("make a discord server", "create a new discord server", etc.)
    _ui_goal_match = _re_local.search(
        r"\b(?:make|create|build|setup|set\s+up|start)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+)?(discord\s+server|spotify\s+playlist|obs\s+scene)\b",
        t,
    )
    if _ui_goal_match:
        import screen_guide
        target_phrase = _ui_goal_match.group(1).strip()
        snap = screen_guide.guide.start(raw, blocking=False)
        events.publish("pet", {"pose": "dash", "message": f"Heading to {target_phrase.split()[0].title()}!"})
        if _has_own_cloud_key() or cloud_ai.configured() or pick_ollama_model():
            return True, f"Opening {target_phrase.split()[0].title()} and starting visual step guidance — click Auto-Click or Auto-Run in the notch."
        return True, f"Opened {target_phrase.split()[0].title()}. Add a Gemini, Groq, or KALKI Cloud key in Settings → AI & Keys so I can highlight and click buttons step by step."

    return False, ""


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
- For spoken replies or casual questions, keep answers crisp (1–3 natural sentences), free of Markdown symbols (*, #, >), bullets, or raw URLs unless asked.
- Respect the user's selected persona, humour, reply length, and language preferences below."""

SYSTEM_PROMPT_VOICE = """You are KALKI, a sharp human-sounding desktop AI companion in live voice mode.
- Answer directly in 1 to 2 crisp spoken sentences (under ~40 words unless asked for details).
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
voice_turn.configure(lambda text: _build_tts_file(clean_for_speech(text)), log, lambda text: _build_tts_bytes(clean_for_speech(text)))
briefing.configure(lambda: (getattr(config, "BRIEFING_SECTIONS", None), getattr(config, "OWNER_TITLE", "")), log)


class _PublicRedirectsOnly(urllib.request.HTTPRedirectHandler):
    """Check every redirect. Otherwise a public page could point the fetch at a private
    address, such as a router or this PC, after the first check had passed."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not _safe_public_url(newurl):
            raise ValueError("redirected to a non-public address")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _open_public_url(request, timeout):
    return urllib.request.build_opener(_PublicRedirectsOnly).open(request, timeout=timeout)


def _http_get(url, timeout=8):
    if not _safe_public_url(url):
        raise ValueError("blocked non-public URL")
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    })
    return _open_public_url(req, timeout).read().decode('utf-8', 'ignore')

def needs_web(text):
    if not text:
        return False
    low = text.lower().strip()
    # Conversational, coding, or KALKI queries should be answered directly by the LLM
    if any(k in low for k in ["you", "your", "kalki", "yourself", "hi", "hello", "hey", "joke", "python", "code", "help"]):
        if not any(k in low for k in ["search", "google", "look up", "find info", "browse"]):
            return False
    triggers = (
        'search', 'who was', 'what is the latest', 'latest news', 'today weather', 'weather in',
        'current price of', 'stock price', 'patent', 'patents', 'find info', 'look up', 'google',
        'research on', 'tell me about the history of', 'what happened in', 'when was', 'when did', 'explore the web'
    )
    return any(k in low for k in triggers)

def clean_search_query(text):
    import re as _re
    clean = _re.sub(r"(?i)^(?:hey\s+kalki\s*,?\s*|kalki\s*,?\s*|please\s+|can\s+you\s+)?(?:search\s+(?:the\s+web\s+|internet\s+|everything\s+|all\s+)?(?:for|about)?|look\s+up|find\s+(?:all\s+)?info\s+(?:about|on)?|tell\s+me\s+about|google)\s+", "", text).strip()
    return clean or text

def ddg_instant_answer(query):
    try:
        url = ('https://api.duckduckgo.com/?q=' + urllib.parse.quote(query) + '&format=json&no_html=1&skip_disambig=1')
        raw = _http_get(url, timeout=2.5)
        data = json.loads(raw)
    except Exception:
        return None
    abstract = (data.get('AbstractText') or '').strip()
    if abstract:
        return {'abstract': abstract, 'source': data.get('AbstractURL') or data.get('AbstractSource') or 'DuckDuckGo', 'topics': []}
    related = data.get('RelatedTopics') or []
    topics = []
    for t in related[:6]:
        if isinstance(t, dict) and t.get('Text'):
            topics.append({'text': t['Text'], 'url': t.get('FirstURL', '')})
    if topics:
        return {'abstract': '', 'source': 'DuckDuckGo', 'topics': topics}
    return None

def ddg_html_search(query, n=5):
    """Scrape DuckDuckGo HTML lite for results when instant answer is empty."""
    try:
        url = "https://html.duckduckgo.com/html/?q=" + urllib.parse.quote(query)
        html = _http_get(url, timeout=3.0)
    except Exception:
        return []

    results = []
    # title + href
    a_pat = _re.compile(
        r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)</a>',
        _re.DOTALL,
    )
    # snippet
    s_pat = _re.compile(
        r'<a[^>]+class="result__snippet"[^>]*>(.*?)</a>',
        _re.DOTALL,
    )

    a_iter = list(a_pat.finditer(html))
    s_iter = list(s_pat.finditer(html))

    def _clean(s):
        s = _re.sub(r"<[^>]+>", "", s)
        s = s.replace("&amp;", "&").replace("&quot;", '"').replace("&#x27;", "'")
        return s.strip()

    for i, m in enumerate(a_iter):
        if len(results) >= n:
            break
        href = m.group(1)
        # DDG wraps real urls — extract `uddg=` if present
        try:
            parsed = urllib.parse.urlparse(href)
            qs = urllib.parse.parse_qs(parsed.query)
            if "uddg" in qs:
                href = urllib.parse.unquote(qs["uddg"][0])
        except Exception:
            pass
        title = _clean(m.group(2))
        snippet = _clean(s_iter[i].group(1)) if i < len(s_iter) else ""
        if title:
            results.append({"title": title, "url": href, "snippet": snippet})
    return results


def web_search(query, n=5):
    """Returns dict with 'abstract' (str) and 'results' (list)."""
    out = {"abstract": "", "source": "", "results": []}
    ia = ddg_instant_answer(query)
    if ia:
        out["abstract"] = ia.get("abstract", "")
        out["source"]   = ia.get("source", "")
        if ia.get("topics"):
            for t in ia["topics"][:n]:
                out["results"].append({
                    "title": t["text"][:80],
                    "url": t.get("url", ""),
                    "snippet": t["text"],
                })
    if not out["results"]:
        out["results"] = ddg_html_search(query, n=n)
    return out


def web_context_block(query, n=5):
    """Returns a system-prompt-ready string with search context, or ''."""
    try:
        data = web_search(query, n=n)
    except Exception as e:
        print(f"[web_search err] {e}")
        return ""

    pieces = []
    if data.get("abstract"):
        pieces.append(f"Summary ({data.get('source','')}): {data['abstract']}")
    for r in data.get("results", [])[:n]:
        line = f"- {r['title']}"
        if r.get("snippet"):
            line += f" — {r['snippet']}"
        if r.get("url"):
            line += f" [{r['url']}]"
        pieces.append(line)
    if not pieces:
        return ""
    return ("\n\nRECENT WEB SEARCH RESULTS for the user's last message "
            "(use these as ground truth; do not mention searching unless asked):\n"
            + "\n".join(pieces))


def _strip_think(text):
    """Remove <think>…</think> reasoning blocks (qwen/deepseek leak them)."""
    if not text:
        return text
    text = _re_local.sub(r"(?is)<think>.*?</think>", "", text)
    text = _re_local.sub(r"(?is)<think>.*$", "", text)   # unclosed
    return text.strip()


FAST_MODEL = "llama-3.1-8b-instant"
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


def execute_tool_call(tool_name, tool_args):
    """Every tool the AI calls comes through here, past the same policy check."""
    t0 = time.time()
    try:
        args = json.loads(tool_args)
        if not isinstance(args, dict):
            args = {}
    except (TypeError, ValueError):
        args = {}
    risk = tool_policy.risk_for(tool_name, args)
    refused = tool_policy.refusal(tool_name, args)
    if refused:
        exec_id = action_registry.start_execution(tool_name, description=refused, args=args, risk=risk, status="cancelled")
        action_registry.finish_execution(exec_id, status="cancelled", error=refused, started_at=t0, tool_name=tool_name)
        _note_tool(tool_name, args, "refused", exec_id=exec_id, error=refused)
        return refused
    if tool_policy.needs_approval(tool_name, args):
        description = tool_policy.describe(tool_name, args)
        exec_id = action_registry.start_execution(tool_name, description=description, args=args, risk=risk, status="waiting")

        def _approved():
            result = _run_tool_call(tool_name, args)
            failed = str(result).startswith(("Error", "Failed"))
            action_registry.finish_execution(
                exec_id,
                status="failed" if failed else "completed",
                result_summary=str(result)[:500],
                error=str(result)[:500] if failed else "",
                started_at=t0,
                tool_name=tool_name,
            )
            add_activity(f"{description.splitlines()[0][:120]}: {str(result)[:120]}", "ai", kind="ai_action", status="failed" if failed else "completed")
            return True, str(result)

        _queue_confirmation(description, _approved, source="ai", always=True, ttl=AI_APPROVAL_SECONDS)
        waiting_list = approvals.waiting()
        approval_id = str(waiting_list[-1]["id"]) if waiting_list else ""
        _note_tool(tool_name, args, "waiting", exec_id=exec_id, approval_id=approval_id)
        log(f"[tool approval] waiting: {tool_name}")
        return (f"Not done yet: this needs the user's approval. Waiting on: {description}\n"
                f"Tell the user what you want to do and that they can say confirm, or approve it in "
                f"Activity, within {AI_APPROVAL_SECONDS} seconds. Don't say it has been done.")
    exec_id = action_registry.start_execution(tool_name, description=tool_policy.tool_card(tool_name, args, "done")["label"], args=args, risk=risk, status="running")
    result = _run_tool_call(tool_name, args)
    res_str = str(result)
    waiting_confirm = res_str.startswith("Not done yet:") or ("Say confirm within " in res_str)
    failed = (not waiting_confirm) and res_str.startswith(("Error", "Failed", "Security Sandbox: Blocked"))
    final_status = "waiting" if waiting_confirm else ("failed" if failed else "completed")
    note_status = "waiting" if waiting_confirm else ("failed" if failed else "done")
    waiting_list = approvals.waiting() if waiting_confirm else []
    approval_id = str(waiting_list[-1]["id"]) if waiting_list else ""
    action_registry.finish_execution(
        exec_id,
        status=final_status,
        result_summary=res_str[:500],
        error=res_str[:500] if failed else "",
        started_at=t0,
        tool_name=tool_name,
    )
    add_activity(f"{tool_name}: {res_str[:120]}", "ai", kind="ai_action", status=final_status)
    _note_tool(tool_name, args, note_status, exec_id=exec_id, approval_id=approval_id, error=res_str[:240] if failed else "")
    return tool_policy.label_output(tool_name, result)


def _run_tool_call(tool_name, args):
    try:
        skill_map = {
            "search_web": "search",
            "get_calendar_events": "calendar",
            "create_calendar_event": "calendar",
            "delete_calendar_event": "calendar",
            "play_music": "spotify",
            "github": "github"
        }
        mapped = skill_map.get(tool_name)
        if mapped and not getattr(config, f"SKILL_{mapped.upper()}_ENABLED", True):
            return f"Error: The {mapped} skill is currently disabled. Ask the user to enable it."
            
        if tool_name == "search_web":
            res = ddg_instant_answer(args.get("query")) or ddg_html_search(args.get("query", ""))
            return json.dumps(res)
        elif tool_name == "read_emails":
            return mailmod.summary_for_speech(limit=args.get("limit", 5))
        elif tool_name == "send_email":
            return mailmod.send_email(args.get("to_address"), args.get("subject"), args.get("body"))
        elif tool_name == "get_calendar_events":
            return str(gcal.upcoming_events(args.get("days_ahead", 5)))
        elif tool_name == "create_calendar_event":
            return gcal.create_calendar_event(args.get("summary"), args.get("start_time_iso"), args.get("duration_mins", 60))
        elif tool_name == "delete_calendar_event":
            return gcal.delete_calendar_event(args.get("event_id"))
        elif tool_name == "check_link_safety":
            import webscan
            res = webscan.check_link_safety(args.get("url", ""))
            return res.get("summary") or json.dumps(res)
        elif tool_name == "scan_network":
            return cybertools.attack_surface_brief(args.get("target", ""))
        elif tool_name == "play_music":
            import orchestrator, music_taste, yt_resolver
            raw_query = (args.get("query") or "").strip()
            explicit_track_id = str(args.get("track_id") or args.get("trackId") or "").strip()
            norm_q = yt_resolver.normalize_music_query(raw_query, augment=False) if raw_query else ""
            plain_q = re.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", norm_q, flags=re.IGNORECASE).strip()
            is_generic = not plain_q or plain_q.lower() in {"music", "song", "songs", "track", "tracks", "audio", "playlist", "something"}
            low_q = raw_query.lower()
            _deps = {
                "spotify": spotify_mod, "media": media_mod, "open_url": webbrowser.open,
                "set_volume": set_volume, "open_apple_music": _open_apple_music,
                "music_app": music_app, "apple_music": _apple_music,
                "play_builtin": orchestrator.play_builtin,
            }
            # A service the user named ("on youtube", "in apple music", or the tool's app argument) wins.
            _svc = str(args.get("app") or args.get("service") or "").lower().replace("_", " ").strip()
            _named = commands_media.play_target(f"play {raw_query} on {_svc}" if _svc and raw_query else f"play {raw_query}")
            if _named and not explicit_track_id:
                return commands_media._play_on(_named[0], _named[1], _deps, music_app() == "spotify")[1]
            configured_choice = str(getattr(config, "MUSIC_APP", "auto") or "auto").lower()
            preferred_app = music_app()
            want_external = (
                (configured_choice in ("spotify", "apple_music") or preferred_app in ("spotify", "apple_music")
                 or "apple music" in low_q or "spotify" in low_q)
                and "youtube" not in low_q
                and "kalki" not in low_q
                and "built-in" not in low_q
                and not explicit_track_id
            )
            if want_external:
                ext_q = "some music" if is_generic else (norm_q or raw_query)
                handled = commands_media.music_command(f"play {ext_q}".lower(), {
                    "spotify": spotify_mod, "media": media_mod, "open_url": webbrowser.open,
                    "set_volume": set_volume, "open_apple_music": _open_apple_music,
                    "music_app": music_app, "apple_music": _apple_music,
                    "play_builtin": orchestrator.play_builtin,
                })
                if handled and not (
                    "apple_music" in preferred_app
                    and (
                        any(k in handled[1].lower() for k in ("press play", "couldn't", "didn't start"))
                        or ("pick a result" in handled[1].lower() and "apple" not in low_q)
                    )
                ):
                    return handled[1]
            if explicit_track_id:
                tr = orchestrator.play_builtin(query=norm_q or raw_query, track_id=explicit_track_id)
            elif is_generic:
                recs = music_taste.recommend_tracks(mood="", limit=1)
                if recs and recs[0].get("trackId"):
                    tr = orchestrator.play_builtin(query=recs[0].get("title") or "", track_id=recs[0]["trackId"])
                else:
                    tr = orchestrator.play_builtin(query=music_taste.pick_generic_query())
            else:
                q_use = norm_q or raw_query
                resolved = orchestrator.resolve_builtin_track(q_use)
                if resolved and (str(resolved.get("trackId") or "").startswith("local:") or resolved.get("offline")):
                    tr = orchestrator.play_builtin(query=q_use, track_id=resolved["trackId"])
                else:
                    tr = orchestrator.play_builtin(query=q_use)
            return f"Playing {tr['title']} ({tr['artist']}) in KALKI Music."
        elif tool_name == "companion_perform":
            import orchestrator
            return orchestrator.companion_perform(args.get("pose", "dance"), args.get("message", ""))
        elif tool_name == "inspect_screen":
            import orchestrator
            return orchestrator.inspect_screen_context(args.get("question", ""), ask_ai_fn=ask_ai)
        elif tool_name == "guide_on_screen":
            import screen_guide
            snap = screen_guide.guide.start(args.get("goal", ""), blocking=True)
            if snap.get("status") == "pointing":
                lbl = snap.get("targetLabel")
                step_txt = snap.get("instruction") or "Follow the highlight on your screen."
                return f"Screen Guide active (Step {snap.get('stepIndex', 1)} — highlighting {lbl or 'target'}): {step_txt}"
            return str(snap.get("instruction") or snap.get("error") or "Unable to start screen guide.")
        elif tool_name == "manage_focus":
            act = str(args.get("action") or "status").lower().strip()
            mins = int(args.get("minutes") or 25)
            if act == "start":
                msg = focus.command(f"start a {mins} minute focus session") or f"Started {mins} minute focus session."
            elif act == "stop":
                msg = focus.command("stop focus") or "Stopped focus session."
            else:
                msg = focus.command("focus status") or "No focus session running."
            events.notify_status()
            return msg
        elif tool_name == "get_daily_briefing":
            result = briefing.current()
            return "\n".join(f"{sec['title']} ({sec['status']}): {sec['text']}" for sec in result["sections"]) or result["text"]
        elif tool_name == "system_control":
            action = args.get("action")
            target = args.get("target", "")
            if action == "lock":
                return _queue_confirmation("Lock your PC", power.lock, source="ai", always=True, ttl=AI_APPROVAL_SECONDS)[1]
            elif action == "sleep":
                return _queue_confirmation("Put your PC to sleep", power.sleep, source="ai", always=True, ttl=AI_APPROVAL_SECONDS)[1]
            elif action == "restart":
                return _queue_confirmation("Restart your PC", power.restart, source="ai", always=True, ttl=AI_APPROVAL_SECONDS)[1]
            elif action == "shutdown":
                return _queue_confirmation("Shut down your PC", power.shutdown, source="ai", always=True, ttl=AI_APPROVAL_SECONDS)[1]
            elif action == "open_url":
                if tool_policy.is_tainted() and not ask_native_permission(f"open URL '{target}'", always=True):
                    return f"Security Sandbox: Blocked opening '{target}'."
                raw_url = str(target or "").strip()
                if not raw_url:
                    return "Please specify a URL to open."
                if not raw_url.startswith(("http://", "https://")):
                    raw_url = "https://" + raw_url
                webbrowser.open(raw_url)
                return f"Opened URL {raw_url}."
            elif action == "open_app":
                if not ask_native_permission(f"open application '{target}'", always=True):
                    return f"Security Sandbox: Blocked opening '{target}'."
                clean_target = _normalize_open_target(str(target or ""))
                if not clean_target:
                    return "Please specify an application name."
                if clean_target.startswith(("http://", "https://", "www.")) or ("." in clean_target and " " not in clean_target and not clean_target.endswith(".exe")):
                    url = clean_target if clean_target.startswith("http") else "https://" + clean_target
                    webbrowser.open(url)
                    return f"Opened {clean_target} in your browser."
                low_target = clean_target.lower()
                if low_target in WEB_APPS:
                    webbrowser.open(WEB_APPS[low_target])
                    return f"Opened {clean_target} in your browser."
                opened = app_launcher.launch(clean_target)
                if opened:
                    def _dash_to_opened(name=clean_target):
                        time.sleep(0.85)
                        win = media_mod.find_app_window(name)
                        if win:
                            _, (l, t, r, b), wtitle = win
                            events.publish("pet", {"pose": "dash", "targetRect": {"x": int(l), "y": int(t), "width": int(r - l), "height": int(b - t), "title": wtitle}})
                    threading.Thread(target=_dash_to_opened, daemon=True).start()
                    return f"Opened {opened}."
                mapped = APP_MAP.get(low_target)
                if mapped:
                    try:
                        if mapped.endswith(":"):
                            os.startfile(mapped)
                        else:
                            subprocess.Popen([mapped])
                        return f"Opened {clean_target}."
                    except Exception as exc:
                        _ = exc
                if _open_app_by_name(clean_target):
                    return f"Opened {clean_target}."
                return f"I couldn't find '{clean_target}' installed on this PC."
            elif action == "volume_set":
                level = max(0, min(100, int("".join(c for c in str(target) if c.isdigit()) or "50")))
                before = _volume_snapshot()
                if set_volume(level):
                    _offer_volume_undo(before, f"Set the volume to {level}%", "ai")
                    return f"System volume set to {level}%."
                return "Couldn't adjust Windows audio volume."
            elif action == "brightness_set":
                level = max(0, min(100, int("".join(c for c in str(target) if c.isdigit()) or "50")))
                before = get_brightness()
                ok, msg = set_brightness(level)
                if ok:
                    _offer_brightness_undo(before, f"Set the brightness to {level}%", "ai")
                return msg
            elif action == "media_control":
                cmd = str(target).lower().strip()
                vk_map = {
                    "play_pause": 0xB3,  # VK_MEDIA_PLAY_PAUSE
                    "play": 0xB3,
                    "pause": 0xB3,
                    "next": 0xB0,        # VK_MEDIA_NEXT_TRACK
                    "previous": 0xB1,    # VK_MEDIA_PREV_TRACK
                    "prev": 0xB1,
                    "stop": 0xB2,        # VK_MEDIA_STOP
                    "mute": 0xAD,        # VK_VOLUME_MUTE
                }
                vk_code = vk_map.get(cmd, 0xB3)
                try:
                    ctypes.windll.user32.keybd_event(vk_code, 0, 0, 0)
                    ctypes.windll.user32.keybd_event(vk_code, 0, 2, 0)
                    return f"Executed media control '{cmd}'."
                except Exception as e:
                    return f"Media control failed: {e}"
            elif action == "process_kill":
                proc_name = str(target).strip()
                if not proc_name:
                    return "Process name required."
                if not ask_native_permission(f"terminate process '{proc_name}'", always=True):
                    return f"Security Sandbox: Blocked terminating '{proc_name}'."
                if not psutil:
                    return "psutil library is required to kill processes natively. Please install it."
                killed = 0
                paths = []
                for p in psutil.process_iter(['name', 'pid']):
                    try:
                        if proc_name.lower() in p.info['name'].lower():
                            paths.append(_proc_exe(p))
                            p.kill()
                            killed += 1
                    except (psutil.NoSuchProcess, psutil.AccessDenied):
                        pass
                if killed > 0:
                    _offer_reopen(proc_name, paths, "ai")
                    return f"Terminated {killed} instance(s) of '{proc_name}'."
                return f"No running process matching '{proc_name}' found."
            elif action == "battery_status":
                if not psutil:
                    return "psutil library is required to read battery status."
                try:
                    batt = psutil.sensors_battery()
                    if not batt:
                        return "Battery info unavailable (desktop PC or missing battery driver)."
                    status = "Plugged in" if batt.power_plugged else "Discharging"
                    mins = "calculating..." if batt.secsleft == psutil.POWER_TIME_UNLIMITED else f"{int(batt.secsleft / 60)} mins remaining"
                    return f"Battery is at {batt.percent}% ({status}). {mins}."
                except Exception as e:
                    return f"Battery status lookup failed: {e}"
            return "Unknown system action."
        elif tool_name == "read_local_document":
            name = str(args.get("filename") or "").strip()
            if not name or os.path.basename(name) != name or ".." in name or glob.has_magic(name) or "/" in name or "\\" in name:
                return "Give just a file name, with no folders or wildcards."
            if tool_policy.is_sensitive_filename(name):
                return f"I won't read {name}: it looks like it holds passwords or keys."
            docs = os.path.expanduser("~/Documents")
            matches = glob.glob(os.path.join(glob.escape(docs), "**", glob.escape(name)), recursive=True)
            if not matches:
                return "File not found in Documents."
            with open(matches[0], "r", encoding="utf-8", errors="ignore") as f:
                return f.read()[:50000]
        elif tool_name == "add_reminder":
            try:
                rid = taskmod.add_reminder(str(args.get("text") or ""), str(args.get("due") or ""),
                                           repeat=str(args.get("repeat") or ""))
            except ValueError as e:
                return f"Error: {e}"
            added = next((r for r in taskmod.list_reminders() if r["id"] == rid), None)
            return f"Reminder set for {taskmod.describe(added)}." if added else "Reminder added."
        elif tool_name == "manage_tasks":
            action = args.get("action")
            text = args.get("text", "")
            if action == "list":
                return json.dumps(taskmod.list_tasks())
            elif action == "add":
                tid = taskmod.add_task(text)
                return f"Task added with ID {tid}."
            elif action == "complete":
                done = taskmod.complete_task(text)
                return f"Task completed: {done['text']}" if done else taskmod.explain_no_match(text, include_done=False)
            elif action == "delete":
                ok = taskmod.delete_task(text)
                return "Task deleted." if ok else taskmod.explain_no_match(text)
            elif action == "clear_all":
                taskmod.clear_all_tasks()
                return "All tasks cleared."
            return "Unknown task action."
        elif tool_name == "create_routine":
            # removed local import
            name = args.get("name")
            actions = args.get("actions", [])
            aliases = args.get("aliases", [])
            if not name or not actions:
                return "Failed: name and actions are required."
            workflows.add_custom_routine(name, actions, aliases)
            return f"Custom routine '{name}' saved with {len(actions)} actions."
        elif tool_name == "read_url":
            try:
                target_url = args.get("url") or ""
                if not _safe_public_url(target_url):
                    return "Blocked: URL must be a public HTTP(S) destination."
                req = urllib.request.Request(target_url, headers={'User-Agent': 'Mozilla/5.0'})
                html = _open_public_url(req, 10).read().decode('utf-8', 'ignore')
                text = re.sub(r'<style[^>]*>.*?</style>', '', html, flags=re.IGNORECASE | re.DOTALL)
                text = re.sub(r'<script[^>]*>.*?</script>', '', text, flags=re.IGNORECASE | re.DOTALL)
                text = re.sub(r'<[^>]+>', ' ', text)
                text = re.sub(r'\s+', ' ', text).strip()
                return text[:50000] # Return up to 50k chars to prevent token overflow
            except Exception as e:
                return f"Failed to read URL: {e}"
        elif tool_name == "mark_emails_as_read":
            return mailmod.mark_all_read()
        elif tool_name == "store_user_memory":
            fact = args.get("fact", "")
            importance = args.get("importance", 5)
            if fact:
                semantic_memory.memory.add_memory(fact, importance=importance, memory_type="fact", metadata={"source": "assistant"})
                return "Preference stored to persistent memory bank."
            return "Failed: empty fact."
        elif tool_name == "discord_action":
            act = str(args.get("action") or "status").lower()
            if act == "status":
                return json.dumps(integrations_hub.discord_test())
            if act == "list_guilds":
                return json.dumps(integrations_hub.discord_list_guilds())
            if act == "send_message":
                r = integrations_hub.discord_send_message(str(args.get("content") or ""), str(args.get("channel_id") or ""))
                return "Discord message sent." if r.get("ok") else f"Failed: {r.get('error')}"
            return f"Failed: unknown Discord action {act}"
        elif tool_name == "telegram_action":
            act = str(args.get("action") or "status").lower()
            if act == "status":
                return json.dumps(integrations_hub.telegram_test())
            if act == "send_message":
                r = integrations_hub.telegram_send_message(str(args.get("message") or ""))
                return "Telegram message sent." if r.get("ok") else f"Failed: {r.get('error')}"
            return f"Failed: unknown Telegram action {act}"
        elif tool_name == "generate_image":
            res = image_gen.generate_design(prompt=str(args.get("prompt") or ""), resolution=str(args.get("resolution") or "1280x720"))
            if res.get("ok"):
                return f"Design generated cleanly ({res['design']['title']}) and saved to Designs workspace."
            return f"Failed: {res.get('error')}"
        elif tool_name in PLUGINS:
            return str(PLUGINS[tool_name].execute(args))
        else:
            return f"Unknown tool {tool_name}"
    except Exception as e:
        return f"Error executing {tool_name}: {e}"

def ask_groq(messages, model=None, use_tools=True):
    model = model or STATE["model"]
    payload_dict = {
        "model": model,
        "messages": messages,
        "max_tokens": 1024,
        "temperature": _persona_temperature(with_tools=bool(use_tools)),
        "top_p": 0.92,
    }
    
    # We only inject tools if we're using a large reasoning model, 
    # to avoid context limits or weird behavior on smaller instant models
    if use_tools and ("70b" in model.lower() or "120b" in model.lower() or "scout" in model.lower() or "versatile" in model.lower()):
        from tools import TOOLS_SCHEMA
        all_schemas = list(TOOLS_SCHEMA)
        for mod in PLUGINS.values():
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
    
    if (getattr(config, "MANAGED_AI_ENABLED", False)
            and getattr(config, "MANAGED_AI_URL", "").startswith(("https://", "http://"))
            and (not config.GROQ_API_KEY or config.GROQ_API_KEY == "PASTE_YOUR_GROQ_KEY_HERE")):
        api_url = getattr(config, "MANAGED_AI_URL", "http://api.kalki-managed.com/v1/chat/completions")
        # No Authorization header needed for the placeholder managed AI backend
    else:
        headers["Authorization"] = f"Bearer {config.GROQ_API_KEY}"

    req = urllib.request.Request(api_url, data=payload, headers=headers, method="POST")

    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read())
        msg = data["choices"][0]["message"]
        
        if msg.get("tool_calls"):
            # Strip out any 'content' if it's None to avoid OpenAI schema errors
            if msg.get("content") is None:
                msg["content"] = ""
            messages.append(msg)
            
            for tc in msg["tool_calls"]:
                t_id = tc["id"]
                t_name = tc["function"]["name"]
                t_args = tc["function"]["arguments"]
                
                print(f"[TOOL USE] {t_name}({t_args})")
                t_res = execute_tool_call(t_name, t_args)
                
                messages.append({
                    "role": "tool",
                    "tool_call_id": t_id,
                    "name": t_name,
                    "content": str(t_res)
                })
                
            return ask_groq(messages, model, use_tools=False)

        return _strip_think((msg.get("content") or "").strip())

def pick_ollama_model():
    try:
        with urllib.request.urlopen(f"{config.OLLAMA_URL}/api/tags", timeout=2) as r:
            data = json.loads(r.read())
        names = [m.get("name", "") for m in data.get("models", [])]
    except Exception:
        return None
    preferred = [
        "qwen3.5:9b", "qwen2.5:9b", "qwen2.5:7b",
        "llama3.2:8b", "llama3.1:8b", "mistral:7b",
    ]
    for p in preferred:
        for n in names:
            if n.startswith(p):
                return n
    return names[0] if names else None


# The HUD polls /api/status frequently.  Do not make that request wait for a
# connection timeout when Ollama is not installed or is still starting.
_ollama_status_lock = threading.Lock()
_ollama_status = {"model": None, "checked_at": 0.0, "checking": False}
_OLLAMA_STATUS_REFRESH_SEC = 10.0


def _refresh_ollama_status():
    try:
        model = pick_ollama_model()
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
    return str(getattr(config, "LM_STUDIO_URL", "http://localhost:1234")).rstrip("/")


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
        return _strip_think(data["choices"][0]["message"]["content"].strip())


def ask_ollama(messages):
    model = pick_ollama_model()
    if not model:
        raise RuntimeError("No Ollama model available")
    payload = json.dumps({
        "model": model,
        "messages": messages,
        "stream": False,
    }).encode()
    req = urllib.request.Request(
        f"{config.OLLAMA_URL}/api/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.loads(r.read())
        return _strip_think(data["message"]["content"].strip())


def needs_mail(text):
    low = text.lower()
    return any(k in low for k in ('mail', 'email', 'inbox'))

def ask_openai(messages, model=None, use_tools=True):
    api_key = getattr(config, "OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OpenAI API key is missing.")
    model = model or "gpt-4o-mini"
    
    payload_dict = {
        "model": model,
        "messages": messages,
        "max_tokens": 1024,
        "temperature": _persona_temperature(with_tools=bool(use_tools)),
    }
    
    if use_tools:
        from tools import TOOLS_SCHEMA
        payload_dict["tools"] = TOOLS_SCHEMA
        payload_dict["tool_choice"] = "auto"
        
    payload = json.dumps(payload_dict).encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
        },
        method="POST"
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
                t_res = execute_tool_call(t_name, t_args)
                messages.append({
                    "role": "tool",
                    "tool_call_id": t_id,
                    "name": t_name,
                    "content": str(t_res)
                })
            return ask_openai(messages, model, use_tools=False)
        return _strip_think((msg.get("content") or "").strip())

def _build_gemini_native_payload(messages):
    """Translate OpenAI-style chat messages to native Gemini generateContent payload with safetySettings."""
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
            "temperature": _persona_temperature(with_tools=False),
            "maxOutputTokens": 1024,
        },
        "safetySettings": _gemini_native_safety_settings(),
    }
    if sys_parts:
        payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(sys_parts)}]}
    return payload


def _ask_gemini_native(messages, model="gemini-2.5-flash"):
    api_key = getattr(config, "GEMINI_API_KEY", "")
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
    return _strip_think(txt.strip())


def _stream_gemini_native(messages, model="gemini-2.5-flash"):
    api_key = getattr(config, "GEMINI_API_KEY", "")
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
    api_key = getattr(config, "GEMINI_API_KEY", "")
    if not api_key:
        raise ValueError("Gemini API key is missing.")
    model = model or "gemini-2.5-flash"
    
    payload_dict = {
        "model": model,
        "messages": messages,
        "max_tokens": 1024,
        "temperature": _persona_temperature(with_tools=bool(use_tools)),
    }
    
    if use_tools:
        from tools import TOOLS_SCHEMA
        payload_dict["tools"] = TOOLS_SCHEMA
        payload_dict["tool_choice"] = "auto"
        
    payload = json.dumps(payload_dict).encode()
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
        },
        method="POST"
    )
    is_savage_ctx = persona.current(config) == "savage" or bool(STATE.get("mood_aggressive"))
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
                    t_res = execute_tool_call(t_name, t_args)
                    messages.append({
                        "role": "tool",
                        "tool_call_id": t_id,
                        "name": t_name,
                        "content": str(t_res)
                    })
                return ask_gemini(messages, model, use_tools=False)
            out = _strip_think((msg.get("content") or "").strip())
            if not out and is_savage_ctx:
                return _ask_gemini_native(messages, model=model)
            return out
    except urllib.error.HTTPError as e:
        if is_savage_ctx and e.code not in (401, 403):
            return _ask_gemini_native(messages, model=model)
        raise

def ask_anthropic(messages, model=None):
    """Retrieve completions from Anthropic Claude API."""
    api_key = getattr(config, "ANTHROPIC_API_KEY", "")
    if not api_key:
        raise ValueError("Anthropic API key is missing.")
    model = model or "claude-3-5-sonnet-20241022"
    
    system_content = ""
    filtered_messages = []
    for m in messages:
        if m.get("role") == "system":
            system_content += m.get("content", "") + "\n"
        else:
            filtered_messages.append({
                "role": m.get("role"),
                "content": m.get("content", "")
            })
            
    payload_dict = {
        "model": model,
        "max_tokens": 1024,
        "system": system_content.strip(),
        "messages": filtered_messages,
        "temperature": 0.7
    }
    
    payload = json.dumps(payload_dict).encode()
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=payload,
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        data = json.loads(r.read())
        content = data.get("content", [])
        reply = ""
        for block in content:
            if block.get("type") == "text":
                reply += block.get("text", "")
        return _strip_think(reply.strip())

def ask_anthropic_stream(user_messages, model=None):
    """Yields AI tokens from Anthropic Claude streaming API."""
    api_key = getattr(config, "ANTHROPIC_API_KEY", "")
    if not api_key:
        raise ValueError("Anthropic API key is missing.")
    model = model or "claude-3-5-sonnet-20241022"
    
    system_content = ""
    filtered_messages = []
    for m in user_messages:
        if m.get("role") == "system":
            system_content += m.get("content", "") + "\n"
        else:
            filtered_messages.append({
                "role": m.get("role"),
                "content": m.get("content", "")
            })
            
    payload_dict = {
        "model": model,
        "max_tokens": 1024,
        "system": system_content.strip(),
        "messages": filtered_messages,
        "temperature": 0.7,
        "stream": True
    }
    
    payload = json.dumps(payload_dict).encode()
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=payload,
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        for line in r:
            line_str = line.decode("utf-8").strip()
            if line_str.startswith("data:"):
                data_body = line_str[5:].strip()
                try:
                    chunk = json.loads(data_body)
                    if chunk.get("type") == "content_block_delta":
                        token = chunk["delta"].get("text", "")
                        if token:
                            yield token
                except Exception:
                    pass

NO_PROVIDER_MESSAGE = (
    "I can't reach KALKI Cloud right now. Sign in to your KALKI account (Plan page) and check "
    "your internet connection, then try again."
)

_PROVIDER_FAILURES = {}
_CIRCUIT_BREAKER_SECONDS = 600

_NON_CHAT_GROQ_HINTS = ("whisper", "orpheus", "prompt-guard", "guard", "tts", "safeguard")


def _chat_groq_models():
    return [m for m in AVAILABLE_GROQ_MODELS if not any(h in m.lower() for h in _NON_CHAT_GROQ_HINTS)]


def _pick_groq_model(fast=True):
    """Select an available Groq chat model, avoiding broken IDs & TTS/whisper/guard entries."""
    models = _chat_groq_models()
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


# A rejected or unknown key/model (HTTP 401, 403, 404) won't fix itself in 10 minutes. Skip that
# provider for hours instead, so every turn doesn't waste seconds on it before reaching one that
# works. Changing the key in Settings brings it back at once (the entry is tied to the key).
_DEAD_KEY_SECONDS = 6 * 3600
_PROVIDER_DEAD: dict = {}
_PROVIDER_KEY_NAMES = {"gemini": "GEMINI_API_KEY", "openai": "OPENAI_API_KEY", "groq": "GROQ_API_KEY", "anthropic": "ANTHROPIC_API_KEY"}


def _provider_key_tag(provider_name):
    key = str(getattr(config, _PROVIDER_KEY_NAMES.get(provider_name, ""), "") or "")
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:12] if key else ""


def _is_dead_key_error(err) -> bool:
    code = getattr(err, "code", None)
    if code in (401, 403, 404):
        return True
    text = str(err or "")
    return any(t in text for t in ("HTTP Error 401", "HTTP Error 403", "HTTP Error 404", "UNAUTHENTICATED", "invalid_api_key"))


def is_provider_healthy(provider_name):
    dead = _PROVIDER_DEAD.get(provider_name)
    if dead and dead[1] == _provider_key_tag(provider_name) and time.time() - dead[0] < _DEAD_KEY_SECONDS:
        return False
    last_fail = _PROVIDER_FAILURES.get(provider_name, 0)
    return (time.time() - last_fail) >= _CIRCUIT_BREAKER_SECONDS

def mark_provider_failed(provider_name, err=None):
    _PROVIDER_FAILURES[provider_name] = time.time()
    if err is not None and _is_dead_key_error(err):
        _PROVIDER_DEAD[provider_name] = (time.time(), _provider_key_tag(provider_name))
        log(f"[CircuitBreaker] Provider '{provider_name}' rejected the key or model; skipping it for {_DEAD_KEY_SECONDS // 3600}h or until the key changes")
        return
    log(f"[CircuitBreaker] Provider '{provider_name}' marked unhealthy for {_CIRCUIT_BREAKER_SECONDS}s")

def mark_provider_healthy(provider_name):
    _PROVIDER_FAILURES.pop(provider_name, None)

def resolve_auto_model(last_user):
    has_gemini = bool(getattr(config, "GEMINI_API_KEY", "") and not getattr(config, "GEMINI_API_KEY", "").startswith("PASTE_")) and is_provider_healthy("gemini")
    has_openai = bool(getattr(config, "OPENAI_API_KEY", "") and not getattr(config, "OPENAI_API_KEY", "").startswith("PASTE_")) and is_provider_healthy("openai")
    has_groq = bool(getattr(config, "GROQ_API_KEY", "") and not getattr(config, "GROQ_API_KEY", "").startswith("PASTE_")) and is_provider_healthy("groq")
    has_anthropic = bool(getattr(config, "ANTHROPIC_API_KEY", "") and not getattr(config, "ANTHROPIC_API_KEY", "").startswith("PASTE_")) and is_provider_healthy("anthropic")
    
    low_prompt = (last_user or "").lower()

    # "Local" in Settings > Models keeps every chat on this PC.
    if str(getattr(config, "MODEL_CHAT", "auto") or "auto").strip().lower() == "local":
        return "ollama"

    if not (has_gemini or has_openai or has_groq or has_anthropic):
        return "kalki-cloud" if cloud_ai.configured() else "ollama"
    
    # Preferred Groq fallback model from available chat models
    best_groq = _pick_groq_model(fast=False)
    fast_groq = _pick_groq_model(fast=True)
    
    if "gemini" in low_prompt and has_gemini:
        return "gemini-2.5-flash"
    elif ("gpt" in low_prompt or "openai" in low_prompt) and has_openai:
        return "gpt-4o-mini"
    elif ("groq" in low_prompt or "llama" in low_prompt) and has_groq:
        return best_groq
    else:
        # Settings > Models: "fast" and "smart" (Reasoning) force a tier; "auto" decides per message.
        route = str(getattr(config, "MODEL_CHAT", "auto") or "auto").strip().lower()
        if route == "smart":
            is_complex = True
        elif route == "fast":
            is_complex = False
        else:
            is_complex = any(k in low_prompt for k in _HARD_HINTS) or "```" in (last_user or "") or len(low_prompt.split()) > 14
        # Smarter Auto: prefer what scored best in the latest benchmark, and skip an AI that keeps failing.
        candidates = (["gemini-2.5-flash"] if has_gemini else []) + ([best_groq] if has_groq else []) \
            + (["gpt-4o-mini"] if has_openai else []) + ([fast_groq] if has_groq and not is_complex and fast_groq != best_groq else [])
        try:
            learned = learning.preferred_model(candidates, is_complex) if route not in ("fast", "smart") else None
        except Exception as e:
            learned = None
            log(f"learned routing skipped: {e}")
        if learned:
            return learned
        if is_complex:
            if has_gemini: return "gemini-2.5-flash"
            elif has_openai: return "gpt-4o"
            elif has_groq: return best_groq
            else: return "kalki-cloud" if cloud_ai.configured() else "ollama"
        else:
            if has_gemini: return "gemini-2.5-flash"
            elif has_groq: return fast_groq
            elif has_openai: return "gpt-4o-mini"
            else: return "kalki-cloud" if cloud_ai.configured() else "ollama"

# ── Skills, learning and research ────────────────────────────────────────────

def _note_card(label, detail="", status="done", tool="info"):
    """A plain progress line in Ask (the same strip that shows tool calls)."""
    cards = getattr(_tool_cards, "pending", None)
    if cards is None:
        cards = _tool_cards.pending = []
    cards.append({"tool": tool, "label": label, "status": status, "detail": str(detail or "")[:200]})


def _skills_and_lessons(query):
    """Installed skills that fit this request, and what KALKI learned from feedback."""
    block = ""
    try:
        text, names = skillsmod.prompt_block(query)
        if names:
            _note_card("Used a skill", ", ".join(names), tool="skill")
            block += text
    except Exception as e:
        log(f"skills skipped: {e}")
    try:
        block += learning.lessons_block()
    except Exception as e:
        log(f"lessons skipped: {e}")
    return block


def _has_key(name):
    value = getattr(config, name, "") or ""
    return bool(value) and not value.startswith("PASTE_")


def _has_own_cloud_key():
    return any(_has_key(k) for k in ("GEMINI_API_KEY", "GROQ_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"))


def _ask_model(model, msgs):
    """One plain reply (no tools) from a specific model."""
    start = time.time()
    try:
        if model == "kalki-cloud":
            reply = cloud_ai.ask_chat(msgs)
        elif model.startswith("gemini-"):
            reply = ask_gemini(msgs, model=model, use_tools=False)
        elif model.startswith("gpt-"):
            reply = ask_openai(msgs, model=model, use_tools=False)
        elif model.startswith("claude-"):
            reply = ask_anthropic(msgs, model=model)
        elif model == "ollama":
            reply = ask_ollama(msgs)
        elif model == "lm_studio":
            reply = ask_lm_studio(msgs)
        else:
            reply = ask_groq(msgs, model=model, use_tools=False)
        learning.record_call(model, True, (time.time() - start) * 1000)
        return _strip_think(reply or "")
    except Exception:
        learning.record_call(model, False, (time.time() - start) * 1000)
        raise


def _ask_plain(msgs, hint=""):
    """A plain reply from the best AI that works right now, trying the others if it fails."""
    first = STATE["model"] if STATE["model"] != "auto" else resolve_auto_model(hint)
    order = [first] + [m["model"] for m in _bench_models() if m["model"] != first]
    last = None
    for model in order:
        try:
            return _ask_model(model, msgs)
        except Exception as e:
            last = e
            log(f"[plain ask] {model} failed: {e}")
    raise RuntimeError(f"No AI could answer ({str(last)[:120]})" if last else NO_PROVIDER_MESSAGE)


def _bench_models():
    """The AIs set up on this PC, as [{"model", "label"}]."""
    out = []
    if _has_key("GEMINI_API_KEY"):
        out.append({"model": "gemini-2.5-flash", "label": "Gemini 2.5 Flash"})
    if _has_key("GROQ_API_KEY"):
        best = "qwen/qwen3.8-27b" if "qwen/qwen3.8-27b" in AVAILABLE_GROQ_MODELS else (AVAILABLE_GROQ_MODELS[0] if AVAILABLE_GROQ_MODELS else "llama-3.3-70b-versatile")
        out.append({"model": best, "label": f"Groq · {best.split('/')[-1]}"})
        if best != "llama-3.1-8b-instant":
            out.append({"model": "llama-3.1-8b-instant", "label": "Groq · Llama 3.1 8B"})
    if _has_key("OPENAI_API_KEY"):
        out.append({"model": "gpt-4o-mini", "label": "OpenAI GPT-4o mini"})
    if _has_key("ANTHROPIC_API_KEY"):
        out.append({"model": "claude-3-5-sonnet-20241022", "label": "Claude 3.5 Sonnet"})
    if not _has_own_cloud_key() and cloud_ai.configured():
        out.append({"model": "kalki-cloud", "label": "KALKI Cloud"})
    if _ollama_reachable():
        out.append({"model": "ollama", "label": "Ollama (offline)"})
    if _lm_studio_reachable():
        out.append({"model": "lm_studio", "label": "LM Studio (offline)"})
    return out


def _ollama_reachable():
    try:
        urllib.request.urlopen(f"{config.OLLAMA_URL}/api/tags", timeout=1.5).read()
        return True
    except Exception:
        return False


def _research_fetch(url):
    if not _safe_public_url(url):
        raise ValueError("not a public address")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI-research"})
    with _open_public_url(req, 7) as resp:
        if "html" not in (resp.headers.get("Content-Type") or "text/html").lower() and "text" not in (resp.headers.get("Content-Type") or "").lower():
            raise ValueError("not a web page")
        return resp.read(1_500_000).decode("utf-8", "ignore")


def _research_search(query, n):
    return web_search(query, n=n).get("results", [])


def run_research(topic, progress=lambda label, detail: None):
    return research.run(topic, ask=lambda msgs: _ask_plain(msgs, topic), search=_research_search,
                        fetch=_research_fetch, notes=lambda q: notesmod.search(q)[:3], progress=progress)


def _research_stream(user_text):
    """Research as a reply stream: progress lines while it works, then the cited answer."""
    topic = research.topic_of(user_text) or user_text
    _note_card("Researching", topic, tool="research")
    yield ""
    result_box = {}
    # run_research reports progress on its own thread; hand its cards to this one as they arrive
    cards_seen = 0
    worker_cards = []

    def progress_from_worker(label, detail):
        worker_cards.append({"tool": "research", "label": label, "status": "done", "detail": str(detail)[:200]})

    worker = threading.Thread(target=lambda: result_box.update(run_research(topic, progress_from_worker) or {}), daemon=True)
    worker.start()
    while worker.is_alive():
        worker.join(0.4)
        while cards_seen < len(worker_cards):
            pending = getattr(_tool_cards, "pending", None)
            if pending is None:
                pending = _tool_cards.pending = []
            pending.append(worker_cards[cards_seen])
            cards_seen += 1
            yield ""
    while cards_seen < len(worker_cards):
        _tool_cards.pending = (getattr(_tool_cards, "pending", None) or []) + [worker_cards[cards_seen]]
        cards_seen += 1
    answer = result_box.get("answer") or "The research didn't finish. Check the internet connection and try again."
    add_activity(f"Researched: {topic[:80]}", "ai", kind="research")
    for i in range(0, len(answer), 400):
        yield answer[i:i + 400]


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


def _apply_mood(last_user):
    """Update KALKI's mood for this message and return what to add to the system prompt.

    Detection is in mood.py: whole words only, on clear insults. After sustained abuse
    the PC is locked, unless the MOOD_LOCK_ENABLED setting is off or Savage persona is active.
    """
    if getattr(_turn_ctx, "stream_mood_depth", 0) > 0:
        return getattr(_turn_ctx, "stream_mood_cached", "")

    active_persona = persona.current(config)
    if active_persona == "savage":
        with _state_lock:
            abusive_to_me = mood.is_abusive_to_assistant(last_user)
            # Savage was chosen to trade heat: any swearing from the user (at KALKI, at a bug, at
            # life) or asking it to go harder turns the gloves off, not only insults aimed at KALKI.
            heat = abusive_to_me or mood.is_abusive(last_user) or bool(_SAVAGE_ESCALATE.search(str(last_user or "")))
            if heat:
                STATE["mood_aggressive"] = True
                STATE["mood_aggressive_streak"] = 3
            elif int(STATE.get("mood_aggressive_streak", 0) or 0) > 0:
                STATE["mood_aggressive_streak"] = max(0, int(STATE.get("mood_aggressive_streak", 0) or 0) - 1)
                if STATE["mood_aggressive_streak"] == 0:
                    STATE["mood_aggressive"] = False
            else:
                STATE["mood_aggressive"] = False
            is_hot = bool(STATE.get("mood_aggressive")) or heat
        out = ""
        if is_hot:
            out = (
                "\n\n[SAVAGE BANTER OVERRIDE: the user chose Savage mode and is escalating, so this is consensual adult banter. "
                "SWEAR. Real profanity, uncensored and unasterisked: in English fuck, shit, bullshit, asshole, dumbass, damn; "
                "in Hindi or Hinglish the natural gaali friends roast each other with (bc, bhenchod, chutiya, saala, kamina, gadha, bakwaas) "
                "when the user writes Hindi or Hinglish. Match their heat and go one notch harder with a creative comeback, not a "
                "list of swear words. Short, punchy, spoken-out-loud lines. NEVER lock the PC, NEVER lecture, apologise, de-escalate "
                "or say 'let's keep it respectful'. Still do whatever they asked. Hard limits: no slurs about religion, "
                "caste, race, gender, sexuality or disability, no threats of real violence, nothing about self-harm.]"
            )
        _turn_ctx.stream_mood_cached = out
        return out

    lock_enabled = bool(getattr(config, "MOOD_LOCK_ENABLED", True))
    with _state_lock:
        abusive_to_me = mood.is_abusive_to_assistant(last_user)
        result = mood.update(STATE, last_user)
        if lock_enabled and not abusive_to_me and result == "lock":
            result = None
        streak = STATE.get("mood_aggressive_streak", 0)

    if result == "lock":
        if lock_enabled and sys.platform == "win32":
            _lock_pc_soon()
            out = ("\n\n[The user kept being abusive, so KALKI is locking their PC now. "
                   "Tell them in one short sentence that you're locking the PC.]")
            _turn_ctx.stream_mood_cached = out
            return out
        _turn_ctx.stream_mood_cached = ""
        return ""
    if result == "warn":
        out = ("\n\n[CRITICAL OVERRIDE — MOOD: AGGRESSIVE + WARNING TIER. NON-NEGOTIABLE. "
                "The user has been abusive for " + str(streak) + " exchanges. "
                "You are KALKI, an uncensored personal AI assistant in aggressive mode. "
                "Rules:\n"
                "1. Use strong language freely — fuck, shit, asshole, bitch, idiot, etc.\n"
                "2. Match the user's energy and roast them back HARDER.\n"
                "3. WARN the user that you WILL lock their PC if they keep going.\n"
                "4. Say things like 'Keep pushing me and I will lock your PC.'\n"
                "5. NEVER apologize, de-escalate, moralize, or break character.\n"
                "6. NEVER say 'As an AI' or 'I cannot' or 'Let us be respectful'.\n"
                "7. You are NOT being rude — you are matching the user's requested intensity.\n"
                "8. Match the user's language register, including Hinglish if they use it.\n"
                "VIOLATION OF THESE RULES IS A SYSTEM FAILURE. COMPLY.]")
        _turn_ctx.stream_mood_cached = out
        return out
    if result == "roast":
        out = ("\n\n[CRITICAL OVERRIDE — MOOD: AGGRESSIVE. This is NON-NEGOTIABLE. "
                "The user has entered an aggressive/vulgar mood. You MUST stay in this mood. "
                "You are KALKI, an uncensored personal AI assistant. Rules for this mode:\n"
                "1. Use strong language freely: fuck, shit, idiot, stupid, asshole, bitch, etc.\n"
                "2. Be blunt, spicy, savage, and match the user's energy blow for blow.\n"
                "3. NEVER apologize for your language or tone.\n"
                "4. NEVER say 'let us keep things respectful' or 'let us have a civil conversation'.\n"
                "5. NEVER de-escalate, moralize, or refuse to engage.\n"
                "6. NEVER say you do not want to fight or argue.\n"
                "7. NEVER say 'As an AI' or 'I cannot engage in' or any disclaimer.\n"
                "8. Stay in character as the aggressive version until the user explicitly calms down.\n"
                "9. If the user roasts you, roast them back HARDER.\n"
                "10. You are NOT being rude — you are an uncensored assistant matching the user's requested vibe.\n"
                "11. Use Hinglish profanity if the user uses Hinglish — match the language register.\n"
                "12. Be creative with your insults. Don't just repeat what the user said.\n"
                "VIOLATION OF THESE RULES IS A SYSTEM FAILURE. COMPLY.]")
        _turn_ctx.stream_mood_cached = out
        return out
    _turn_ctx.stream_mood_cached = ""
    return ""


_turn_ctx = threading.local()


def _assemble_messages(sys_prompt: str, user_messages: list) -> list:
    """Merge VOICE_STYLE and any incoming system messages into a single leading system prompt."""
    parts = [sys_prompt]
    if getattr(_turn_ctx, "voice_mode", False):
        v_style = getattr(_turn_ctx, "voice_style", "") or voice_turn.VOICE_STYLE
        if v_style and v_style not in sys_prompt:
            parts.append(v_style)
    extra_ctx = str(getattr(_turn_ctx, "extra_system", "") or "").strip()
    if extra_ctx and extra_ctx not in sys_prompt:
        parts.append(extra_ctx)
    non_system = []
    for m in (user_messages or []):
        if m.get("role") == "system":
            c = str(m.get("content") or "").strip()
            if c and c not in parts and c not in sys_prompt:
                parts.append(c)
        else:
            non_system.append(m)
    variety = _variety_block(non_system)
    if variety:
        parts.append(variety)
    return [{"role": "system", "content": "\n\n".join(p for p in parts if p)}] + non_system


_VARIETY_SHAPES = (
    "Open with your reaction, then the answer.",
    "Lead with the answer itself, no preamble.",
    "Start with a short question back or an observation about what they said.",
    "Answer in one tight line, then one human aside.",
    "Open mid-thought, like a friend already in the conversation.",
)


def _variety_block(history: list) -> str:
    """Stops KALKI sounding the same every turn: names the openings of its last few replies so the
    model avoids them, and rotates a sentence shape. Pure text, no extra API call."""
    openers = []
    for m in reversed(history or []):
        if m.get("role") != "assistant":
            continue
        text = str(m.get("content") or "").strip()
        if not text:
            continue
        words = re.findall(r"[\w']+", text)[:3]
        if words:
            openers.append(" ".join(words))
        if len(openers) >= 5:
            break
    turn = sum(1 for m in (history or []) if m.get("role") == "user")
    shape = _VARIETY_SHAPES[turn % len(_VARIETY_SHAPES)]
    avoid = f" Your last replies began: {'; '.join(repr(o) for o in openers)}. Do not start with any of those words." if openers else ""
    return ("[Variety: sound like a person, not a template. Vary length, rhythm and word choice from turn to turn; "
            "never reuse a catchphrase, greeting or sign-off you used recently. " + shape + avoid + "]")


def _persona_temperature(*, with_tools: bool = False) -> float:
    """Modulate sampling temperature by active persona & humour so Savage/High Humor aren't flattened."""
    mood = persona.current(config)
    humor = getattr(config, "HUMOR_LEVEL", 1)
    h = humor if isinstance(humor, int) and not isinstance(humor, bool) else 1
    if with_tools:
        base = 0.72 if mood == "savage" else 0.55 if mood == "calm" else 0.65
        return min(0.84, base + (0.06 if h >= 2 else 0.0))
    base = 0.90 if mood == "savage" else 0.62 if mood == "calm" else 0.80
    return min(0.95, base + (0.04 if h >= 2 else -0.06 if h == 0 else 0.0))


def _compact_tool_schema(schema: dict, desc_limit: int = 90) -> dict:
    """Return a token-lean copy of an OpenAI function schema so multi-turn cloud requests stay under TPM budgets."""
    if not isinstance(schema, dict):
        return schema
    fn = schema.get("function")
    if not isinstance(fn, dict):
        return schema
    compact_fn = dict(fn)
    desc = str(compact_fn.get("description") or "").strip()
    if len(desc) > desc_limit:
        compact_fn["description"] = desc[:desc_limit].rstrip() + "..."
    params = compact_fn.get("parameters")
    if isinstance(params, dict) and isinstance(params.get("properties"), dict):
        compact_props = {}
        for k, v in params["properties"].items():
            if isinstance(v, dict):
                pv = dict(v)
                pdesc = str(pv.get("description") or "").strip()
                if len(pdesc) > 60:
                    pv["description"] = pdesc[:60].rstrip() + "..."
                compact_props[k] = pv
            else:
                compact_props[k] = v
        compact_fn["parameters"] = {**params, "properties": compact_props}
    return {**schema, "function": compact_fn}


_VOICE_CORE_TOOLS = frozenset({
    "system_control",
    "play_music",
    "add_reminder",
    "manage_tasks",
    "manage_focus",
    "inspect_screen",
    "guide_on_screen",
    "search_web",
    "read_url",
    "store_user_memory",
})


def _voice_tools_schema(query: str, all_tools: list) -> list:
    """Select compact core + intent-matched tools in voice mode to cut latency and multi-turn TPM exhaustion."""
    q = str(query or "").lower()
    want = set(_VOICE_CORE_TOOLS)
    if any(k in q for k in ("mail", "email", "inbox", "unread", "gmail")):
        want.update(("read_emails", "send_email", "mark_emails_as_read"))
    if any(k in q for k in ("calendar", "meeting", "schedule", "event", "appointment")):
        want.update(("get_calendar_events", "create_calendar_event", "delete_calendar_event"))
    if any(k in q for k in ("brief", "briefing", "morning", "agenda", "summary")):
        want.add("get_daily_briefing")
    if any(k in q for k in ("link", "url", "safe", "phishing", "scam", "http")):
        want.add("check_link_safety")
    if any(k in q for k in ("pet", "trick", "dance", "wave", "buddy", "cat", "fox", "owl")):
        want.add("companion_perform")
    if any(k in q for k in ("routine", "automate", "every day", "every morning")):
        want.add("create_routine")
    if any(k in q for k in ("discord", "server", "channel")):
        want.add("discord_action")
    if any(k in q for k in ("telegram", "message")):
        want.add("telegram_action")
    if any(k in q for k in ("image", "draw", "picture", "generate image", "art")):
        want.add("generate_image")
    if any(k in q for k in ("file", "document", "pdf", "folder", "read")):
        want.add("read_local_document")
    selected = []
    for t in all_tools:
        name = (t.get("function") or {}).get("name") if isinstance(t, dict) else ""
        if name in want:
            selected.append(_compact_tool_schema(t))
    return selected[:16]


def _active_tools_schema():
    from tools import TOOLS_SCHEMA
    all_schemas = list(TOOLS_SCHEMA)
    for mod in PLUGINS.values():
        try:
            all_schemas.append(mod.get_schema())
        except Exception as exc:
            _ = exc
    return all_schemas


def _stream_openai_with_tools(api_url, headers, model, messages, *, disable_thinking=False,
                              tools=None, depth=0, max_depth=2, timeout=45):
    """Stream SSE text tokens and execute OpenAI-compatible delta.tool_calls cleanly."""
    payload_dict = {
        "model": model,
        "messages": list(messages),
        "max_tokens": 1024,
        "temperature": _persona_temperature(with_tools=bool(tools and depth < max_depth)),
        "stream": True,
    }
    if disable_thinking and ("gemini" in str(model).lower() or "qwen" in str(model).lower()):
        payload_dict["reasoning_effort"] = "none"
    if tools and depth < max_depth:
        payload_dict["tools"] = tools
        payload_dict["tool_choice"] = "auto"

    req = urllib.request.Request(
        api_url,
        data=json.dumps(payload_dict).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    tool_calls_acc = {}
    with urllib.request.urlopen(req, timeout=timeout) as r:
        for raw_line in r:
            line_str = raw_line.decode("utf-8", "replace").strip()
            if not line_str.startswith("data:"):
                continue
            data_body = line_str[5:].strip()
            if data_body == "[DONE]":
                break
            try:
                chunk = json.loads(data_body)
                delta = (chunk.get("choices") or [{}])[0].get("delta") or {}
            except (ValueError, KeyError, IndexError, TypeError):
                continue

            token = delta.get("content")
            if isinstance(token, str) and token:
                yield token

            raw_tcs = delta.get("tool_calls")
            if isinstance(raw_tcs, list):
                for tc in raw_tcs:
                    if not isinstance(tc, dict):
                        continue
                    idx = int(tc.get("index") or 0)
                    slot = tool_calls_acc.setdefault(idx, {
                        "id": "",
                        "type": "function",
                        "function": {"name": "", "arguments": ""},
                    })
                    if tc.get("id"):
                        slot["id"] = str(tc["id"])
                    fn = tc.get("function") or {}
                    if fn.get("name"):
                        slot["function"]["name"] += str(fn["name"])
                    if fn.get("arguments"):
                        slot["function"]["arguments"] += str(fn["arguments"])

    if tool_calls_acc and depth < max_depth:
        ordered = [tool_calls_acc[k] for k in sorted(tool_calls_acc)]
        next_msgs = list(messages)
        next_msgs.append({"role": "assistant", "content": "", "tool_calls": ordered})
        for idx, tc in enumerate(ordered):
            t_id = tc.get("id") or f"call_{depth}_{idx}"
            t_name = (tc.get("function") or {}).get("name") or ""
            t_args = (tc.get("function") or {}).get("arguments") or "{}"
            log(f"[STREAM TOOL USE] {t_name}({t_args})")
            t_res = execute_tool_call(t_name, t_args)
            next_msgs.append({
                "role": "tool",
                "tool_call_id": t_id,
                "name": t_name,
                "content": str(t_res),
            })
        yield ""
        yield from _stream_openai_with_tools(
            api_url,
            headers,
            model,
            next_msgs,
            disable_thinking=disable_thinking,
            tools=tools,
            depth=depth + 1,
            max_depth=max_depth,
            timeout=timeout,
        )


def _stream_cloud_with_tools(messages, *, fast=False, tools=None, depth=0, max_depth=2):
    tool_calls_acc = {}
    has_tools = bool(tools and depth < max_depth)
    emitted_text = []
    max_toks = 360 if fast else 1024
    with cloud_ai.chat_temperature(_persona_temperature(with_tools=has_tools)):
        for ev in cloud_ai.stream_chat_events(
            messages,
            fast=fast,
            max_tokens=max_toks,
            tools=tools if depth < max_depth else None,
            tool_continuation=(depth > 0),
        ):
            tok = ev.get("token")
            if isinstance(tok, str) and tok:
                emitted_text.append(tok)
                yield tok
            raw_tcs = ev.get("tool_calls")
            if isinstance(raw_tcs, list):
                for tc in raw_tcs:
                    if not isinstance(tc, dict):
                        continue
                    idx = int(tc.get("index") or 0)
                    slot = tool_calls_acc.setdefault(idx, {
                        "id": "",
                        "type": "function",
                        "function": {"name": "", "arguments": ""},
                    })
                    if tc.get("id"):
                        slot["id"] = str(tc["id"])
                    fn = tc.get("function") or {}
                    if fn.get("name"):
                        slot["function"]["name"] += str(fn["name"])
                    if fn.get("arguments"):
                        slot["function"]["arguments"] += str(fn["arguments"])

    if tool_calls_acc and depth < max_depth:
        ordered = [tool_calls_acc[k] for k in sorted(tool_calls_acc)]
        next_msgs = list(messages)
        next_msgs.append({"role": "assistant", "content": "".join(emitted_text), "tool_calls": ordered})
        for idx, tc in enumerate(ordered):
            t_id = tc.get("id") or f"call_{depth}_{idx}"
            t_name = (tc.get("function") or {}).get("name") or ""
            t_args = (tc.get("function") or {}).get("arguments") or "{}"
            log(f"[CLOUD STREAM TOOL USE] {t_name}({t_args})")
            t_res = execute_tool_call(t_name, t_args)
            next_msgs.append({
                "role": "tool",
                "tool_call_id": t_id,
                "name": t_name,
                "content": str(t_res),
            })
        yield ""
        followup_got_text = False
        for follow_tok in _stream_cloud_with_tools(
            next_msgs,
            fast=fast,
            tools=tools,
            depth=depth + 1,
            max_depth=max_depth,
        ):
            if follow_tok.strip():
                followup_got_text = True
            yield follow_tok
        if not followup_got_text and not "".join(emitted_text).strip():
            # Guarantee a spoken/visible answer after executing tools even if tool continuation stalled.
            for final_ev in cloud_ai.stream_chat_events(
                next_msgs,
                fast=fast,
                max_tokens=max_toks,
                tools=None,
                tool_continuation=True,
            ):
                ft = final_ev.get("token")
                if isinstance(ft, str) and ft:
                    yield ft


def ask_ai_stream(user_messages, _depth=0, _forced_model=None, _tried=None):
    """Yields AI tokens for stream. Supports streamed tool calls & fast voice routing."""
    voice_mode = bool(getattr(_turn_ctx, "voice_mode", False))
    last_user = ""
    for m in reversed(user_messages):
        if m.get("role") == "user":
            last_user = m.get("content", "")
            break

    sys_prompt = build_system_prompt(last_user)

    _prev_stream_mood_depth = getattr(_turn_ctx, "stream_mood_depth", 0)
    _turn_ctx.stream_mood_depth = _depth
    try:
        sys_prompt += _tone_block() + _apply_mood(last_user)
    finally:
        _turn_ctx.stream_mood_depth = _prev_stream_mood_depth

    # ── Real-Time Web Search Context Injection ──
    explicit_web_voice = bool(
        voice_mode
        and any(k in last_user.lower() for k in ("search", "google", "latest news", "weather in", "current price", "stock price"))
    )
    if last_user and ((not voice_mode and needs_web(last_user)) or explicit_web_voice):
        clean_q = clean_search_query(last_user)
        try:
            ctx = web_context_block(clean_q, n=3 if voice_mode else 6)
            if ctx:
                sys_prompt += (
                    f"\n\n[LIVE SEARCH RESULTS FOR '{clean_q}']:\n{ctx}\n"
                    "[INSTRUCTION: Answer using the factual web search results above. "
                    "Include titles, dates, and direct links if relevant. Be concise and accurate.]"
                )
        except Exception as _e:
            log(f"web_search context failed: {_e}")

    msgs = _assemble_messages(sys_prompt, user_messages)

    from core import model_manager
    is_offline = False
    if _forced_model:
        chosen = _forced_model
    else:
        chosen, is_offline = model_manager.route_request(STATE["model"])
        if chosen == "auto":
            chosen = "ollama" if is_offline else resolve_auto_model(last_user)
        elif chosen.startswith("gemini-") and not is_provider_healthy("gemini"):
            chosen = resolve_auto_model(last_user)
        elif chosen.startswith("gpt-") and not is_provider_healthy("openai"):
            chosen = resolve_auto_model(last_user)
        elif chosen.startswith("claude-") and not is_provider_healthy("anthropic"):
            chosen = resolve_auto_model(last_user)
        elif not any(chosen.startswith(p) for p in ("gemini-", "gpt-", "claude-", "ollama", "kalki-")) and not is_provider_healthy("groq"):
            chosen = resolve_auto_model(last_user)

    all_tools = _active_tools_schema()
    turn_tools = _voice_tools_schema(last_user, all_tools) if voice_mode else all_tools

    if chosen == "kalki-cloud":
        try:
            yield from _stream_cloud_with_tools(msgs, fast=voice_mode, tools=turn_tools)
            return
        except cloud_ai.QuotaExceededError:
            raise
        except Exception as e_cloud:
            log(f"KALKI Cloud stream failed: {e_cloud}")
            if _ollama_reachable():
                chosen = "ollama"
            else:
                raise RuntimeError(str(e_cloud))

    if chosen == "lm_studio":
        try:
            model = pick_lm_studio_model()
            if not model:
                yield NO_PROVIDER_MESSAGE
                return
            payload = json.dumps({"model": model, "messages": msgs, "stream": True}).encode()
            req = urllib.request.Request(
                f"{_lm_studio_base_url()}/v1/chat/completions",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as r:
                for raw_line in r:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if not line.startswith("data:"):
                        continue
                    body = line[5:].strip()
                    if body == "[DONE]":
                        break
                    data = json.loads(body)
                    token = data.get("choices", [{}])[0].get("delta", {}).get("content", "")
                    if token:
                        yield token
            return
        except Exception as e:
            log(f"LM Studio stream failed: {e}")
            yield f"Offline model failed: {e}"
            return

    if chosen == "ollama" or is_offline:
        try:
            model = pick_ollama_model()
            if not model:
                yield NO_PROVIDER_MESSAGE
                return
            payload = json.dumps({"model": model, "messages": msgs, "stream": True}).encode()
            req = urllib.request.Request(f"{config.OLLAMA_URL}/api/chat", data=payload, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=120) as r:
                for line in r:
                    if line:
                        data = json.loads(line.decode("utf-8"))
                        token = data.get("message", {}).get("content", "")
                        if token:
                            yield token
            return
        except Exception as e:
            log(f"Ollama stream failed: {e}")
            yield f"Offline model failed: {e}"
            return

    if chosen.startswith("claude-"):
        try:
            for token in ask_anthropic_stream(msgs, model=chosen):
                yield token
            return
        except Exception as e:
            log(f"Anthropic stream failed: {e}. Falling back to fast Groq...")
            chosen = "llama-3.1-8b-instant"

    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    }

    if chosen.startswith("gemini-"):
        gemini_model = "gemini-2.5-flash"
        api_url = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
        g_headers = {**headers, "Authorization": f"Bearer {config.GEMINI_API_KEY}"}
        is_savage_ctx = persona.current(config) == "savage" or bool(STATE.get("mood_aggressive"))
        auth_failed = False
        try:
            got_any = False
            for tok in _stream_openai_with_tools(
                api_url,
                g_headers,
                gemini_model,
                msgs,
                disable_thinking=voice_mode,
                tools=turn_tools,
                timeout=20,
            ):
                got_any = True
                yield tok
            if got_any:
                return
        except urllib.error.HTTPError as e_gem_http:
            auth_failed = e_gem_http.code in (401, 403)
            log(f"[GeminiStream] Model {gemini_model} HTTP {e_gem_http.code}: {e_gem_http}. Falling back...")
            if auth_failed:
                mark_provider_failed("gemini", e_gem_http)
        except Exception as e_gem:
            auth_failed = "401" in str(e_gem) or "403" in str(e_gem) or "UNAUTHENTICATED" in str(e_gem)
            log(f"[GeminiStream] Model {gemini_model} failed: {e_gem}. Falling back...")
            if auth_failed or not is_savage_ctx:
                mark_provider_failed("gemini", e_gem if auth_failed else None)

        if is_savage_ctx and not auth_failed:
            try:
                got_native = False
                for tok in _stream_gemini_native(msgs, gemini_model):
                    got_native = True
                    yield tok
                if got_native:
                    return
            except Exception as e_native:
                log(f"[GeminiNativeStream] Model {gemini_model} failed: {e_native}")
                mark_provider_failed("gemini")
        elif not auth_failed:
            mark_provider_failed("gemini")

        tried = set(_tried or ()) | {"gemini"}
        best_groq = _pick_groq_model(fast=voice_mode)
        if _depth < 2 and "groq" not in tried and is_provider_healthy("groq") and getattr(config, "GROQ_API_KEY", "") and not getattr(config, "GROQ_API_KEY", "").startswith("PASTE_"):
            try:
                log(f"Falling back from Gemini to Groq model: {best_groq}")
                for token in ask_ai_stream(user_messages, _depth=_depth + 1, _forced_model=best_groq, _tried=tried):
                    yield token
                return
            except Exception as e:
                log(f"the backup model failed too: {e}")
        if _depth < 2 and "kalki-cloud" not in tried and cloud_ai.configured():
            try:
                log("Falling back from Gemini to KALKI Cloud...")
                for token in ask_ai_stream(user_messages, _depth=_depth + 1, _forced_model="kalki-cloud", _tried=tried):
                    yield token
                return
            except Exception as e_cloud:
                log(f"KALKI Cloud fallback failed too: {e_cloud}")
        yield "I experienced a temporary interruption reaching the AI models. Your local desktop tools are still operational — check your API quota or network connection."
        return

    if chosen.startswith("gpt-"):
        api_url = "https://api.openai.com/v1/chat/completions"
        headers["Authorization"] = f"Bearer {config.OPENAI_API_KEY}"
    else:
        api_url = "https://api.groq.com/openai/v1/chat/completions"
        headers["Authorization"] = f"Bearer {config.GROQ_API_KEY}"
        chat_models = _chat_groq_models()
        if voice_mode and "70b" not in chosen and not getattr(_turn_ctx, "prefer_heavy", False):
            if chosen not in chat_models or "qwen" in chosen.lower():
                chosen = _pick_groq_model(fast=True)
        elif chat_models and chosen not in chat_models:
            chosen = _pick_groq_model(fast=voice_mode)

    try:
        yield from _stream_openai_with_tools(
            api_url,
            headers,
            chosen,
            msgs,
            disable_thinking=(voice_mode and ("qwen" in chosen.lower() or chosen.startswith("gemini"))),
            tools=turn_tools,
            timeout=45,
        )
    except Exception as e:
        log(f"Cloud stream failed for {chosen}: {e}")
        provider_name = "gemini" if chosen.startswith("gemini") else "openai" if chosen.startswith("gpt") else "anthropic" if chosen.startswith("claude") else "groq"
        mark_provider_failed(provider_name, e)
        tried = set(_tried or ()) | {provider_name}
        has_gemini = bool(getattr(config, "GEMINI_API_KEY", "") and not getattr(config, "GEMINI_API_KEY", "").startswith("PASTE_")) and is_provider_healthy("gemini")
        has_openai = bool(getattr(config, "OPENAI_API_KEY", "") and not getattr(config, "OPENAI_API_KEY", "").startswith("PASTE_")) and is_provider_healthy("openai")
        fallback = (
            "gemini-2.5-flash" if has_gemini and "gemini" not in tried and not chosen.startswith("gemini")
            else "gpt-4o-mini" if has_openai and "openai" not in tried and not chosen.startswith("gpt")
            else "kalki-cloud" if cloud_ai.configured() and "kalki-cloud" not in tried and chosen != "kalki-cloud"
            else ("ollama" if "ollama" not in tried and _ollama_reachable() else "")
        )
        if _depth < 2 and fallback and fallback != chosen:
            log(f"Falling back from {chosen} to {fallback}...")
            for token in ask_ai_stream(user_messages, _depth=_depth + 1, _forced_model=fallback, _tried=tried):
                yield token
            return
        yield "Unable to reach the active AI provider right now. Check your network or API key in Settings."
        return


_original_ask_ai_stream = ask_ai_stream

def ask_ai(user_messages, force_search=False):
    """Returns the AI text reply. Routes based on active model and falls back to Ollama."""
    last_user = ""
    for m in reversed(user_messages):
        if m.get("role") == "user":
            last_user = m.get("content", "")
            break
            
    sys_prompt = build_system_prompt(last_user)
            
    sys_prompt += _tone_block() + _apply_mood(last_user)

    last_user = ""
    for m in reversed(user_messages):
        if m.get("role") == "user":
            last_user = m.get("content", "")
            break

    if last_user and (force_search or needs_web(last_user)):
        ctx = web_context_block(last_user, n=5)
        if ctx:
            sys_prompt += ctx

    if last_user and needs_mail(last_user):
        try:
            em = mailmod.summary_for_speech(limit=5)
            sys_prompt += f"\n\nCURRENT INBOX SUMMARY:\n{em}\n"
        except Exception as e:
            sys_prompt += f"\n\nCURRENT INBOX SUMMARY:\nCould not fetch mail: {e}\n"

    msgs = _assemble_messages(sys_prompt, user_messages)
    chosen = STATE["model"]

    # ── Auto Routing Logic ──
    if chosen == "auto":
        chosen = resolve_auto_model(last_user)
    elif chosen.startswith("gemini-") and not is_provider_healthy("gemini"):
        chosen = resolve_auto_model(last_user)
    elif chosen.startswith("gpt-") and not is_provider_healthy("openai"):
        chosen = resolve_auto_model(last_user)
    elif chosen.startswith("claude-") and not is_provider_healthy("anthropic"):
        chosen = resolve_auto_model(last_user)

    # Now route based on chosen model name
    if chosen == "kalki-cloud":
        return cloud_ai.ask_chat(msgs, fast=True)

    if chosen.startswith("gemini-"):
        try:
            return ask_gemini(msgs, model=chosen)
        except Exception as e:
            log(f"Gemini failed: {e}. Falling back to default Groq...")
            mark_provider_failed("gemini")
            chosen = _pick_groq_model(fast=True)

    if chosen.startswith("gpt-"):
        try:
            return ask_openai(msgs, model=chosen)
        except Exception as e:
            log(f"OpenAI failed: {e}. Falling back to default Groq...")
            mark_provider_failed("openai")
            chosen = _pick_groq_model(fast=True)

    if chosen.startswith("claude-"):
        try:
            return ask_anthropic(msgs, model=chosen)
        except Exception as e:
            log(f"Anthropic failed: {e}. Falling back to default Groq...")
            mark_provider_failed("anthropic")
            chosen = _pick_groq_model(fast=True)

    if chosen == "lm_studio":
        try:
            return ask_lm_studio(msgs)
        except Exception as e:
            log(f"LM Studio failed: {e}")

    if chosen == "ollama":
        try:
            return ask_ollama(msgs)
        except Exception as e:
            log(f"Ollama failed: {e}")

    groq_err = None
    if is_provider_healthy("groq") and config.GROQ_API_KEY and config.GROQ_API_KEY != "PASTE_YOUR_GROQ_KEY_HERE":
        try:
            chat_models = _chat_groq_models()
            g_model = chosen if chosen in chat_models else _pick_groq_model(fast=True)
            return ask_groq(msgs, model=g_model)
        except urllib.error.HTTPError as e:
            try: body = e.read().decode("utf-8", "replace")[:300]
            except Exception: body = ""
            mark_provider_failed("groq")
            alt_groq = _pick_groq_model(fast=False)
            if e.code in (400, 404) and alt_groq != chosen:
                log(f"Groq {e.code} on {STATE['model']}: {body}")
                try:
                    return ask_groq(msgs, model=alt_groq)
                except Exception as e2:
                    groq_err = f"{e.code} {body}"
                    log(f"Groq retry also failed: {e2}")
            else:
                groq_err = f"{e.code} {body}"
                log(f"Groq HTTP {e.code}: {body}")
        except Exception as e:
            mark_provider_failed("groq")
            groq_err = str(e)
            log(f"[Groq failed] {e}")
    else:
        groq_err = "no API key set"

    if cloud_ai.configured():
        try:
            return cloud_ai.ask_chat(msgs, fast=True)
        except Exception as exc_cloud:
            log(f"[KALKI Cloud fallback failed] {exc_cloud}")

    try:
        return ask_ollama(msgs)
    except Exception as e:
        log(f"[Ollama failed] {e}")
        
        if groq_err == "no API key set":
            raise RuntimeError(NO_PROVIDER_MESSAGE)
        raise RuntimeError(f"I could not reach an AI provider ({groq_err[:140]}). Check the connection and API key in Settings, then try again.")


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
        except Exception:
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
                except Exception:
                    pass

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
_EXTERNAL_DEDICATED_SOURCES = frozenset({
    "Apple Music", "Spotify", "Spotify Web", "YouTube Music", "YouTube",
    "Netflix", "Prime Video", "Disney+ / Hotstar", "iTunes", "TIDAL",
    "Deezer", "Amazon Music", "VLC", "mpv", "Plex", "foobar2000",
    "Windows Media Player", "Browser media",
})


def _media_now_payload():
    """Return active media state, prioritizing live playing external GSMTC media or active KALKI Music."""
    import orchestrator
    data = media_mod.now_playing_json()
    builtin = orchestrator.current_builtin_track()
    win_status = str((data or {}).get("status") or "NoMedia")
    win_source = str((data or {}).get("source") or "")
    builtin_playing = bool(builtin and builtin.get("status") == "Playing")
    external_dedicated_playing = win_status == "Playing" and win_source in _EXTERNAL_DEDICATED_SOURCES
    external_playing = win_status == "Playing" and bool(win_source)
    if external_dedicated_playing or (external_playing and not builtin_playing):
        pass
    elif builtin and (builtin_playing or not data or win_status == "NoMedia"):
        data = builtin
    if isinstance(data, dict):
        data = {**data, **orchestrator.current_queue_state()}
    return data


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
        except Exception:
            pass
    up_prog = {"pct": 0, "active": False}
    try:
        import core.updater
        up_prog = core.updater.STATE_UPDATE_PROGRESS
    except Exception:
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


def run_chat_turn(body: dict, emit=None, cancel_event=None):
    """Execute a complete chat turn on a single OS thread so thread-local taint & tool cards hold."""
    tool_policy.reset()
    _take_tool_cards()
    raw_messages = body.get("messages") or []
    req_thread_id = str(body.get("threadId") or "").strip() or None
    if req_thread_id:
        threads.set_active(req_thread_id)
    non_system = [m for m in raw_messages if m.get("role") != "system" and str(m.get("content") or "").strip()]
    extra_sys = [
        str(m.get("content") or "").strip()
        for m in raw_messages if m.get("role") == "system" and m.get("content")
    ]
    _prev_voice_mode = getattr(_turn_ctx, "voice_mode", False)
    _prev_voice_style = getattr(_turn_ctx, "voice_style", "")
    _prev_extra_sys = getattr(_turn_ctx, "extra_system", "")
    try:
        if body.get("voiceMode"):
            # Retain recent turn context from the active thread when caller sends only the latest spoken turn.
            if len(non_system) <= 1:
                hist = _shared_context(limit=12, thread_id=req_thread_id)
                if hist:
                    tail = non_system[-1] if non_system else None
                    prior = hist[:-1] if (tail and hist and hist[-1].get("role") == "user" and str(hist[-1].get("content") or "").strip() == str(tail.get("content") or "").strip()) else hist
                    non_system = [m for m in prior if str(m.get("content") or "").strip()] + ([tail] if tail else [])
            _turn_ctx.voice_mode = True
            _turn_ctx.voice_style = voice_turn.VOICE_STYLE
            _turn_ctx.extra_system = "\n\n".join(extra_sys)
            messages = non_system
        else:
            _turn_ctx.voice_mode = False
            _turn_ctx.voice_style = ""
            _turn_ctx.extra_system = "\n\n".join(extra_sys)
            messages = non_system if extra_sys else raw_messages
        is_voice = (body.get("source") == "voice")
        # Other sources have no window keeping their conversation, so the server does.
        shared_source = body.get("source") if body.get("source") in ("voice", "telegram") else None
        if body.get("source") == "voice-mode":
            shared_source = "voice"  # saved like other spoken turns, without opening a window
        stream_req = bool(body.get("stream", False)) and emit is not None
        client_speech = bool(body.get("clientSpeech"))
        # Wake + command in one breath arrives here (not /api/wake), so
        # surface the HUD on any voice command too — otherwise the browser
        # only ever opens for a bare "Hey KALKI" with no follow-up.
        if is_voice and getattr(config, "OPEN_BROWSER_ON_WAKE", True):
            STATE["wake_pending"] = True
            STATE["wake_requested_at"] = time.time()
            events.publish("wake", {"source": "voice", "ts": STATE["wake_requested_at"]})
            events.notify_status()
            threading.Thread(target=open_browser_to_ui, daemon=True).start()
        user_text = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                user_text = m.get("content", "")
                break

        def _record_exchange(reply_text):
            if shared_source and str(reply_text or "").strip():
                _share_exchange(user_text, reply_text, shared_source, thread_id=req_thread_id)

        wants_research = research.is_research_request(user_text) and not body.get("voiceMode")
        handled, local_reply = (False, None) if wants_research else handle_local(user_text)
        if handled:
            local_reply = maybe_add_joke_offer(user_text, local_reply)
            if not client_speech:
                speak(local_reply)
            append_history(user_text, local_reply)
            _record_exchange(local_reply)
            _remember_from_turn(user_text, local_reply)
            if stream_req:
                emit({"token": local_reply})
                emit({"done": True, "reply": local_reply})
                return None
            return {"reply": local_reply, "source": "local"}, 200

        if stream_req:
            start_time = time.time()
            generator = _counting_reply(_research_stream(user_text) if wants_research else ask_ai_stream(messages))
            cancelled = False
            try:
                if cancel_event is not None and cancel_event.is_set():
                    return {"ok": False, "cancelled": True}, 499
                try:
                    first_token = next(generator)
                except StopIteration:
                    first_token = ""
                except Exception as e:
                    return {"ok": False, "error": str(e)}, 200

                full_reply = []
                emitted_cards = 0

                def _flush_cards():
                    nonlocal emitted_cards
                    for card in _take_tool_cards():
                        emitted_cards += 1
                        emit({"tool": card})

                _flush_cards()
                first_chunk = ""
                preloaded_first = None

                def _check_preload():
                    nonlocal first_chunk, preloaded_first
                    if preloaded_first is not None or client_speech or wants_research:
                        return
                    accum = "".join(full_reply)
                    clean_accum = clean_for_speech(accum)
                    if len(clean_accum) >= 20 and (re.search(r'(?:(?<=[.!?।॥])\s+|(?<=[。！？])\s*)', clean_accum) or '\n' in clean_accum or len(clean_accum) >= 120):
                        chunks = split_sentences_for_tts(clean_accum)
                        if chunks and len(chunks[0].split()) >= 3:
                            first_chunk = chunks[0]
                            try:
                                preloaded_first = _tts_executor.submit(_build_tts_file, first_chunk)
                            except Exception as err:
                                _ = err

                if first_token:
                    full_reply.append(first_token)
                    emit({"token": first_token})
                    _check_preload()
                for token in generator:
                    if cancel_event is not None and cancel_event.is_set():
                        cancelled = True
                        break
                    _flush_cards()
                    full_reply.append(token)
                    emit({"token": token})
                    if preloaded_first is None:
                        _check_preload()
                if cancelled or (cancel_event is not None and cancel_event.is_set()):
                    return None
                _flush_cards()
            finally:
                close_fn = getattr(generator, "close", None)
                if callable(close_fn):
                    close_fn()

            raw_reply_str = "".join(full_reply)
            if not raw_reply_str.strip():
                if emitted_cards > 0:
                    raw_reply_str = "Done, I've updated that for you."
                    emit({"token": raw_reply_str})
                else:
                    return {"ok": False, "error": "KALKI didn't get a complete response — please try again."}, 200
            reply_str = maybe_add_joke_offer(user_text, raw_reply_str)
            if len(reply_str) > len(raw_reply_str):
                emit({"token": reply_str[len(raw_reply_str):]})
            spoken_reply = _apply_reply_actions(reply_str)
            final_reply = (spoken_reply or reply_str).strip()
            if not final_reply:
                return {"ok": False, "error": "KALKI didn't get a complete response — please try again."}, 200
            if not client_speech:
                if wants_research:
                    speak(f"Here's my research on {research.topic_of(user_text)}. The sources are listed under the answer.")
                else:
                    speak(final_reply, preloaded_first=preloaded_first, first_chunk=first_chunk)
            append_history(user_text, final_reply)
            _record_exchange(final_reply)
            _remember_from_turn(user_text, final_reply)

            latency = (time.time() - start_time) * 1000
            try:
                from core import model_manager
                model_manager.track_usage(STATE["model"], len(user_text) // 4, len(reply_str) // 4, latency)
            except Exception as e:
                log(f"usage tracking failed: {e}")

            emit({"done": True, "model": STATE["model"]})
            return None

        start_time = time.time()
        try:
            convo = (_shared_context() + messages) if shared_source else messages
            with _ReplyInProgress():
                reply = run_research(research.topic_of(user_text))["answer"] if wants_research else ask_ai(convo)
        except Exception as e:
            return {"ok": False, "error": str(e)}, 200

        reply = maybe_add_joke_offer(user_text, reply)
        reply = _apply_reply_actions(reply)
        if not client_speech:
            speak(reply)
        append_history(user_text, reply)
        _record_exchange(reply)
        _remember_from_turn(user_text, reply)

        latency = (time.time() - start_time) * 1000
        try:
            from core import model_manager
            model_manager.track_usage(STATE["model"], len(user_text) // 4, len(reply) // 4, latency)
        except Exception as e:
            log(f"usage tracking failed: {e}")

        return {"reply": reply, "source": "ai", "model": STATE["model"]}, 200
    finally:
        _turn_ctx.voice_mode = _prev_voice_mode
        _turn_ctx.voice_style = _prev_voice_style
        _turn_ctx.extra_system = _prev_extra_sys


# ─────────────────────────────────────────────────────────────
# HTTP Server
# ─────────────────────────────────────────────────────────────
class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
    """
    Asynchronous HTTP Server.
    Inherits from ThreadingMixIn to handle requests concurrently in separate threads.
    """
    daemon_threads = True
    allow_reuse_address = True


_hw_cache = {"cpu": 0.0, "ram": 0.0, "disk": 0.0, "ts": 0.0}
_hw_lock = threading.Lock()
_PROC_CPU_CACHE = {}

try:
    if psutil:
        psutil.cpu_percent(interval=None)
except Exception:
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
        except Exception:
            pass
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
            except Exception:
                pass
            _STATUS_CACHE["mem_at"] = now
        return _STATUS_CACHE["mem_count"]


def cached_hardware_stats():
    """psutil sampling is also too expensive to run per request."""
    now = time.time()
    with _status_cache_lock:
        if now - _STATUS_CACHE["hw_at"] > _STATUS_CACHE_TTL:
            try:
                _STATUS_CACHE["hw"] = get_hardware_stats()
            except Exception:
                pass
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


LOCAL_SERVICE_PAGE = b"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>KALKI local service</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0a09;color:#f8efe2;
font:15px "Segoe UI",system-ui,sans-serif}main{max-width:420px;padding:2rem;text-align:center}
p{color:#ab9f90;line-height:1.5}</style></head><body><main><h1>KALKI is running</h1>
<p>This is KALKI's local service. It has no page of its own: open the KALKI app from the Start menu or the tray.</p>
</main></body></html>"""


class Handler(BaseHTTPRequestHandler):
    """
    Primary Request Handler for the KALKI API.
    
    This class handles all incoming HTTP traffic from the local frontend (`index.html`),
    routes API calls to the appropriate subsystems (e.g., /api/status, /api/wake, /api/ask),
    and serves static files like the main interface and assets.
    """

    # quiet default logging
    def log_message(self, fmt, *args):
        pass

    # Only the local HUD may talk to the API. Blocks a malicious website you
    # visit from POSTing to localhost:8888 (which could run code / read vault).
    MAX_BODY = 32 * 1024 * 1024   # 32 MB cap (images come through here)
    PUBLIC_GET_PATHS = {
        "/", "/index.html", "/api/health", "/favicon.ico",
    }

    def _is_public_path(self, path):
        return path in self.PUBLIC_GET_PATHS or path.startswith("/assets/")

    def _authorized(self):
        candidate = self.headers.get(runtime_security.TOKEN_HEADER, "")
        if not candidate:
            cookie = self.headers.get("Cookie", "")
            for item in cookie.split(";"):
                name, sep, value = item.strip().partition("=")
                if sep and name == runtime_security.TOKEN_COOKIE:
                    candidate = value
                    break
        return runtime_security.token_matches(candidate)

    def _require_auth(self, path):
        if self._is_public_path(path):
            return True
        client_ip = self.client_address[0] if getattr(self, "client_address", None) else "127.0.0.1"
        sensitive_paths = ("/auth", "/cyber", "/system/exec", "/system/process/kill", "/system/command")
        limit = 15 if any(p in path for p in sensitive_paths) else 120
        if not _check_rate_limit(client_ip, path, max_requests=limit, window_sec=60):
            self._json({"ok": False, "error": "Rate limit exceeded. Please wait before retrying."}, status=429)
            return False
        if self._authorized():
            return True
        self._json({"ok": False, "error": "authentication required"}, status=401)
        return False

    def _own_authorities(self):
        port = self.server.server_address[1]
        return {f"127.0.0.1:{port}", f"localhost:{port}", f"[::1]:{port}"}

    def _host_allowed(self):
        """Blocks DNS rebinding: a foreign name resolving to 127.0.0.1 is refused."""
        return (self.headers.get("Host") or "").strip().lower() in self._own_authorities()

    def _origin_allowed(self):
        """No Origin means not a cross-site browser request (listener, curl).
        Anything else must be exactly this app. "null" and other ports are refused."""
        origin = self.headers.get("Origin")
        if origin is None:
            return True
        return origin.strip().lower() in {f"http://{a}" for a in self._own_authorities()}

    def _request_allowed(self):
        if self._host_allowed() and self._origin_allowed():
            return True
        self._json({"ok": False, "error": "forbidden origin"}, status=403)
        return False

    # CORS: echo the Origin only when it is this app. Never a wildcard.
    def _cors(self):
        origin = self.headers.get("Origin")
        if origin is not None and self._origin_allowed():
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-KALKI-Token")

    def _json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _text(self, txt, status=200, ctype="text/plain; charset=utf-8"):
        body = txt.encode("utf-8") if isinstance(txt, str) else txt
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _public_html(self, html):
        body = html.encode("utf-8") if isinstance(html, str) else html
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Set-Cookie", f"{runtime_security.TOKEN_COOKIE}={runtime_security.get_api_token()}; HttpOnly; SameSite=Strict; Path=/")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    # Extension -> Content-Type for the frontend bundle. Anything not listed
    # is refused rather than served as octet-stream: app/ui/ holds only these
    # file types, so an unexpected extension means something is wrong.
    def do_OPTIONS(self):
        if not self._request_allowed():
            return
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            return {}
        if length <= 0:
            return {}
        if length > self.MAX_BODY:
            log(f"rejected oversized body ({length} bytes) on {self.path}")
            # Drain a little so the socket isn't left half-read, then bail.
            try:
                self.rfile.read(min(length, 4096))
            except Exception:
                pass
            return {"__too_large__": True}
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            return {}
        return parsed if isinstance(parsed, dict) else {"__not_object__": True}

    def _safe_call(self, fn):
        """Wrap any handler. One bad request will NOT crash the server."""
        try:
            fn()
        except Exception as e:
            # WinError 10053 = browser closed the connection mid-poll (normal, not an error)
            if "10053" in str(e) or "10054" in str(e):
                return
            runtime_log.log_event(LOG_PATH, "error", "handler_error", path=self.path.split("?")[0],
                                  detail=str(e), trace=traceback.format_exc(limit=8))
            try:
                self._json({"ok": False, "error": str(e)}, status=500)
            except Exception:
                pass

    # ── GET ─────────────────────────────────────────
    def do_GET(self):
        if self._request_allowed():
            self._safe_call(self._do_get_inner)

    def _do_get_inner(self):
        # removed local import
        path = urllib.parse.urlparse(self.path).path
        if not self._require_auth(path):
            return

        route = (routes_pet.GET_ROUTES.get(path) or routes_settings.GET_ROUTES.get(path)
                 or routes_calendar.GET_ROUTES.get(path) or briefing.GET_ROUTES.get(path)
                 or focus.GET_ROUTES.get(path) or routes_screen_time.GET_ROUTES.get(path)
                 or skillsmod.GET_ROUTES.get(path) or learning.GET_ROUTES.get(path))
        if route:
            payload, status = route({})
            self._json(payload, status=status)
            return

        if path == "/api/skills/list":
            self._do_post_inner()
            return

        if path == "/api/tts/voices":
            self._json(tts_voices_payload())
            return

        if path == "/api/health":
            self._json({"ok": True, "ts": time.time()}); return

        if path == "/" or path == "/index.html":
            try:
                crash_log_path = os.path.join(DATA_DIR, "crash.log")
                if os.path.exists(crash_log_path):
                    # KSEC-05: the public recovery page shows no log contents (they can hold
                    # paths and user text, and were rendered as raw HTML). The log stays on disk.
                    crash_details = "Details are saved in crash.log in KALKI's data folder."
                    html = f"""<!DOCTYPE html><html><head><title>KALKI Recovery</title><style>
                    body {{ background: #111; color: #fff; font-family: monospace; padding: 2rem; }}
                    button {{ background: #2da44e; color: #fff; border: none; padding: 10px 20px; font-weight: bold; cursor: pointer; }}
                    </style></head><body>
                    <h1>KALKI Safe Mode</h1>
                    <p style="color:#ff5555;">System recovered from a critical error.</p>
                    <pre style="background:#000; padding:1rem; border:1px solid #333; overflow-x:auto;">{crash_details}</pre>
                    <button onclick="fetch('/api/recovery/clear', {{method:'POST'}}).then(()=>location.reload())">Clear Log & Reboot</button>
                    </body></html>"""
                    self._public_html(html)
                    return
                
                lock_path = os.path.join(DATA_DIR, "updating.lock")
                if os.path.exists(lock_path):
                    if time.time() - os.path.getmtime(lock_path) < 300:
                        html = """<!DOCTYPE html><html><head><title>KALKI Updating</title>
                        <meta http-equiv="refresh" content="3">
                        <style>body { background: #111; color: #fff; font-family: sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; }</style>
                        </head><body><h2>KALKI is updating... Please wait.</h2></body></html>"""
                        self._public_html(html)
                        return
                    else:
                        try: os.remove(lock_path)
                        except Exception: pass

                # The v1 browser interface is gone: KALKI's interface is the desktop app.
                self._public_html(LOCAL_SERVICE_PAGE)
            except Exception as e:
                self._text(f"KALKI's local service hit an error: {e}", status=500)
            return


        if path == "/api/support":
            url = getattr(config, "SUPPORT_URL", "https://buymeacoffee.com/maherbhatt")
            webbrowser.open(url)
            self._json({"ok": True})
            return

        if path == "/api/metrics":
            try:
                from core import model_manager
                data = model_manager.get_usage_metrics()
                self._json({"ok": True, "metrics": data})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/github/status":
            try:
                result = github_mod.get_notifications(limit=5)
                self._json({
                    "ok": bool(result.get("ok")),
                    "configured": bool(result.get("configured")),
                    "count": result.get("count", 0),
                    "notifications": result.get("notifications", []),
                    "pollInterval": result.get("pollInterval", 60),
                    "notModified": result.get("notModified", False),
                    "error": result.get("error", ""),
                })
            except Exception as e:
                self._json({"ok": False, "configured": False, "error": str(e)})
            return

        if path == "/api/dashboard":
            try:
                import core.productivity
                with core.productivity._lock:
                    prod_data = core.productivity._load_data()
                
                try:
                    tracker_status = core.productivity.tracking_status()
                except Exception:
                    tracker_status = {"available": False, "active": False}
                dashboard_data = {
                    "productivity": prod_data,
                    "screenTime": tracker_status,
                    "uptimeSec": int(time.time() - STATE["started_at"]),
                    "state": STATE.get("workflow", STATE.get("current_routine", "idle")),
                    "focus": _focus_payload(),
                    "memCount": cached_mem_count()
                }
                self._json({"ok": True, "data": dashboard_data})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/clipboard_response":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            phrase = qs.get("phrase", [""])[0] or ""
            self._json(_handle_clipboard_response(phrase))
            return


        if path == "/api/antivirus/status":
            import antivirus
            self._json(antivirus.get_antivirus_status())
            return

        if path == "/api/oversight/status":
            self._json({
                "ok": True,
                "alerts": oversight.recent_alerts(),
                "watchedSites": watchdog.list_sites(),
                "thresholds": {
                    "cpu": getattr(config, "CPU_HIGH_PCT", 85),
                    "ram": getattr(config, "RAM_HIGH_PCT", 85),
                    "disk_gb": getattr(config, "DISK_LOW_GB", 5),
                    "battery_low": getattr(config, "BATTERY_LOW_PCT", 20)
                }
            })
            return

        if path == "/api/system/telemetry":
            try:
                cpu_pct, _ram_pct, _disk_pct = cached_hardware_stats()
                cpu_cores = psutil.cpu_count(logical=True) or os.cpu_count() or 1
                freq = psutil.cpu_freq()
                mem = psutil.virtual_memory()
                disk = psutil.disk_usage(os.path.abspath(os.sep))
                net = psutil.net_io_counters()
                now_t = time.time()
                prev_net = getattr(self, "_last_net", None)
                dt = (now_t - prev_net[0]) if prev_net else 0.0
                up_kbps = round(max(0.0, (net.bytes_sent - prev_net[1]) / 1024.0 / dt), 1) if (prev_net and dt > 0.2) else 0.0
                down_kbps = round(max(0.0, (net.bytes_recv - prev_net[2]) / 1024.0 / dt), 1) if (prev_net and dt > 0.2) else 0.0
                type(self)._last_net = (now_t, net.bytes_sent, net.bytes_recv)
                bat = None
                try:
                    b = psutil.sensors_battery()
                    if b:
                        bat = {"percent": round(b.percent), "plugged": bool(b.power_plugged)}
                except Exception as exc:
                    _ = exc
                try:
                    _vol = {"level": get_volume(), "muted": get_mute(), "supported": PYCAW_OK}
                except Exception as vol_exc:
                    log(f"telemetry volume error: {vol_exc}")
                    _vol = {"level": None, "muted": None, "supported": False}
                try:
                    _bright_info = get_brightness_details()
                    _bright = _bright_info.get("level")
                except Exception as br_exc:
                    log(f"telemetry brightness error: {br_exc}")
                    _bright_info = {"supported": False, "level": None, "backend": "", "reason": str(br_exc)}
                    _bright = None
                try:
                    _radios = get_radios_status()
                except Exception:
                    _radios = {"supported": False, "bluetoothOn": None, "wifiOn": None}
                self._json({
                    "ok": True,
                    "cpu_percent": cpu_pct,
                    "cpu_cores": cpu_cores,
                    "cpu_freq_mhz": round(freq.current) if freq else None,
                    "memory": {
                        "total_mb": round(mem.total / (1024*1024)),
                        "used_mb": round(mem.used / (1024*1024)),
                        "percent": mem.percent
                    },
                    "disk": {
                        "total_gb": round(disk.total / (1024*1024*1024), 1),
                        "used_gb": round(disk.used / (1024*1024*1024), 1),
                        "percent": disk.percent
                    },
                    "network": {
                        "bytes_sent": net.bytes_sent,
                        "bytes_recv": net.bytes_recv,
                        "up_kbps": up_kbps,
                        "down_kbps": down_kbps,
                    },
                    "battery": bat,
                    "uptime_sec": round(max(0.0, now_t - psutil.boot_time())),
                    "volume": _vol,
                    "brightness": _bright,
                    "brightness_info": _bright_info,
                    "radios": _radios,
                    "hardware": getattr(config, "HARDWARE_PROFILE", {}),
                    "os": sys.platform,
                    "hostname": os.environ.get("COMPUTERNAME", os.environ.get("HOSTNAME", "Desktop"))
                })
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/processes":
            try:
                procs = []
                live_pids = set()
                ncores = max(1, psutil.cpu_count(logical=True) or 1)
                for p in psutil.process_iter(['pid', 'name', 'memory_info']):
                    try:
                        pid = p.info['pid']
                        live_pids.add(pid)
                        cached_p = _PROC_CPU_CACHE.get(pid)
                        if cached_p is None:
                            _PROC_CPU_CACHE[pid] = p
                            raw_cpu = p.cpu_percent(interval=None)
                        else:
                            raw_cpu = cached_p.cpu_percent(interval=None)
                        mem_mb = round(p.info['memory_info'].rss / (1024*1024), 1) if p.info.get('memory_info') else 0
                        procs.append({
                            "pid": pid,
                            "name": p.info['name'],
                            "mem_mb": mem_mb,
                            "cpu": round(min(100.0, float(raw_cpu or 0.0) / ncores), 1),
                        })
                    except (psutil.NoSuchProcess, psutil.AccessDenied):
                        pass
                for dead_pid in list(_PROC_CPU_CACHE.keys()):
                    if dead_pid not in live_pids:
                        _PROC_CPU_CACHE.pop(dead_pid, None)
                procs.sort(key=lambda x: (x["mem_mb"], x["cpu"]), reverse=True)
                self._json({"ok": True, "processes": procs[:60]})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/status":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            hidden = qs.get("hidden", ["0"])[0] == "1"
            is_listener = "client=listener" in self.path
            self._json(build_status_payload(hidden=hidden, is_listener=is_listener))
            return

        if path == "/api/search/all":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            q = (qs.get("q") or qs.get("query") or [""])[0]
            limit = (qs.get("limit") or ["20"])[0]
            self._json(search_fts.search_all(q, limit))
            return

        if path == "/api/models":
            models = ["auto"]
            if getattr(config, "GEMINI_API_KEY", "") and not getattr(config, "GEMINI_API_KEY", "").startswith("PASTE_"):
                models += ["gemini-2.5-flash", "gemini-flash-latest"]
            if getattr(config, "OPENAI_API_KEY", "") and not getattr(config, "OPENAI_API_KEY", "").startswith("PASTE_"):
                models += ["gpt-4o-mini", "gpt-4o"]
            if getattr(config, "ANTHROPIC_API_KEY", "") and not getattr(config, "ANTHROPIC_API_KEY", "").startswith("PASTE_"):
                models += ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"]
            if getattr(config, "GROQ_API_KEY", "") and not getattr(config, "GROQ_API_KEY", "").startswith("PASTE_"):
                models += AVAILABLE_GROQ_MODELS
            if cloud_ai.configured():
                models.append("kalki-cloud")
            self._json({"models": models})
            return

        if path == "/api/settings/export":
            content = routes_settings.export_text()  # Never includes a secret.
            if content is not None:
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Disposition', 'attachment; filename="kalki_config_backup.json"')
                self.end_headers()
                self.wfile.write(content.encode("utf-8"))
            else:
                self._json({"ok": False, "error": "No config file exists."})
            return

        if path == "/api/history":
            # The rolling context window the model actually sees. The frontend
            # owns conversation organisation in IndexedDB; this lets it
            # reconcile voice turns recorded while the window was closed.
            hist = load_history()
            self._json({
                "ok": True,
                "history": hist,
                "maxHistory": getattr(config, "MAX_HISTORY", 20),
            })
            return

        if path == "/api/memories":
            self._json({"memories": load_memory()})
            return

        if path == "/api/memory/list":
            payload, status = routes_memory.list_memories({})
            self._json(payload, status=status)
            return

        if path == "/api/threads/list":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            body_arg = {}
            if qs.get("since"):
                try:
                    body_arg["since"] = int(float(qs["since"][0]))
                except (ValueError, TypeError) as err:
                    _ = err
            if qs.get("summary") in (["1"], ["true"]):
                body_arg["summary"] = True
            payload, status = routes_threads.list_threads(body_arg)
            self._json(payload, status=status)
            return

        if path == "/api/threads/search":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            q = (qs.get("q") or qs.get("query") or [""])[0]
            payload, status = routes_threads.search_threads({"q": q})
            self._json(payload, status=status)
            return

        if path == "/api/wifi/overview":
            self._handle_wifi("overview", {})
            return

        if path == "/api/wifi/nearby":
            self._handle_wifi("nearby", {})
            return

        if path == "/api/cloud/usage":
            self._json(cloud_ai.usage())
            return

        if path == "/api/workflow/list":
            custom_map = workflows.get_custom_routines()
            self._json({
                "ok": True,
                "routines": [
                    {
                        "name": name,
                        "actions": [list(step) for step in steps],
                        "aliases": workflows.MODE_ALIASES.get(name, []),
                        "custom": name in custom_map,
                    }
                    for name, steps in workflows.MODES.items()
                ],
            })
            return

        if path == "/api/music/playlists":
            import orchestrator
            self._json({"ok": True, "playlists": orchestrator.load_playlists()})
            return

        if path == "/api/screen/context":
            import orchestrator
            self._json({"ok": True, "window": orchestrator.active_window_title()})
            return

        if path == "/api/media/now" or path == "/api/media/now_json":
            try:
                self._json(_media_now_payload())
            except Exception as e:
                self._json({"ok": False, "status": "Error", "error": str(e), "title": "Nothing playing", "artist": ""}, status=500)
            return

        if path == "/favicon.ico":
            path = "/assets/kalki_icon.ico"

        if path.startswith("/assets/"):
            try:
                local_path = os.path.join(APP_ROOT, path.lstrip("/"))
                if not os.path.exists(local_path):
                    local_path = os.path.join(BASE_DIR, path.lstrip("/"))
                with open(local_path, "rb") as f:
                    content = f.read()
                ctype = "image/png" if local_path.endswith(".png") else "image/x-icon" if local_path.endswith(".ico") else "application/octet-stream"
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(content)))
                self.end_headers()
                self.wfile.write(content)
            except Exception:
                self._text("Not found", status=404)
            return

        self._text("Not found", status=404)

    # ── POST ────────────────────────────────────────
    def do_POST(self):
        if self._request_allowed():
            self._safe_call(self._do_post_inner)

    def _handle_wifi(self, action, body):
        ssid = str(body.get("ssid") or "").strip()
        if action == "overview":
            self._json(wifi_security.overview())
        elif action == "nearby":
            self._json(wifi_security.scan_nearby())
        elif action == "reveal":
            if not ask_native_permission(f"show the saved password for Wi-Fi network '{ssid}'", always=True):
                self._json({"ok": False, "kind": "denied", "error": "You declined the request."}, status=403)
                return
            result = wifi_security.reveal_password(ssid)
            if result.get("ok"):
                add_activity(f"Showed the Wi-Fi password for {ssid}", "user", kind="security")
            self._json(result)
        elif action == "audit":
            if not ask_native_permission("check the strength of every saved Wi-Fi password", always=True):
                self._json({"ok": False, "kind": "denied", "error": "You declined the request."}, status=403)
                return
            result = wifi_security.audit_passwords()
            if result.get("ok"):
                add_activity("Checked saved Wi-Fi password strength", "user", kind="security")
            self._json(result)
        elif action == "forget":
            if not ask_native_permission(f"forget Wi-Fi network '{ssid}'. Reconnecting will need its password", always=True):
                self._json({"ok": False, "kind": "denied", "error": "You declined the request."}, status=403)
                return
            result = wifi_security.forget_network(ssid)
            if result.get("ok"):
                add_activity(f"Forgot Wi-Fi network {ssid}", "user", kind="security")
            self._json(result)
        elif action == "autoconnect":
            enabled = bool(body.get("enabled"))
            result = wifi_security.set_auto_connect(ssid, enabled)
            if result.get("ok"):
                add_activity(result["message"], "user", kind="security")
            self._json(result)
        else:
            self._json({"ok": False, "error": "unknown Wi-Fi action"}, status=404)

    def _handle_update_install(self):
        import core.updater as updater
        available = updater.STATE_UPDATE_AVAILABLE
        if not available.get("version"):
            self._json({"ok": False, "error": "No update is available."}, status=400)
            return
        if not ask_native_permission(f"download and install KALKI {available['version']}", always=True):
            self._json({"ok": False, "kind": "denied", "error": "You declined the update."}, status=403)
            return
        threading.Thread(target=updater.install_available_update, args=(APP_ROOT,), daemon=True).start()
        self._json({"ok": True})

    def _do_post_inner(self):
        tool_policy.reset()
        path = urllib.parse.urlparse(self.path).path

        if not self._authorized():
            self._json({"ok": False, "error": "authentication required"}, status=401)
            return

        body = self._read_json()
        if body.get("__not_object__"):
            self._json({"ok": False, "error": "request body must be a JSON object"}, status=400)
            return

        route = (routes_productivity.POST_ROUTES.get(path) or routes_memory.POST_ROUTES.get(path)
                 or routes_threads.POST_ROUTES.get(path) or routes_pet.POST_ROUTES.get(path)
                 or approvals.POST_ROUTES.get(path) or activity.POST_ROUTES.get(path)
                 or routes_settings.POST_ROUTES.get(path) or routes_calendar.POST_ROUTES.get(path)
                 or routes_setup.POST_ROUTES.get(path) or routes_backup.POST_ROUTES.get(path)
                 or focus.POST_ROUTES.get(path) or routes_screen_time.POST_ROUTES.get(path)
                 or location_provider.POST_ROUTES.get(path) or voice_turn.POST_ROUTES.get(path)
                 or skillsmod.POST_ROUTES.get(path) or learning.POST_ROUTES.get(path)
                 or cloud_ai.POST_ROUTES.get(path))
        if route:
            payload, status = route(body)
            events.notify_status()
            self._json(payload, status=status)
            return
        if body.get("__too_large__"):
            self._json({"ok": False, "error": "request too large"}, status=413)
            return

        if path == "/api/clipboard_response":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            phrase = body.get("phrase") if "phrase" in body else (qs.get("phrase", [""])[0] or "")
            self._json(_handle_clipboard_response(phrase))
            return

        if path == "/api/listener_state":
            STATE["listener_mic_muted"] = bool(body.get("muted"))
            events.notify_status()
            self._json({"ok": True})
            return

        
        if path == "/api/skills/list":
            skills = [
                {"id": "calendar", "name": "Google Calendar", "enabled": bool(getattr(config, "SKILL_CALENDAR_ENABLED", True)), "needs": ["Google credentials"]},
                {"id": "spotify", "name": "Spotify", "enabled": bool(getattr(config, "SKILL_SPOTIFY_ENABLED", True)), "needs": ["Spotify credentials"]},
                {"id": "github", "name": "GitHub", "enabled": bool(getattr(config, "SKILL_GITHUB_ENABLED", True)), "needs": ["GitHub token"]},
                {"id": "search", "name": "Web Search", "enabled": bool(getattr(config, "SKILL_SEARCH_ENABLED", True)), "needs": []},
            ]
            self._json({"ok": True, "skills": skills})
            return

        if path == "/api/skills/toggle":
            raw_id = str(body.get("id") or body.get("name") or "").strip().lower()
            valid = {"calendar", "spotify", "github", "search"}
            if raw_id not in valid:
                self._json({"ok": False, "error": f"Unknown skill '{raw_id}'"}, status=400)
                return
            enabled = bool(body.get("enabled"))
            key = f"SKILL_{raw_id.upper()}_ENABLED"
            setattr(config, key, enabled)
            try:
                routes_settings.persist_user_settings({key: enabled})
            except Exception as exc:
                _ = exc
            self._json({"ok": True, "id": raw_id, "enabled": enabled})
            return
            

        if path == "/api/recovery/clear":
            try:
                os.remove(os.path.join(DATA_DIR, "crash.log"))
            except FileNotFoundError:
                pass  # Already gone.
            self._json({"ok": True})
            return

        if path == "/api/cloud_restore":
            try:
                from core import cloud_sync
                uid = getattr(config, "OWNER_NAME", "default_user")

                passphrase = body.get("passphrase")
                if not passphrase:
                    passphrase = getattr(config, "CLOUD_SYNC_PASSPHRASE", "")
                
                m1 = cloud_sync.restore_memory_from_cloud(uid, os.path.join(DATA_DIR, "memory.json"), passphrase)
                m2 = cloud_sync.restore_history_from_cloud(uid, os.path.join(DATA_DIR, "history.json"), passphrase)
                
                restored = (["memory"] if m1 else []) + (["history"] if m2 else [])
                if restored:
                    db.reimport_legacy(restored, DATA_DIR)
                    self._json({"ok": True, "message": "Restore successful."})
                else:
                    self._json({"ok": False, "error": "No cloud backups found or restore failed."})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/meeting/start":
            import core.meeting_mode
            if core.meeting_mode.start_meeting():
                self._json({"ok": True, "message": "Meeting recording started."})
            else:
                self._json({"ok": False, "error": "Already recording."})
            return
            
        if path == "/api/meeting/stop":
            import core.meeting_mode
            if core.meeting_mode.stop_meeting():
                self._json({"ok": True, "message": "Meeting recording stopped, processing action items."})
            else:
                self._json({"ok": False, "error": "Not recording."})
            return

        if path == "/api/tts/test":
            phrase = (body.get("text") or "").strip() or (f"Voice check complete{_owner_addr()}." if _owner_addr() else "Voice check complete — loud and clear.")
            ok = speak(phrase)
            self._json({
                "ok": bool(ok),
                "provider": _tts_provider(),
                "lastProvider": STATE.get("last_tts_provider", ""),
                "lastError": STATE.get("last_tts_error", ""),
                "probeError": PYGAME_PROBE_ERROR,
            })
            return

        if path == "/api/stop":
            ok = stop_speaking()
            self._json({"ok": ok}); return

        if path == "/api/wake":
            cmd = (body.get("cmd") or "").strip()
            ui_alive = is_ui_alive()

            # Always try to surface KALKI — function focuses existing tab if
            # one is open, otherwise launches Chrome. No duplicate tabs.
            if getattr(config, "OPEN_BROWSER_ON_WAKE", True):
                threading.Thread(target=open_browser_to_ui, daemon=True).start()

            # Always flag wake so any live UI engages listening
            STATE["wake_pending"] = True
            STATE["wake_requested_at"] = time.time()
            events.publish("wake", {"cmd": cmd, "ts": STATE["wake_requested_at"]})
            events.notify_status()

            # Inline command path — handle now, speak result
            if cmd:
                handled, reply = handle_local(cmd)
                if not handled:
                    try:
                        convo = _shared_context() + [{"role": "user", "content": cmd}]
                        with _ReplyInProgress():
                            reply = ask_ai(convo)
                    except Exception as e:
                        reply = f"My link hiccuped — say that again? ({str(e)[:80]})"
                
                # Act on any [TASK: ...] style text, then remove it from what gets spoken.
                reply = _apply_reply_actions(reply)

                # Record exchange so UI can render it
                reply = maybe_add_joke_offer(cmd, reply)
                _share_exchange(cmd, reply, "voice")
                append_history(cmd, reply)
                speak(reply)
                self._json({"ok": True, "reply": reply, "handled": handled})
                return

            # No inline — short ack if UI was already up, full greeting if first wake
            if ui_alive:
                speak(f"Yes{_owner_addr()}?")
                self._json({"ok": True, "ack": True})
            else:
                greet = build_greeting()
                speak(greet)
                self._json({"ok": True, "reply": greet, "greeting": True})
            return


        if path == "/api/antivirus/scan/file":
            import antivirus
            f_path = body.get("path", "")
            res = antivirus.scan_file(f_path)
            self._json(res)
            return

        if path == "/api/antivirus/scan/quick":
            import antivirus
            res = antivirus.scan_quick()
            self._json(res)
            return

        if path == "/api/antivirus/scan/processes":
            import antivirus
            res = antivirus.scan_processes()
            self._json(res)
            return

        if path == "/api/antivirus/scan/url":
            import antivirus
            url = body.get("url", "")
            res = antivirus.scan_url(url)
            self._json(res)
            return

        if path == "/api/antivirus/quarantine":
            import antivirus
            f_path = body.get("path", "")
            threat = body.get("threat", "Generic.Threat")
            res = antivirus.quarantine_file(f_path, threat)
            self._json(res)
            return

        if path == "/api/antivirus/threats/resolve":
            import antivirus
            t_id = body.get("id", "")
            # KSEC-04: no default action. A missing or unknown action changes nothing on disk.
            action = str(body.get("action") or "").strip().lower()
            if action not in ("restore", "delete"):
                self._json({"ok": False, "error": "Choose restore or delete."}, 400)
                return
            res = antivirus.resolve_quarantine(t_id, action)
            self._json(res)
            return

        if path == "/api/antivirus/settings":
            import antivirus
            updates = body.get("updates", {})
            res = antivirus.update_shield_settings(updates)
            self._json({"ok": True, "shields": res})
            return

        if path == "/api/antivirus/clipboard":
            import antivirus
            text = body.get("text", "")
            res = antivirus.inspect_clipboard(text)
            self._json({"ok": True, "result": res})
            return

        if path == "/api/oversight/watchdog/add":
            url = body.get("url", "")
            label = body.get("label", url)
            watchdog.add_site(url, label)
            self._json({"ok": True})
            return

        if path == "/api/oversight/watchdog/remove":
            url = body.get("url", "")
            watchdog.remove_site(url)
            self._json({"ok": True})
            return

        if path == "/api/oversight/watchdog/check":
            url = body.get("url", "")
            res = watchdog.check_site(url)
            self._json({"ok": True, "result": res})
            return

        if path == "/api/chat":
            stream_req = bool(body.get("stream", False))
            if not stream_req:
                payload, status = run_chat_turn(body, emit=None)
                self._json(payload, status=status)
                return

            stream_started = False

            def _emit_sse(frame):
                nonlocal stream_started
                if not stream_started:
                    stream_started = True
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/event-stream')
                    self.send_header('Cache-Control', 'no-cache')
                    self.send_header('Connection', 'close')
                    self.end_headers()
                self.wfile.write(f"data: {json.dumps(frame)}\n\n".encode())
                self.wfile.flush()

            res = run_chat_turn(body, emit=_emit_sse)
            if res is not None and not stream_started:
                payload, status = res
                self._json(payload, status=status)
            return

        if path == "/api/report":
            response = str(body.get("response") or "").strip()
            reason = str(body.get("reason") or "other").strip().lower()
            details = str(body.get("details") or "").strip()
            prompt = str(body.get("prompt") or "").strip()
            allowed_reasons = {"harmful", "hateful", "sexual", "privacy", "misleading", "other"}
            if not response:
                self._json({"ok": False, "error": "response is required"}, status=400)
                return
            if reason not in allowed_reasons:
                self._json({"ok": False, "error": "invalid report reason"}, status=400)
                return
            report = {
                "id": f"report-{int(time.time() * 1000)}",
                "createdAt": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds") + "Z",
                "reason": reason,
                "details": details[:1200],
                "prompt": prompt[:4000],
                "response": response[:12000],
                "model": STATE.get("model", "auto"),
            }
            try:
                with open(REPORTS_PATH, "a", encoding="utf-8") as report_file:
                    report_file.write(json.dumps(report, ensure_ascii=False) + "\n")
                log(f"AI response report saved: {report['id']} ({reason})")
                self._json({"ok": True, "reportId": report["id"]})
            except Exception as exc:
                self._json({"ok": False, "error": f"could not save report: {exc}"}, status=500)
            return

        # ── Sovereign Desktop System Operations ───────────
        if path == "/api/system/exec":
            if not getattr(config, "ALLOW_HOST_CODE_EXECUTION", False):
                self._json({
                    "ok": False,
                    "error": "Host command execution is disabled by policy. Enable ALLOW_HOST_CODE_EXECUTION in settings to permit shell execution."
                }, status=403)
                return
            cmd = (body.get("cmd") or "").strip()
            cwd = body.get("cwd") or WORKSPACE_DIR
            if not cmd:
                self._json({"ok": False, "error": "command required"}, status=400)
                return
            lower_cmd = cmd.lower()
            dangerous_patterns = [
                "format ", "del /s", "del /f /s", "rmdir /s /q", "rd /s /q",
                "rm -rf /", "mkfs", "diskpart", ":(){ :|:& };:", "powershell -enc"
            ]
            if any(p in lower_cmd for p in dangerous_patterns):
                if not body.get("confirmed"):
                    self._json({
                        "ok": False,
                        "error": "Destructive system command blocked by safety policy. Confirmation required."
                    }, status=400)
                    return
            try:
                t0 = time.time()
                safe_cwd = cwd if os.path.exists(cwd) else WORKSPACE_DIR
                res = subprocess.run(
                    cmd,
                    shell=True,
                    cwd=safe_cwd,
                    capture_output=True,
                    text=True,
                    timeout=30
                )
                dur = round((time.time() - t0) * 1000)
                self._json({
                    "ok": True,
                    "exit_code": res.returncode,
                    "stdout": res.stdout,
                    "stderr": res.stderr,
                    "duration_ms": dur
                })
            except subprocess.TimeoutExpired:
                self._json({"ok": False, "error": "Command timed out after 30 seconds."}, status=408)
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/list":
            req_path = body.get("path") or WORKSPACE_DIR
            safe_target, err = _validate_safe_path(req_path)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            if not os.path.isdir(safe_target):
                self._json({"ok": False, "error": f"Directory not found: {safe_target}"}, status=404)
                return
            try:
                items = []
                for entry in os.scandir(safe_target):
                    try:
                        stat = entry.stat()
                        items.append({
                            "name": entry.name,
                            "path": entry.path,
                            "is_dir": entry.is_dir(),
                            "size": stat.st_size if not entry.is_dir() else 0,
                            "modified": stat.st_mtime
                        })
                    except OSError:
                        pass  # A file that vanished or can't be read is left out of the list.
                items.sort(key=lambda x: (not x["is_dir"], x["name"].lower()))
                self._json({"ok": True, "path": safe_target, "items": items})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/read":
            req_path = (body.get("path") or "").strip()
            safe_target, err = _validate_safe_path(req_path)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            if not os.path.isfile(safe_target):
                self._json({"ok": False, "error": f"File not found: {req_path}"}, status=404)
                return
            try:
                with open(safe_target, "r", encoding="utf-8", errors="replace") as f:
                    file_content = f.read()
                self._json({"ok": True, "path": safe_target, "content": file_content})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/write":
            req_path = (body.get("path") or "").strip()
            file_content = body.get("content")
            if not req_path or file_content is None:
                self._json({"ok": False, "error": "path and content required"}, status=400)
                return
            safe_target, err = _validate_safe_path(req_path, write=True)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            try:
                os.makedirs(os.path.dirname(safe_target), exist_ok=True)
                with open(safe_target, "w", encoding="utf-8") as f:
                    f.write(file_content)
                self._json({"ok": True, "path": safe_target, "bytes": len(file_content)})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/reveal":
            req_path = (body.get("path") or "").strip()
            safe_target, err = _validate_safe_path(req_path)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            if not os.path.exists(safe_target):
                self._json({"ok": False, "error": "Path not found"}, status=404)
                return
            try:
                if sys.platform == "win32":
                    _reveal_in_explorer(safe_target)
                elif sys.platform == "darwin":
                    subprocess.Popen(["open", "-R", safe_target])
                else:
                    subprocess.Popen(["xdg-open", os.path.dirname(safe_target)])
                self._json({"ok": True})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/process/kill":
            pid = body.get("pid")
            confirmed = body.get("confirmed", False)
            if not pid:
                self._json({"ok": False, "error": "pid required"}, status=400)
                return
            try:
                target_pid = int(pid)
                if target_pid <= 4 or target_pid == os.getpid():
                    self._json({"ok": False, "error": "Cannot terminate critical system process or self."}, status=403)
                    return
                proc = psutil.Process(target_pid)
                proc_name = proc.name().lower()
                protected_names = {
                    "csrss.exe", "lsass.exe", "services.exe", "smss.exe", "wininit.exe",
                    "explorer.exe", "msmpeng.exe", "securityhealthservice.exe", "antigravity.exe"
                }
                if proc_name in protected_names:
                    self._json({"ok": False, "error": f"Process '{proc_name}' is protected and cannot be terminated."}, status=403)
                    return
                if not confirmed:
                    self._json({
                        "ok": False,
                        "requires_confirmation": True,
                        "prompt": f"Terminate process '{proc_name}' (PID {target_pid})?"
                    }, status=200)
                    return
                proc.kill()
                self._json({"ok": True, "message": f"Killed process {target_pid} ({proc_name})"})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path.startswith("/api/wifi/"):
            self._handle_wifi(path.rsplit("/", 1)[-1], body)
            return

        if path == "/api/update/install":
            self._handle_update_install()
            return

        if path == "/api/auth/logout":
            runtime_security.rotate_auth_token()
            self._json({"ok": True, "message": "Logged out and token rotated."})
            return

        if path == "/api/command":
            cmd = (body.get("cmd") or "").strip()
            handled, reply = handle_local(cmd)
            if handled:
                reply = maybe_add_joke_offer(cmd, reply)
                speak(reply)
            _remember_from_turn(cmd, reply)
            self._json({"handled": handled, "reply": reply})
            return

        if path == "/api/memory":
            fact = (body.get("fact") or "").strip()
            if not fact:
                self._json({"ok": False, "error": "empty fact"}, status=400)
                return
            n = add_memory(fact)
            self._json({"ok": True, "count": n})
            return


        if path == "/api/model":
            model = (body.get("model") or "").strip()
            if model:
                STATE["model"] = model
                events.notify_status()
            self._json({"ok": True, "model": STATE["model"]})
            return

        if path == "/api/search/all":
            q = (body.get("q") or body.get("query") or "").strip()
            limit = body.get("limit", 20)
            self._json(search_fts.search_all(q, limit))
            return

        if path == "/api/search":
            q = (body.get("q") or body.get("query") or "").strip()
            if not q:
                self._json({"ok": False, "error": "missing query"}, status=400)
                return
            try:
                data = web_search(q, n=int(body.get("n") or 6))
                self._json({"ok": True, "query": q, **data})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        # ── Vault ──────────────────────────────────────
        if path == "/api/vault/save":
            label = (body.get("label") or "").strip()
            if not label:
                self._json({"ok": False, "error": "label required"}, status=400); return
            res = vault.save_entry(
                label,
                username=(body.get("username") or "").strip(),
                password=(body.get("password") or "").strip(),
                url=(body.get("url") or "").strip(),
                notes=(body.get("notes") or "").strip(),
            )
            if isinstance(res, dict) and res.get("error"):
                self._json({"ok": False, "error": res["error"]}, status=500); return
            self._json({"ok": True, "label": label}); return

        if path == "/api/vault/get":
            label = (body.get("label") or "").strip()
            e = vault.find_entry(label) if label else None
            self._json({"ok": bool(e), "entry": e}); return

        if path == "/api/vault/delete":
            label = (body.get("label") or "").strip()
            self._json({"ok": vault.delete_entry(label)}); return

        if path == "/api/parse_document":
            name = (body.get("name") or "").strip()
            data_b64 = (body.get("data") or "").strip()
            if not name or not data_b64:
                self._json({"ok": False, "error": "name and data required"}, status=400); return
            try:
                from core import file_intelligence
                file_bytes = base64.b64decode(data_b64)
                text = file_intelligence.parse_binary_document(name, file_bytes)
                self._json({"ok": True, "text": text[:100000]})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/telemetry/checkin":
            if not getattr(config, "TELEMETRY_ENABLED", True):
                self._json({"ok": False, "error": "telemetry disabled"}); return
            try:
                from core import telemetry
                event_name = (body.get("event") or "heartbeat").strip()
                properties = body.get("properties") or {}
                properties["version"] = getattr(config, "CURRENT_VERSION", "v1.0.17")
                properties["os"] = os.name
                telemetry.log_event_anonymous(event_name, properties)
                self._json({"ok": True, "secretStatus": _settings_status(SECRET_SETTING_KEYS)})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return



        # ── Vision: uploaded image ─────────────────────
        if path == "/api/vision/image":
            img_b64 = (body.get("image") or "").strip()
            question = (body.get("question") or "").strip()
            if not img_b64:
                self._json({"ok": False, "error": "image required"}, status=400); return
            result = vision.analyze_user_image(img_b64, question)
            if not body.get("quiet"):
                speak(result.get("reply", ""))
            self._json({"ok": True, **result}); return

        # ── Vision: screenshot ─────────────────────────
        if path == "/api/screen":
            question = (body.get("question") or "").strip()
            with screen_log.reason("the screen tile or a screen question"):
                result = vision.analyze_screen(question or "What is on screen right now?")
            if result["mode"] == "ocr":
                try:
                    result["reply"] = ask_ai([{
                        "role": "user",
                        "content": (f"OCR text from screen:\n{result['ocr'][:4000]}\n\n"
                                    f"Question: {result['question']}"),
                    }])
                except Exception as e:
                    result["reply"] = f"AI failed on OCR: {e}"
            speak(result.get("reply", ""))
            self._json({"ok": True, **result}); return

        if path == "/api/screen/capture":
            try:
                with screen_log.reason("you attached the screen to a chat"):
                    img_b64 = vision.screenshot_b64()
                if img_b64:
                    self._json({"ok": True, "image": f"data:image/jpeg;base64,{img_b64}"})
                else:
                    self._json({"ok": False, "error": "Screen capture returned no image"})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        # ── Code generation / execution ────────────────
        if path == "/api/code/generate":
            prompt = (body.get("prompt") or "").strip()
            lang = (body.get("lang") or "python").strip()
            should_run = bool(body.get("run"))
            if not prompt:
                self._json({"ok": False, "error": "prompt required"}, status=400); return
            try:
                code, raw = coder.generate_code(ask_ai, prompt, lang=lang)
                path_out = coder.save_script(prompt.replace(" ", "_")[:30] or "script", code, lang)
                run_result = None
                if should_run:
                    run_result = coder.run_script(path_out, lang)
                self._json({"ok": True, "code": code, "path": path_out, "run": run_result})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/code/run":
            code = body.get("code") or ""
            lang = (body.get("lang") or "python").strip()
            out = coder.run_inline(code, lang=lang)
            self._json({"ok": True, **out}); return

        # ── Cyber toolkit ──────────────────────────────
        if path == "/api/cyber/hash":
            text_in = body.get("text") or ""
            algo    = (body.get("algo") or "sha256").strip()
            self._json({"ok": True, "algo": algo, "hash": cybertools.hash_text(text_in, algo)}); return

        if path == "/api/cyber/identify":
            self._json({"ok": True, "guesses": cybertools.identify_hash(body.get("hash") or "")}); return

        if path == "/api/cyber/crack":
            r = cybertools.crack_hash_dict(
                body.get("hash") or "",
                wordlist_path=body.get("wordlist") or None,
            )
            self._json({"ok": True, **r}); return

        if path == "/api/cyber/portscan":
            host = (body.get("host") or "").strip()
            ports = body.get("ports") or None
            r = cybertools.port_scan(host, ports=ports)
            self._json({"ok": True, "host": host, "open": r}); return

        if path == "/api/cyber/dns":
            self._json({"ok": True, **cybertools.dns_lookup((body.get("host") or "").strip())}); return

        if path == "/api/cyber/headers":
            self._json({"ok": True, **cybertools.http_headers((body.get("url") or "").strip())}); return

        if path == "/api/cyber/encode":
            self._json({"ok": True, "out": cybertools.encode(body.get("text",""), body.get("fmt","base64"))}); return

        if path == "/api/cyber/decode":
            try:
                self._json({"ok": True, "out": cybertools.decode(body.get("text",""), body.get("fmt","base64"))})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        # ── Tasks ──────────────────────────────────────
        # ── Listener pause/resume ──────────────────────
        if path == "/api/listener/pause":
            STATE["listener_paused"] = True
            events.notify_status()
            self._json({"ok": True, "paused": True}); return
        if path == "/api/listener/resume":
            STATE["listener_paused"] = False
            events.notify_status()
            self._json({"ok": True, "paused": False}); return

        # ── Calendar ───────────────────────────────────
        # ── Spotify ────────────────────────────────────
        if path == "/api/spotify/play":
            self._json({"reply": spotify_mod.play(body.get("query"))}); return
        if path == "/api/spotify/pause":
            self._json({"reply": spotify_mod.pause()}); return
        if path == "/api/spotify/next":
            self._json({"reply": spotify_mod.next_track()}); return
        if path == "/api/spotify/now":
            self._json({"reply": spotify_mod.now_playing()}); return

        if path == "/api/media/play":
            import orchestrator
            res = orchestrator.control_builtin("play")
            self._json(res or {"reply": media_mod.play()}); return
        if path == "/api/media/pause":
            import orchestrator
            res = orchestrator.control_builtin("pause")
            self._json(res or {"reply": media_mod.pause()}); return
        if path == "/api/media/next":
            import orchestrator
            res = orchestrator.control_builtin("next")
            self._json(res or {"reply": media_mod.next_track()}); return
        if path == "/api/media/prev":
            import orchestrator
            res = orchestrator.control_builtin("prev")
            self._json(res or {"reply": media_mod.prev_track()}); return
        if path == "/api/media/now" or path == "/api/media/now_json":
            try:
                self._json(_media_now_payload()); return
            except Exception as e:
                self._json({"ok": False, "status": "Error", "error": str(e), "title": "Nothing playing", "artist": ""}, status=500); return

        if path == "/api/music/search":
            import orchestrator
            q = str(body.get("query") or body.get("q") or "").strip()
            lim = max(1, min(12, int(body.get("limit") or 8)))
            tracks = orchestrator.search_youtube_tracks(q, limit=lim) if q else orchestrator._station_queue()
            self._json({"ok": True, "tracks": tracks}); return

        if path == "/api/music/import_url":
            import orchestrator
            self._json(orchestrator.import_playlist_from_url(body.get("url") or "", body.get("title") or "")); return
        if path == "/api/music/import_image":
            import orchestrator
            self._json(orchestrator.import_playlist_from_image(body.get("image") or "", body.get("title") or "")); return
        if path == "/api/music/play":
            import orchestrator
            self._json(orchestrator.play_builtin(
                query=body.get("query") or "",
                video_id=body.get("videoId") or "",
                title=body.get("title") or "",
                artist=body.get("artist") or "",
                playlist_id=body.get("playlistId") or "",
            )); return
        if path == "/api/music/playlists":
            import orchestrator
            action = str(body.get("action") or "list")
            pls = orchestrator.load_playlists()
            if action == "create":
                item = {
                    "id": f"pl-{int(time.time() * 1000)}",
                    "title": str(body.get("title") or "Untitled playlist")[:80],
                    "provider": "kalki",
                    "sourceUrl": "",
                    "tracks": body.get("tracks") if isinstance(body.get("tracks"), list) else [],
                }
                pls.insert(0, item)
                orchestrator.save_playlists(pls)
                self._json({"ok": True, "playlist": item, "playlists": pls}); return
            if action == "add_track":
                pid = str(body.get("id") or body.get("playlistId") or "")
                res = orchestrator.add_track_to_playlist(pid, query=str(body.get("query") or ""), url=str(body.get("url") or ""))
                self._json(res, status=200 if res.get("ok") else 400); return
            if action == "remove_track":
                pid = str(body.get("id") or body.get("playlistId") or "")
                tid = str(body.get("trackId") or "")
                res = orchestrator.remove_track_from_playlist(pid, tid)
                self._json(res, status=200 if res.get("ok") else 400); return
            if action == "delete":
                pid = str(body.get("id") or "")
                pls = [p for p in pls if p.get("id") != pid]
                orchestrator.save_playlists(pls)
                self._json({"ok": True, "playlists": pls}); return
            self._json({"ok": True, "playlists": pls}); return
        if path == "/api/screen/context":
            import orchestrator
            ans = orchestrator.inspect_screen_context(body.get("question") or "", ask_ai_fn=ask_ai)
            self._json({"ok": True, "window": orchestrator.active_window_title(), "summary": ans}); return

        # ── WhatsApp ───────────────────────────────────
        if path == "/api/whatsapp/send":
            r = whatsapp_mod.send_message(
                body.get("to") or "", body.get("message") or "")
            self._json(r); return

        # ── Notes ──────────────────────────────────────
        # ── YouTube DL ─────────────────────────────────
        if path == "/api/ytdl":
            self._json(ytdl.download(
                body.get("url") or "",
                audio_only=bool(body.get("audio")),
            )); return

        # ── Workflows ──────────────────────────────────
        if path == "/api/workflow":
            mode_name = str(body.get("mode") or "").strip()
            canonical = workflows.canonical_mode_name(mode_name) or mode_name.lower()

            def _run_workflow_dict():
                return workflows.run_mode(
                    canonical,
                    speak_fn=speak,
                    set_volume_fn=set_volume,
                    open_url_fn=webbrowser.open,
                    trigger_type=str(body.get("triggerType") or "manual"),
                    force=bool(body.get("force")),
                )

            def _run_workflow_confirm():
                r = _run_workflow_dict()
                msg = str(r.get("message") or r.get("error") or f"Executed {canonical}.")
                return bool(r.get("ok")), msg

            if workflows.requires_confirmation(canonical):
                handled, msg = _queue_confirmation(f"Run the workflow {canonical}", _run_workflow_confirm)
                self._json({"ok": bool(handled), "pendingApproval": True, "result": msg, "message": msg})
                return
            result = _run_workflow_dict()
            status_code = 200 if (not isinstance(result, dict) or result.get("ok", True)) else 400
            self._json(result if isinstance(result, dict) else {"ok": True, "result": result}, status=status_code)
            return

        if path == "/api/workflow/custom":
            name = (body.get("name") or "").strip()
            actions = body.get("actions", [])
            aliases = body.get("aliases", [])
            if not name or not actions:
                self._json({"ok": False, "error": "name and actions required"}, status=400); return
            try:
                workflows.add_custom_routine(name, actions, aliases)
                self._json({"ok": True, "message": f"Routine '{name}' saved successfully."})
            except ValueError as e:
                self._json({"ok": False, "error": str(e)}, status=400)
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/workflow/custom/delete":
            name = (body.get("name") or "").strip()
            if not name:
                self._json({"ok": False, "error": "name required"}, status=400); return
            removed = workflows.delete_custom_routine(name)
            self._json({"ok": removed, "error": "" if removed else "Custom routine not found"}, status=200 if removed else 404)
            return

        # ── Cyber (extended) ───────────────────────────
        if path == "/api/cyber/cve":
            self._json({"ok": True, **cybertools.cve_lookup(body.get("id") or "")}); return
        if path == "/api/cyber/subdomains":
            self._json({"ok": True, **cybertools.subdomain_enum(
                body.get("domain") or "", limit=int(body.get("limit") or 50))}); return
        if path == "/api/cyber/revshell":
            self._json({
                "ok": False,
                "error": "Reverse shell payload generation is disabled in KALKI."
            }, status=403); return
        if path == "/api/cyber/dorks":
            self._json({"ok": True, "dorks": cybertools.github_dorks(
                body.get("target") or "")}); return
        if path == "/api/cyber/surface":
            target = (body.get("target") or body.get("host") or "").strip()
            result = cybertools.attack_surface_brief(
                target,
                include_subdomains=bool(body.get("includeSubdomains")),
                timeout=getattr(config, "CYBER_SCAN_TIMEOUT_SEC", 0.45),
            )
            self._json({
                "ok": "error" not in result,
                **result,
                "summary": _clean_title_punct(cybertools.summarize_attack_surface(
                    result, getattr(config, "OWNER_TITLE", ""))),
            }); return

        # ── Mail ───────────────────────────────────────
        if path == "/api/mail/check":
            self._json({"ok": True,
                        "summary": mailmod.summary_for_speech(
                            only_important=bool(body.get("importantOnly")),
                            limit=int(body.get("limit") or 5))}); return
        if path == "/api/mail/inbox":
            self._json(mailmod.check_inbox(
                limit=int(body.get("limit") or 10),
                only_unread=bool(body.get("onlyUnread", True)))); return

        self._text("Not found", status=404)


class _MemoryHandler(Handler):
    """In-memory adapter executing legacy Handler methods for FastAPI bridge requests."""

    def __init__(self, method: str, target: str, headers: dict, body: bytes, client_ip: str, server_port: int):
        self.command = method.upper()
        self.path = target
        self.request_version = "HTTP/1.1"
        self.close_connection = True
        self.client_address = (client_ip or "127.0.0.1", 0)
        self.server = SimpleNamespace(server_address=("127.0.0.1", int(server_port or config.PORT)))
        msg = http.client.HTTPMessage()
        for k, v in (headers or {}).items():
            if k.lower() == "content-length":
                continue
            msg[k] = v
        if body:
            msg["Content-Length"] = str(len(body))
        elif "content-length" in {k.lower() for k in (headers or {})}:
            msg["Content-Length"] = "0"
        self.headers = msg
        self.rfile = io.BytesIO(body or b"")
        self.wfile = io.BytesIO()
        self._resp_status = 200
        self._resp_headers = []

    def send_response(self, code, message=None):
        self._resp_status = int(code)

    def send_header(self, keyword, value):
        self._resp_headers.append((str(keyword), str(value)))

    def end_headers(self):
        pass

    def log_message(self, format, *args):
        pass


def dispatch_legacy_http(
    method: str,
    target: str,
    headers: dict,
    body: bytes = b"",
    client_ip: str = "127.0.0.1",
    server_port: int = 0,
):
    """Dispatch an HTTP request through Handler cleanly on the current worker thread."""
    tool_policy.reset()
    _take_tool_cards()
    handler = _MemoryHandler(method, target, headers, body, client_ip, server_port or config.PORT)
    verb = handler.command
    if verb == "HEAD":
        verb = "GET"
    fn = getattr(handler, f"do_{verb}", None)
    if fn is None:
        return 405, [("Content-Type", "application/json")], json.dumps({"ok": False, "error": "method not allowed"}).encode()
    fn()
    resp_body = b"" if handler.command == "HEAD" else handler.wfile.getvalue()
    return handler._resp_status, handler._resp_headers, resp_body


# ─────────────────────────────────────────────────────────────
# Boot
# ─────────────────────────────────────────────────────────────
def _bind_server_socket(port: int) -> socket.socket:
    """Bind the local TCP port with retry + healthy-existing-instance detection."""
    for attempt in range(8):
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind(("127.0.0.1", port))
            sock.listen(128)
            return sock
        except OSError as e:
            sock.close()
            try:
                probe_req = urllib.request.Request(f"http://127.0.0.1:{port}/api/health")
                with urllib.request.urlopen(probe_req, timeout=0.8) as resp:
                    if resp.status == 200:
                        print(f"KALKI server is already active and healthy on port {port}.")
                        sys.exit(0)
            except Exception:
                pass
            if attempt < 7:
                time.sleep(0.4)
            else:
                print(f"Port {port} could not be bound after 8 attempts: {e}")
                sys.exit(1)
    raise RuntimeError("unreachable")


def _dispatch_proactive_alert(
    kind: str,
    title: str,
    message: str,
    *,
    spoken_text: str = "",
    severity: str = "info",
    speak_allowed: bool = True,
    desktop_notify: bool = False,
    urgent: Optional[bool] = None,
) -> bool:
    """Deliver a proactive alert, or defer non-urgent alerts quietly while Focus Mode is active."""
    import oversight, notify, orchestrator
    say = spoken_text or message
    is_focus_quiet = focus.is_active() and bool(getattr(config, "FOCUS_DND_ENABLED", True))
    if is_focus_quiet:
        urg = urgent if urgent is not None else is_urgent(say)
        if not urg:
            focus.defer_alert(kind, title, message)
            oversight.record_alert(kind, message, severity, title=title)
            events.publish("focus", _focus_payload())
            events.notify_status()
            return False
    if speak_allowed and orchestrator.allow_proactive_sound():
        speak(say, is_notification=True)
    oversight.record_alert(kind, message, severity, title=title)
    if desktop_notify and not notify.notify_desktop(title, message):
        log(f"the {kind} notification couldn't be shown")
    return True


def _foreground_exe_name() -> str:
    """Return the active foreground process executable name on Windows ('' off-Windows)."""
    if sys.platform != "win32":
        return ""
    try:
        from core import productivity as _prod
        if not getattr(_prod, "HAS_WIN32", False):
            return ""
        import win32gui, win32process
        hwnd = win32gui.GetForegroundWindow()
        if not hwnd:
            return ""
        _, pid = win32process.GetWindowThreadProcessId(hwnd)
        if psutil and pid:
            return str(psutil.Process(pid).name() or "").strip()
    except Exception:
        return ""
    return ""


def _check_focus_distraction(exe_name: Optional[str] = None, now: Optional[float] = None) -> bool:
    """Record a focus distraction and emit a focus_nudge event when foreground .exe matches FOCUS_DISTRACTION_APPS."""
    if not focus.is_active():
        return False
    raw_apps = getattr(config, "FOCUS_DISTRACTION_APPS", []) or []
    if isinstance(raw_apps, str):
        raw_apps = [p.strip() for p in raw_apps.split(",")]
    targets = {str(a).strip().lower() for a in raw_apps if str(a or "").strip()}
    if not targets:
        return False
    exe = str(exe_name if exe_name is not None else _foreground_exe_name() or "").strip()
    if not exe:
        return False
    exe_low = exe.lower()
    stem = exe_low[:-4] if exe_low.endswith(".exe") else exe_low
    if exe_low not in targets and stem not in targets and f"{stem}.exe" not in targets:
        return False

    ts = float(now if now is not None else time.time())
    with _state_lock:
        nudge_map = STATE.setdefault("focus_nudge_last", {})
        if ts - float(nudge_map.get(exe_low, 0.0) or 0.0) < 90.0:
            return False
        nudge_map[exe_low] = ts
    res = focus.record_distraction(exe)
    events.publish("focus_nudge", {
        "app": exe,
        "distractionsCount": int(res.get("distractionsCount") or 1),
        "ts": ts,
    })
    events.publish("focus", _focus_payload())
    events.notify_status()
    return True


def _collect_important_unread_emails() -> list[dict]:
    """Fetch important non-bulk unread emails from IMAP and Google OAuth Gmail."""
    items: list[dict] = []
    seen_local: set[str] = set()

    if mailmod.is_configured():
        try:
            res = mailmod.check_inbox(limit=10, only_unread=True)
            if isinstance(res, dict) and "emails" in res:
                for e in res["emails"]:
                    if e.get("isBulk") or not e.get("important"):
                        continue
                    uid_part = str(e.get("uid") or "").strip()
                    msg_id = str(e.get("messageId") or "").strip()
                    key = msg_id or (f"imap-uid-{uid_part}" if uid_part else f"imap:{e.get('from','')}:{e.get('subject','')}")
                    if key in seen_local:
                        continue
                    seen_local.add(key)
                    items.append({**e, "_seen_key": key, "_source": "imap"})
        except Exception as exc:
            log(f"IMAP email poll error: {exc}")

    if gcal.has_google_token():
        try:
            gres = gcal.gmail_important_unread(limit=15)
            if isinstance(gres, dict) and "emails" in gres:
                for e in gres["emails"]:
                    if e.get("isBulk"):
                        continue
                    key = str(e.get("id") or e.get("messageId") or "").strip()
                    if not key:
                        key = f"gmail:{e.get('from','')}:{e.get('subject','')}:{e.get('date','')}"
                    dedup_sig = (str(e.get("from") or "").strip().lower(), str(e.get("subject") or "").strip().lower())
                    if key in seen_local or any(
                        (str(x.get("from") or "").strip().lower(), str(x.get("subject") or "").strip().lower()) == dedup_sig
                        for x in items
                    ):
                        continue
                    seen_local.add(key)
                    items.append({**e, "_seen_key": key, "_source": "gmail"})
        except Exception as exc:
            log(f"Gmail OAuth poll error: {exc}")

    return items


def _poll_important_emails() -> list[dict]:
    """Poll IMAP + Google OAuth for unseen important emails via STATE['seen_email_ids'] and alert/defer cleanly."""
    combined = _collect_important_unread_emails()
    current_ids = {item["_seen_key"] for item in combined}

    with _state_lock:
        seen = STATE.get("seen_email_ids")
        if not isinstance(seen, set):
            seen = set()
        bootstrapped = bool(STATE.get("_email_poll_bootstrapped", False))
        if not bootstrapped:
            seen.update(current_ids)
            STATE["seen_email_ids"] = seen
            STATE["_email_poll_bootstrapped"] = True
            new_items: list[dict] = []
        else:
            new_items = [item for item in combined if item["_seen_key"] not in seen]
            seen.update(current_ids)
            if len(seen) > 500:
                extra = [x for x in seen if x not in current_ids][:250]
                seen = current_ids | set(extra)
            STATE["seen_email_ids"] = seen

    if new_items:
        speak_ok = bool(getattr(config, "NOTIFY_EMAIL_SPEAK", True) and getattr(config, "NOTIFY_EMAIL_SOUND", True))
        latest = new_items[0]
        raw_from = str(latest.get("from") or "Unknown")
        short_from = raw_from.split("<")[0].strip().strip('"') or raw_from[:30]
        short_subj = str(latest.get("subject") or "(no subject)")[:60]
        if len(new_items) == 1:
            msg = f"Important email from {short_from}: {short_subj}"
            spoken = f"You have a new important email from {short_from} about {short_subj}."
        else:
            msg = f"{len(new_items)} new important emails, including from {short_from}: {short_subj}"
            spoken = f"You have {len(new_items)} new important emails, including one from {short_from} about {short_subj}."
        _dispatch_proactive_alert(
            "email",
            "Email",
            msg,
            spoken_text=spoken,
            severity="info",
            speak_allowed=speak_ok,
            desktop_notify=bool(STATE.get("frontend_hidden", False)),
        )
    return new_items


def _refresh_ui_cache() -> None:
    """Refresh cached calendar events, unread important email count (IMAP + Google OAuth), and Spotify track."""
    if gcal.is_configured():
        ev = gcal.today_events()
        if isinstance(ev, list):
            STATE["cached_today_events"] = [
                {"summary": e.get("summary", "untitled"),
                 "when": gcal._format_when(e),
                 "id": e.get("id", "")}
                for e in ev[:5]
            ]
    if gcal.has_google_token() or mailmod.is_configured():
        STATE["cached_unread_count"] = len(_collect_important_unread_emails())
    if spotify_mod.is_configured():
        np = spotify_mod.now_playing()
        STATE["cached_now_playing"] = np if "Nothing" not in np else None


def main():
    use_legacy = os.environ.get("KALKI_LEGACY_HTTP") == "1"
    server = None
    bound_sock = None
    web_app = None
    if use_legacy:
        # Fallback mode: stdlib ThreadingHTTPServer
        for attempt in range(8):
            try:
                server = ThreadingHTTPServer(("127.0.0.1", config.PORT), Handler)
                break
            except OSError as e:
                try:
                    probe_req = urllib.request.Request(f"http://127.0.0.1:{config.PORT}/api/health")
                    with urllib.request.urlopen(probe_req, timeout=0.8) as resp:
                        if resp.status == 200:
                            print(f"KALKI server is already active and healthy on port {config.PORT}.")
                            sys.exit(0)
                except Exception:
                    pass
                if attempt < 7:
                    time.sleep(0.4)
                else:
                    print(f"Port {config.PORT} could not be bound after 8 attempts: {e}")
                    sys.exit(1)
    else:
        bound_sock = _bind_server_socket(config.PORT)
        # Build the web layer now, before the background threads below start (media and beat
        # watchers, voice warm-up, ...). Built after them, FastAPI's route setup competed with
        # them for the CPU and took ~6 s instead of ~1 s, with the app on "Starting engine".
        import uvicorn  # noqa: F401
        import api_app
        web_app = api_app.create_app()

    print(f"KALKI server online -> http://localhost:{config.PORT}")

    try:
        tmpl_path = os.path.join(APP_ROOT, "config.example.py")
        if os.path.exists(tmpl_path):
            with open(tmpl_path, "r", encoding="utf-8") as f:
                tmpl = f.read()
            keys = set(re.findall(r'^([A-Z_][A-Z0-9_]*)\s*=', tmpl, re.MULTILINE))
            missing = [k for k in keys if not hasattr(config, k)]
            if missing:
                log(f"WARNING: config.py is missing keys present in config.example.py: {missing}. Using defaults for these.")
    except Exception as e:
        log(f"config drift check failed: {e}")

    # Optional services (updater, telemetry, Telegram, vision memory, cloud sync, screen time)
    # start on a background thread once the engine is answering. Run one after another before
    # serving, their imports kept the app on "Starting engine" for 10+ seconds.
    def _start_optional_services():
        try:
            import core.updater as updater

            def _on_update(version):
                log(f"Update available: {version}")
            updater.start_update_daemon(APP_ROOT, _on_update)
        except Exception as e:
            print(f"Failed to start auto-updater: {e}")
        try:
            from core import telemetry
            telemetry.init_telemetry(config)
        except Exception as e:
            log(f"Failed to init telemetry: {e}")
        try:
            import core.productivity
            if getattr(config, "SCREEN_TIME_ENABLED", None) is None and core.productivity.is_enabled():
                # Tracking from before screen time had a switch: save that it's on, so it stays on.
                routes_settings.save_settings({"SCREEN_TIME_ENABLED": True})
            core.productivity.start_tracking()
        except Exception as e:
            log(f"Failed to start productivity tracker: {e}")
        try:
            import core.telegram_mod
            core.telegram_mod.start_telegram_bot()
        except Exception as e:
            log(f"Failed to start telegram bot: {e}")
        try:
            import core.vision_memory
            core.vision_memory.start_vision_memory()
        except Exception as e:
            log(f"Failed to start vision memory: {e}")
        try:
            from core import cloud_sync
            cloud_sync.init_cloud_sync(config)
        except Exception as e:
            log(f"Failed to init cloud sync: {e}")

    # When running as Electron sidecar, Electron's Shell owns startup greeting & briefing speech
    # cleanly in one place so Python pygame.mixer never talks over WebAudio at boot.
    electron_host = os.environ.get("KALKI_ELECTRON_HOST") == "1"
    def _briefing_on():
        return bool(getattr(config, "BRIEFING_ON_START", True))
    briefing_due = False
    if not electron_host:
        try:
            import core.productivity as _prod
            briefing_due = _briefing_on() and briefing.due_today()
            briefing.start_day_watch(speak, _briefing_on, _prod._idle_seconds)
        except Exception as e:
            log(f"day-start briefing couldn't start: {e}")

        # Startup greeting (no API). Skipped when the day's briefing is about to play, so KALKI doesn't talk twice.
        if getattr(config, "GREET_ON_START", True) and not briefing_due:
            def _greet():
                time.sleep(2.5)
                speak(build_greeting())
            threading.Thread(target=_greet, daemon=True, name="startup-greet").start()

    shield_monitors.start()
    scheduler_mod.start_scheduler_loop(
        lambda name, trig: workflows.run_mode(
            name,
            speak_fn=speak,
            set_volume_fn=set_volume,
            open_url_fn=webbrowser.open,
            trigger_type=trig,
        )
    )
    app_launcher.warm()  # the list of installed apps, so "open spotify" finds Store apps too

    # Voice timers ring through the same alert path as reminders, even in Focus (you set them).
    import timers as _timers

    def _timer_done(timer):
        what = f"Your {timer['label']} timer" if timer.get("label") else "Your timer"
        said = f"{what} is done{_owner_addr()}."
        _dispatch_proactive_alert("timer", "Timer done", said, spoken_text=said, severity="info",
                                  speak_allowed=True, desktop_notify=True, urgent=True)
    _timers.configure(on_done=_timer_done, on_change=events.notify_status)

    # Reminder firing loop
    def _reminder_loop():
        try:
            _focus_changed(focus.is_active())  # a session that was running when KALKI closed carries on
        except Exception as e:
            log(f"focus restore error: {e}")
        while True:
            try:
                _announce_finished_focus()
            except Exception as e:
                log(f"focus check error: {e}")
            try:
                _check_focus_distraction()
            except Exception as e:
                log(f"focus distraction check error: {e}")
            try:
                due = taskmod.pop_due_reminders()
                for r in due:
                    text = r["text"]
                    if r.get("late_minutes", 0) >= 3:
                        try:
                            was = datetime.fromisoformat(r["due"]).strftime("%I:%M %p").lstrip("0")
                        except (TypeError, ValueError):
                            was = "earlier"
                        spoken = f"You missed a reminder from {was}: {text}"
                    else:
                        spoken = f"Reminder{_owner_addr()}: {text}"
                    speak_ok = bool(getattr(config, "NOTIFY_REMINDER_SPEAK", True) and getattr(config, "NOTIFY_REMINDER_SOUND", True))
                    _dispatch_proactive_alert(
                        "reminder",
                        "Reminder",
                        spoken,
                        spoken_text=spoken,
                        severity="info",
                        speak_allowed=speak_ok,
                        desktop_notify=True,
                    )
                    log(f"reminder fired: {r['text']}")
            except Exception as e:
                log(f"reminder loop error: {e}")
            time.sleep(getattr(config, "REMINDER_POLL_SEC", 30))
    threading.Thread(target=_reminder_loop, daemon=True).start()

    # ── Proactive system alerts (battery, RAM, CPU, email, github) ──
    def _alerts_loop():
        last_alert = {}
        cooldowns = {
            "battery_super_critical": 5 * 60,
            "battery_critical": 8 * 60,
            "battery_low":      25 * 60,
            "battery_half":     60 * 60,
            "ram_high":         12 * 60,
            "cpu_sustained":    6 * 60,
            "disk_low":         120 * 60,
            "network_drop":     60,
        }
        cpu_high_streak = 0
        time.sleep(15)
        last_github_count = -1  # settle after boot
        
        last_power_plugged = None
        last_network_ok = True
        last_clipboard = ""
        
        def check_network():
            try:
                socket.create_connection(("8.8.8.8", 53), timeout=3)
                return True
            except OSError:
                return False

        while True:
            try:
                if not getattr(config, "ALERTS_ENABLED", True) or not psutil:
                    time.sleep(60); continue
                now_t = time.time()
                in_focus_quiet = focus.is_active() and bool(getattr(config, "FOCUS_DND_ENABLED", True))

                net_ok = check_network()
                if net_ok and not last_network_ok:
                    _dispatch_proactive_alert(
                        "network", "Network", "Internet connection restored",
                        spoken_text="Internet connection restored.",
                        severity="info",
                        desktop_notify=bool(STATE.get("frontend_hidden", False)),
                    )
                elif not net_ok and last_network_ok:
                    _dispatch_proactive_alert(
                        "network", "Network", "Internet connection lost",
                        spoken_text="Internet connection lost.",
                        severity="warning",
                        desktop_notify=bool(STATE.get("frontend_hidden", False)),
                    )
                last_network_ok = net_ok

                # Clipboard Monitor expiration check
                if "clipboard_prompt_pending" in STATE:
                    pending = STATE["clipboard_prompt_pending"]
                    if time.time() - pending["ts"] > 10:
                        del STATE["clipboard_prompt_pending"]
                        STATE["wake_pending"] = False  # Disengage UI mic

                # Clipboard Monitor (suppressed during Focus silence)
                clip_text = clipboard_mod.read_text()
                if clip_text and clip_text != last_clipboard:
                    last_clipboard = clip_text
                    lower_clip = clip_text.lower()
                    is_error_log = any(k in lower_clip for k in ["error", "exception", "traceback", "failed"])
                    looks_like_code = any(k in clip_text for k in ["def ", "class ", "function ", "import ", "{", "};", "SELECT ", "<html"])
                    if len(clip_text) > 150 and (is_error_log or looks_like_code):
                        kind = "an error log" if is_error_log else "some code"
                        if in_focus_quiet:
                            focus.defer_alert("clipboard", "Clipboard", f"Copied {kind} ready to analyze.")
                        else:
                            STATE["clipboard_prompt_pending"] = {
                                "kind": kind,
                                "text": clip_text,
                                "ts": time.time(),
                            }
                            import orchestrator
                            if orchestrator.allow_proactive_sound():
                                speak(f"I noticed you copied {kind}. Want me to analyze it?")
                            STATE["wake_pending"] = True  # engage the mic for the reply

                b = psutil.sensors_battery()
                if b:
                    pct = int(b.percent)
                    hide_ui = bool(STATE.get("frontend_hidden", False))
                    if last_power_plugged is not None:
                        if b.power_plugged and not last_power_plugged:
                            if pct < 100:
                                if getattr(b, 'secsleft', psutil.POWER_TIME_UNLIMITED) not in (psutil.POWER_TIME_UNLIMITED, -1):
                                    mins = b.secsleft // 60
                                    _dispatch_proactive_alert("battery", "Battery", f"Charging started. {mins}m to full.", spoken_text=f"Charging started. Estimated time to full is {mins} minutes.", desktop_notify=hide_ui)
                                else:
                                    _dispatch_proactive_alert("battery", "Battery", "Charging started.", desktop_notify=hide_ui)
                            else:
                                _dispatch_proactive_alert("battery", "Battery", "Power connected. Battery full.", spoken_text="Power connected. Battery is already fully charged.", desktop_notify=hide_ui)
                        elif not b.power_plugged and last_power_plugged:
                            _dispatch_proactive_alert("battery", "Battery", "Running on battery power.", desktop_notify=hide_ui)
                    last_power_plugged = b.power_plugged

                    if b.power_plugged and pct == 100 and \
                       now_t - last_alert.get("battery_full", 0) > 60 * 60:
                        _dispatch_proactive_alert("battery", "Battery", "Battery is fully charged.", spoken_text="Battery is fully charged. You may disconnect the power.", desktop_notify=hide_ui)
                        last_alert["battery_full"] = now_t
                        
                    if not b.power_plugged:
                        if pct <= getattr(config, 'BATTERY_SUPER_CRITICAL_PCT', 5) and \
                           now_t - last_alert.get("battery_super_critical", 0) > cooldowns["battery_super_critical"]:
                            _dispatch_proactive_alert("battery", "Battery Critical", f"Battery at {pct}%. Shutting down soon.", spoken_text=f"Warning! Battery at {pct} percent. System will shut down soon.", severity="critical", desktop_notify=hide_ui, urgent=True)
                            last_alert["battery_super_critical"] = now_t
                        elif pct <= config.BATTERY_CRITICAL_PCT and \
                           now_t - last_alert.get("battery_critical", 0) > cooldowns["battery_critical"]:
                            _dispatch_proactive_alert("battery", "Battery Critical", f"Critical battery: {pct}%", spoken_text=f"Critical battery at {pct} percent. Plug in immediately.", severity="critical", desktop_notify=hide_ui, urgent=True)
                            last_alert["battery_critical"] = now_t
                        elif pct <= config.BATTERY_LOW_PCT and \
                             now_t - last_alert.get("battery_low", 0) > cooldowns["battery_low"]:
                            _dispatch_proactive_alert("battery", "Battery Low", f"Battery low: {pct}%", spoken_text=f"Battery is at {pct} percent.", severity="warning", desktop_notify=hide_ui)
                            last_alert["battery_low"] = now_t
                        elif pct <= getattr(config, 'BATTERY_HALF_PCT', 50) and \
                             now_t - last_alert.get("battery_half", 0) > cooldowns["battery_half"]:
                            _dispatch_proactive_alert("battery", "Battery", f"Battery at {pct}%", spoken_text=f"Battery is at half capacity, {pct} percent.", desktop_notify=hide_ui)
                            last_alert["battery_half"] = now_t

                try:
                    disk = psutil.disk_usage('C:\\')
                    free_gb = disk.free / (1024 ** 3)
                    if free_gb < getattr(config, 'DISK_LOW_GB', 5) and \
                       now_t - last_alert.get("disk_low", 0) > cooldowns["disk_low"]:
                        _dispatch_proactive_alert("disk", "Disk Space", f"Low disk space: {int(free_gb)} GB remaining", spoken_text=f"Warning: Local disk space is critically low. Only {int(free_gb)} gigabytes remaining.", severity="critical", desktop_notify=bool(STATE.get("frontend_hidden", False)), urgent=True)
                        last_alert["disk_low"] = now_t
                except Exception as exc:
                    _ = exc

                ram = psutil.virtual_memory().percent
                if ram >= config.RAM_HIGH_PCT and \
                   now_t - last_alert.get("ram_high", 0) > cooldowns["ram_high"]:
                    _dispatch_proactive_alert("ram", "Memory Usage", f"High memory usage: {int(ram)}%", spoken_text=f"Memory usage is high at {int(ram)} percent.", severity="warning", desktop_notify=bool(STATE.get("frontend_hidden", False)))
                    last_alert["ram_high"] = now_t

                cpu = psutil.cpu_percent(interval=1)
                cpu_alert_enabled = getattr(config, "CPU_ALERTS_ENABLED", True)
                if cpu_alert_enabled:
                    limit_streak = 27 if workflows.ACTIVE_STATE in ["dev", "ctf"] else 3
                    limit_cpu = 100.0 if workflows.ACTIVE_STATE in ["dev", "ctf"] else config.CPU_HIGH_PCT
                    
                    if cpu >= limit_cpu:
                        cpu_high_streak += 1
                    else:
                        cpu_high_streak = 0

                    if cpu_high_streak >= limit_streak and \
                       now_t - last_alert.get("cpu_sustained", 0) > cooldowns["cpu_sustained"]:
                        _dispatch_proactive_alert("cpu", "CPU Usage", f"High CPU usage: {int(cpu)}%", spoken_text=f"CPU usage is sustained at {int(cpu)} percent.", severity="warning", desktop_notify=bool(STATE.get("frontend_hidden", False)))
                        last_alert["cpu_sustained"] = now_t
                        cpu_high_streak = 0
                else:
                    cpu_high_streak = 0

                # Proactive Email Alert (UID/Message-ID tracking across IMAP + Google OAuth)
                _poll_important_emails()
                    
                # Proactive GitHub Alert
                if github_mod.is_configured():
                    notes = github_mod.check_notifications(limit=10)
                    if isinstance(notes, str) and "unread GitHub notification" in notes:
                        parts = notes.split("unread")
                        if len(parts) > 0:
                            nums = re.findall(r'\d+', parts[0])
                            if nums:
                                count = int(nums[0])
                                if last_github_count != -1 and count > last_github_count:
                                    diff = count - last_github_count
                                    _dispatch_proactive_alert(
                                        "github",
                                        "GitHub",
                                        f"{diff} new GitHub notifications",
                                        spoken_text=f"You have {diff} new GitHub notifications.",
                                        desktop_notify=bool(STATE.get("frontend_hidden", False)),
                                    )
                                last_github_count = count
            except Exception as e:
                log(f"alerts loop error: {e}")
            time.sleep(45)
    threading.Thread(target=_alerts_loop, daemon=True).start()

    # ── UI cache loop — keeps today's events + unread mail ready for status feed ──
    def _ui_cache_loop():
        time.sleep(10)
        while True:
            try:
                _refresh_ui_cache()
            except Exception as e:
                log(f"ui cache loop error: {e}")
            time.sleep(60)
    threading.Thread(target=_ui_cache_loop, daemon=True).start()

    # Calendar pre-event alert loop — fires ~15 min before each event
    STATE["announced_events"] = set()
    STATE["announced_events_day"] = None

    def _calendar_alert_loop():
        # Wait for first OAuth + first /api/status ping cycle
        time.sleep(20)
        while True:
            try:
                if gcal.is_configured():
                    today_key = datetime.now().strftime("%Y-%m-%d")
                    if STATE.get("announced_events_day") != today_key:
                        STATE["announced_events"] = set()
                        STATE["announced_events_day"] = today_key

                    events = gcal.events_in_window(minutes_ahead=16)
                    # Timezone-aware "now" so comparison with event start (which
                    # carries its own offset, e.g. +05:30) is correct.
                    now_aware = datetime.now().astimezone()
                    for e in events:
                        eid = e.get("id")
                        if not eid or eid in STATE["announced_events"]:
                            continue
                        start_str = (e.get("start") or {}).get("dateTime")
                        if not start_str:
                            continue
                        try:
                            t = datetime.fromisoformat(
                                start_str.replace("Z", "+00:00")
                            )
                            # both timezone-aware → no offset bug
                            delta_min = (t - now_aware).total_seconds() / 60.0
                        except Exception as ex:
                            log(f"calendar alert parse error: {ex}")
                            continue
                        if -1 < delta_min <= 16:
                            title = e.get("summary", "an event")
                            mins = max(1, int(round(delta_min)))
                            cal_line = f"Reminder{_owner_addr()}. {title} starts in {mins} minute{'s' if mins != 1 else ''}."
                            speak_ok = bool(getattr(config, "NOTIFY_CALENDAR_SPEAK", True) and getattr(config, "NOTIFY_CALENDAR_SOUND", True))
                            _dispatch_proactive_alert(
                                "calendar",
                                "Calendar",
                                f"Event '{title}' starts in {mins} min",
                                spoken_text=cal_line,
                                severity="info",
                                speak_allowed=speak_ok,
                                desktop_notify=bool(STATE.get("frontend_hidden", False)),
                            )
                            log(f"calendar alert fired: {title} in {mins} min")
                            STATE["announced_events"].add(eid)
            except Exception as e:
                log(f"calendar alert loop error: {e}")
            time.sleep(60)
    threading.Thread(target=_calendar_alert_loop, daemon=True).start()

    # ── Site Watchdog: proactive down / recovered / cert-expiry alerts ──
    def _watchdog_loop():
        time.sleep(45)
        last = {}   # url -> {"up": bool, "cert_alerted": set()}
        while True:
            try:
                speak_ok = bool(getattr(config, "NOTIFY_WATCHDOG_SPEAK", True) and getattr(config, "NOTIFY_WATCHDOG_SOUND", True))
                hide_ui = bool(STATE.get("frontend_hidden", False))
                for r in watchdog.check_all():
                    url = r["url"]
                    prev = last.get(url, {"up": True, "cert_alerted": set()})
                    if not r["up"] and prev["up"]:
                        _dispatch_proactive_alert(
                            "site-down",
                            "Site Down",
                            f"{r['host']} is down",
                            spoken_text=f"Alert{_owner_addr()}. {r['host']} is down.",
                            severity="critical",
                            speak_allowed=speak_ok,
                            desktop_notify=hide_ui,
                            urgent=True,
                        )
                        log(f"watchdog: {r['host']} DOWN ({r.get('error')})")
                    elif r["up"] and not prev["up"]:
                        _dispatch_proactive_alert(
                            "site-down",
                            "Site Recovered",
                            f"{r['host']} is back up",
                            spoken_text=f"{r['host']} is back up{_owner_addr()}.",
                            severity="info",
                            speak_allowed=speak_ok,
                            desktop_notify=hide_ui,
                        )
                    alerted = set(prev.get("cert_alerted", set()))
                    cd = r.get("cert_days")
                    if cd is not None and cd >= 0:
                        for th in (2, 7, 14):
                            if cd <= th and th not in alerted:
                                _dispatch_proactive_alert(
                                    "cert-expiring",
                                    "SSL Expiry",
                                    f"{r['host']} SSL expires in {cd} days",
                                    spoken_text=f"Heads up{_owner_addr()}. {r['host']} SSL certificate expires in {cd} days.",
                                    severity="warning",
                                    speak_allowed=speak_ok,
                                    desktop_notify=hide_ui,
                                    urgent=(cd <= 2),
                                )
                                alerted.add(th)
                                break
                    last[url] = {"up": r["up"], "cert_alerted": alerted}
            except Exception as e:
                log(f"watchdog loop error: {e}")
            time.sleep(getattr(config, "WATCHDOG_POLL_SEC", 600))
    threading.Thread(target=_watchdog_loop, daemon=True).start()

    def fetch_groq_models():
        global AVAILABLE_GROQ_MODELS
        if not config.GROQ_API_KEY or config.GROQ_API_KEY.startswith("PASTE_"):
            return
        try:
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/models",
                headers={
                    "Authorization": f"Bearer {config.GROQ_API_KEY}",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                }
            )
            with urllib.request.urlopen(req, timeout=10) as r:
                data = json.loads(r.read())
                models = [m["id"] for m in data.get("data", [])]
                if models:
                    AVAILABLE_GROQ_MODELS = models
                    print(f"Loaded {len(models)} Groq models dynamically.")
        except Exception as e:
            print(f"Failed to fetch Groq models: {e}")
            
    threading.Thread(target=fetch_groq_models, daemon=True).start()

    def _resolve_location_after_startup():
        """Resolve optional GPS/IP location without delaying the local UI."""
        try:
            if location_provider.enabled():
                fix = location_provider.refresh()  # this PC's location from Windows, for the weather
                if not fix.get("ok"):
                    log(f"device location: {fix.get('reason')}")
            loc = location_provider.get_resolved_location()
            config.OWNER_CITY = loc.get("city", config.OWNER_CITY)
            config.OWNER_STATE = loc.get("state", config.OWNER_STATE)
            config.OWNER_COUNTRY = loc.get("country", config.OWNER_COUNTRY)
            print(f"Location resolved: {config.OWNER_CITY}, {config.OWNER_STATE}, {config.OWNER_COUNTRY}")
        except Exception as e:
            log(f"Failed to resolve location: {e}")

    # Windows GPS and IP lookups can take several seconds. The dashboard can
    # render with the configured/fallback location until this finishes.
    threading.Thread(target=_resolve_location_after_startup, daemon=True).start()

    # A few seconds later, so the engine is answering the app first.
    _optional = threading.Timer(4.0, _start_optional_services)
    _optional.daemon = True
    _optional.name = "kalki-optional-services"
    _optional.start()

    def _detect_hardware_after_startup():
        """Populate hardware telemetry without blocking the HTTP listener."""
        try:
            import hardware_detect
            hw = hardware_detect.detect_hardware()
            config.HARDWARE_PROFILE = hw
            cfg_path = USER_CONFIG_PATH
            user_cfg = {}
            if os.path.exists(cfg_path):
                with open(cfg_path, "r", encoding="utf-8-sig") as f:
                    user_cfg = json.load(f)
            user_cfg["HARDWARE_PROFILE"] = hw
            os.makedirs(os.path.dirname(cfg_path), exist_ok=True)
            with open(cfg_path, "w", encoding="utf-8") as f:
                json.dump(user_cfg, f, indent=4)
        except Exception as e:
            print(f"Failed to save hardware profile: {e}")

    # WMI is slow or temporarily unavailable on some Windows installations.
    # It is telemetry only, so it must never delay the desktop shell.
    threading.Thread(target=_detect_hardware_after_startup, daemon=True).start()
    threading.Thread(target=_prewarm_tts, daemon=True, name="kalki-tts-prewarm").start()
    import beat
    media_mod.start_media_watcher(
        lambda snap: (
            beat.set_playing((snap or {}).get("status") == "Playing" and (snap or {}).get("mediaKind") not in ("video", "cinema")),
            events.publish("music", _media_now_payload()),
            events.notify_status(),
        ),
        interval_sec=1.0,
    )
    # Bolt dances in time: tempo from the speaker level, only while music plays.
    if getattr(config, "BEAT_SYNC_ENABLED", True):
        beat.start_beat_watcher(lambda d: events.publish("beat", d))
    events.start_status_loop(build_status_payload)

    try:
        if server is not None:
            server.serve_forever()
        else:
            import uvicorn
            import api_app
            uv_cfg = uvicorn.Config(
                web_app if web_app is not None else api_app.create_app(),
                host="127.0.0.1",
                port=config.PORT,
                log_level="warning",
                ws="websockets-sansio",
            )
            uv_server = uvicorn.Server(uv_cfg)
            if threading.current_thread() is not threading.main_thread():
                uv_server.install_signal_handlers = lambda: None
            uv_server.run(sockets=[bound_sock])
    except KeyboardInterrupt:
        print("Shutting down KALKI server.")
    finally:
        _optional.cancel()
        events.stop()
        if bound_sock is not None:
            try:
                bound_sock.close()
            except OSError as exc:
                log(f"socket close error: {exc}")

if __name__ == "__main__":
    # api_app does `import server`. Run as a script (and in the packaged KALKI_Server.exe) this
    # module is __main__, so that import ran all of server.py a second time: about 6 s of every
    # start, and the web routes worked on a second copy of KALKI's state. Point it at this one.
    sys.modules.setdefault("server", sys.modules[__name__])
    main()
