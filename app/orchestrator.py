"""Unified capability & orchestration layer for KALKI V2.

Connects multi-action intents, built-in music playlists/playback (URL + screenshot
import + built-in stations without requiring Spotify credentials), desktop companion
state/animations over WS events, active-window + screen intelligence, and focus sessions.
"""

import ctypes
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request
from typing import Any, Callable, Dict, List, Optional, Tuple

import db
import events
import safe_json
import vision

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


def _writable_data_dir() -> str:
    sandbox = os.environ.get("KALKI_SANDBOX_DATA_DIR", "").strip()
    if sandbox:
        return os.path.abspath(sandbox)
    if os.name == "nt":
        base = os.environ.get("APPDATA") or os.path.expanduser("~\\AppData\\Roaming")
    else:
        base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return os.path.join(base, "KALKI", "data")


PLAYLISTS_PATH = os.path.join(_writable_data_dir(), "playlists.json")

_media_lock = threading.Lock()
_active_builtin_track: Dict[str, Any] = {
    "status": "NoMedia",
    "title": "",
    "artist": "",
    "videoId": "",
    "source": "KALKI Music",
    "thumbnail": None,
    "updated_at": 0.0,
}
_active_queue: List[Dict[str, str]] = []
_active_index: int = 0

# Built-in curated stations & upbeat/mood matching (real playable YouTube IDs).
BUILTIN_STATIONS: List[Dict[str, str]] = [
    {"id": "upbeat-wannabe", "title": "Upbeat Dance & Pop Hits Mix", "artist": "Upbeat Mix", "videoId": "gJLIiF15wjQ", "tags": "upbeat dance pop party happy energetic"},
    {"id": "lofi-study", "title": "Lofi Hip Hop Radio — Beats to Relax/Study", "artist": "Lofi Girl", "videoId": "jfKfPfyJRdk", "tags": "lofi chill study focus relax calm"},
    {"id": "synthwave", "title": "Synthwave Radio — Deep Work & Coding", "artist": "Lofi Synth", "videoId": "4xDzrJKXOOY", "tags": "synth coding dev work retro cyber"},
    {"id": "rain-piano", "title": "Rainy Night Piano & Ambient", "artist": "Ambient", "videoId": "q76bMs-NwRk", "tags": "ambient rain sleep soft calm"},
]

SUPPORTED_COMPANION_POSES = ("dance", "wave", "celebrate", "stretch", "happy", "nap", "wake", "clean")


def active_window_title() -> str:
    """Return the foreground Windows window title via user32 (empty string off Windows)."""
    if os.name != "nt":
        return ""
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return ""
        length = user32.GetWindowTextLengthW(hwnd)
        if length <= 0:
            return ""
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        return buf.value.strip()
    except Exception as exc:
        _ = exc
        return ""


def companion_perform(pose: str = "dance", message: str = "") -> str:
    """Publish a real-time companion animation cue to Electron overlays."""
    clean_pose = str(pose or "dance").strip().lower()
    pose_map = {
        "dancing": "dance",
        "party": "celebrate",
        "cheer": "celebrate",
        "greeting": "wave",
        "sleep": "nap",
        "idle": "clean",
    }
    clean_pose = pose_map.get(clean_pose, clean_pose)
    if clean_pose not in SUPPORTED_COMPANION_POSES:
        clean_pose = "dance"
    note = str(message or "").strip()[:140]
    events.publish("pet", {"pose": clean_pose, "text": note, "durationMs": 5500})
    return f"Companion performed '{clean_pose}'."


