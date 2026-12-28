import asyncio
import base64
import concurrent.futures
import json
import re
import threading
import time
from typing import Optional, Tuple
import urllib.parse
import urllib.request

_ART_CACHE_LIMIT = 40
_ART_BYTES_LIMIT = 512 * 1024
_art_cache = {}
_art_lock = threading.Lock()

_winrt_available = False
GlobalSystemMediaTransportControlsSessionManager = None
winrt_streams = None

try:
    from winrt.windows.media.control import GlobalSystemMediaTransportControlsSessionManager
    _winrt_available = True
except Exception:
    _winrt_available = False

try:
    import winrt.windows.storage.streams as winrt_streams
except Exception:
    winrt_streams = None

_winrt_exec_lock = threading.Lock()
_winrt_exec: concurrent.futures.ThreadPoolExecutor | None = None


def _get_winrt_executor() -> concurrent.futures.ThreadPoolExecutor:
    """Single dedicated WinRT worker thread running clean asyncio.run() per call."""
    global _winrt_exec
    with _winrt_exec_lock:
        if _winrt_exec is None:
            _winrt_exec = concurrent.futures.ThreadPoolExecutor(
                max_workers=1,
                thread_name_prefix="kalki-winrt",
            )
        return _winrt_exec


def _run_coro(coro, timeout: float = 3.0):
    """Run a WinRT coroutine on a clean isolated event loop without COM/Uvicorn deadlocks."""
    global _winrt_exec

    def _runner():
        return asyncio.run(coro)

    fut = _get_winrt_executor().submit(_runner)
    try:
        return fut.result(timeout=timeout)
    except concurrent.futures.TimeoutError:
        try:
            coro.close()
        except (RuntimeError, Exception) as exc:
            _ = exc
        timed_out_exec = None
        with _winrt_exec_lock:
            timed_out_exec = _winrt_exec
            _winrt_exec = None
        if timed_out_exec is not None:
            try:
                timed_out_exec.shutdown(wait=False, cancel_futures=True)
            except Exception as exc:
                _ = exc
        raise TimeoutError("WinRT GSMTC call timed out")
    except Exception:
        try:
            coro.close()
        except Exception as exc:
            _ = exc
        raise


async def _get_manager():
    if not _winrt_available or not GlobalSystemMediaTransportControlsSessionManager:
        return None
    try:
        return await asyncio.wait_for(
            GlobalSystemMediaTransportControlsSessionManager.request_async(),
            timeout=1.5,
        )
    except Exception:
        return None


def _press_key(key):
    """Simulate a Windows hardware media key cleanly via Win32 user32.keybd_event."""
    import os
    if os.name != "nt":
        return False
    vk_map = {
        "playpause": 0xB3,   # VK_MEDIA_PLAY_PAUSE
        "nexttrack": 0xB0,   # VK_MEDIA_NEXT_TRACK
        "prevtrack": 0xB1,   # VK_MEDIA_PREV_TRACK
        "stop": 0xB2,        # VK_MEDIA_STOP
    }
    vk = vk_map.get(str(key or "").lower())
    if not vk:
        return False
    try:
        import ctypes
        ctypes.windll.user32.keybd_event(vk, 0, 0, 0)
        ctypes.windll.user32.keybd_event(vk, 0, 2, 0)
        return True
    except Exception:
        return False


def _browser_window_title_hint() -> str:
    """Privacy-safe local foreground window title check (never touches browser history, DB, or cookies)."""
    import os
    if os.name != "nt":
        return ""
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return ""
        length = user32.GetWindowTextLengthW(hwnd)
        if length <= 0 or length > 512:
            return ""
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        return buf.value.strip()
    except Exception:
        return ""


