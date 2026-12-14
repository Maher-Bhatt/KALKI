"""Your music library by voice: liked songs, playlists by name, "what was that song?", the queue.

Data comes from what KALKI already keeps: likes and play history in SQLite (`music_history`,
written by music_taste for KALKI Music and for songs heard in Spotify, Apple Music and other
players) and playlists in playlists.json (orchestrator). Commands work in English, Hinglish and
Hindi and are matched before the general "play <anything>" rule, so "play my liked songs" isn't
searched for as a song title.
"""
from __future__ import annotations

import re
import time
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Tuple

import db

Reply = Optional[Tuple[bool, str]]


# ── Reading the library ─────────────────────────────────────────────────────────────────────

def _video_from_track_id(tid: str) -> str:
    return tid[3:] if tid.startswith("yt-") and len(tid) == 14 else ""


def liked_tracks(limit: int = 50) -> List[Dict[str, Any]]:
    """Songs whose latest thumbs is up, newest like first."""
    try:
        with db.connect() as conn:
            rows = conn.execute(
                """
                SELECT h.track_id, h.title, h.artist, h.feedback, h.created_at,
                       (SELECT video_id FROM music_history v
                         WHERE v.track_id = h.track_id AND v.video_id != '' ORDER BY v.id DESC LIMIT 1) AS vid
                  FROM music_history h
                 WHERE h.id IN (SELECT MAX(id) FROM music_history
                                 WHERE event_type IN ('like', 'dislike', 'feedback_clear') GROUP BY track_id)
                 ORDER BY h.created_at DESC
                """
            ).fetchall()
    except Exception:
        return []
    out = []
    for r in rows:
        if int(r["feedback"] or 0) <= 0:
            continue
        tid = str(r["track_id"])
        vid = str(r["vid"] or "") or _video_from_track_id(tid)
        out.append({"trackId": tid if tid.startswith(("local:", "radio:", "yt-")) else "",
                    "videoId": vid, "title": r["title"], "artist": r["artist"], "likedAt": r["created_at"]})
        if len(out) >= limit:
            break
    return out


def recent_tracks(limit: int = 10, within_s: float = 24 * 3600) -> List[Dict[str, Any]]:
    """Songs that started playing recently (any player), newest first, each once."""
    cutoff = time.time() - within_s
    try:
        with db.connect() as conn:
            rows = conn.execute(
                "SELECT track_id, video_id, title, artist, source, created_at FROM music_history "
                "WHERE event_type = 'start' AND created_at >= ? ORDER BY id DESC LIMIT 200",
                (cutoff,),
            ).fetchall()
    except Exception:
        return []
    seen, out = set(), []
    for r in rows:
        key = (str(r["title"]).lower(), str(r["artist"]).lower())
        if key in seen:
            continue
        seen.add(key)
        tid = str(r["track_id"])
        out.append({"trackId": tid if tid.startswith(("local:", "radio:", "yt-")) else "",
                    "videoId": str(r["video_id"] or "") or _video_from_track_id(tid),
                    "title": r["title"], "artist": r["artist"], "source": r["source"], "playedAt": r["created_at"]})
        if len(out) >= limit:
            break
    return out


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9ऀ-ॿ ]+", " ", str(s or "").lower()).strip()


