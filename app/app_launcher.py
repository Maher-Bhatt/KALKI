"""Open installed apps cleanly on Windows (Microsoft Store/UWP, Start Menu shortcuts, and PATH).

"spotify.exe" or os.startfile("discord") only works when on PATH, and Store apps
(Apple Music, WhatsApp) or AppData apps (Discord) never are. KALKI indexes both
Get-StartApps and Start Menu .lnk shortcuts so launching works reliably.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Dict, Optional, Tuple

REFRESH_SECONDS = 10 * 60
_lock = threading.Lock()
_cache: Dict[str, Tuple[str, str]] = {}   # lowercase name -> (display name, AppID_or_path)
_cached_at = 0.0

_FILLER = re.compile(r"\b(the|app|application|program|software|for me|please|now)\b")
ALIASES = {
    "vs code": "visual studio code",
    "vscode": "visual studio code",
    "code": "visual studio code",
    "word": "word",
    "excel": "excel",
    "powerpoint": "powerpoint",
    "explorer": "file explorer",
    "files": "file explorer",
    "terminal": "terminal",
    "cmd": "command prompt",
    "task manager": "task manager",
}
_NOT_APPS = re.compile(r"\b(uninstall|readme|documentation|help|license|release notes)\b")


def _scan_start_menu_shortcuts() -> Dict[str, Tuple[str, str]]:
    out: Dict[str, Tuple[str, str]] = {}
    if sys.platform != "win32":
        return out
    roots = [
        Path(os.environ.get("ProgramData", r"C:\ProgramData")) / "Microsoft" / "Windows" / "Start Menu" / "Programs",
        Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs",
    ]
    for root in roots:
        if not str(root) or not root.exists():
            continue
        try:
            for item in root.rglob("*.lnk"):
                stem = item.stem.strip()
                low = stem.lower()
                if not low or _NOT_APPS.search(low) or low in out:
                    continue
                out[low] = (stem, str(item))
        except OSError:
            continue
    return out


def _load() -> Dict[str, Tuple[str, str]]:
    if sys.platform != "win32":
        return {}
    entries = _scan_start_menu_shortcuts()
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command",
             "Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress"],
            capture_output=True, text=True, timeout=20,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        data = json.loads(res.stdout if isinstance(res.stdout, str) and res.stdout.strip() else "[]")
        if isinstance(data, dict):
            data = [data]
        for d in data:
            if isinstance(d, dict) and d.get("Name") and d.get("AppID"):
                name = str(d["Name"]).strip()
                entries[name.lower()] = (name, str(d["AppID"]))
    except (OSError, subprocess.SubprocessError, ValueError, TypeError):
        pass
    return entries


def installed_apps(refresh: bool = False) -> Dict[str, Tuple[str, str]]:
    """{lowercase name: (display name, AppID_or_path)}."""
    with _lock:
        stale = bool(_cache) and time.time() - _cached_at > REFRESH_SECONDS
        snapshot = dict(_cache)
    if refresh or stale:
        warm()
    return snapshot


_loading = threading.Event()


def _reload() -> None:
    global _cached_at
    try:
        fresh = _load()
        if fresh:
            with _lock:
                _cache.clear()
                _cache.update(fresh)
                _cached_at = time.time()
    finally:
        _loading.clear()


def warm(wait: bool = False) -> None:
    """Load the list of installed apps in the background (once at a time)."""
    if sys.platform != "win32":
        return
    if not _loading.is_set():
        _loading.set()
        thread = threading.Thread(target=_reload, daemon=True, name="installed-apps")
        thread.start()
        if wait:
            thread.join(8)


def find(name: str, apps: Optional[Dict[str, Tuple[str, str]]] = None) -> Optional[Tuple[str, str]]:
    """(display name, AppID_or_path) for a spoken/typed app name."""
    if apps is None:
        apps = installed_apps()
        if not apps and sys.platform == "win32":
            warm(wait=True)
            apps = installed_apps()
    key = re.sub(r"\s+", " ", _FILLER.sub(" ", (name or "").lower())).strip(" .,!?")
    key = ALIASES.get(key, key)
    if not key:
        return None
    usable = {n: v for n, v in apps.items() if not _NOT_APPS.search(n)}
    if key in usable:
        return usable[key]
    for rule in (lambda n: n.startswith(key), lambda n: re.search(r"\b" + re.escape(key) + r"\b", n)):
        hits = sorted((n for n in usable if rule(n)), key=len)
        if hits:
            return usable[hits[0]]
    return None


def launch(name: str) -> Optional[str]:
    """Open the app cleanly. Returns display name, or None if not installed."""
    # The Explorer shell may be missing from Get-StartApps on a fresh install.
    # Never forward spoken text, paths or switches to this process.
    if sys.platform == "win32" and name.strip().casefold() in {"file explorer", "windows explorer"}:
        try:
            subprocess.Popen([os.path.join(os.environ["SystemRoot"], "explorer.exe")])
            return "File Explorer"
        except (KeyError, OSError):
            return None
    found = find(name)
    if found:
        display, target = found
        try:
            if target == "com.squirrel.Discord.Discord":
                upd = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Discord", "Update.exe")
                if os.path.exists(upd):
                    subprocess.Popen([upd, "--processStart", "Discord.exe"])
                    return display
            if target.lower().endswith((".lnk", ".exe")) and os.path.exists(target):
                os.startfile(target)  # type: ignore[attr-defined]
            else:
                subprocess.Popen(["explorer.exe", "shell:AppsFolder\\" + target])
            return display
        except OSError:
            return None

    # Common PATH fallback (notepad, calc, wt, etc.)
    clean = re.sub(r"\s+", " ", (name or "").lower()).strip(" .,!?")
    exe_candidate = clean if clean.endswith(".exe") else f"{clean}.exe"
    resolved = shutil.which(clean) or shutil.which(exe_candidate)
    if resolved:
        try:
            subprocess.Popen([resolved])
            return Path(resolved).stem
        except OSError:
            return None
    return None


def is_installed(name: str) -> bool:
    return find(name) is not None