def _classify_media_context(aumid: str, title: str = "", artist: str = "", duration: float = 0.0) -> dict:
    """Classify GSMTC media source, media kind, and confidence without scraping browser history."""
    if not aumid:
        return {"source": "", "appId": "", "mediaKind": "unknown", "confidence": "low"}
    low = aumid.lower()
    t_low = f"{title} {artist}".lower()

    native_audio = [
        ("spotify", "Spotify", "spotify"),
        ("itunes", "iTunes", "itunes"),
        ("applemusic", "Apple Music", "apple_music"),
        ("apple", "Apple Music", "apple_music"),
        ("zunemusic", "Windows Media Player", "windows_media"),
        ("wmplayer", "Windows Media Player", "windows_media"),
        ("windowsmediaplayer", "Windows Media Player", "windows_media"),
        ("media player", "Windows Media Player", "windows_media"),
        ("tidal", "TIDAL", "tidal"),
        ("deezer", "Deezer", "deezer"),
        ("amazon", "Amazon Music", "amazon_music"),
        ("foobar", "foobar2000", "foobar2000"),
    ]
    for needle, label, app_id in native_audio:
        if needle in low:
            return {"source": label, "appId": app_id, "mediaKind": "audio", "confidence": "high"}

    native_cinema = [
        ("netflix", "Netflix", "netflix"),
        ("primevideo", "Prime Video", "prime_video"),
        ("disney", "Disney+", "disney_plus"),
        ("vlc", "VLC", "vlc"),
        ("mpv", "mpv", "mpv"),
        ("plex", "Plex", "plex"),
    ]
    for needle, label, app_id in native_cinema:
        if needle in low:
            return {"source": label, "appId": app_id, "mediaKind": "cinema", "confidence": "high"}

    browsers = ["chrome", "msedge", "edge", "firefox", "brave", "opera", "vivaldi", "arc"]
    if any(b in low for b in browsers):
        hint = f"{t_low} {_browser_window_title_hint().lower()}"
        if "youtube music" in hint or "music.youtube" in low:
            return {"source": "YouTube Music", "appId": "youtube_music", "mediaKind": "audio", "confidence": "medium"}
        if "spotify" in hint:
            return {"source": "Spotify Web", "appId": "spotify", "mediaKind": "audio", "confidence": "medium"}
        if "apple music" in hint:
            return {"source": "Apple Music", "appId": "apple_music", "mediaKind": "audio", "confidence": "medium"}
        if "netflix" in hint:
            return {"source": "Netflix", "appId": "netflix", "mediaKind": "cinema", "confidence": "medium"}
        if "prime video" in hint or "amazon prime" in hint:
            return {"source": "Prime Video", "appId": "prime_video", "mediaKind": "cinema", "confidence": "medium"}
        if "disney" in hint or "hotstar" in hint or "jiohotstar" in hint:
            return {"source": "Disney+ / Hotstar", "appId": "disney_plus", "mediaKind": "cinema", "confidence": "medium"}
        if "youtube" in hint:
            kind = "cinema" if duration >= 1200 else "video"
            return {"source": "YouTube", "appId": "youtube", "mediaKind": kind, "confidence": "medium"}
        return {
            "source": "Browser media",
            "appId": "browser",
            "mediaKind": "cinema" if duration >= 1200 else "video",
            "confidence": "low",
        }

    if "youtube" in low or "youtube" in t_low:
        kind = "cinema" if duration >= 1200 else "video"
        return {"source": "YouTube", "appId": "youtube", "mediaKind": kind, "confidence": "medium"}

    try:
        part = aumid.split("!")[0].split("\\")[-1].split("/")[-1].split(".exe")[0]
        name = part.split(".")[-1] if "." in part else part
        clean = name if name and len(name) > 1 else "Media"
        return {"source": clean, "appId": clean.lower(), "mediaKind": "audio", "confidence": "medium"}
    except Exception:
        return {"source": "Media", "appId": "media", "mediaKind": "unknown", "confidence": "low"}


def _clean_source(aumid: str, title: str = "", artist: str = "") -> str:
    return str(_classify_media_context(aumid, title, artist)["source"])


def _fetch_online_artwork(title: str, artist: str = "") -> str:
    """Look up iTunes Search API for song artwork with high-res replacement and caching."""
    if not title or title.strip().lower() in ("", "unknown", "nothing playing", "no media"):
        return None
    
    t = title.strip()
    a = (artist or "").strip()
    cache_key = f"{t.lower()}::{a.lower()}"
    with _art_lock:
        if cache_key in _art_cache:
            cached_at, cached = _art_cache.pop(cache_key)
            if cached or time.monotonic() - cached_at < 60:
                _art_cache[cache_key] = (cached_at, cached)
                return cached

    query = f"{t} {a}".strip() if a else t
    url = f"https://itunes.apple.com/search?term={urllib.parse.quote(query)}&entity=song&limit=1"
    art_b64 = None
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI/2.0"}
        )
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            if resp.status == 200:
                data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                results = data.get("results") or []
                if results and isinstance(results, list):
                    first = results[0]
                    raw_art = first.get("artworkUrl100") or first.get("artworkUrl60")
                    if raw_art:
                        art_url = raw_art.replace("100x100", "300x300").replace("60x60", "300x300")
                        try:
                            img_req = urllib.request.Request(art_url, headers={"User-Agent": "Mozilla/5.0"})
                            with urllib.request.urlopen(img_req, timeout=2.5) as img_resp:
                                if img_resp.status == 200:
                                    img_bytes = img_resp.read(_ART_BYTES_LIMIT + 1)
                                    if len(img_bytes) > _ART_BYTES_LIMIT:
                                        raise ValueError("Artwork too large for the memory cache")
                                    art_b64 = f"data:image/jpeg;base64,{base64.b64encode(img_bytes).decode('ascii')}"
                        except Exception:
                            art_b64 = art_url
    except Exception:
        art_b64 = None

    with _art_lock:
        _art_cache[cache_key] = (time.monotonic(), art_b64)
        while len(_art_cache) > _ART_CACHE_LIMIT:
            _art_cache.pop(next(iter(_art_cache)))
    return art_b64