def load_playlists() -> List[Dict[str, Any]]:
    data = safe_json.read_json(PLAYLISTS_PATH, []) if os.path.exists(PLAYLISTS_PATH) else []
    if isinstance(data, list) and data:
        return data
    starter = [
        {
            "id": "starter-lofi",
            "title": "Deep Work & Focus",
            "provider": "kalki",
            "sourceUrl": "",
            "tracks": [
                {"id": "t-lofi", "title": BUILTIN_STATIONS[1]["title"], "artist": BUILTIN_STATIONS[1]["artist"], "videoId": BUILTIN_STATIONS[1]["videoId"]},
                {"id": "t-synth", "title": BUILTIN_STATIONS[2]["title"], "artist": BUILTIN_STATIONS[2]["artist"], "videoId": BUILTIN_STATIONS[2]["videoId"]},
            ],
        },
        {
            "id": "starter-upbeat",
            "title": "Upbeat & Dance",
            "provider": "kalki",
            "sourceUrl": "",
            "tracks": [
                {"id": "t-upbeat", "title": BUILTIN_STATIONS[0]["title"], "artist": BUILTIN_STATIONS[0]["artist"], "videoId": BUILTIN_STATIONS[0]["videoId"]},
            ],
        },
    ]
    save_playlists(starter)
    return starter


def save_playlists(playlists: List[Dict[str, Any]]) -> None:
    os.makedirs(os.path.dirname(PLAYLISTS_PATH), exist_ok=True)
    safe_json.write_json(PLAYLISTS_PATH, playlists)


def parse_music_link(url: str) -> Dict[str, Any]:
    """Identify Spotify / Apple Music / YouTube / Deezer link metadata."""
    raw = str(url or "").strip()
    parsed = urllib.parse.urlparse(raw)
    host = parsed.netloc.lower()
    if not raw or parsed.scheme not in ("http", "https"):
        if re.fullmatch(r"[A-Za-z0-9_-]{11}", raw):
            return {"ok": True, "provider": "youtube", "kind": "track", "videoId": raw, "url": f"https://www.youtube.com/watch?v={raw}"}
        return {"ok": False, "error": "Enter a valid http/https playlist or track URL."}

    if "youtu.be" in host or "youtube.com" in host:
        qs = urllib.parse.parse_qs(parsed.query)
        vid = (qs.get("v") or [None])[0]
        if not vid and "youtu.be" in host:
            vid = parsed.path.strip("/").split("/")[0] or None
        plist = (qs.get("list") or [None])[0]
        return {"ok": True, "provider": "youtube", "kind": "playlist" if plist else "track", "videoId": vid or "", "listId": plist or "", "url": raw}

    if "spotify.com" in host:
        return {"ok": True, "provider": "spotify", "kind": "playlist" if "/playlist/" in parsed.path else "track", "url": raw}
    if "music.apple.com" in host:
        return {"ok": True, "provider": "apple_music", "kind": "playlist", "url": raw}
    if "deezer.com" in host:
        return {"ok": True, "provider": "deezer", "kind": "playlist", "url": raw}
    return {"ok": True, "provider": "web", "kind": "link", "url": raw}


def _fetch_html(url: str) -> str:
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36 KALKI"},
        )
        with urllib.request.urlopen(req, timeout=6) as r:
            return r.read(300_000).decode("utf-8", "ignore")
    except Exception as exc:
        _ = exc
        return ""


def _title_from_html(html: str) -> str:
    m = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
    if not m:
        return ""
    title = re.sub(r"\s+", " ", m.group(1)).strip()
    for suffix in (" - YouTube", " | Spotify", " - Playlist", " on Apple Music"):
        if title.endswith(suffix):
            title = title[:-len(suffix)].strip()
    return title[:100]


def _fetch_title_from_url(url: str) -> str:
    """Best-effort <title> fetch for imported playlist pages."""
    return _title_from_html(_fetch_html(url))


