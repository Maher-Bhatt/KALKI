"""Unified capability & orchestration layer for KALKI V2.

Connects multi-action intents, built-in music playlists/playback (URL + screenshot
import + built-in stations without requiring Spotify credentials), desktop companion
state/animations over WS events, active-window + screen intelligence, and focus sessions.
"""

import ctypes
import json
import logging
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
_log = logging.getLogger(__name__)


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
    "trackId": "",
    "offline": False,
    "region": "intl",
    "genre": "",
    "source": "KALKI Music",
    "thumbnail": None,
    "started_at": 0.0,
    "updated_at": 0.0,
}
_active_queue: List[Dict[str, Any]] = []
_active_index: int = 0

# Built-in curated stations & upbeat/mood matching (real playable YouTube IDs).
BUILTIN_STATIONS: List[Dict[str, str]] = [
    {"id": "upbeat-wannabe", "title": "Upbeat Dance & Pop Hits Mix", "artist": "Upbeat Mix", "videoId": "gJLIiF15wjQ", "tags": "upbeat dance pop party happy energetic workout energy"},
    {"id": "lofi-study", "title": "Lofi Hip Hop Radio — Beats to Relax/Study", "artist": "Lofi Girl", "videoId": "jfKfPfyJRdk", "tags": "lofi chill study focus relax calm"},
    {"id": "synthwave", "title": "Synthwave Radio — Deep Work & Coding", "artist": "Lofi Synth", "videoId": "4xDzrJKXOOY", "tags": "synth synthwave coding dev work retro cyber"},
    {"id": "rain-piano", "title": "Rainy Night Piano & Ambient", "artist": "Ambient", "videoId": "q76bMs-NwRk", "tags": "ambient rain jazz piano sleep soft calm"},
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
        # Refresh bundled-track titles/artists after a library update while keeping
        # user playlist order, names, and saved local track IDs intact.
        try:
            import music_library

            bundled = {
                str(item.get("trackId") or item.get("id") or ""): item
                for item in music_library.list_stations(region="all", offline_only=True)
            }
            changed = False
            starter_titles = {
                "starter-lofi": "Instrumental Focus & Soundtracks",
                "starter-indian": "Indian Instruments & Bollywood",
                "starter-upbeat": "Upbeat Synthwave",
            }
            for playlist in data:
                if not isinstance(playlist, dict):
                    continue
                playlist_id = str(playlist.get("id") or "")
                if playlist_id in starter_titles and playlist.get("title") != starter_titles[playlist_id]:
                    playlist["title"] = starter_titles[playlist_id]
                    changed = True
                tracks = playlist.get("tracks")
                if not isinstance(tracks, list):
                    continue
                for track in tracks:
                    if not isinstance(track, dict):
                        continue
                    track_id = str(track.get("trackId") or track.get("id") or "")
                    current = bundled.get(track_id)
                    if current is None:
                        continue
                    for field in ("title", "artist", "region", "genre", "tags", "offline"):
                        if track.get(field) != current.get(field):
                            track[field] = current.get(field)
                            changed = True
            if changed:
                save_playlists(data)
        except Exception as exc:
            _log.debug("starter playlist metadata refresh skipped: %s", exc)
        return data
    starter = [
        {
            "id": "starter-lofi",
            "title": "Instrumental Focus & Soundtracks",
            "provider": "kalki",
            "sourceUrl": "",
            "tracks": [
                {"id": "local:intl-lofi-study", "trackId": "local:intl-lofi-study", "title": "Aurora", "artist": "Kevin Hartnell", "videoId": "", "offline": True},
                {"id": "local:intl-synthwave-focus", "trackId": "local:intl-synthwave-focus", "title": "Outrun", "artist": "JMHBM / Beat Mekanik", "videoId": "", "offline": True},
                {"id": "local:intl-rainy-jazz-piano", "trackId": "local:intl-rainy-jazz-piano", "title": "Jazz Lounge at the End of the Universe (instrumental)", "artist": "manylegs", "videoId": "", "offline": True},
            ],
        },
        {
            "id": "starter-indian",
            "title": "Indian Instruments & Bollywood",
            "provider": "kalki",
            "sourceUrl": "",
            "tracks": [
                {"id": "local:indian-raag-yaman", "trackId": "local:indian-raag-yaman", "title": "A Man Approaches with Bowed Sitar, Rishikesh", "artist": "Samuel Corwin", "videoId": "", "offline": True},
                {"id": "local:indian-bansuri-lofi", "trackId": "local:indian-bansuri-lofi", "title": "Bollywood", "artist": "Soundore", "videoId": "", "offline": True},
                {"id": "local:indian-sufi-chill", "trackId": "local:indian-sufi-chill", "title": "Bollywood", "artist": "VibeDepot", "videoId": "", "offline": True},
                {"id": "local:indian-tabla-focus", "trackId": "local:indian-tabla-focus", "title": "Santoor and Tabla at Assi Ghat, Varanasi", "artist": "Samuel Corwin", "videoId": "", "offline": True},
            ],
        },
        {
            "id": "starter-upbeat",
            "title": "Upbeat Synthwave",
            "provider": "kalki",
            "sourceUrl": "",
            "tracks": [
                {"id": "local:intl-upbeat-drive", "trackId": "local:intl-upbeat-drive", "title": "Futuristic", "artist": "JMHBM / Beat Mekanik", "videoId": "", "offline": True},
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
    """Extract multiple non-Short (videoId, title) items from a public YouTube playlist page."""
    if not list_id:
        return []
    html = _fetch_html(f"https://www.youtube.com/playlist?list={urllib.parse.quote(list_id)}")
    if not html:
        return []
    import yt_resolver
    return yt_resolver.parse_youtube_playlist_html(html, limit=limit)


_YT_SEARCH_CACHE: Dict[str, Tuple[float, List[Dict[str, str]]]] = {}


def search_youtube_tracks(query: str, limit: int = 8) -> List[Dict[str, str]]:
    """Shorts-free YouTube track search delegating to yt_resolver."""
    import yt_resolver
    return yt_resolver.search_youtube_music(query, limit=limit)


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


_GENERIC_MUSIC_QUERIES = frozenset({
    "", "music", "some music", "any music", "good music", "something",
    "play music", "play some music",
})


def _record_taste_safe(track: Dict[str, Any], event_type: str, played_sec: float = 0.0) -> None:
    try:
        import music_taste
        tid = str(track.get("trackId") or track.get("id") or (f"yt-{track['videoId']}" if track.get("videoId") else "") or track.get("title") or "")
        if not tid:
            return
        tags = track.get("tags")
        if isinstance(tags, str):
            tags = tags.split()
        music_taste.record_event(
            tid,
            title=str(track.get("title") or ""),
            artist=str(track.get("artist") or ""),
            event_type=event_type,
            played_sec=played_sec,
            duration_sec=float(track.get("durationSec") or 0.0),
            source=str(track.get("source") or "kalki"),
            region=str(track.get("region") or "intl"),
            mood_tags=list(tags or []),
            genre=str(track.get("genre") or ""),
            video_id=str(track.get("videoId") or ""),
        )
    except Exception as exc:
        _log.debug("record_track_play skipped: %s", exc)


def resolve_builtin_track(query: str) -> Dict[str, Any]:
    q = str(query or "").strip().lower()

    # 1. Generic music prompts -> personalized taste & cooldown-aware recommendation
    if q in _GENERIC_MUSIC_QUERIES:
        try:
            import music_taste
            recs = music_taste.recommend_tracks(mood="", limit=1)
            if recs:
                return _normalize_queue_item(recs[0])
        except Exception as exc:
            _log.debug("music_taste recommendation skipped: %s", exc)

    # 2. Check custom/imported user playlists for explicit title/track match
    if q not in _GENERIC_MUSIC_QUERIES:
        for pl in load_playlists():
            if str(pl.get("id") or "").startswith("starter-"):
                continue
            if q and q in str(pl.get("title") or "").lower() and pl.get("tracks"):
                return _normalize_queue_item(pl["tracks"][0])
            for tr in pl.get("tracks") or []:
                if q and q in str(tr.get("title") or "").lower():
                    return _normalize_queue_item(tr)

    # 3. Prefer a relevant bundled recording before a live radio station. This keeps
    # a focused offline library match ahead of a generic external radio result.
    try:
        import music_library
        q_tokens = music_library._expand_query_tokens(q)
        offline_pool: List[Dict[str, Any]] = list(music_library.list_stations(region="all", offline_only=True))
    except Exception:
        q_tokens = set(re.findall(r"[a-z0-9-]+", q))
        offline_pool = []
    base_tokens = set(re.findall(r"[a-z0-9-]+", q))

    def _best_music_match(pool: List[Dict[str, Any]]) -> Tuple[float, Optional[Dict[str, Any]]]:
        score_best = 0.0
        item_best: Optional[Dict[str, Any]] = None
        stop_words = {"the", "and", "for", "with", "from", "at", "of", "a", "an", "to", "by", "in", "on"}
        for item in pool:
            item_tags = {str(t).lower() for t in (item.get("tags") or [])}
            item_words = {
                word for word in re.findall(
                    r"[a-z0-9-]+",
                    f"{item.get('title', '')} {item.get('genre', '')} {item.get('region', '')}".lower(),
                )
                if len(word) >= 4 and word not in stop_words
            }
            all_tags = item_tags | item_words
            # Keep the words the user actually said ahead of broad mood synonyms.
            score = float(len(base_tokens & all_tags) * 10 + len((q_tokens - base_tokens) & all_tags) * 2)
            for qt in q_tokens:
                if len(qt) >= 4 and any(len(it) >= 4 and (qt in it or it in qt) for it in all_tags):
                    score += 1.5
            if score > 0 and item.get("offline"):
                score += 0.5
            if score > score_best:
                score_best = score
                item_best = item
        return score_best, item_best

    best_offline_score, best_offline_item = _best_music_match(offline_pool)
    if best_offline_score > 0 and best_offline_item:
        return _normalize_queue_item(best_offline_item)

    radio_pool: List[Dict[str, Any]] = []
    for st in BUILTIN_STATIONS:
        radio_pool.append({
            "id": st["id"],
            "trackId": st["id"],
            "title": st["title"],
            "artist": st["artist"],
            "videoId": st["videoId"],
            "tags": st["tags"].split(),
            "offline": False,
            "region": "intl",
            "genre": "radio",
        })
    best_radio_score, best_radio_item = _best_music_match(radio_pool)
    if best_radio_score > 0 and best_radio_item:
        return _normalize_queue_item(best_radio_item)

    # 4. Live Shorts-free YouTube search for arbitrary song/artist names
    if q not in _GENERIC_MUSIC_QUERIES:
        searched = _search_youtube_first(query)
        if searched:
            return _normalize_queue_item(searched)

    # 5. Offline graceful fallback before online radio
    try:
        import music_library
        offline_fb = music_library.find_matching_offline_track(query)
        if offline_fb:
            return _normalize_queue_item(offline_fb)
    except Exception as exc:
        _log.debug("offline track match skipped: %s", exc)

    return _normalize_queue_item(BUILTIN_STATIONS[0])


def _station_queue() -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    seen = set()
    try:
        import music_library
        for st in music_library.list_stations(region="all", offline_only=True):
            norm = _normalize_queue_item(st)
            key = norm["trackId"]
            if key and key not in seen:
                seen.add(key)
                items.append(norm)
    except Exception as exc:
        _log.debug("offline station enumeration skipped: %s", exc)
    for st in BUILTIN_STATIONS:
        norm = _normalize_queue_item(st)
        key = norm["trackId"] or norm["videoId"]
        if key not in seen:
            seen.add(key)
            items.append(norm)
    return items


def _normalize_queue_item(item: Dict[str, Any]) -> Dict[str, Any]:
    vid = str(item.get("videoId") or "")
    tid = str(item.get("trackId") or item.get("id") or (f"yt-{vid}" if vid else ""))
    tags = item.get("tags")
    if isinstance(tags, str):
        tags = tags.split()
    return {
        "id": str(item.get("id") or tid),
        "trackId": tid,
        "videoId": vid,
        "title": str(item.get("title") or "Now playing"),
        "artist": str(item.get("artist") or "KALKI Music"),
        "thumbnail": item.get("thumbnail") or (f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else ""),
        "offline": bool(item.get("offline") or tid.startswith("local:")),
        "region": str(item.get("region") or "intl"),
        "genre": str(item.get("genre") or ""),
        "durationSec": float(item.get("durationSec") or 0.0),
        "tags": list(tags or []),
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


def _find_queue_match(queue: List[Dict[str, Any]], track: Dict[str, Any]) -> int:
    tid = str(track.get("trackId") or "")
    vid = str(track.get("videoId") or "")
    for i, item in enumerate(queue):
        if tid and item.get("trackId") == tid:
            return i
        if vid and item.get("videoId") == vid:
            return i
    return -1


def play_builtin(
    query: str = "",
    video_id: str = "",
    title: str = "",
    artist: str = "",
    playlist_id: str = "",
    track_id: str = "",
) -> Dict[str, Any]:
    global _active_queue, _active_index
    queue: List[Dict[str, Any]] = []
    idx = 0
    # Resolve the built-in study mix before publishing the first track. Next
    # and previous must stay in this queue, even when the network goes away.
    if not (playlist_id or video_id or track_id) and str(query or "").strip().casefold() in {
        "lofi focus", "lofi hip hop beats", "lofi study", "study music", "study beats",
    }:
        import music_library
        import random
        queue = [_normalize_queue_item(t) for t in music_library.list_stations(offline_only=True)
                 if t["trackId"].startswith("local:study-")]
        random.shuffle(queue)
        current = current_builtin_track() or {}
        if len(queue) > 1 and queue[0]["trackId"] == current.get("trackId"):
            queue.append(queue.pop(0))
    if playlist_id:
        pl = next((p for p in load_playlists() if p.get("id") == playlist_id), None)
        if pl and pl.get("tracks"):
            queue = [_normalize_queue_item(t) for t in pl["tracks"] if t.get("videoId") or t.get("trackId")]
    if queue:
        track = queue[0]
    elif track_id:
        resolved_item: Optional[Dict[str, Any]] = None
        if track_id.startswith("local:"):
            try:
                import music_library
                resolved_item = music_library.resolve_local_track(track_id)
            except Exception:
                resolved_item = None
            if not resolved_item:
                return {"ok": False, "error": "This offline track is unavailable. Reinstall its pack."}
        if not resolved_item and track_id.startswith("radio:"):
            slug = track_id.split(":", 1)[1]
            fb = next((r for r in BUILTIN_AUDIO_FALLBACKS if slug in r.get("tag", "").replace(" ", "-")), BUILTIN_AUDIO_FALLBACKS[0])
            resolved_item = {"trackId": track_id, "title": title or "KALKI Radio", "artist": artist or "KALKI Radio", "videoId": "", "tags": fb["tag"].split(), "offline": False}
        track = _normalize_queue_item(resolved_item or {"trackId": track_id, "videoId": video_id, "title": title or "Now playing", "artist": artist or "KALKI Music"})
        stations = _station_queue()
        match_idx = _find_queue_match(stations, track)
        if match_idx >= 0:
            queue = stations
            idx = match_idx
        else:
            queue = [track, *stations]
            idx = 0
    elif video_id:
        track = _normalize_queue_item({"videoId": video_id, "title": title or "Now playing", "artist": artist or "KALKI Music"})
        for pl in load_playlists():
            pl_tracks = [_normalize_queue_item(t) for t in (pl.get("tracks") or []) if t.get("videoId") or t.get("trackId")]
            for i, item in enumerate(pl_tracks):
                if item["videoId"] == video_id:
                    queue = pl_tracks
                    idx = i
                    break
            if queue:
                break
        if not queue:
            stations = _station_queue()
            match_idx = _find_queue_match(stations, track)
            if match_idx >= 0:
                queue = stations
                idx = match_idx
            else:
                queue = [track, *stations]
                idx = 0
    else:
        track = _normalize_queue_item(resolve_builtin_track(query))
        stations = _station_queue()
        match_idx = _find_queue_match(stations, track)
        if match_idx >= 0:
            queue = stations
            idx = match_idx
        else:
            queue = [track, *stations]
            idx = 0

    now = time.time()
    prev_track = None
    with _media_lock:
        if _active_builtin_track.get("status") == "Playing" and _active_builtin_track.get("started_at"):
            prev_track = dict(_active_builtin_track)
        _active_queue = queue
        _active_index = idx
        _active_builtin_track.update({
            "status": "Playing",
            "title": track["title"],
            "artist": track["artist"],
            "videoId": track["videoId"],
            "trackId": track["trackId"],
            "offline": bool(track.get("offline")),
            "region": track.get("region", "intl"),
            "genre": track.get("genre", ""),
            "thumbnail": track.get("thumbnail") or None,
            "source": "KALKI Music",
            "started_at": now,
            "updated_at": now,
        })
    if prev_track:
        played_sec = max(0.0, now - float(prev_track.get("started_at") or now))
        _record_taste_safe(prev_track, "skip" if played_sec < 25.0 else "complete", played_sec=played_sec)
    _record_taste_safe(track, "start", played_sec=0.0)
    events.publish("music", {"action": "play", **track})
    return {"ok": True, **track}


def control_builtin(action: str) -> Optional[Dict[str, Any]]:
    global _active_queue, _active_index
    now = time.time()
    outgoing: Optional[Dict[str, Any]] = None
    outgoing_ev = ""
    outgoing_played = 0.0
    incoming: Optional[Dict[str, Any]] = None

    with _media_lock:
        if _active_builtin_track["status"] == "NoMedia":
            return None
        if action in ("next", "prev"):
            if _active_builtin_track.get("status") == "Playing" and _active_builtin_track.get("started_at"):
                outgoing = dict(_active_builtin_track)
                outgoing_played = max(0.0, now - float(_active_builtin_track.get("started_at") or now))
                outgoing_ev = "skip" if outgoing_played < 25.0 else "complete"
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
                "trackId": nxt.get("trackId", ""),
                "offline": bool(nxt.get("offline")),
                "region": nxt.get("region", "intl"),
                "genre": nxt.get("genre", ""),
                "thumbnail": nxt.get("thumbnail") or None,
                "source": "KALKI Music",
                "started_at": now,
                "updated_at": now,
            })
            incoming = dict(nxt)
            events.publish("music", {"action": "play", **nxt})
            snap = dict(_active_builtin_track)
        else:
            if action in ("pause", "stop"):
                if _active_builtin_track.get("status") == "Playing" and _active_builtin_track.get("started_at"):
                    outgoing = dict(_active_builtin_track)
                    outgoing_played = max(0.0, now - float(_active_builtin_track.get("started_at") or now))
                    outgoing_ev = "complete" if outgoing_played >= 25.0 else "progress"
                _active_builtin_track["status"] = "Paused"
            elif action == "play":
                _active_builtin_track["status"] = "Playing"
                _active_builtin_track["started_at"] = now
            _active_builtin_track["updated_at"] = now
            events.publish("music", {"action": action, **_active_builtin_track})
            snap = dict(_active_builtin_track)

    if outgoing and outgoing_ev:
        _record_taste_safe(outgoing, outgoing_ev, played_sec=outgoing_played)
    if incoming:
        _record_taste_safe(incoming, "start", played_sec=0.0)
    return snap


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


def _playable(item: Dict[str, Any]) -> bool:
    tid = str(item.get("trackId") or "")
    return bool(item.get("videoId")) or tid.startswith(("local:", "radio:"))


def _resolve_into(item: Dict[str, Any]) -> Dict[str, Any]:
    """Find a playable copy of a song only known by title (e.g. one you heard in Spotify)."""
    found = resolve_builtin_track(f"{item.get('title', '')} {item.get('artist', '')}".strip())
    merged = dict(item)
    merged.update({k: found[k] for k in ("videoId", "thumbnail") if found.get(k)})
    if found.get("trackId") and not merged.get("videoId"):
        merged["trackId"] = found["trackId"]
    return _normalize_queue_item(merged)


def play_list(tracks: List[Dict[str, Any]], start: int = 0) -> Dict[str, Any]:
    """Play a list of songs (liked songs, history, a playlist) as the queue, starting at `start`.

    Songs without a playable source are looked up: the first one now, the rest in the background
    so playback starts right away.
    """
    global _active_queue, _active_index
    items = [_normalize_queue_item(t) for t in tracks if t.get("title") or t.get("videoId") or t.get("trackId")]
    if not items:
        return {"ok": False, "error": "There's nothing to play in that list."}
    start = max(0, min(int(start), len(items) - 1))
    first = items[start] if _playable(items[start]) else _resolve_into(items[start])
    items[start] = first
    result = play_builtin(video_id=first["videoId"], track_id="" if first["videoId"] else first["trackId"],
                          title=first["title"], artist=first["artist"])
    with _media_lock:
        _active_queue = items
        _active_index = start
    pending = [i for i, it in enumerate(items) if not _playable(it)]
    if pending:
        def _fill() -> None:
            for i in pending:
                try:
                    fixed = _resolve_into(items[i])
                except Exception:
                    continue
                with _media_lock:
                    if _active_queue is items:
                        items[i] = fixed
        threading.Thread(target=_fill, daemon=True, name="queue-resolve").start()
    events.publish("music_queue", current_queue_state())
    return {"ok": True, "count": len(items), **result}


def jump_in_queue(index: int) -> Dict[str, Any]:
    """Play the song at `index` of the current queue (from the queue view)."""
    with _media_lock:
        items = list(_active_queue)
    if not items or not 0 <= int(index) < len(items):
        return {"ok": False, "error": "That song isn't in the queue any more."}
    return play_list(items, int(index))


def remove_from_queue(index: int) -> Dict[str, Any]:
    global _active_index
    with _media_lock:
        i = int(index)
        if not 0 <= i < len(_active_queue) or i == _active_index:
            return {"ok": False, "error": "Can't remove the song that's playing."}
        _active_queue.pop(i)
        if i < _active_index:
            _active_index -= 1
    state = current_queue_state()
    events.publish("music_queue", state)
    return {"ok": True, **state}


def inspect_screen_context(question: str = "", ask_ai_fn: Optional[Callable[[Any], str]] = None) -> str:
    """Capture screen + foreground window context with live indicator events."""
    import config
    if not getattr(config, "ALLOW_SCREEN_AWARENESS", True):
        return "Screen awareness is turned off in Settings -> Companion."
    win = active_window_title()
    events.publish("screen_watch", {"active": True, "window": win})
    try:
        import screen_log
        with screen_log.reason(f"you asked \"{(question or 'what is on screen')[:60]}\""):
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
    try:
        import focus
        if focus.is_active():
            return True
    except Exception as exc:
        _log.debug("focus.is_active check skipped: %s", exc)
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
        except Exception as exc:
            _log.debug("media cinema quiet check skipped: %s", exc)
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


def resolve_audio_stream_info(video_id: str = "", track_id: str = "") -> Optional[Dict[str, Any]]:
    """Resolve local offline track, progressive radio stream, or YouTube audio via yt_dlp (with offline fallback)."""
    tid = str(track_id or "").strip()
    if tid.startswith("local:"):
        try:
            import music_library
            local_info = music_library.resolve_local_track(tid)
            if local_info and local_info.get("localPath"):
                return {
                    "localPath": local_info["localPath"],
                    "mime": local_info.get("mime") or "audio/mpeg",
                    "source": "offline",
                    "offline": True,
                    "trackId": tid,
                }
        except Exception as exc:
            _log.debug("local track lookup failed for %s: %s", tid, exc)
    if tid.startswith("radio:"):
        slug = tid.split(":", 1)[1].lower()
        for fb in BUILTIN_AUDIO_FALLBACKS:
            if slug and slug in fb.get("tag", "").replace(" ", "-"):
                return {"url": fb["url"], "mime": fb["mime"], "source": "radio-fallback", "trackId": tid}
        return {**_pick_radio_fallback(tid), "trackId": tid}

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

    # Offline-first graceful fallback before online radio if YouTube extraction failed
    try:
        import music_library
        hint = next((st["tags"] for st in BUILTIN_STATIONS if st["videoId"].lower() == vid.lower()), "")
        local_fb = music_library.find_matching_offline_track(hint)
        if local_fb and local_fb.get("localPath"):
            return {
                "localPath": local_fb["localPath"],
                "mime": local_fb.get("mime") or "audio/mpeg",
                "source": "offline",
                "offline": True,
                "trackId": local_fb["trackId"],
            }
    except Exception as exc:
        _log.debug("offline audio fallback failed for %s: %s", vid, exc)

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
