"""Personalized music taste & recommendation engine for KALKI.

Tracks playback starts, progress, skips (<25s), completions, and explicit
like/dislike feedback in SQLite (``music_history`` & ``music_taste_profile``),
fuses cold-start priors from local memory/playlists/workflow state/locale/time,
and enforces a 6-hour repeat cooldown and hard block on disliked tracks.
"""

from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple

import db
import music_library

COOLDOWN_SECONDS = 6 * 3600.0  # 6-hour repeat cooldown
SKIP_THRESHOLD_SEC = 25.0

_MODE_BOOST_TAGS: Dict[str, Set[str]] = {
    "study": {"lofi", "lo-fi", "study", "focus", "calm", "bansuri", "piano", "ambient"},
    "focus": {"lofi", "ambient", "piano", "rain", "raga", "calm", "focus", "synthwave", "tabla"},
    "dev": {"synthwave", "synth", "coding", "dev", "cyber", "electronic", "tabla", "focus"},
    "ctf": {"synthwave", "synth", "cyber", "coding", "electronic", "focus"},
    "morning": {"upbeat", "morning", "electronic", "energy", "pop", "tabla", "happy"},
    "gaming": {"electronic", "synthwave", "upbeat", "energy", "party"},
    "shutdown": {"rain", "ambient", "piano", "jazz", "sufi", "raga", "calm", "sleep", "evening"},
}

_BUCKET_BOOST_TAGS: Dict[str, Set[str]] = {
    "morning": {"upbeat", "morning", "energy", "electronic", "raga", "tabla"},
    "afternoon": {"focus", "lofi", "synthwave", "electronic", "tabla", "study"},
    "evening": {"sufi", "chill", "jazz", "piano", "raga", "acoustic", "evening"},
    "night": {"rain", "ambient", "sleep", "bansuri", "lofi", "piano", "calm"},
}


def time_bucket(now_dt: Optional[datetime] = None) -> str:
    """Map local hour to morning / afternoon / evening / night."""
    dt = now_dt or datetime.now()
    hour = dt.hour
    if 5 <= hour <= 11:
        return "morning"
    if 12 <= hour <= 16:
        return "afternoon"
    if 17 <= hour <= 21:
        return "evening"
    return "night"


def _db_ready() -> bool:
    return bool(db.current_path())


def _active_context_mode(explicit: str = "") -> str:
    if explicit and explicit.strip():
        return explicit.strip().lower()
    try:
        import workflows
        st = getattr(workflows, "ACTIVE_STATE", None)
        if st:
            return str(st).strip().lower()
    except Exception as exc:
        _ = exc
    return ""


def _stt_language() -> str:
    try:
        import config
        return str(getattr(config, "STT_LANGUAGE", "en-IN") or "en-IN").strip().lower()
    except Exception:
        return "en-in"


def _semantic_music_priors() -> Set[str]:
    tokens: Set[str] = set()
    try:
        import semantic_memory
        mem = getattr(semantic_memory, "memory", None)
        if mem is None:
            return tokens
        docs = []
        if db.current_path():
            docs = [
                d for d in (mem.documents or [])
                if str(d.get("topic") or "").strip().lower() == "music"
                or any(str(t).strip().lower() == "music" for t in (d.get("tags") or []))
            ]
            if not docs and hasattr(mem, "search"):
                docs = mem.search("music song artist genre", top_k=5, allow_network=False) or []
        for doc in docs:
            if str(doc.get("topic") or "").strip().lower() != "music" and not any(
                str(t).strip().lower() == "music" for t in (doc.get("tags") or [])
            ):
                continue
            tokens.update(re.findall(r"[a-z0-9-]+", str(doc.get("text") or "").lower()))
    except Exception as exc:
        _ = exc
    return tokens


def _playlist_priors() -> Set[str]:
    tokens: Set[str] = set()
    try:
        import orchestrator
        for pl in orchestrator.load_playlists() or []:
            for tr in pl.get("tracks") or []:
                tokens.update(re.findall(r"[a-z0-9-]+", f"{tr.get('title', '')} {tr.get('artist', '')}".lower()))
    except Exception as exc:
        _ = exc
    return tokens