def _extract_youtube_playlist_tracks(list_id: str, limit: int = 8) -> List[Dict[str, str]]:
    """Extract multiple (videoId, title) items from a public YouTube playlist page."""
    if not list_id:
        return []
    html = _fetch_html(f"https://www.youtube.com/playlist?list={urllib.parse.quote(list_id)}")
    if not html:
        return []
    seen = set()
    tracks: List[Dict[str, str]] = []
    # Match YouTube initialData playlistVideoRenderer blocks: videoId + title runs text.
    pattern = re.compile(
        r'"playlistVideoRenderer"\s*:\s*\{\s*"videoId"\s*:\s*"([A-Za-z0-9_-]{11})".*?"title"\s*:\s*\{\s*"runs"\s*:\s*\[\{\s*"text"\s*:\s*"([^"]{2,120})"',
        re.DOTALL,
    )
    for vid, raw_title in pattern.findall(html):
        if vid in seen:
            continue
        seen.add(vid)
        clean_title = raw_title.encode("utf-8").decode("unicode_escape", "ignore") if "\\" in raw_title else raw_title
        tracks.append({
            "id": f"yt-{vid}",
            "title": clean_title.strip()[:90],
            "artist": "YouTube",
            "videoId": vid,
        })
        if len(tracks) >= limit:
            break
    if not tracks:
        for vid in re.findall(r'"videoId":"([A-Za-z0-9_-]{11})"', html):
            if vid in seen:
                continue
            seen.add(vid)
            tracks.append({"id": f"yt-{vid}", "title": f"Playlist track {len(tracks) + 1}", "artist": "YouTube", "videoId": vid})
            if len(tracks) >= limit:
                break
    return tracks


_YT_SEARCH_CACHE: Dict[str, Tuple[float, List[Dict[str, str]]]] = {}


