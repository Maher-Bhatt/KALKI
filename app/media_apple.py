"""Apple Music, music-app selection and combined now-playing payload helpers."""
from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.parse
import webbrowser

import app_launcher
import config
import media_mod
import spotify_mod

APPLE_MUSIC_APP_ID = "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"
_apple_music_found = None
_apple_autoplay_failed_at = 0.0
APPLE_RETRY_AFTER_S = 30 * 60

_EXTERNAL_DEDICATED_SOURCES = frozenset({
    "Apple Music", "Spotify", "Spotify Web", "YouTube Music", "YouTube",
    "Netflix", "Prime Video", "Disney+ / Hotstar", "iTunes", "TIDAL",
    "Deezer", "Amazon Music", "VLC", "mpv", "Plex", "foobar2000",
    "Windows Media Player", "Browser media",
})


def _srv(name: str, fallback=None):
    mod = sys.modules.get("server")
    if mod is not None and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


def apple_music_installed():
    """Whether the Apple Music app from the Microsoft Store is installed. Checked once."""
    global _apple_music_found
    if _apple_music_found is None:
        _apple_music_found = False
        if sys.platform == "win32":
            try:
                import winreg
                key = winreg.OpenKey(
                    winreg.HKEY_CURRENT_USER,
                    r"Software\Classes\Local Settings\Software\Microsoft"
                    r"\Windows\CurrentVersion\AppModel\Repository\Packages",
                )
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


def _apple_recently_failed() -> bool:
    failed_at = _srv("_apple_autoplay_failed_at", _apple_autoplay_failed_at)
    return time.time() - failed_at < APPLE_RETRY_AFTER_S


def music_app():
    """Which app plays music: MUSIC_APP setting, Spotify if configured, or KALKI Music ('youtube')."""
    cfg = _srv("config", config)
    sp = _srv("spotify_mod", spotify_mod)
    choice = (getattr(cfg, "MUSIC_APP", "auto") or "auto").lower()
    if choice == "spotify" and sp.is_configured():
        return "spotify"
    if choice == "apple_music" and _srv("apple_music_installed", apple_music_installed)() and not _srv("_apple_recently_failed", _apple_recently_failed)():
        return "apple_music"
    if choice == "youtube":
        return "youtube"
    if sp.is_configured():
        return "spotify"
    return "youtube"


def _open_apple_music():
    """Launch the Apple Music app if installed via StartApps AppID, or website fallback."""
    lnch = _srv("app_launcher", app_launcher)
    wb = _srv("webbrowser", webbrowser)
    sub = _srv("subprocess", subprocess)
    if lnch.launch("apple music"):
        return
    if _srv("apple_music_installed", apple_music_installed)():
        try:
            sub.Popen(["explorer.exe", "shell:AppsFolder\\" + APPLE_MUSIC_APP_ID])
            return
        except OSError:
            pass
    wb.open("https://music.apple.com")


def _apple_music(query=None, wait_seconds=7.5):
    """Play music in Apple Music using GSMTC and real UI Automation Play/Shuffle clicking."""
    global _apple_autoplay_failed_at
    mm = _srv("media_mod", media_mod)
    wb = _srv("webbrowser", webbrowser)
    if query:
        term = urllib.parse.quote(query)
        try:
            if not _srv("apple_music_installed", apple_music_installed)():
                raise OSError("not installed")
            os.startfile("musics://music.apple.com/search?term=" + term)
            time.sleep(3.2)
            if mm.play_app("AppleMusic") or mm.uia_play_app("Apple Music"):
                return f"Opened Apple Music and started '{query}'."
            _apple_autoplay_failed_at = time.time()
            srv = sys.modules.get("server")
            if srv is not None:
                srv._apple_autoplay_failed_at = _apple_autoplay_failed_at
        except (OSError, AttributeError):
            wb.open("https://music.apple.com/search?term=" + term)
        return f"Opened an Apple Music search for '{query}'. Pick a result to play it."
    if mm.play_app("AppleMusic") or mm.uia_play_app("Apple Music"):
        return "Playing Apple Music."
    _srv("_open_apple_music", _open_apple_music)()
    deadline = time.time() + wait_seconds
    while time.time() < deadline:
        time.sleep(1.0)
        if mm.play_app("AppleMusic") is True:
            return "Opened Apple Music and started playing."
        if mm.uia_play_app("Apple Music"):
            return "Opened Apple Music and started playing."
    _apple_autoplay_failed_at = time.time()
    srv = sys.modules.get("server")
    if srv is not None:
        srv._apple_autoplay_failed_at = _apple_autoplay_failed_at
    return "Opened Apple Music. It didn't start playing on its own, so press play there."


def _media_now_payload():
    """Return active media state, prioritizing live playing external GSMTC media or active KALKI Music."""
    import orchestrator

    mm = _srv("media_mod", media_mod)
    data = mm.now_playing_json()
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