async def _read_thumbnail(thumb_obj):
    if not winrt_streams or not thumb_obj:
        return None
    try:
        stream = None
        if hasattr(thumb_obj, "open_read_async"):
            stream = await asyncio.wait_for(thumb_obj.open_read_async(), timeout=1.0)
        elif hasattr(thumb_obj, "size"):
            stream = thumb_obj

        # Increased limit from 50KB to 1024*1024 (1MB) to support crisp modern album art
        if not stream or stream.size == 0 or stream.size > 1024 * 1024:
            return None

        reader = winrt_streams.DataReader(stream)
        loaded = await asyncio.wait_for(reader.load_async(stream.size), timeout=1.0)
        if loaded == 0:
            return None

        buf = bytearray(loaded)
        reader.read_bytes(buf)
        raw = bytes(buf)
        if not raw:
            return None

        if raw.startswith(b"\x89PNG"):
            mime = "image/png"
        elif raw.startswith(b"GIF8"):
            mime = "image/gif"
        elif raw.startswith(b"RIFF") and b"WEBP" in raw[:16]:
            mime = "image/webp"
        else:
            mime = "image/jpeg"

        b64 = base64.b64encode(raw).decode("ascii")
        return f"data:{mime};base64,{b64}"
    except Exception:
        return None


def _select_best_session(manager):
    """Pick the highest-priority GSMTC session (actively playing dedicated player first)."""
    if not manager:
        return None
    session = manager.get_current_session()

    def _session_score(sess):
        aumid = (getattr(sess, "source_app_user_model_id", "") or "").lower()
        try:
            pb = sess.get_playback_info()
            st = pb.playback_status if pb else 0
        except Exception:
            st = 0
        playing_score = 2 if st == 4 else (1 if st == 5 else 0)
        dedicated = 1 if any(
            k in aumid for k in ("applemusic", "apple", "spotify", "itunes", "tidal", "deezer", "amazon", "vlc", "foobar", "zunemusic")
        ) else 0
        return (playing_score, dedicated)

    try:
        cur_score = _session_score(session) if session else (-1, -1)
        if not session or cur_score < (2, 1):
            sessions = list(manager.get_sessions() or [])
            if sessions:
                best = max(sessions, key=_session_score)
                if _session_score(best) > cur_score:
                    session = best
    except Exception as exc:
        _ = exc
    return session


_THUMB_CACHE: dict = {}


async def _async_get_all_info():
    """Retrieve best active session summary without performing synchronous HTTP inside WinRT thread."""
    manager = await _get_manager()
    if not manager:
        return None
    session = _select_best_session(manager)
    if not session:
        return None

    props = None
    try:
        props = await asyncio.wait_for(session.try_get_media_properties_async(), timeout=1.5)
    except Exception:
        props = None

    title = props.title if props and props.title else "Unknown"
    artist = props.artist if props and props.artist else ""
    aumid = getattr(session, "source_app_user_model_id", "") or ""

    # Album art is read and base64-encoded once per track, not on every 1 s watcher tick.
    thumb = None
    art_key = (aumid, title, artist)
    if _THUMB_CACHE.get("key") == art_key:
        thumb = _THUMB_CACHE.get("thumb")
    elif props and getattr(props, "thumbnail", None):
        thumb = await _read_thumbnail(props.thumbnail)
        if thumb:  # apps often publish the art a moment after the title; retry until it arrives
            _THUMB_CACHE.update(key=art_key, thumb=thumb)
    status_num = 0
    try:
        info = session.get_playback_info()
        status_num = info.playback_status if info else 0
    except Exception as exc:
        _ = exc

    position = 0.0
    duration = 0.0
    try:
        tl = session.get_timeline_properties()
        if tl:
            def _to_sec(val):
                if val is None:
                    return 0.0
                if hasattr(val, "total_seconds"):
                    return float(val.total_seconds())
                if isinstance(val, (int, float)):
                    return float(val)
                return 0.0

            position = round(_to_sec(getattr(tl, "position", None)), 1)
            duration = round(_to_sec(getattr(tl, "end_time", None)), 1)
            if duration <= 0:
                duration = round(_to_sec(getattr(tl, "max_seek_time", None)), 1)
    except Exception as exc:
        _ = exc

    return {
        "title": title,
        "artist": artist,
        "aumid": aumid,
        "status_num": status_num,
        "thumbnail": thumb,
        "position": position,
        "duration": duration,
    }


