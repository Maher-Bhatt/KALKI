import asyncio
import base64
import json
import threading
import urllib.parse
import urllib.request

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

_loop = None
_loop_lock = threading.Lock()


def _get_loop():
    """Return or create a reusable event loop for WinRT async calls."""
    global _loop
    if _loop is None or _loop.is_closed():
        _loop = asyncio.new_event_loop()
        try:
            asyncio.set_event_loop(_loop)
        except Exception:
            pass
    return _loop


def _run_coro(coro):
    """Run a coroutine on the reusable event loop with proper exception recovery."""
    global _loop
    _init_com()
    with _loop_lock:
        loop = _get_loop()
        try:
            return loop.run_until_complete(coro)
        except Exception:
            # If the loop crashed or became invalid, recreate it
            try:
                if loop and not loop.is_closed():
                    loop.close()
            except Exception:
                pass
            _loop = asyncio.new_event_loop()
            try:
                asyncio.set_event_loop(_loop)
            except Exception:
                pass
            raise


async def _get_manager():
    if not _winrt_available or not GlobalSystemMediaTransportControlsSessionManager:
        return None
    try:
        return await asyncio.wait_for(
            GlobalSystemMediaTransportControlsSessionManager.request_async(),
            timeout=1.0,
        )
    except Exception:
        return None


def _init_com():
    try:
        import pythoncom
        pythoncom.CoInitializeEx(pythoncom.COINIT_MULTITHREADED)
    except Exception:
        pass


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
            return _art_cache[cache_key]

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
                                    img_bytes = img_resp.read()
                                    art_b64 = f"data:image/jpeg;base64,{base64.b64encode(img_bytes).decode('ascii')}"
                        except Exception:
                            art_b64 = art_url
    except Exception:
        art_b64 = None

    with _art_lock:
        _art_cache[cache_key] = art_b64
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


async def _async_get_all_info():
    """Single coroutine to retrieve manager, session, media properties, and thumbnail."""
    manager = await _get_manager()
    if not manager:
        return None, None, None, None
    session = manager.get_current_session()

    def _session_score(sess):
        aumid = (getattr(sess, "source_app_user_model_id", "") or "").lower()
        try:
            pb = sess.get_playback_info()
            st = pb.playback_status if pb else 0
        except Exception:
            st = 0
        playing_score = 2 if st == 4 else (1 if st == 5 else 0)
        dedicated = 1 if any(k in aumid for k in ("applemusic", "apple", "spotify", "itunes", "tidal", "deezer", "amazon", "vlc", "foobar", "zunemusic")) else 0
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
    if not session:
        return None, None, None, None

    props = None
    try:
        props = await asyncio.wait_for(session.try_get_media_properties_async(), timeout=1.0)
    except Exception:
        props = None

    thumb = None
    if props and getattr(props, "thumbnail", None):
        thumb = await _read_thumbnail(props.thumbnail)
    if not thumb and props and props.title and props.title != "Unknown":
        thumb = _fetch_online_artwork(props.title, getattr(props, "artist", "") or "")

    return manager, session, props, thumb


def now_playing():
    if not _winrt_available:
        return "Nothing playing"
    try:
        _, session, props, _ = _run_coro(_async_get_all_info())
        if not session:
            return "Nothing playing"
        title = props.title if props and props.title else "Unknown"
        artist = props.artist if props and props.artist else "Unknown"
        info = session.get_playback_info()
        status_num = info.playback_status if info else 0
        status = "Playing" if status_num == 4 else "Paused" if status_num == 5 else "Stopped"
        return f"{title} by {artist} ({status})"
    except Exception:
        return "Nothing playing"


async def _async_action(action_name: str):
    manager = await _get_manager()
    if not manager:
        return False
    session = manager.get_current_session()
    if not session:
        return False
    if action_name == "play":
        await asyncio.wait_for(session.try_play_async(), timeout=1.0)
    elif action_name == "pause":
        await asyncio.wait_for(session.try_pause_async(), timeout=1.0)
    elif action_name == "next":
        await asyncio.wait_for(session.try_skip_next_async(), timeout=1.0)
    elif action_name == "prev":
        await asyncio.wait_for(session.try_skip_previous_async(), timeout=1.0)
    return True


def play():
    if _winrt_available:
        try:
            if _run_coro(_async_action("play")):
                return "Played."
        except Exception:
            pass
    _press_key("playpause")
    return "Played."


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
    if _winrt_available:
        try:
            if _run_coro(_async_action("pause")):
                return "Paused."
        except Exception:
            pass
    _press_key("playpause")
    return "Paused."


def next_track():
    if _winrt_available:
        try:
            if _run_coro(_async_action("next")):
                return "Skipped to next track."
        except Exception:
            pass
    _press_key("nexttrack")
    return "Skipped to next track."


def prev_track():
    if _winrt_available:
        try:
            if _run_coro(_async_action("prev")):
                return "Skipped to previous track."
        except Exception:
            pass
    _press_key("prevtrack")
    return "Skipped to previous track."


_LAST_MEDIA_CACHE: dict = {}


def last_cached_media() -> dict:
    return dict(_LAST_MEDIA_CACHE)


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
        _, session, props, thumbnail = _run_coro(_async_get_all_info())
        if not session:
            _LAST_MEDIA_CACHE.clear()
            return empty_res

        title = props.title if props and props.title else "Unknown"
        artist = props.artist if props and props.artist else ""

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
        except Exception:
            pass

        aumid = getattr(session, "source_app_user_model_id", "") or ""
        meta = _classify_media_context(aumid, title, artist, duration=duration)
        source = meta["source"]

        # Fallback to online artwork only for music/audio when confidence isn't low browser video
        if not thumbnail and title and title.strip().lower() not in ("unknown", "nothing playing", "no media"):
            if meta["mediaKind"] == "audio":
                thumbnail = _fetch_online_artwork(title, artist)

        info = session.get_playback_info()
        status_num = info.playback_status if info else 0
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