def _upsert_profile_key(
    conn,
    key: str,
    category: str,
    weight_delta: float,
    *,
    plays_inc: int = 0,
    completions_inc: int = 0,
    skips_inc: int = 0,
    likes_inc: int = 0,
    dislikes_inc: int = 0,
    last_played_at: Optional[float] = None,
    now_ts: float = 0.0,
) -> None:
    if not key:
        return
    row = conn.execute(
        "SELECT weight, plays, completions, skips, likes, dislikes, last_played_at FROM music_taste_profile WHERE key = ?",
        (key,),
    ).fetchone()
    if row is None:
        conn.execute(
            """
            INSERT INTO music_taste_profile
                (key, category, weight, plays, completions, skips, likes, dislikes, last_played_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                key,
                category,
                float(weight_delta),
                plays_inc,
                completions_inc,
                skips_inc,
                likes_inc,
                dislikes_inc,
                float(last_played_at or 0.0),
                now_ts,
            ),
        )
    else:
        new_weight = max(-30.0, min(50.0, float(row["weight"]) + float(weight_delta)))
        lp = float(last_played_at) if last_played_at else float(row["last_played_at"] or 0.0)
        conn.execute(
            """
            UPDATE music_taste_profile
               SET weight = ?,
                   plays = plays + ?,
                   completions = completions + ?,
                   skips = skips + ?,
                   likes = likes + ?,
                   dislikes = dislikes + ?,
                   last_played_at = ?,
                   updated_at = ?
             WHERE key = ?
            """,
            (
                new_weight,
                plays_inc,
                completions_inc,
                skips_inc,
                likes_inc,
                dislikes_inc,
                lp,
                now_ts,
                key,
            ),
        )


def _profile_keys_for_track(
    track_id: str,
    artist: str = "",
    genre: str = "",
    region: str = "",
    mood_tags: Optional[List[str]] = None,
    bucket: str = "",
) -> List[Tuple[str, str]]:
    keys: List[Tuple[str, str]] = []
    if track_id:
        keys.append((f"track:{track_id}", "track"))
    art_low = str(artist or "").strip().lower()
    if art_low and art_low not in ("unknown", "youtube", "kalki music"):
        keys.append((f"artist:{art_low}", "artist"))
    gen_low = str(genre or "").strip().lower()
    if gen_low:
        keys.append((f"genre:{gen_low}", "genre"))
    reg_low = str(region or "").strip().lower()
    if reg_low in ("intl", "indian"):
        keys.append((f"region:{reg_low}", "region"))
    for tag in mood_tags or []:
        t_low = str(tag or "").strip().lower()
        if t_low:
            keys.append((f"tag:{t_low}", "tag"))
            if bucket:
                keys.append((f"bucket:{bucket}:{t_low}", "bucket"))
    return keys


def record_event(
    track_id: str,
    title: str = "",
    artist: str = "",
    *,
    event_type: str = "start",
    played_sec: float = 0.0,
    duration_sec: float = 0.0,
    source: str = "kalki",
    region: str = "intl",
    mood_tags: Optional[List[str]] = None,
    genre: str = "",
    video_id: str = "",
    context_mode: str = "",
    completed: Optional[bool] = None,
    skipped: Optional[bool] = None,
    now_ts: Optional[float] = None,
) -> Dict[str, Any]:
    """Record a playback event and update learned taste weights in SQLite."""
    ts = float(now_ts if now_ts is not None else time.time())
    tid = str(track_id or (f"yt-{video_id}" if video_id else "") or title or "unknown").strip()[:120]
    ev = str(event_type or "start").strip().lower()
    p_sec = max(0.0, float(played_sec or 0.0))
    d_sec = max(0.0, float(duration_sec or 0.0))
    tags = [str(t).strip().lower() for t in (mood_tags or []) if str(t).strip()]
    mode = _active_context_mode(context_mode)
    bucket = time_bucket(datetime.fromtimestamp(ts))

    is_skip = bool(skipped) if skipped is not None else (
        ev == "skip"
        or (ev in ("end", "stop") and p_sec < SKIP_THRESHOLD_SEC and (d_sec <= 0 or p_sec < d_sec * 0.6))
    )
    is_complete = bool(completed) if completed is not None else (
        (not is_skip)
        and (
            ev == "complete"
            or (d_sec > 0 and p_sec >= max(SKIP_THRESHOLD_SEC, d_sec * 0.7))
            or (d_sec <= 0 and p_sec >= 45.0)
        )
    )

    if ev == "start":
        delta = 0.25
    elif is_complete:
        delta = 2.5
    elif is_skip:
        delta = -2.0
    elif ev == "progress" and p_sec >= SKIP_THRESHOLD_SEC:
        delta = 0.15
    else:
        delta = 0.0

    if not _db_ready():
        return {"ok": False, "reason": "db_not_configured", "trackId": tid}

    try:
        with db.connect() as conn:
            conn.execute(
                """
                INSERT INTO music_history
                    (track_id, video_id, title, artist, source, region, mood_tags, genre,
                     event_type, played_sec, duration_sec, completed, skipped, feedback,
                     context_mode, day_bucket, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                """,
                (
                    tid,
                    str(video_id or "")[:32],
                    str(title or tid)[:160],
                    str(artist or "")[:120],
                    str(source or "kalki")[:64],
                    str(region or "intl")[:24],
                    json.dumps(tags),
                    str(genre or "")[:64],
                    ev,
                    p_sec,
                    d_sec,
                    1 if is_complete else 0,
                    1 if is_skip else 0,
                    mode,
                    bucket,
                    ts,
                ),
            )
            keys = _profile_keys_for_track(tid, artist, genre, region, tags, bucket)
            for k, cat in keys:
                k_delta = delta if cat == "track" else delta * 0.5
                _upsert_profile_key(
                    conn,
                    k,
                    cat,
                    k_delta,
                    plays_inc=1 if ev == "start" else 0,
                    completions_inc=1 if is_complete else 0,
                    skips_inc=1 if is_skip else 0,
                    last_played_at=ts if (ev == "start" or is_complete) else None,
                    now_ts=ts,
                )
        return {
            "ok": True,
            "trackId": tid,
            "eventType": ev,
            "completed": is_complete,
            "skipped": is_skip,
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc), "trackId": tid}


def set_feedback(
    track_id: str,
    feedback: int,
    *,
    title: str = "",
    artist: str = "",
    region: str = "intl",
    mood_tags: Optional[List[str]] = None,
    genre: str = "",
    now_ts: Optional[float] = None,
) -> Dict[str, Any]:
    """Set explicit user feedback: +1 (like), -1 (dislike/hard block), or 0 (clear)."""
    tid = str(track_id or "").strip()[:120]
    if not tid:
        return {"ok": False, "error": "track_id is required"}
    fb = 1 if int(feedback) > 0 else (-1 if int(feedback) < 0 else 0)
    ts = float(now_ts if now_ts is not None else time.time())
    tags = [str(t).strip().lower() for t in (mood_tags or []) if str(t).strip()]
    ev = "like" if fb == 1 else ("dislike" if fb == -1 else "feedback_clear")

    if not _db_ready():
        return {"ok": False, "reason": "db_not_configured", "trackId": tid, "feedback": fb}

    try:
        with db.connect() as conn:
            conn.execute(
                """
                INSERT INTO music_history
                    (track_id, video_id, title, artist, source, region, mood_tags, genre,
                     event_type, played_sec, duration_sec, completed, skipped, feedback,
                     context_mode, day_bucket, created_at)
                VALUES (?, '', ?, ?, 'feedback', ?, ?, ?, ?, 0, 0, 0, 0, ?, '', ?, ?)
                """,
                (
                    tid,
                    str(title or tid)[:160],
                    str(artist or "")[:120],
                    str(region or "intl")[:24],
                    json.dumps(tags),
                    str(genre or "")[:64],
                    ev,
                    fb,
                    time_bucket(datetime.fromtimestamp(ts)),
                    ts,
                ),
            )
            delta = 5.0 if fb == 1 else (-10.0 if fb == -1 else 0.0)
            for k, cat in _profile_keys_for_track(tid, artist, genre, region, tags):
                k_delta = delta if cat == "track" else delta * 0.4
                _upsert_profile_key(
                    conn,
                    k,
                    cat,
                    k_delta,
                    likes_inc=1 if fb == 1 else 0,
                    dislikes_inc=1 if fb == -1 else 0,
                    now_ts=ts,
                )
        return {"ok": True, "trackId": tid, "feedback": fb}
    except Exception as exc:
        return {"ok": False, "error": str(exc), "trackId": tid}


def _load_db_state(now_ts: float) -> Tuple[Dict[str, float], Set[str], Set[str], Dict[str, float]]:
    """Return (profile_weights, disliked_track_ids, liked_track_ids, last_played_by_track)."""
    weights: Dict[str, float] = {}
    disliked: Set[str] = set()
    liked: Set[str] = set()
    last_played: Dict[str, float] = {}
    if not _db_ready():
        return weights, disliked, liked, last_played
    try:
        with db.connect() as conn:
            for row in conn.execute("SELECT key, weight, last_played_at FROM music_taste_profile").fetchall():
                k = str(row["key"])
                weights[k] = float(row["weight"] or 0.0)
                if k.startswith("track:") and float(row["last_played_at"] or 0.0) > 0:
                    last_played[k[6:]] = float(row["last_played_at"])

            # Latest explicit feedback per track decides like/dislike block cleanly
            fb_rows = conn.execute(
                """
                SELECT track_id, feedback
                  FROM music_history
                 WHERE event_type IN ('like', 'dislike', 'feedback_clear')
                 ORDER BY created_at DESC, id DESC
                """
            ).fetchall()
            seen_fb: Set[str] = set()
            for r in fb_rows:
                tid = str(r["track_id"])
                if tid in seen_fb:
                    continue
                seen_fb.add(tid)
                fb_val = int(r["feedback"] or 0)
                if fb_val < 0:
                    disliked.add(tid)
                elif fb_val > 0:
                    liked.add(tid)

            # Also pick up recent starts/completions directly from music_history
            cutoff = now_ts - COOLDOWN_SECONDS
            rec_rows = conn.execute(
                """
                SELECT track_id, MAX(created_at) AS last_ts
                  FROM music_history
                 WHERE created_at >= ? AND event_type IN ('start', 'complete')
                 GROUP BY track_id
                """,
                (cutoff,),
            ).fetchall()
            for r in rec_rows:
                tid = str(r["track_id"])
                ts_val = float(r["last_ts"] or 0.0)
                if ts_val > last_played.get(tid, 0.0):
                    last_played[tid] = ts_val
    except Exception as exc:
        _ = exc
    return weights, disliked, liked, last_played


def get_taste_summary() -> Dict[str, Any]:
    """Return learned preferences, liked/disliked track IDs, and recent plays."""
    now_ts = time.time()
    weights, disliked, liked, last_played = _load_db_state(now_ts)
    top_tags = sorted(
        ((k[4:], v) for k, v in weights.items() if k.startswith("tag:") and v > 0),
        key=lambda x: x[1],
        reverse=True,
    )[:8]
    top_genres = sorted(
        ((k[6:], v) for k, v in weights.items() if k.startswith("genre:") and v > 0),
        key=lambda x: x[1],
        reverse=True,
    )[:6]
    top_artists = sorted(
        ((k[7:], v) for k, v in weights.items() if k.startswith("artist:") and v > 0),
        key=lambda x: x[1],
        reverse=True,
    )[:6]
    return {
        "ok": True,
        "topTags": [{"tag": t, "weight": round(w, 2)} for t, w in top_tags],
        "topGenres": [{"genre": g, "weight": round(w, 2)} for g, w in top_genres],
        "topArtists": [{"artist": a, "weight": round(w, 2)} for a, w in top_artists],
        "likedTrackIds": sorted(liked),
        "dislikedTrackIds": sorted(disliked),
        "cooldownCount": sum(1 for ts in last_played.values() if (now_ts - ts) < COOLDOWN_SECONDS),
    }


def _collect_candidates(region: str) -> List[Dict[str, Any]]:
    candidates: List[Dict[str, Any]] = []
    seen_ids: Set[str] = set()
    for st in music_library.list_stations(region=region, offline_only=False):
        tid = st["trackId"]
        if tid in seen_ids:
            continue
        seen_ids.add(tid)
        candidates.append(dict(st))

    if region in ("all", "intl"):
        try:
            import orchestrator
            for st in orchestrator.BUILTIN_STATIONS:
                tid = st.get("id") or f"yt-{st['videoId']}"
                if tid in seen_ids:
                    continue
                seen_ids.add(tid)
                candidates.append({
                    "id": tid,
                    "trackId": tid,
                    "videoId": st["videoId"],
                    "title": st["title"],
                    "artist": st["artist"],
                    "region": "intl",
                    "genre": "radio",
                    "tags": st.get("tags", "").split(),
                    "offline": False,
                    "thumbnail": f"https://i.ytimg.com/vi/{st['videoId']}/hqdefault.jpg",
                })
        except (ImportError, OSError, ValueError, KeyError) as exc:
            import logging
            logging.getLogger(__name__).debug("Radio candidate seed skipped: %s", exc)
    return candidates


def recommend_tracks(
    mood: str = "",
    region: str = "all",
    limit: int = 12,
    context_mode: str = "",
    now_ts: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """Recommend ranked tracks respecting mood, priors, taste weights, 6h cooldown, and dislike block."""
    lim = max(1, min(30, int(limit or 12)))
    ts = float(now_ts if now_ts is not None else time.time())
    reg = str(region or "all").strip().lower()
    if reg not in ("all", "intl", "indian"):
        reg = "all"

    weights, disliked, liked, last_played = _load_db_state(ts)
    candidates = _collect_candidates(reg)
    # Hard block disliked tracks
    candidates = [c for c in candidates if c["trackId"] not in disliked and c.get("videoId") not in disliked]
    if not candidates:
        return []

    mood_tokens = music_library._expand_query_tokens(mood) if mood else set()
    mode = _active_context_mode(context_mode)
    mode_tags = _MODE_BOOST_TAGS.get(mode, set())
    bucket = time_bucket(datetime.fromtimestamp(ts))
    bucket_tags = _BUCKET_BOOST_TAGS.get(bucket, set())
    mem_tokens = _semantic_music_priors()
    pl_tokens = _playlist_priors()
    lang = _stt_language()
    indian_locale_prior = lang.endswith("-in") or lang.startswith("hi")

    fresh: List[Tuple[float, Dict[str, Any]]] = []
    cooled: List[Tuple[float, Dict[str, Any]]] = []

    for item in candidates:
        tid = item["trackId"]
        tags = {str(t).lower() for t in (item.get("tags") or [])}
        title_tokens = set(re.findall(r"[a-z0-9-]+", f"{item.get('title', '')} {item.get('artist', '')} {item.get('genre', '')}".lower()))
        all_tokens = tags | title_tokens

        score = 1.0 if item.get("offline") else 0.3

        # 1. Explicit mood / query match
        if mood_tokens:
            overlap = len(mood_tokens & all_tokens)
            score += overlap * 6.0
            for mt in mood_tokens:
                if len(mt) >= 4 and any(mt in at or at in mt for at in all_tokens):
                    score += 2.5

        # 2. Learned SQLite taste profile weights
        score += weights.get(f"track:{tid}", 0.0) * 1.4
        art_low = str(item.get("artist") or "").strip().lower()
        if art_low:
            score += weights.get(f"artist:{art_low}", 0.0) * 1.1
        gen_low = str(item.get("genre") or "").strip().lower()
        if gen_low:
            score += weights.get(f"genre:{gen_low}", 0.0) * 1.0
        reg_item = str(item.get("region") or "intl").lower()
        score += weights.get(f"region:{reg_item}", 0.0) * 0.6
        for t in tags:
            score += weights.get(f"tag:{t}", 0.0) * 0.7
            score += weights.get(f"bucket:{bucket}:{t}", 0.0) * 0.5
        if tid in liked:
            score += 4.0

        # 3. Context mode + time-of-day bucket
        if mode_tags:
            score += len(mode_tags & all_tokens) * 2.2
        score += len(bucket_tags & all_tokens) * 1.2

        # 4. Cold-start priors (semantic memory + playlists + locale)
        if mem_tokens:
            score += len(mem_tokens & all_tokens) * 1.5
        if pl_tokens:
            score += len(pl_tokens & all_tokens) * 0.8
        if reg == "all" and not mood_tokens and indian_locale_prior and reg_item == "indian":
            score += 0.9

        # 5. 6h repeat cooldown check
        lp = last_played.get(tid, 0.0)
        in_cooldown = lp > 0.0 and (ts - lp) < COOLDOWN_SECONDS
        enriched = dict(item)
        enriched["score"] = round(score, 3)
        enriched["liked"] = tid in liked
        enriched["cooldown"] = in_cooldown
        if in_cooldown:
            # Older plays rank ahead of brand-new plays if we must fall back
            cooled.append((score - 50.0 - max(0.0, COOLDOWN_SECONDS - (ts - lp)) / 3600.0, enriched))
        else:
            fresh.append((score, enriched))

    fresh.sort(key=lambda pair: pair[0], reverse=True)
    cooled.sort(key=lambda pair: pair[0], reverse=True)
    ordered = [item for _, item in fresh]
    if not ordered:
        ordered = [item for _, item in cooled]
    return ordered[:lim]


def pick_generic_query(region: str = "all", context_mode: str = "") -> str:
    """Pick a personalized, non-disliked, cooldown-aware query for generic music commands."""
    recs = recommend_tracks(mood="", region=region, limit=3, context_mode=context_mode)
    if recs:
        top = recs[0]
        return str(top.get("title") or "lofi focus")
    mode = _active_context_mode(context_mode)
    if mode in ("study", "focus"):
        return "lofi focus"
    if mode in ("dev", "ctf"):
        return "synthwave"
    if mode == "morning":
        return "upbeat music"
    return "lofi chill"
