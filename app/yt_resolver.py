"""Shorts-free YouTube Music & track resolver for KALKI.

Parses YouTube ``ytInitialData`` JSON directly (no cross-object regexes or raw
``videoId`` sweeps that accidentally pick up Shorts, reels, or ad slots), with
a clean ``yt_dlp`` ``ytsearch5:`` fallback and label/artist-aware ranking.
"""

from __future__ import annotations

import json
import re
import threading
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, Iterable, List, Optional, Tuple

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

_FILLER_PHRASES = (
    r"\bon\s+youtube\s+music\b",
    r"\bon\s+youtube\b",
    r"\bfrom\s+youtube\b",
    r"\bvia\s+youtube\b",
    r"\bfor\s+me\b",
)

_FILLER_WORDS = frozenset({"some", "any", "good", "nice", "please", "a", "an", "the"})

_MUSIC_KEYWORDS = frozenset({
    "music", "song", "songs", "audio", "track", "tracks", "mix", "playlist",
    "lofi", "lo-fi", "beats", "instrumental", "raga", "raag", "sufi",
    "bhajan", "ghazal", "qawwali", "symphony", "concerto", "ost", "bgm",
    "cover", "unplugged", "acoustic", "remix", "album", "radio", "jukebox",
    "ringtone", "short", "shorts", "synthwave", "jazz", "piano", "sitar",
    "bansuri", "tabla", "bollywood", "hindi", "punjabi", "pop", "rock",
})

_SPAM_KEYWORDS = (
    "#shorts",
    "#reels",
    "whatsapp status",
    "status video",
    "tiktok",
    "reaction",
    "reacts to",
    "podcast",
    "interview",
    "meme",
)

_SHORT_ALLOW_TERMS = ("ringtone", "short", "shorts", "snippet", "teaser")

_MAJOR_LABELS = (
    "t-series",
    "sony music",
    "zee music",
    "saregama",
    "yrf",
    "coke studio",
    "tips",
    "speed records",
    "universal",
    "warner",
    "atlantic",
    "republic",
    "columbia",
    "interscope",
    "chillhop",
    "lofi girl",
)

_SEARCH_CACHE_LOCK = threading.Lock()
_SEARCH_CACHE: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}
_CACHE_TTL_SEC = 600.0