def find_playlist(name: str, playlists: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """The playlist you mean by `name`: exact title, then a title containing it, then shared words."""
    want = _norm(name)
    if not want:
        return None
    for p in playlists:
        if _norm(p.get("title", "")) == want:
            return p
    for p in playlists:
        if want in _norm(p.get("title", "")):
            return p
    words = {w for w in want.split() if len(w) > 2}
    best, score = None, 0
    for p in playlists:
        hit = len(words & set(_norm(p.get("title", "")).split()))
        if hit > score:
            best, score = p, hit
    return best


# ── Voice phrases ───────────────────────────────────────────────────────────────────────────

_PLAY_LIKED = re.compile(
    r"^(?:play|put on|shuffle)\s+(?:my\s+|the\s+)?(?:liked|favou?rite|loved)\s+(?:songs|music|tracks|ones)$|"
    r"^(?:meri|mere|apni|apne)\s+(?:pasand\s+ke|pasandida|favourite|favorite|liked)\s+(?:gaane|gane|songs)"
    r"(?:\s+(?:chalao|bajao|lagao|sunao|play karo))?$|"
    r"^(?:मेरे\s+)?(?:पसंदीदा|पसंद\s+के)\s+गाने(?:\s+(?:चलाओ|बजाओ|लगाओ|सुनाओ))?$")
_LIKE = re.compile(
    r"^(?:like|love|heart)\s+(?:this|it|this song|this one|the song)$|^i\s+(?:like|love)\s+(?:this|this song|it)$|"
    r"^(?:add|save)\s+(?:this|it|this song)\s+to\s+(?:my\s+)?(?:liked|favou?rites?)(?:\s+songs)?$|"
    r"^(?:ye|yeh|is)\s+(?:gaana|gana|song)\s+(?:pasand\s+(?:hai|aaya|karo)|like\s+karo|accha\s+hai)$|"
    r"^(?:ये|इस)\s+गाना\s+(?:पसंद\s+(?:है|आया|करो)|लाइक\s+करो)$")
_ADD_TO = re.compile(
    r"^(?:add|save|put)\s+(?:this|it|that|this song|the song|this track)\s+(?:to|in|into|on)\s+(?:my\s+|the\s+)?(.+?)(?:\s+playlist)?$|"
    r"^(?:ise|isko|ye\s+gaana|yeh\s+gaana|ye\s+song)\s+(?:meri\s+|mere\s+)?(.+?)\s+playlist\s+(?:me|mein|main)\s+"
    r"(?:daalo|daal\s+do|dalo|add\s+karo|add\s+kar\s+do|save\s+karo)$|"
    r"^(?:इसे|इसको|ये\s+गाना)\s+(?:मेरी\s+)?(.+?)\s+(?:प्लेलिस्ट|playlist)\s+में\s+(?:डालो|डाल\s+दो|जोड़ो|जोड़\s+दो)$")
_PLAY_PLAYLIST = re.compile(
    r"^(?:play|put on|start)\s+(?:my\s+|the\s+)?(.+?)\s+playlist$|"
    r"^(?:meri\s+)?(.+?)\s+playlist\s+(?:chalao|bajao|lagao|play\s+karo)$|"
    r"^(?:मेरी\s+)?(.+?)\s+(?:प्लेलिस्ट|playlist)\s+(?:चलाओ|बजाओ|लगाओ)$")
_EARLIER = re.compile(
    r"^(?:what|which)(?:'s|\s+was|\s+is)?\s+(?:that|the)\s+(?:song|track)\s+(?:from\s+)?(?:earlier|before|just now|a while ago|today)$|"
    r"^(?:what|which)\s+(?:song|track)\s+(?:was\s+)?(?:that|playing|on)\s+(?:earlier|before|just now|a while ago)$|"
    r"^(?:what|which)\s+(?:was|were)\s+(?:the\s+)?(?:last|previous|earlier)\s+(?:song|songs|track|tracks)(?:\s+(?:i\s+)?(?:played|heard|you played))?$|"
    r"^(?:what|which)\s+songs?\s+(?:did\s+i|have\s+i)\s+(?:play|played|listen to|listened to|hear|heard)\s+(?:earlier|today|before)$|"
    r"^(?:pehle|pahle|abhi)\s+(?:wala|jo|kaun\s*sa|konsa)\s+(?:gaana|gana|song)\s+(?:baja\s+tha\s+)?(?:wo\s+|vo\s+)?(?:kaun\s*sa|konsa)?\s*(?:tha|baja\s+tha)$|"
    r"^(?:pichla|pichhla)\s+(?:gaana|gana|song)\s+(?:kaun\s*sa|konsa)\s+tha$|"
    r"^(?:पहले|पिछला)\s+(?:वाला\s+)?(?:कौन\s*सा\s+)?गाना\s+(?:कौन\s*सा\s+)?(?:था|बजा\s+था)$")
_QUEUE = re.compile(
    r"^(?:what(?:'s|\s+is)\s+(?:up\s+)?next\s+in\s+(?:the\s+)?queue|what(?:'s|\s+is)\s+in\s+(?:the|my)\s+queue|"
    r"(?:show|read)\s+(?:me\s+)?(?:the|my)\s+queue|what\s+(?:song|track)\s+is\s+next|what(?:'s|\s+is)\s+the\s+next\s+song|up\s+next|"
    r"(?:agla|aage)\s+(?:kaun\s*sa|konsa)\s+(?:gaana|gana|song)\s+(?:hai|aayega|baj(?:ega|e?ga))|अगला\s+गाना\s+कौन\s*सा\s+है)$")


def _when(ts: float) -> str:
    try:
        mins = int((time.time() - float(ts)) // 60)
    except Exception:
        return ""
    if mins < 2:
        return "just now"
    if mins < 60:
        return f"{mins} minutes ago"
    return "at " + datetime.fromtimestamp(float(ts)).strftime("%I:%M %p").lstrip("0")


def _song(t: Dict[str, Any]) -> str:
    return f"{t['title']} by {t['artist']}" if t.get("artist") and t["artist"] not in ("KALKI Music", "Unknown") else str(t["title"])


def library_command(t: str, deps: Dict[str, Callable[..., Any]]) -> Reply:
    """deps: now_playing() -> dict, play_list(tracks, start) -> dict, playlists() -> list,
    save_playlists(list), resolve(query) -> track dict, set_feedback(track_id, fb, title=, artist=),
    queue() -> {"queue", "queueIndex"}."""
    t = re.sub(r"\s+", " ", (t or "").strip().lower()).rstrip(" .!?")
    t = re.sub(r"^(?:(?:hey|ok|okay)\s+)?(?:kalki[\s,]+)?(?:please\s+|can you\s+|could you\s+)*", "", t).strip()
    t = re.sub(r"\s+(?:please|for me|na|yaar)$", "", t).strip()
    if not t:
        return None

    if _PLAY_LIKED.match(t):
        liked = liked_tracks()
        if not liked:
            return True, "You haven't liked any songs yet. Say \"like this\" while one plays, or tap the thumbs up on the Music page."
        result = deps["play_list"](liked, 0)
        if not result.get("ok"):
            return True, result.get("error") or "I couldn't start your liked songs."
        return True, f"Playing your {len(liked)} liked song{'s' if len(liked) != 1 else ''}, starting with {_song(liked[0])}."

    if _LIKE.match(t):
        now = deps["now_playing"]() or {}
        if not now.get("title") or now.get("title") in ("Unknown", "Nothing playing"):
            return True, "Nothing is playing, so there's nothing to like yet."
        tid = now.get("trackId") or (f"yt-{now['videoId']}" if now.get("videoId") else "") or \
            f"ext:{str(now.get('source') or 'player').lower().replace(' ', '_')}:{now['title'].lower()[:60]}:{str(now.get('artist') or '').lower()[:40]}"
        deps["set_feedback"](tid, 1, title=now["title"], artist=now.get("artist") or "")
        return True, f"Added {_song({'title': now['title'], 'artist': now.get('artist') or ''})} to your liked songs."

    m = _ADD_TO.match(t)
    if m:
        name = next(g for g in m.groups() if g).strip()
        name = re.sub(r"\s+playlist$", "", name).strip()
        if name in ("liked", "liked songs", "favourites", "favorites"):
            return library_command("like this", deps)
        now = deps["now_playing"]() or {}
        if not now.get("title") or now.get("title") in ("Unknown", "Nothing playing"):
            return True, "Nothing is playing, so I don't know which song to add."
        playlists = deps["playlists"]()
        target = find_playlist(name, playlists)
        created = False
        if target is None:
            target = {"id": f"pl-{int(time.time() * 1000)}", "title": name.title()[:60], "provider": "kalki", "sourceUrl": "", "tracks": []}
            playlists.append(target)
            created = True
        tracks = target.setdefault("tracks", [])
        if any(str(x.get("title", "")).lower() == now["title"].lower() for x in tracks):
            return True, f"{now['title']} is already in {target['title']}."
        entry = {"id": f"tr-{int(time.time() * 1000)}", "title": now["title"], "artist": now.get("artist") or "",
                 "videoId": now.get("videoId") or "", "trackId": now.get("trackId") or ""}
        if not entry["videoId"] and not str(entry["trackId"]).startswith(("local:", "radio:")):
            try:
                found = deps["resolve"](f"{entry['title']} {entry['artist']}".strip()) or {}
                entry["videoId"] = found.get("videoId") or ""
            except (OSError, ValueError, RuntimeError) as exc:
                import logging
                logging.getLogger(__name__).debug("Playlist track resolution deferred: %s", exc)  # kept by name; it's looked up when the playlist plays
        tracks.append(entry)
        deps["save_playlists"](playlists)
        made = f"I made a new playlist called {target['title']} and added" if created else "Added"
        return True, f"{made} {_song(entry)}{' to it' if created else ' to ' + target['title']}."

    m = _PLAY_PLAYLIST.match(t)
    if m:
        name = next(g for g in m.groups() if g).strip()
        if name in ("liked", "liked songs", "favourite", "favorite"):
            return library_command("play my liked songs", deps)
        target = find_playlist(name, deps["playlists"]())
        if target is None:
            return None  # not one of yours: let the normal "play ..." search handle it
        if not target.get("tracks"):
            return True, f"{target['title']} is empty. Say \"add this to {target['title']}\" while a song plays."
        result = deps["play_list"](target["tracks"], 0)
        if not result.get("ok"):
            return True, result.get("error") or f"I couldn't start {target['title']}."
        return True, f"Playing {target['title']} ({len(target['tracks'])} songs)."

    if _EARLIER.match(t):
        now = deps["now_playing"]() or {}
        current = str(now.get("title") or "").lower()
        earlier = [x for x in recent_tracks(6) if str(x["title"]).lower() != current]
        if not earlier:
            return True, "I don't have any songs from earlier today."
        first = earlier[0]
        reply = f"That was {_song(first)}, {_when(first['playedAt'])}."
        if len(earlier) > 1:
            reply += " Before that: " + ", ".join(_song(x) for x in earlier[1:3]) + "."
        return True, reply + " Say \"play it\" on the Music page's history to hear one again."

    if _QUEUE.match(t):
        q = deps["queue"]() or {}
        items, idx = q.get("queue") or [], int(q.get("queueIndex") or 0)
        upcoming = items[idx + 1: idx + 4]
        if not items:
            return True, "The queue is empty. Play a playlist or your liked songs to fill it."
        if not upcoming:
            return True, f"{_song(items[idx])} is the last song in the queue."
        return True, "Up next: " + ", then ".join(_song(x) for x in upcoming) + "."
    return None