def search_youtube_tracks(query: str, limit: int = 8) -> List[Dict[str, str]]:
    """Lightweight YouTube search returning playable videoId + real title + artist without API keys."""
    clean_q = re.sub(r"\s+", " ", str(query or "").strip())
    if not clean_q:
        return []
    key = f"{clean_q.lower()}::{limit}"
    now = time.time()
    cached = _YT_SEARCH_CACHE.get(key)
    if cached and (now - cached[0]) < 600:
        return list(cached[1])
    tracks: List[Dict[str, str]] = []
    try:
        q = urllib.parse.quote_plus(clean_q)
        html = _fetch_html(f"https://www.youtube.com/results?search_query={q}")
        if not html:
            return []
        seen = set()
        pattern = re.compile(
            r'"videoRenderer"\s*:\s*\{\s*"videoId"\s*:\s*"([A-Za-z0-9_-]{11})".*?"title"\s*:\s*\{\s*"runs"\s*:\s*\[\{\s*"text"\s*:\s*"([^"]{2,120})".*?"ownerText"\s*:\s*\{\s*"runs"\s*:\s*\[\{\s*"text"\s*:\s*"([^"]{1,80})"',
            re.DOTALL,
        )
        for vid, raw_title, raw_artist in pattern.findall(html):
            if vid in seen:
                continue
            seen.add(vid)
            t = raw_title.encode("utf-8").decode("unicode_escape", "ignore") if "\\" in raw_title else raw_title
            a = raw_artist.encode("utf-8").decode("unicode_escape", "ignore") if "\\" in raw_artist else raw_artist
            tracks.append({
                "id": f"yt-{vid}",
                "videoId": vid,
                "title": t.strip()[:90],
                "artist": a.strip()[:60] or "YouTube",
                "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
            })
            if len(tracks) >= limit:
                break
        if not tracks:
            for vid in re.findall(r'"videoId":"([A-Za-z0-9_-]{11})"', html):
                if vid in seen:
                    continue
                seen.add(vid)
                tracks.append({
                    "id": f"yt-{vid}",
                    "videoId": vid,
                    "title": clean_q.title(),
                    "artist": "YouTube",
                    "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                })
                if len(tracks) >= limit:
                    break
        if tracks:
            _YT_SEARCH_CACHE[key] = (now, list(tracks))
    except Exception as exc:
        _ = exc
    return tracks


def _search_youtube_first(query: str) -> Optional[Dict[str, str]]:
    """Lightweight YouTube search page first result extraction without API keys."""
    hits = search_youtube_tracks(query, limit=1)
    return hits[0] if hits else None


def import_playlist_from_url(url: str, title: str = "") -> Dict[str, Any]:
    meta = parse_music_link(url)
    if not meta.get("ok"):
        return meta
    html = _fetch_html(meta["url"])
    resolved_title = title.strip() or _title_from_html(html) or f"{meta['provider'].replace('_', ' ').title()} Mix"
    tracks: List[Dict[str, str]] = []
    if meta.get("listId"):
        tracks = _extract_youtube_playlist_tracks(meta["listId"], limit=8)
    if not tracks and meta.get("videoId"):
        tracks.append({
            "id": f"yt-{meta['videoId']}",
            "title": resolved_title,
            "artist": "YouTube",
            "videoId": meta["videoId"],
        })
    if not tracks and html:
        # Look for multiple track names exposed in HTML metadata / JSON-LD (e.g. Spotify/Apple Music pages).
        candidates: List[str] = []
        for pat in (
            r'<meta[^>]+name=["\']music:song:title["\'][^>]+content=["\']([^"\']{2,90})["\']',
            r'"track"[^}]*?"name"\s*:\s*"([^"]{2,90})"',
        ):
            for hit_name in re.findall(pat, html, re.IGNORECASE):
                clean = re.sub(r"\s+", " ", hit_name).strip()
                if clean and clean not in candidates:
                    candidates.append(clean)
        for cand in candidates[:5]:
            found = _search_youtube_first(cand)
            if found:
                tracks.append({"id": f"yt-{found['videoId']}", "title": cand, "artist": found["artist"], "videoId": found["videoId"]})
    if not tracks:
        found = _search_youtube_first(resolved_title)
        if found:
            tracks.append({"id": f"yt-{found['videoId']}", "title": resolved_title, "artist": found["artist"], "videoId": found["videoId"]})
        else:
            tracks.append({"id": f"st-{int(time.time())}", "title": BUILTIN_STATIONS[0]["title"], "artist": BUILTIN_STATIONS[0]["artist"], "videoId": BUILTIN_STATIONS[0]["videoId"]})

    playlists = load_playlists()
    item = {
        "id": f"pl-{int(time.time() * 1000)}",
        "title": resolved_title,
        "provider": meta["provider"],
        "sourceUrl": meta["url"],
        "tracks": tracks,
    }
    playlists.insert(0, item)
    save_playlists(playlists)
    return {"ok": True, "playlist": item, "playlists": playlists}


def import_playlist_from_image(img_b64: str, title: str = "") -> Dict[str, Any]:
    """Use KALKI vision to extract song titles from a playlist screenshot and queue playable tracks."""
    clean_b64 = img_b64.split(",", 1)[-1] if "," in img_b64 else img_b64
    res = vision.analyze_user_image(
        clean_b64,
        "Extract the song titles and artists shown in this playlist screenshot as one 'Song - Artist' per line. Output only the list lines.",
    )
    lines = [
        re.sub(r"^[\d\.\-\*\s]+", "", ln).strip()
        for ln in str(res.get("reply") or "").splitlines()
        if ln.strip() and not ln.lower().startswith(("here", "vision api", "no image"))
    ]
    if not lines:
        return {"ok": False, "error": res.get("reply") or "Couldn't read track names from that screenshot."}

    tracks: List[Dict[str, str]] = []
    for line in lines[:8]:
        hit = _search_youtube_first(line)
        if hit:
            tracks.append({"id": f"img-{hit['videoId']}", "title": line, "artist": "Imported screenshot", "videoId": hit["videoId"]})
    if not tracks:
        tracks.append({"id": "fallback-upbeat", "title": lines[0], "artist": "Imported screenshot", "videoId": BUILTIN_STATIONS[0]["videoId"]})

    playlists = load_playlists()
    item = {
        "id": f"pl-{int(time.time() * 1000)}",
        "title": title.strip() or f"Screenshot Playlist ({len(tracks)})",
        "provider": "screenshot",
        "sourceUrl": "",
        "tracks": tracks,
    }
    playlists.insert(0, item)
    save_playlists(playlists)
    return {"ok": True, "playlist": item, "playlists": playlists}


def resolve_builtin_track(query: str) -> Dict[str, str]:
    q = str(query or "").strip().lower()
    # Check user playlists first
    for pl in load_playlists():
        if q and q in str(pl.get("title") or "").lower() and pl.get("tracks"):
            tr = pl["tracks"][0]
            vid = tr.get("videoId") or ""
            return {"title": tr.get("title", pl["title"]), "artist": tr.get("artist", "Saved playlist"), "videoId": vid, "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else None}
        for tr in pl.get("tracks") or []:
            if q and q in str(tr.get("title") or "").lower():
                vid = tr.get("videoId") or ""
                return {"title": tr["title"], "artist": tr.get("artist", ""), "videoId": vid, "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else None}

    # Check mood stations
    tokens = set(re.findall(r"[a-z]+", q))
    best_score = 0
    best_station = None
    for st in BUILTIN_STATIONS:
        score = len(tokens & set(st["tags"].split()))
        if score > best_score:
            best_score = score
            best_station = st
    if best_station and (best_score > 0 or not q or q in ("music", "some music", "something")):
        vid = best_station["videoId"]
        return {"title": best_station["title"], "artist": best_station["artist"], "videoId": vid, "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"}

    # Try live YouTube search for arbitrary track names
    searched = _search_youtube_first(query)
    if searched:
        return searched

    st = BUILTIN_STATIONS[0]
    return {"title": query.strip() or st["title"], "artist": st["artist"], "videoId": st["videoId"], "thumbnail": f"https://i.ytimg.com/vi/{st['videoId']}/hqdefault.jpg"}


def _station_queue() -> List[Dict[str, str]]:
    return [
        {
            "videoId": st["videoId"],
            "title": st["title"],
            "artist": st["artist"],
            "thumbnail": f"https://i.ytimg.com/vi/{st['videoId']}/hqdefault.jpg",
        }
        for st in BUILTIN_STATIONS
    ]


def _normalize_queue_item(item: Dict[str, Any]) -> Dict[str, str]:
    vid = str(item.get("videoId") or "")
    return {
        "videoId": vid,
        "title": str(item.get("title") or "Now playing"),
        "artist": str(item.get("artist") or "KALKI Music"),
        "thumbnail": item.get("thumbnail") or (f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else ""),
    }


def add_track_to_playlist(playlist_id: str, query: str = "", url: str = "") -> Dict[str, Any]:
    """Resolve a track query or URL and append it to an existing playlist."""
    playlists = load_playlists()
    target = next((p for p in playlists if p.get("id") == playlist_id), None)
    if target is None:
        return {"ok": False, "error": "Playlist not found"}
    if url.strip():
        meta = parse_music_link(url)
        if not meta.get("ok"):
            return meta
        resolved_title = _fetch_title_from_url(meta["url"]) or query.strip() or "Added Track"
        vid = meta.get("videoId") or ""
        if not vid:
            found = _search_youtube_first(resolved_title)
            vid = found["videoId"] if found else BUILTIN_STATIONS[0]["videoId"]
        tr = {"id": f"tr-{int(time.time() * 1000)}", "title": resolved_title, "artist": meta.get("provider", "KALKI").title(), "videoId": vid}
    else:
        resolved = resolve_builtin_track(query)
        tr = {"id": f"tr-{int(time.time() * 1000)}", "title": resolved["title"], "artist": resolved.get("artist") or "KALKI Music", "videoId": resolved["videoId"]}
    tracks = target.setdefault("tracks", [])
    tracks.append(tr)
    save_playlists(playlists)
    return {"ok": True, "track": tr, "playlist": target, "playlists": playlists}


def remove_track_from_playlist(playlist_id: str, track_id: str) -> Dict[str, Any]:
    """Remove a single track by ID from an existing playlist."""
    playlists = load_playlists()
    target = next((p for p in playlists if p.get("id") == playlist_id), None)
    if target is None:
        return {"ok": False, "error": "Playlist not found"}
    before = list(target.get("tracks") or [])
    after = [t for t in before if str(t.get("id") or "") != track_id]
    if len(after) == len(before):
        return {"ok": False, "error": "Track not found"}
    target["tracks"] = after
    save_playlists(playlists)
    return {"ok": True, "playlist": target, "playlists": playlists}


def set_music_volume(level: int) -> Dict[str, Any]:
    """Broadcast music volume change (0..100) to the persistent player."""
    vol = max(0, min(100, int(level)))
    events.publish("music", {"action": "volume", "volume": vol})
    return {"ok": True, "volume": vol}


def play_builtin(query: str = "", video_id: str = "", title: str = "", artist: str = "", playlist_id: str = "") -> Dict[str, Any]:
    global _active_queue, _active_index
    queue: List[Dict[str, str]] = []
    idx = 0
    if playlist_id:
        pl = next((p for p in load_playlists() if p.get("id") == playlist_id), None)
        if pl and pl.get("tracks"):
            queue = [_normalize_queue_item(t) for t in pl["tracks"] if t.get("videoId")]
    if queue:
        track = queue[0]
    elif video_id:
        track = _normalize_queue_item({"videoId": video_id, "title": title or "Now playing", "artist": artist or "KALKI Music"})
        for pl in load_playlists():
            pl_tracks = [_normalize_queue_item(t) for t in (pl.get("tracks") or []) if t.get("videoId")]
            for i, item in enumerate(pl_tracks):
                if item["videoId"] == video_id:
                    queue = pl_tracks
                    idx = i
                    break
            if queue:
                break
        if not queue:
            stations = _station_queue()
            match_idx = next((i for i, item in enumerate(stations) if item["videoId"] == video_id), -1)
            if match_idx >= 0:
                queue = stations
                idx = match_idx
            else:
                queue = [track, *stations]
                idx = 0
    else:
        track = _normalize_queue_item(resolve_builtin_track(query))
        stations = _station_queue()
        match_idx = next((i for i, item in enumerate(stations) if item["videoId"] == track["videoId"]), -1)
        if match_idx >= 0:
            queue = stations
            idx = match_idx
        else:
            queue = [track, *stations]
            idx = 0

    with _media_lock:
        _active_queue = queue
        _active_index = idx
        _active_builtin_track.update({
            "status": "Playing",
            "title": track["title"],
            "artist": track["artist"],
            "videoId": track["videoId"],
            "thumbnail": track.get("thumbnail") or None,
            "source": "KALKI Music",
            "updated_at": time.time(),
        })
    events.publish("music", {"action": "play", **track})
    return {"ok": True, **track}


def control_builtin(action: str) -> Optional[Dict[str, Any]]:
    global _active_queue, _active_index
    with _media_lock:
        if _active_builtin_track["status"] == "NoMedia":
            return None
        if action in ("next", "prev"):
            if not _active_queue:
                _active_queue = _station_queue()
                _active_index = 0
            step = 1 if action == "next" else -1
            _active_index = (_active_index + step) % len(_active_queue)
            nxt = _active_queue[_active_index]
            _active_builtin_track.update({
                "status": "Playing",
                "title": nxt["title"],
                "artist": nxt["artist"],
                "videoId": nxt["videoId"],
                "thumbnail": nxt.get("thumbnail") or None,
                "source": "KALKI Music",
                "updated_at": time.time(),
            })
            events.publish("music", {"action": "play", **nxt})
            return dict(_active_builtin_track)
        if action in ("pause", "stop"):
            _active_builtin_track["status"] = "Paused"
        elif action == "play":
            _active_builtin_track["status"] = "Playing"
        events.publish("music", {"action": action, **_active_builtin_track})
        return dict(_active_builtin_track)


def current_builtin_track() -> Optional[Dict[str, Any]]:
    with _media_lock:
        if _active_builtin_track["status"] == "NoMedia":
            return None
        return dict(_active_builtin_track)


def current_queue_state() -> Dict[str, Any]:
    with _media_lock:
        return {
            "queue": [dict(item) for item in _active_queue],
            "queueIndex": _active_index,
        }


def inspect_screen_context(question: str = "", ask_ai_fn: Optional[Callable[[Any], str]] = None) -> str:
    """Capture screen + foreground window context with live indicator events."""
    import config
    if not getattr(config, "ALLOW_SCREEN_AWARENESS", True):
        return "Screen awareness is turned off in Settings -> Companion."
    win = active_window_title()
    events.publish("screen_watch", {"active": True, "window": win})
    try:
        res = vision.analyze_screen(question or "Describe what is currently on the user's screen and answer concisely.")
        mode = res.get("mode")
        if mode == "vision" and res.get("reply"):
            prefix = f"Active window: {win}\n" if win else ""
            return prefix + str(res["reply"])
        if mode == "ocr" and res.get("ocr"):
            ocr_text = str(res["ocr"])[:2500]
            if ask_ai_fn and question:
                try:
                    return ask_ai_fn([
                        {"role": "system", "content": "Answer concisely using the captured active window and OCR text."},
                        {"role": "user", "content": f"Active window: {win}\nScreen text:\n{ocr_text}\n\nQuestion: {question}"},
                    ])
                except Exception as exc:
                    _ = exc
            return (f"Active window: {win}\n" if win else "") + f"Visible text:\n{ocr_text[:1000]}"
        return f"Active window: {win or 'Unknown'}. ({res.get('reply', 'Screen vision unavailable.')})"
    finally:
        events.publish("screen_watch", {"active": False, "window": win})


def has_compound_or_orchestrated_intent(text: str) -> bool:
    """True when text combines multiple actions or asks for companion/screen intelligence."""
    low = " ".join(str(text or "").lower().split())
    if not low:
        return False
    # Multi-clause compound action ("play music and dance", "open spotify and start focus", etc.)
    if re.search(r"\b(?:and|then)\b", low):
        hits = 0
        for pat in (
            r"\b(?:play|music|song|track|playlist)\b",
            r"\b(?:dance|wave|celebrate|stretch|nap|pet|companion)\b",
            r"\b(?:task|todo|remind|focus|timer)\b",
            r"\b(?:screen|window|looking at|error|explain)\b",
            r"\b(?:open|launch|close|brightness|volume|weather|news)\b",
        ):
            if re.search(pat, low):
                hits += 1
        if hits >= 2:
            return True
    if re.search(r"\b(?:dance|do a dance|celebrate|wave at me|on my screen|what'?s on (?:my|the) screen|what am i looking at)\b", low):
        return True
    return False


_sound_timestamps: List[float] = []


def is_windows_fullscreen_busy() -> bool:
    """True when Windows reports fullscreen D3D/exclusive app, busy state, or presentation mode."""
    if os.name != "nt":
        return False
    try:
        state = ctypes.c_int(0)
        hr = ctypes.windll.shell32.SHQueryUserNotificationState(ctypes.byref(state))
        # QUNS_BUSY=2, QUNS_RUNNING_D3D_FULL_SCREEN=3, QUNS_PRESENTATION_MODE=4
        return hr == 0 and state.value in (2, 3, 4)
    except Exception as exc:
        _ = exc
        return False


def _parse_hhmm(value: Any, fallback: Tuple[int, int]) -> int:
    m = re.fullmatch(r"\s*(\d{1,2}):(\d{2})\s*", str(value or ""))
    if not m:
        return fallback[0] * 60 + fallback[1]
    hh, mm = int(m.group(1)), int(m.group(2))
    if not (0 <= hh <= 23 and 0 <= mm <= 59):
        return fallback[0] * 60 + fallback[1]
    return hh * 60 + mm


def in_quiet_hours(now_dt: Optional[Any] = None) -> bool:
    """True when QUIET_HOURS_ENABLED and current local minute falls within [start, end)."""
    import config
    if not getattr(config, "QUIET_HOURS_ENABLED", False):
        return False
    from datetime import datetime as _dt
    dt = now_dt or _dt.now()
    cur = dt.hour * 60 + dt.minute
    start = _parse_hhmm(getattr(config, "QUIET_HOURS_START", "22:30"), (22, 30))
    end = _parse_hhmm(getattr(config, "QUIET_HOURS_END", "07:30"), (7, 30))
    if start == end:
        return False
    if start < end:
        return start <= cur < end
    return cur >= start or cur < end


def is_quiet_now() -> bool:
    import config
    if in_quiet_hours():
        return True
    if getattr(config, "QUIET_ON_FULLSCREEN", True) and is_windows_fullscreen_busy():
        return True
    if getattr(config, "CINEMA_QUIET_ENABLED", True):
        try:
            import media_mod
            cached = media_mod.last_cached_media()
            if (
                cached.get("status") == "Playing"
                and cached.get("mediaKind") == "cinema"
                and cached.get("confidence") in ("high", "medium")
            ):
                return True
        except Exception:
            pass
    return False


_audio_url_lock = threading.Lock()
_audio_url_cache: Dict[str, Tuple[float, str, str]] = {}  # video_id -> (expires_at, direct_url, mime)

BUILTIN_AUDIO_FALLBACKS: List[Dict[str, str]] = [
    {"url": "https://ice1.somafm.com/groovesalad-128-mp3", "mime": "audio/mpeg", "tag": "lofi chill study"},
    {"url": "https://ice1.somafm.com/beatblender-128-mp3", "mime": "audio/mpeg", "tag": "upbeat dance workout party"},
    {"url": "https://ice1.somafm.com/defcon-128-mp3", "mime": "audio/mpeg", "tag": "synth cyber coding dev"},
    {"url": "https://ice1.somafm.com/lush-128-mp3", "mime": "audio/mpeg", "tag": "ambient rain jazz piano sleep"},
]


def _pick_radio_fallback(video_id: str) -> Dict[str, str]:
    vid_low = str(video_id or "").lower()
    if vid_low == "jfKfPfyJRdk".lower():
        fb = BUILTIN_AUDIO_FALLBACKS[0]
    elif vid_low == "4xDzrJKXOOY".lower():
        fb = BUILTIN_AUDIO_FALLBACKS[2]
    elif vid_low == "q76bMs-NwRk".lower():
        fb = BUILTIN_AUDIO_FALLBACKS[3]
    elif vid_low == "gJLIiF15wjQ".lower():
        fb = BUILTIN_AUDIO_FALLBACKS[1]
    else:
        fb = BUILTIN_AUDIO_FALLBACKS[abs(hash(video_id)) % len(BUILTIN_AUDIO_FALLBACKS)]
    return {"url": fb["url"], "mime": fb["mime"], "source": "radio-fallback"}


def resolve_audio_stream_info(video_id: str) -> Optional[Dict[str, Any]]:
    """Resolve a direct progressive audio URL via yt_dlp (90 min TTL), or clean progressive radio fallback."""
    vid = re.sub(r"[^A-Za-z0-9_-]", "", str(video_id or "").strip())[:16]
    if not vid:
        return _pick_radio_fallback("")

    now = time.time()
    with _audio_url_lock:
        hit = _audio_url_cache.get(vid)
        if hit and now < hit[0]:
            return {"url": hit[1], "mime": hit[2], "source": "yt-dlp-cache"}

    try:
        import yt_dlp
        opts = {
            "format": "bestaudio[protocol^=http][ext=m4a]/bestaudio[protocol^=http][ext=webm]/bestaudio[protocol^=http]",
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "extract_flat": False,
            "extractor_args": {"youtube": {"player_client": ["android", "ios"]}},
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False)
        direct_url = str((info or {}).get("url") or "").strip()
        proto = str((info or {}).get("protocol") or "").lower()
        is_live = bool((info or {}).get("is_live"))
        if direct_url.startswith(("http://", "https://")) and not is_live and "m3u8" not in proto and ".m3u8" not in direct_url.lower():
            ext = str((info or {}).get("ext") or "m4a").lower()
            mime = "audio/mp4" if ext in ("m4a", "mp4") else "audio/webm" if ext == "webm" else "audio/mpeg"
            with _audio_url_lock:
                _audio_url_cache[vid] = (now + 5400, direct_url, mime)
            return {"url": direct_url, "mime": mime, "source": "yt-dlp", "headers": dict((info or {}).get("http_headers") or {})}
    except Exception as exc:
        _ = exc

    return _pick_radio_fallback(vid)


def allow_proactive_sound(now_ts: Optional[float] = None, max_per_minute: int = 3) -> bool:
    """Sound governor: suppresses proactive speech/chimes during quiet mode or rapid bursts."""
    if is_quiet_now():
        return False
    ts = float(now_ts if now_ts is not None else time.time())
    with _media_lock:
        cutoff = ts - 60.0
        kept = [t for t in _sound_timestamps if t >= cutoff]
        if len(kept) >= max_per_minute:
            _sound_timestamps[:] = kept
            return False
        kept.append(ts)
        _sound_timestamps[:] = kept
        return True