def normalize_music_query(query: str, augment: bool = True) -> str:
    """Strip conversational fillers without corrupting words like 'coldplay'."""
    text = re.sub(r"\s+", " ", str(query or "").strip())
    if not text:
        return "top hits music audio" if augment else ""

    cleaned = re.sub(r"^(?:play|listen\s+to|put\s+on|stream)\s+", "", text, flags=re.IGNORECASE).strip()
    for pat in _FILLER_PHRASES:
        cleaned = re.sub(pat, " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    tokens = [tok for tok in cleaned.split(" ") if tok]
    kept = [tok for tok in tokens if tok.lower() not in _FILLER_WORDS]
    result = " ".join(kept).strip()
    if not result:
        return "top hits music audio" if augment else ""

    if augment:
        if result.lower() in {"music", "song", "songs", "track", "tracks", "audio"}:
            return "top hits music audio"
        low_tokens = set(re.findall(r"[a-z0-9-]+", result.lower()))
        if not (low_tokens & _MUSIC_KEYWORDS):
            result = f"{result} song"
    return result


def _parse_duration_seconds(text: Any) -> Optional[int]:
    """Convert '3:45' or '1:02:10' or numeric seconds into integer seconds."""
    if text is None:
        return None
    if isinstance(text, (int, float)) and not isinstance(text, bool):
        val = int(text)
        return val if val >= 0 else None
    raw = str(text).strip()
    if not raw:
        return None
    if raw.isdigit():
        return int(raw)
    parts = raw.split(":")
    if not (2 <= len(parts) <= 3) or not all(p.isdigit() for p in parts):
        return None
    total = 0
    for p in parts:
        total = total * 60 + int(p)
    return total


def _extract_runs_text(obj: Any) -> str:
    if isinstance(obj, str):
        return obj.strip()
    if not isinstance(obj, dict):
        return ""
    if isinstance(obj.get("simpleText"), str):
        return obj["simpleText"].strip()
    runs = obj.get("runs")
    if isinstance(runs, list):
        return "".join(str(r.get("text") or "") for r in runs if isinstance(r, dict)).strip()
    return ""


def _fetch_youtube_html(url: str, timeout: float = 6.0) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36 KALKI",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read(1_200_000).decode("utf-8", errors="ignore")


def extract_yt_initial_data(html: str) -> Optional[Dict[str, Any]]:
    """Decode YouTube's ``ytInitialData`` JSON object cleanly using raw_decode."""
    if not html:
        return None
    decoder = json.JSONDecoder()
    for marker in (
        "var ytInitialData = ",
        "var ytInitialData=",
        'window["ytInitialData"] = ',
        'window["ytInitialData"]=',
        "ytInitialData = ",
    ):
        start = 0
        while True:
            idx = html.find(marker, start)
            if idx < 0:
                break
            brace = html.find("{", idx + len(marker))
            if brace < 0:
                break
            try:
                obj, _ = decoder.raw_decode(html, brace)
                if isinstance(obj, dict):
                    return obj
            except json.JSONDecodeError as exc:
                _ = exc
            start = idx + len(marker)
    return None


def _iter_renderers(node: Any, key_name: str, skip_keys: Tuple[str, ...]) -> Iterable[Dict[str, Any]]:
    """Walk parsed ytInitialData avoiding ad/reel/shorts containers."""
    if isinstance(node, dict):
        if any(sk in node for sk in skip_keys):
            return
        if key_name in node and isinstance(node[key_name], dict):
            yield node[key_name]
        for k, v in node.items():
            if k == key_name or k in skip_keys:
                continue
            yield from _iter_renderers(v, key_name, skip_keys)
    elif isinstance(node, list):
        for item in node:
            yield from _iter_renderers(item, key_name, skip_keys)


_SKIP_CONTAINERS = (
    "reelShelfRenderer",
    "reelWatchEndpoint",
    "shortsLockupViewModel",
    "adSlotRenderer",
    "promotedSparklesWebRenderer",
    "searchPyvRenderer",
    "promotedVideoRenderer",
)


def _has_shorts_endpoint(renderer: Dict[str, Any]) -> bool:
    if "reelWatchEndpoint" in renderer:
        return True
    nav = renderer.get("navigationEndpoint") or {}
    if isinstance(nav, dict):
        if "reelWatchEndpoint" in nav:
            return True
        url = ((nav.get("commandMetadata") or {}).get("webCommandMetadata") or {}).get("url") or ""
        if "/shorts/" in str(url).lower():
            return True
    for overlay in renderer.get("thumbnailOverlays") or []:
        if isinstance(overlay, dict):
            ts = overlay.get("thumbnailOverlayTimeStatusRenderer") or {}
            if str(ts.get("style") or "").upper() == "SHORTS":
                return True
    return False


def _is_live_renderer(renderer: Dict[str, Any]) -> bool:
    for badge in renderer.get("badges") or []:
        if isinstance(badge, dict):
            mbr = badge.get("metadataBadgeRenderer") or {}
            style = str(mbr.get("style") or "").upper()
            label = str(mbr.get("label") or "").upper()
            if "LIVE" in style or label in ("LIVE", "LIVE NOW", "UPCOMING"):
                return True
    for overlay in renderer.get("thumbnailOverlays") or []:
        if isinstance(overlay, dict):
            ts = overlay.get("thumbnailOverlayTimeStatusRenderer") or {}
            style = str(ts.get("style") or "").upper()
            txt = _extract_runs_text(ts.get("text")).upper()
            if style == "LIVE" or txt in ("LIVE", "UPCOMING"):
                return True
    return False


def _has_official_artist_badge(renderer: Dict[str, Any]) -> bool:
    for badge in renderer.get("ownerBadges") or []:
        if isinstance(badge, dict):
            mbr = badge.get("metadataBadgeRenderer") or {}
            style = str(mbr.get("style") or "").upper()
            tooltip = str(mbr.get("tooltip") or "").lower()
            if "OFFICIAL_ARTIST" in style or "official artist" in tooltip:
                return True
    return False


def _is_rejected_candidate(
    *,
    video_id: str,
    title: str,
    artist: str,
    url: str,
    duration_sec: Optional[int],
    is_live: bool,
    query_low: str,
    allow_unknown_duration: bool = False,
) -> bool:
    if not _VIDEO_ID_RE.fullmatch(video_id or ""):
        return True
    if "/shorts/" in (url or "").lower():
        return True
    if is_live:
        return True

    allow_short = any(term in query_low for term in _SHORT_ALLOW_TERMS)
    if duration_sec is not None:
        if duration_sec < 75 and not allow_short:
            return True
    elif not allow_unknown_duration:
        return True

    combined = f"{title} {artist}".lower()
    for spam in _SPAM_KEYWORDS:
        if spam in combined and spam not in query_low:
            return True
    return False


def _score_candidate(
    *,
    title: str,
    artist: str,
    duration_sec: Optional[int],
    official_badge: bool,
    query_norm: str,
) -> float:
    score = 0.0
    t_low = title.lower()
    a_low = artist.lower()
    combined = f"{t_low} {a_low}"
    q_low = query_norm.lower()

    if a_low.endswith(" - topic"):
        score += 35.0
    if official_badge:
        score += 30.0
    if "vevo" in a_low:
        score += 25.0
    if any(lbl in combined for lbl in _MAJOR_LABELS):
        score += 22.0

    if "official audio" in t_low:
        score += 20.0
    elif "official music video" in t_low:
        score += 16.0
    elif "official video" in t_low:
        score += 14.0
    elif "lyric" in t_low:
        score += 10.0

    if duration_sec is not None:
        if 120 <= duration_sec <= 480:
            score += 10.0
        elif 75 <= duration_sec <= 900:
            score += 4.0
        elif duration_sec > 3600 and not any(w in q_low for w in ("mix", "playlist", "jukebox", "hour", "album", "lofi")):
            score -= 8.0

    q_tokens = [tok for tok in re.findall(r"[a-z0-9]+", q_low) if len(tok) >= 2 and tok not in ("song", "music", "audio")]
    if q_tokens:
        c_tokens = set(re.findall(r"[a-z0-9]+", combined))
        overlap = sum(1 for tok in q_tokens if tok in c_tokens)
        score += overlap * 8.0
        clean_phrase = " ".join(q_tokens)
        if clean_phrase and clean_phrase in combined:
            score += 15.0

    for penalty_kw in ("cover", "karaoke", "8d audio", "slowed", "reverb", "nightcore", "sped up"):
        if penalty_kw in t_low and penalty_kw not in q_low:
            score -= 12.0
    return score


def _parse_search_html(html: str, query_norm: str) -> List[Dict[str, Any]]:
    data = extract_yt_initial_data(html)
    if not data:
        return []
    q_low = query_norm.lower()
    seen = set()
    results: List[Dict[str, Any]] = []

    for vr in _iter_renderers(data, "videoRenderer", _SKIP_CONTAINERS):
        vid = str(vr.get("videoId") or "").strip()
        if not vid or vid in seen:
            continue
        if _has_shorts_endpoint(vr):
            continue
        title = _extract_runs_text(vr.get("title"))
        artist = _extract_runs_text(vr.get("ownerText")) or _extract_runs_text(vr.get("longBylineText")) or "YouTube"
        dur_sec = _parse_duration_seconds(_extract_runs_text(vr.get("lengthText")))
        is_live = _is_live_renderer(vr)
        nav_url = ((vr.get("navigationEndpoint") or {}).get("commandMetadata") or {}).get("webCommandMetadata") or {}
        rel_url = str(nav_url.get("url") or f"/watch?v={vid}")
        if _is_rejected_candidate(
            video_id=vid,
            title=title,
            artist=artist,
            url=rel_url,
            duration_sec=dur_sec,
            is_live=is_live,
            query_low=q_low,
            allow_unknown_duration=False,
        ):
            continue
        seen.add(vid)
        badge = _has_official_artist_badge(vr)
        score = _score_candidate(
            title=title,
            artist=artist,
            duration_sec=dur_sec,
            official_badge=badge,
            query_norm=query_norm,
        )
        results.append({
            "id": f"yt-{vid}",
            "videoId": vid,
            "title": title[:100] or query_norm.title(),
            "artist": artist[:70] or "YouTube",
            "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
            "durationSec": dur_sec or 0,
            "url": f"https://www.youtube.com/watch?v={vid}",
            "source": "youtube",
            "official": bool(badge or artist.lower().endswith(" - topic") or "vevo" in artist.lower()),
            "score": score,
        })
    results.sort(key=lambda item: item["score"], reverse=True)
    return results


def _search_yt_dlp_fallback(search_q: str, query_norm: str, limit: int) -> List[Dict[str, Any]]:
    try:
        import yt_dlp
    except Exception:
        return []
    q_low = query_norm.lower()
    results: List[Dict[str, Any]] = []
    seen = set()
    try:
        opts = {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": True,
            "skip_download": True,
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(f"ytsearch{max(5, limit)}:{search_q}", download=False)
        for entry in (info or {}).get("entries") or []:
            if not isinstance(entry, dict):
                continue
            vid = str(entry.get("id") or "").strip()
            url = str(entry.get("url") or entry.get("webpage_url") or f"https://www.youtube.com/watch?v={vid}")
            if not vid or vid in seen:
                continue
            title = str(entry.get("title") or "").strip()
            artist = str(entry.get("channel") or entry.get("uploader") or "YouTube").strip()
            dur_sec = _parse_duration_seconds(entry.get("duration"))
            is_live = bool(entry.get("is_live")) or str(entry.get("live_status") or "").lower() in ("is_live", "is_upcoming")
            if _is_rejected_candidate(
                video_id=vid,
                title=title,
                artist=artist,
                url=url,
                duration_sec=dur_sec,
                is_live=is_live,
                query_low=q_low,
                allow_unknown_duration=True,
            ):
                continue
            seen.add(vid)
            score = _score_candidate(
                title=title,
                artist=artist,
                duration_sec=dur_sec,
                official_badge=False,
                query_norm=query_norm,
            )
            results.append({
                "id": f"yt-{vid}",
                "videoId": vid,
                "title": title[:100] or query_norm.title(),
                "artist": artist[:70] or "YouTube",
                "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                "durationSec": dur_sec or 0,
                "url": f"https://www.youtube.com/watch?v={vid}",
                "source": "youtube",
                "official": bool(artist.lower().endswith(" - topic") or "vevo" in artist.lower()),
                "score": score,
            })
    except Exception:
        return []
    results.sort(key=lambda item: item["score"], reverse=True)
    return results[:limit]


def search_youtube_music(query: str, limit: int = 8) -> List[Dict[str, Any]]:
    """Search YouTube Videos (sp=EgIQAQ%3D%3D), filtering Shorts/live/spam and ranking official music."""
    lim = max(1, min(20, int(limit or 8)))
    clean_base = normalize_music_query(query, augment=False)
    search_q = normalize_music_query(query, augment=True)
    if not search_q:
        return []

    cache_key = f"{search_q.lower()}::{lim}"
    now = time.time()
    with _SEARCH_CACHE_LOCK:
        hit = _SEARCH_CACHE.get(cache_key)
        if hit and (now - hit[0]) < _CACHE_TTL_SEC:
            return [dict(item) for item in hit[1]]

    search_url = f"https://www.youtube.com/results?search_query={urllib.parse.quote_plus(search_q)}&sp=EgIQAQ%3D%3D"
    tracks: List[Dict[str, Any]] = []
    try:
        html = _fetch_youtube_html(search_url)
        if html:
            tracks = _parse_search_html(html, clean_base or search_q)[:lim]
    except Exception:
        tracks = []

    if not tracks:
        tracks = _search_yt_dlp_fallback(search_q, clean_base or search_q, lim)

    if tracks:
        with _SEARCH_CACHE_LOCK:
            _SEARCH_CACHE[cache_key] = (now, [dict(item) for item in tracks])
    return tracks


def resolve_youtube_music_url(query: str) -> str:
    """Resolve the top ranked non-Short YouTube track URL for direct playback, or safe Videos search URL."""
    clean_base = normalize_music_query(query, augment=False) or "top hits music"
    hits = search_youtube_music(query, limit=5)
    if hits:
        return f"https://www.youtube.com/watch?v={hits[0]['videoId']}&autoplay=1"
    search_q = normalize_music_query(query, augment=True) or clean_base
    return f"https://www.youtube.com/results?search_query={urllib.parse.quote_plus(search_q)}&sp=EgIQAQ%3D%3D"


def parse_youtube_playlist_html(html: str, limit: int = 8) -> List[Dict[str, str]]:
    """Extract clean non-Short tracks from YouTube playlist HTML or ytInitialData fragments."""
    if not html:
        return []
    lim = max(1, min(50, int(limit or 8)))
    seen = set()
    tracks: List[Dict[str, str]] = []

    def _consume_pvr(pvr: Dict[str, Any]) -> None:
        if len(tracks) >= lim or not isinstance(pvr, dict):
            return
        vid = str(pvr.get("videoId") or "").strip()
        if not vid or vid in seen or not _VIDEO_ID_RE.fullmatch(vid):
            return
        if _has_shorts_endpoint(pvr) or _is_live_renderer(pvr):
            return
        dur = _parse_duration_seconds(pvr.get("lengthSeconds")) or _parse_duration_seconds(
            _extract_runs_text(pvr.get("lengthText"))
        )
        if dur is not None and dur < 75:
            return
        title = _extract_runs_text(pvr.get("title")) or f"Playlist track {len(tracks) + 1}"
        artist = _extract_runs_text(pvr.get("shortBylineText")) or "YouTube"
        seen.add(vid)
        tracks.append({
            "id": f"yt-{vid}",
            "title": title[:90],
            "artist": artist[:60] or "YouTube",
            "videoId": vid,
        })

    data = extract_yt_initial_data(html)
    if data:
        for pvr in _iter_renderers(data, "playlistVideoRenderer", _SKIP_CONTAINERS):
            _consume_pvr(pvr)
            if len(tracks) >= lim:
                return tracks

    # Support isolated JSON object fragments (e.g. test fixtures) without cross-object regexes.
    decoder = json.JSONDecoder()
    marker = '"playlistVideoRenderer"'
    pos = 0
    while len(tracks) < lim:
        idx = html.find(marker, pos)
        if idx < 0:
            break
        brace = html.find("{", idx + len(marker))
        if brace < 0:
            break
        try:
            obj, end_idx = decoder.raw_decode(html, brace)
            if isinstance(obj, dict):
                _consume_pvr(obj)
            pos = max(end_idx, brace + 1)
        except json.JSONDecodeError:
            pos = brace + 1
    return tracks


def extract_youtube_playlist_tracks(list_id: str, limit: int = 8) -> List[Dict[str, str]]:
    """Fetch a public YouTube playlist page and parse its playable non-Short tracks."""
    clean_id = re.sub(r"[^A-Za-z0-9_-]", "", str(list_id or "").strip())
    if not clean_id:
        return []
    try:
        html = _fetch_youtube_html(f"https://www.youtube.com/playlist?list={urllib.parse.quote(clean_id)}")
    except Exception:
        return []
    return parse_youtube_playlist_html(html, limit=limit)