def now_playing():
    if not _winrt_available:
        return "Nothing playing"
    try:
        snap = _run_coro(_async_get_all_info())
        if not snap:
            return "Nothing playing"
        title = snap["title"] or "Unknown"
        artist = snap["artist"] or "Unknown"
        status_num = snap["status_num"]
        status = "Playing" if status_num == 4 else "Paused" if status_num == 5 else "Stopped"
        return f"{title} by {artist} ({status})"
    except Exception:
        return "Nothing playing"


async def _async_action(action_name: str):
    manager = await _get_manager()
    if not manager:
        return None
    session = _select_best_session(manager)
    if not session:
        return None
    method = {"play": "try_play_async", "pause": "try_pause_async",
              "next": "try_skip_next_async", "prev": "try_skip_previous_async"}.get(action_name)
    if not method:
        return False
    if action_name in ("pause", "play"):
        status = session.get_playback_info().playback_status
        if int(status) == (5 if action_name == "pause" else 4):
            return True
    # A rejected request is different from having no media session. Toggling
    # or skipping again can reverse the user's choice or skip two tracks.
    return bool(await asyncio.wait_for(getattr(session, method)(), timeout=1.5))


async def _async_seek(seconds: float):
    manager = await _get_manager()
    if not manager:
        return False
    session = _select_best_session(manager)
    if not session:
        return False
    ticks = int(max(0.0, float(seconds)) * 10_000_000)  # WinRT positions are 100 ns ticks
    ok = await asyncio.wait_for(session.try_change_playback_position_async(ticks), timeout=1.5)
    return bool(ok)


def seek(seconds) -> bool:
    """Jump the current track to `seconds`. False when the player doesn't allow seeking."""
    try:
        value = float(seconds)
    except (TypeError, ValueError):
        return False
    if value != value or value < 0 or value > 24 * 3600:  # NaN or absurd
        return False
    if not _winrt_available:
        return False
    try:
        return bool(_run_coro(_async_seek(value)))
    except Exception:
        return False


def _control(action: str, key: str, success: str) -> str:
    if _winrt_available:
        try:
            result = _run_coro(_async_action(action))
        except TimeoutError:
            return "Error: The player did not confirm the request in time."
        except Exception:
            result = None
        if result is not None:
            return success if result else "Error: The player declined the request."
    if _press_key(key):
        return f"Sent the {key} media key."
    return "Error: No playback control is available."


def play():
    return _control("play", "playpause", "Played.")


async def _async_play_app(fragment: str):
    manager = await _get_manager()
    if not manager:
        return None
    for session in manager.get_sessions():
        aumid = getattr(session, "source_app_user_model_id", "") or ""
        if fragment.lower() in aumid.lower():
            return bool(await asyncio.wait_for(session.try_play_async(), timeout=2.0))
    return None


def play_app(fragment):
    """Press play in one app's player, found by its app id (e.g. "AppleMusic"), not whichever
    player is current. True: it accepted. False: it refused. None: that app has no player open."""
    if not _winrt_available:
        return None
    try:
        return _run_coro(_async_play_app(fragment))
    except Exception:
        return None


async def _async_is_app_playing(fragment: str) -> bool:
    manager = await _get_manager()
    if not manager:
        return False
    for session in manager.get_sessions():
        aumid = getattr(session, "source_app_user_model_id", "") or ""
        if fragment.lower() in aumid.lower():
            info = session.get_playback_info()
            if info and getattr(info, "playback_status", 0) == 4:
                return True
    return False


def is_app_playing(fragment: str) -> bool:
    """True when WinRT GSMTC confirms the target app's session is actively Playing (status 4)."""
    if not _winrt_available:
        return False
    try:
        return bool(_run_coro(_async_is_app_playing(fragment)))
    except Exception:
        return False


def find_app_window(fragment: str):
    """Return (hwnd, (left, top, right, bottom), title) for the best matching visible window."""
    import os
    frag = str(fragment or "").strip().lower()
    if os.name != "nt" or not frag:
        return None
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        matches = []

        @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
        def _enum_cb(hwnd, _lp):
            if not user32.IsWindowVisible(hwnd) or user32.IsIconic(hwnd):
                return True
            length = user32.GetWindowTextLengthW(hwnd)
            title = ""
            if length > 0:
                buf = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buf, length + 1)
                title = buf.value.strip()
            proc_name = ""
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            try:
                import psutil
                proc_name = (psutil.Process(pid.value).name() or "").lower()
            except Exception:
                proc_name = ""
            hay = f"{title.lower()} {proc_name}"
            if frag in hay or frag.replace(" ", "") in hay.replace(" ", ""):
                rect = wintypes.RECT()
                if user32.GetWindowRect(hwnd, ctypes.byref(rect)):
                    w = rect.right - rect.left
                    h = rect.bottom - rect.top
                    if w >= 120 and h >= 80:
                        matches.append((hwnd, (rect.left, rect.top, rect.right, rect.bottom), title))
            return True

        user32.EnumWindows(_enum_cb, 0)
        return matches[0] if matches else None
    except Exception:
        return None


