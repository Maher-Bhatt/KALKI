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
PLAYLISTS_PATH = os.path.join(BASE_DIR, "data", "playlists.json")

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


def _fetch_title_from_url(url: str) -> str:
    """Best-effort <title> fetch for imported playlist pages."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KALKI"})
        with urllib.request.urlopen(req, timeout=6) as r:
            html = r.read(65536).decode("utf-8", "ignore")
        m = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
        if m:
            title = re.sub(r"\s+", " ", m.group(1)).strip()
            for suffix in (" - YouTube", " | Spotify", " - Playlist", " on Apple Music"):
                if title.endswith(suffix):
                    title = title[:-len(suffix)].strip()
            return title[:100]
    except Exception as exc:
        _ = exc
    return ""


def _search_youtube_first(query: str) -> Optional[Dict[str, str]]:
    """Lightweight YouTube search page videoId extraction without API keys."""
    try:
        q = urllib.parse.quote_plus(query)
        req = urllib.request.Request(
            f"https://www.youtube.com/results?search_query={q}",
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36"},
        )
        with urllib.request.urlopen(req, timeout=6) as r:
            html = r.read(250_000).decode("utf-8", "ignore")
        ids = re.findall(r'"videoId":"([A-Za-z0-9_-]{11})"', html)
        if ids:
            vid = ids[0]
            return {
                "videoId": vid,
                "title": query.strip().title(),
                "artist": "YouTube",
                "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
            }
    except Exception as exc:
        _ = exc
    return None


def import_playlist_from_url(url: str, title: str = "") -> Dict[str, Any]:
    meta = parse_music_link(url)
    if not meta.get("ok"):
        return meta
    resolved_title = title.strip() or _fetch_title_from_url(meta["url"]) or f"{meta['provider'].replace('_', ' ').title()} Mix"
    tracks: List[Dict[str, str]] = []
    if meta.get("videoId"):
        tracks.append({
            "id": f"yt-{meta['videoId']}",
            "title": resolved_title,
            "artist": "YouTube",
            "videoId": meta["videoId"],
        })
    else:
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


def play_builtin(query: str = "", video_id: str = "", title: str = "", artist: str = "") -> Dict[str, Any]:
    if video_id:
        track = {"videoId": video_id, "title": title or "Now playing", "artist": artist or "KALKI Music", "thumbnail": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"}
    else:
        track = resolve_builtin_track(query)
    with _media_lock:
        _active_builtin_track.update({
            "status": "Playing",
            "title": track["title"],
            "artist": track["artist"],
            "videoId": track["videoId"],
            "thumbnail": track.get("thumbnail"),
            "source": "KALKI Music",
            "updated_at": time.time(),
        })
    events.publish("music", {"action": "play", **track})
    return {"ok": True, **track}


def control_builtin(action: str) -> Optional[Dict[str, Any]]:
    with _media_lock:
        if _active_builtin_track["status"] == "NoMedia":
            return None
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
