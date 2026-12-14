"""Synced lyrics from LRCLIB (free, no key, community-run), cached on this PC.

Only the track title, artist and length are sent to lrclib.net, and only when the person has
lyrics turned on. Results (including "no lyrics found") are cached so a song is looked up once.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request
from typing import Dict, List, Optional

API = "https://lrclib.net/api/get"
_USER_AGENT = "KALKI-desktop (https://www.getkalki.xyz)"
_MISS_TTL = 7 * 24 * 3600  # look again a week after a miss
_lock = threading.Lock()
_dir: Optional[str] = None
_LRC_LINE = re.compile(r"^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\](.*)$")


def configure(data_dir: str) -> None:
    global _dir
    _dir = os.path.join(data_dir, "lyrics_cache")


def parse_lrc(text: str) -> List[Dict]:
    """'[01:02.50] line' rows -> [{"t": 62.5, "line": "line"}], sorted, blank lines kept as breaks."""
    out = []
    for raw in str(text or "").splitlines():
        m = _LRC_LINE.match(raw.strip())
        if not m:
            continue
        frac = m.group(3) or "0"
        t = int(m.group(1)) * 60 + int(m.group(2)) + int(frac) / (10 ** len(frac))
        out.append({"t": round(t, 2), "line": m.group(4).strip()})
    out.sort(key=lambda r: r["t"])
    return out


def _key(title: str, artist: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "-", f"{artist}--{title}".lower()).strip("-")
    return clean[:120] or "unknown"


def _clean_title(title: str) -> str:
    """Drop the noise players add: "(Official Video)", "[Lyrics]", "- Remastered 2011"."""
    t = re.sub(r"\s*[\(\[][^\)\]]*(official|video|lyrics?|audio|visualizer|remaster|hd|4k)[^\)\]]*[\)\]]", "", title, flags=re.I)
    t = re.sub(r"\s+-\s+(remaster(ed)?|live|radio edit).*$", "", t, flags=re.I)
    return t.strip()


def _fetch(title: str, artist: str, duration: float) -> Optional[Dict]:
    params = {"track_name": title, "artist_name": artist}
    if duration and duration > 0:
        params["duration"] = str(int(round(duration)))
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(params), headers={"User-Agent": _USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read(512 * 1024).decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    if not isinstance(data, dict):
        return None
    return data


def get(title: str, artist: str = "", duration: float = 0.0, fetch=_fetch) -> Dict:
    """{"ok", "synced": [{t, line}], "plain": str, "source"} for the track; empty lists if none."""
    title = _clean_title(str(title or "").strip())[:200]
    artist = str(artist or "").strip()[:200]
    empty = {"ok": True, "synced": [], "plain": "", "source": ""}
    if not title or title.lower() in ("unknown", "nothing playing"):
        return empty
    key = _key(title, artist)
    path = os.path.join(_dir, key + ".json") if _dir else None
    with _lock:
        if path and os.path.isfile(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    cached = json.load(f)
                if cached.get("found") or time.time() - float(cached.get("at", 0)) < _MISS_TTL:
                    return {"ok": True, "synced": cached.get("synced", []), "plain": cached.get("plain", ""), "source": cached.get("source", "")}
            except (OSError, ValueError, KeyError) as exc:
                import logging
                logging.getLogger(__name__).debug("Lyrics cache read skipped: %s", exc)
    try:
        data = fetch(title, artist, duration)
    except Exception as e:
        return {**empty, "ok": False, "error": f"lyrics service unreachable ({type(e).__name__})"}
    synced = parse_lrc((data or {}).get("syncedLyrics") or "")
    plain = str((data or {}).get("plainLyrics") or "")[:20000]
    result = {"found": bool(synced or plain), "at": time.time(), "synced": synced, "plain": plain,
              "source": "LRCLIB" if (synced or plain) else ""}
    if path:
        with _lock:
            os.makedirs(_dir, exist_ok=True)
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(result, f)
            os.replace(tmp, path)
    return {"ok": True, "synced": synced, "plain": plain, "source": result["source"]}


def line_at(synced: List[Dict], position: float) -> str:
    """The lyric line being sung at `position` seconds."""
    current = ""
    for row in synced:
        if row["t"] <= position:
            current = row["line"]
        else:
            break
    return current