def _uia_invoke_elem(elem, mod, ctypes) -> bool:
    """Try UIA Invoke, Toggle, SelectionItem, or bounding-rect click on an element."""
    try:
        inv = elem.GetCurrentPattern(10000).QueryInterface(mod.IUIAutomationInvokePattern)
        inv.Invoke()
        return True
    except Exception as inv_exc:
        _ = inv_exc
    try:
        tog = elem.GetCurrentPattern(10015).QueryInterface(mod.IUIAutomationTogglePattern)
        tog.Toggle()
        return True
    except Exception as tog_exc:
        _ = tog_exc
    try:
        sel = elem.GetCurrentPattern(10010).QueryInterface(mod.IUIAutomationSelectionItemPattern)
        sel.Select()
        return True
    except Exception as sel_exc:
        _ = sel_exc
    try:
        rect = elem.CurrentBoundingRectangle
        cx = int((rect.left + rect.right) / 2)
        cy = int((rect.top + rect.bottom) / 2)
        if cx > 0 and cy > 0:
            ctypes.windll.user32.SetCursorPos(cx, cy)
            ctypes.windll.user32.mouse_event(0x0002, 0, 0, 0, 0)
            ctypes.windll.user32.mouse_event(0x0004, 0, 0, 0, 0)
            return True
    except Exception as click_exc:
        _ = click_exc
    return False


def _uia_find_and_play(root, uia, mod, ctypes) -> bool:
    """Click an enabled Play/Shuffle button inside the current view."""
    buttons = root.FindAll(4, uia.CreatePropertyCondition(30003, 50000))
    candidates = []
    for i in range(buttons.Length):
        btn = buttons.GetElement(i)
        if not bool(getattr(btn, "CurrentIsEnabled", True)):
            continue
        name = str(btn.CurrentName or "").strip().lower()
        aid = str(getattr(btn, "CurrentAutomationId", "") or "").strip().lower()
        if not name and not aid:
            continue
        if any(bad in name for bad in ("pause", "playlist", "autoplay", "next", "previous", "prev", "close", "minimize", "repeat", "queue")):
            continue
        if (
            name in ("play", "shuffle", "shuffle all", "play station")
            or name.startswith(("play ", "resume", "shuffle "))
            or "play/pause" in name
            or "playpause" in aid
            or aid in ("playbutton", "transportplaybutton", "play", "shufflebutton")
        ):
            prio = 0 if (name == "play" or aid in ("playbutton", "transportplaybutton")) else 1
            candidates.append((prio, btn))
    candidates.sort(key=lambda item: item[0])
    for _prio, btn in candidates:
        if _uia_invoke_elem(btn, mod, ctypes):
            return True
    return False


def uia_play_app(fragment: str) -> bool:
    """Focus the matching app window, start playback via UIA (including library fallback), and verify via GSMTC."""
    import ctypes
    import os
    import time
    if os.name != "nt":
        return False
    win = find_app_window(fragment)
    if not win:
        return False
    hwnd, (left, top, right, bottom), _title = win
    try:
        user32 = ctypes.windll.user32
        user32.ShowWindow(hwnd, 9)  # SW_RESTORE if needed
        user32.BringWindowToTop(hwnd)
        user32.SetForegroundWindow(hwnd)
        time.sleep(0.25)
    except Exception as exc:
        _ = exc

    compact = fragment.replace(" ", "").lower()
    if is_app_playing(compact):
        return True

    invoked = False
    try:
        import os as _os
        import sys as _sys
        import comtypes
        import comtypes.client
        comtypes.CoInitialize()
        if getattr(_sys, "frozen", False):
            gen_cache = _os.path.join(_os.environ.get("APPDATA") or _os.path.expanduser("~"), "KALKI", "comtypes_gen")
            _os.makedirs(gen_cache, exist_ok=True)
            comtypes.client.gen_dir = gen_cache
        mod = comtypes.client.GetModule("UIAutomationCore.dll")
        uia = comtypes.client.CreateObject(mod.CUIAutomation)
        root = uia.ElementFromHandle(hwnd)
        if root:
            invoked = _uia_find_and_play(root, uia, mod, ctypes)
            # Fresh launch with empty queue: navigate into Favourite Songs / Songs / Radio then click Play/Shuffle
            if not invoked:
                all_elems = root.FindAll(4, uia.CreateTrueCondition())
                nav_targets = ("favourite songs", "favorite songs", "songs", "radio", "listen now")
                for nav_name in nav_targets:
                    picked = False
                    for j in range(min(all_elems.Length, 250)):
                        el = all_elems.GetElement(j)
                        nm = str(getattr(el, "CurrentName", "") or "").strip().lower()
                        if nm == nav_name and bool(getattr(el, "CurrentIsEnabled", True)):
                            if _uia_invoke_elem(el, mod, ctypes):
                                picked = True
                                break
                    if picked:
                        time.sleep(0.9)
                        refreshed = uia.ElementFromHandle(hwnd)
                        if refreshed and _uia_find_and_play(refreshed, uia, mod, ctypes):
                            invoked = True
                            break
    except Exception as uia_exc:
        _ = uia_exc

    if not invoked:
        # Try Spacebar once as last resort, then strictly verify playback via GSMTC before returning True
        try:
            ctypes.windll.user32.keybd_event(0x20, 0, 0, 0)
            ctypes.windll.user32.keybd_event(0x20, 0, 2, 0)
        except Exception as key_exc:
            _ = key_exc

    for _ in range(5):
        time.sleep(0.35)
        if is_app_playing(compact):
            return True
    return False


def foreground_window_rect():
    """Return physical screen rect of the active non-KALKI foreground window for pet perching/dashing."""
    import os
    if os.name != "nt":
        return {"ok": False}
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        hwnd = user32.GetForegroundWindow()
        if not hwnd or not user32.IsWindowVisible(hwnd) or user32.IsIconic(hwnd):
            return {"ok": False}
        length = user32.GetWindowTextLengthW(hwnd)
        title = ""
        if length > 0:
            buf = ctypes.create_unicode_buffer(length + 1)
            user32.GetWindowTextW(hwnd, buf, length + 1)
            title = buf.value.strip()
        if not title or title.lower() in ("program manager", "windows input experience", "search"):
            return {"ok": False}
        pid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        exe = ""
        try:
            import psutil
            exe = (psutil.Process(pid.value).name() or "").lower()
        except Exception:
            exe = ""
        rect = wintypes.RECT()
        if not user32.GetWindowRect(hwnd, ctypes.byref(rect)):
            return {"ok": False}
        w = int(rect.right - rect.left)
        h = int(rect.bottom - rect.top)
        if w < 360 or h < 220:
            return {"ok": False}
        return {
            "ok": True,
            "title": title,
            "exe": exe,
            "x": int(rect.left),
            "y": int(rect.top),
            "width": w,
            "height": h,
        }
    except Exception:
        return {"ok": False}


def pause():
    return _control("pause", "playpause", "Paused.")


def next_track():
    return _control("next", "nexttrack", "Skipped to next track.")


def prev_track():
    return _control("prev", "prevtrack", "Skipped to previous track.")


_LAST_MEDIA_CACHE: dict = {}


def last_cached_media() -> dict:
    return dict(_LAST_MEDIA_CACHE)


def wasapi_active_sessions() -> list[dict]:
    """Best-effort list of active WASAPI audio sessions via pycaw."""
    out: list[dict] = []
    try:
        from pycaw.pycaw import AudioUtilities, AudioSessionState
        import comtypes
        try:
            comtypes.CoInitialize()
        except Exception as exc:
            _ = exc
        for s in AudioUtilities.GetAllSessions() or []:
            try:
                if s.State == AudioSessionState.Active:
                    proc = s.Process
                    name = (proc.name() if proc else "") or "System"
                    if name.lower().startswith("kalki"):
                        continue
                    vol = round(float(s.SimpleAudioVolume.GetMasterVolume()) * 100) if s.SimpleAudioVolume else 100
                    out.append({"name": name, "volume": vol})
            except Exception:
                continue
    except Exception as exc:
        _ = exc
    return out


_BROWSER_PROCESSES = ("chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "arc")


def _process_key(aumid: str) -> str:
    """The process name (lower case, no .exe) behind a media session's app id.
    'Spotify.exe' -> 'spotify', 'AppleInc.AppleMusicWin_nzyj5cx40ttqa!App' -> 'applemusic',
    'MSEdge' -> 'msedge', 'Chrome' -> 'chrome'."""
    low = str(aumid or "").lower()
    if not low:
        return ""
    if "applemusic" in low:
        return "applemusic"
    if low == "308046b0af4a39cb":  # Firefox's media session id
        return "firefox"
    if "zunemusic" in low or "media player" in low:
        return "microsoft.media.player"
    for browser in _BROWSER_PROCESSES:
        if browser in low:
            return browser
    tail = re.split(r"[\\/]", low)[-1]
    tail = tail.split("!")[0]
    if tail.endswith(".exe"):
        tail = tail[:-4]
    if "_" in tail and "." in tail:  # packaged app family name: Publisher.AppName_hash
        tail = tail.split("_")[0].split(".")[-1]
    return tail


def app_volume_step(step: int) -> dict:
    """Raise or lower only the playing app's volume, leaving the rest of the PC alone."""
    try:
        step = int(step)
    except (TypeError, ValueError):
        return {"ok": False, "error": "step must be a whole number"}
    step = max(-50, min(50, step))
    if not _winrt_available:
        return {"ok": False, "error": "Windows media controls aren't available."}
    try:
        info = _run_coro(_async_get_all_info()) or {}
    except Exception as exc:
        return {"ok": False, "error": f"Couldn't read what's playing ({exc})."}
    key = _process_key(info.get("aumid", ""))
    if not key:
        return {"ok": False, "error": "Nothing is playing."}
    try:
        from pycaw.pycaw import AudioUtilities
        import comtypes
        try:
            comtypes.CoInitialize()
        except Exception as exc:
            _ = exc
        for session in AudioUtilities.GetAllSessions() or []:
            proc = session.Process
            name = ((proc.name() if proc else "") or "").lower()
            if name.endswith(".exe"):
                name = name[:-4]
            if not name or key not in name or not session.SimpleAudioVolume:
                continue
            vol = session.SimpleAudioVolume
            level = max(0, min(100, round(float(vol.GetMasterVolume()) * 100) + step))
            vol.SetMasterVolume(level / 100.0, None)
            if level > 0 and vol.GetMute():
                vol.SetMute(0, None)
            return {"ok": True, "app": name, "volume": level}
    except Exception as exc:
        return {"ok": False, "error": f"Couldn't change the app's volume ({exc})."}
    return {"ok": False, "error": "The playing app has no audio session right now."}


async def _async_sessions_summary() -> list[dict]:
    manager = await _get_manager()
    if not manager:
        return []
    out: list[dict] = []
    for s in list(manager.get_sessions() or []):
        try:
            aumid = getattr(s, "source_app_user_model_id", "") or ""
            info = s.get_playback_info()
            st_num = info.playback_status if info else 0
            st = "Playing" if st_num == 4 else "Paused" if st_num == 5 else "Stopped"
            meta = _classify_media_context(aumid)
            out.append({"aumid": aumid, "source": meta["source"], "status": st})
        except Exception:
            continue
    return out


def get_sessions_summary() -> dict:
    sessions: list[dict] = []
    if _winrt_available:
        try:
            sessions = _run_coro(_async_sessions_summary()) or []
        except Exception:
            sessions = []
    wasapi = wasapi_active_sessions()
    playing = next((s for s in sessions if s.get("status") == "Playing"), sessions[0] if sessions else None)
    return {
        "supported": _winrt_available,
        "winrtAvailable": _winrt_available,
        "sessions": sessions,
        "wasapiActive": wasapi,
        "activeCount": len(sessions) if sessions else len(wasapi),
        "activeTitle": (playing or {}).get("title") or "",
        "activeSource": (playing or {}).get("source") or (wasapi[0] if wasapi else ""),
    }


def now_playing_json():
    empty_res = {
        "ok": True,
        "status": "NoMedia",
        "title": "Nothing playing",
        "artist": "",
        "thumbnail": None,
        "source": "",
        "appId": "",
        "mediaKind": "unknown",
        "confidence": "low",
        "position": 0.0,
        "duration": 0.0,
        "reply": "Nothing playing",
    }
    if not _winrt_available:
        _LAST_MEDIA_CACHE.clear()
        return empty_res
    try:
        snap = _run_coro(_async_get_all_info())
        if not snap:
            _LAST_MEDIA_CACHE.clear()
            return empty_res

        title = snap.get("title") or "Unknown"
        artist = snap.get("artist") or ""
        thumbnail = snap.get("thumbnail")
        position = float(snap.get("position") or 0.0)
        duration = float(snap.get("duration") or 0.0)
        aumid = snap.get("aumid") or ""
        status_num = int(snap.get("status_num") or 0)

        meta = _classify_media_context(aumid, title, artist, duration=duration)
        source = meta["source"]

        # Fallback to online artwork only for music/audio when WinRT had no thumbnail
        if not thumbnail and title and title.strip().lower() not in ("unknown", "nothing playing", "no media"):
            if meta["mediaKind"] == "audio":
                thumbnail = _fetch_online_artwork(title, artist)

        status = "Playing" if status_num == 4 else "Paused" if status_num == 5 else "Stopped"
        reply = f"{title} by {artist} ({status})" if artist else f"{title} ({status})"

        out = {
            "ok": True,
            "status": status,
            "title": title,
            "artist": artist,
            "thumbnail": thumbnail,
            "source": source,
            "appId": meta["appId"],
            "mediaKind": meta["mediaKind"],
            "confidence": meta["confidence"],
            "position": position,
            "duration": duration,
            "reply": reply,
        }
        _LAST_MEDIA_CACHE.clear()
        _LAST_MEDIA_CACHE.update(out)
        return out
    except Exception:
        return empty_res


_watcher_started = False
_watcher_lock = threading.Lock()


def _log_external_media_transition(prev_audio: dict, cur: dict, now_ts: float | None = None) -> dict:
    """Record external GSMTC audio session starts/completions/skips when MUSIC_HISTORY_ENABLED."""
    try:
        import config
        if not bool(getattr(config, "MUSIC_HISTORY_ENABLED", True)):
            return {}
        import time as _time
        import music_taste
    except Exception:
        return {}

    ts = float(now_ts if now_ts is not None else _time.time())
    status = str((cur or {}).get("status") or "")
    media_kind = str((cur or {}).get("mediaKind") or "")
    source = str((cur or {}).get("source") or "")
    title = str((cur or {}).get("title") or "").strip()
    artist = str((cur or {}).get("artist") or "").strip()
    duration = float((cur or {}).get("duration") or 0.0)

    is_ext_audio = (
        status == "Playing"
        and media_kind == "audio"
        and source not in ("", "KALKI Music")
        and title.lower() not in ("", "unknown", "nothing playing", "no media")
    )
    cur_sig = (title, artist, source) if is_ext_audio else None
    prev_sig = (prev_audio.get("title"), prev_audio.get("artist"), prev_audio.get("source")) if prev_audio else None

    if prev_audio and cur_sig != prev_sig:
        played_sec = max(0.0, ts - float(prev_audio.get("started_at") or ts))
        prev_dur = float(prev_audio.get("duration") or 0.0)
        is_skip = played_sec < 25.0 and (prev_dur <= 0 or played_sec < prev_dur * 0.6)
        ev = "skip" if is_skip else ("complete" if played_sec >= 25.0 else "progress")
        try:
            music_taste.record_event(
                prev_audio["track_id"],
                title=prev_audio.get("title", ""),
                artist=prev_audio.get("artist", ""),
                event_type=ev,
                played_sec=played_sec,
                duration_sec=prev_dur,
                source=prev_audio.get("source", "external"),
                now_ts=ts,
            )
        except Exception as exc:
            _ = exc

    if not is_ext_audio:
        return {}
    if cur_sig == prev_sig:
        return prev_audio

    track_id = f"ext:{source.lower().replace(' ', '_')}:{title.lower()[:60]}:{artist.lower()[:40]}".strip(":")
    try:
        music_taste.record_event(
            track_id,
            title=title,
            artist=artist,
            event_type="start",
            played_sec=0.0,
            duration_sec=duration,
            source=source,
            now_ts=ts,
        )
    except Exception as exc:
        _ = exc
    return {
        "track_id": track_id,
        "title": title,
        "artist": artist,
        "source": source,
        "duration": duration,
        "started_at": ts,
    }


def _position_jumped(last: Optional[Tuple[float, float]], cur: dict, slack: float = 2.5) -> bool:
    """True when a playing track's position moved by more than the time that passed:
    you scrubbed in the player itself, so open windows need the new position."""
    if not last or cur.get("status") != "Playing":
        return False
    pos = float(cur.get("position") or 0.0)
    if pos <= 0:  # many players don't publish a timeline at all
        return False
    expected = last[0] + (time.monotonic() - last[1])
    return abs(pos - expected) > slack


def start_media_watcher(on_change_cb, interval_sec: float = 1.0) -> None:
    """Publish instant UI updates whenever playback status, track, or source changes."""
    global _watcher_started
    with _watcher_lock:
        if _watcher_started:
            return
        _watcher_started = True

    def _poll():
        last_sig = None
        last_pos: Optional[Tuple[float, float]] = None  # (position, monotonic time) while playing
        active_ext_audio: dict = {}
        cur: dict = {}
        while True:
            try:
                cur = now_playing_json()
                active_ext_audio = _log_external_media_transition(active_ext_audio, cur)
                sig = (
                    cur.get("status"),
                    cur.get("title"),
                    cur.get("artist"),
                    cur.get("source"),
                    cur.get("mediaKind"),
                    cur.get("confidence"),
                    bool(cur.get("thumbnail")),  # art often lands a moment after the title
                )
                if _position_jumped(last_pos, cur) or sig != last_sig:
                    last_sig = sig
                    on_change_cb(cur)
                playing = cur.get("status") == "Playing"
                last_pos = (float(cur.get("position") or 0.0), time.monotonic()) if playing else None
            except Exception as exc:
                _ = exc
            # Nothing playing: check half as often.
            threading.Event().wait(interval_sec if cur.get("status") in ("Playing", "Paused") else interval_sec * 2)

    threading.Thread(target=_poll, daemon=True, name="media-watcher").start()
