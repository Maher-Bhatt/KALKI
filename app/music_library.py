"""Offline-capable music library for KALKI (Tier 1 bundled + Tier 2 packs).

Tier 1 bundled tracks live under ``app/assets/music/`` (resolved through
``runtime_paths.prepare_runtime().app_root`` in both source and packaged builds).
Tier 2 downloadable packs live under ``%APPDATA%\\KALKI\\data\\music_packs\\``
(or ``KALKI_SANDBOX_DATA_DIR\\music_packs\\`` when sandboxed) with strict
path-traversal containment.
"""

from __future__ import annotations

import json
import os
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

import runtime_paths

_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,96}$")
_SAFE_PACK_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,64}$")

_MIME_BY_EXT = {
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
}

_SYNONYMS: Dict[str, List[str]] = {
    "synthwave": ["synth", "retro", "cyber", "coding", "dev"],
    "lofi": ["lo-fi", "chill", "study", "beats", "focus"],
    "lo-fi": ["lofi", "chill", "study", "beats"],
    "workout": ["energy", "upbeat", "electronic", "rhythm", "tabla"],
    "gym": ["workout", "energy", "upbeat", "electronic"],
    "hindi": ["indian", "bollywood", "sufi", "bansuri", "raag", "raga"],
    "bollywood": ["hindi", "indian", "sufi", "acoustic"],
    "raga": ["raag", "indian", "sitar", "tanpura", "classical", "yaman"],
    "raag": ["raga", "indian", "sitar", "tanpura", "classical"],
    "sitar": ["raga", "raag", "indian", "classical", "yaman"],
    "bansuri": ["flute", "indian", "hindi", "lofi"],
    "flute": ["bansuri", "indian", "calm"],
    "sufi": ["indian", "hindi", "acoustic", "chill", "bollywood"],
    "tabla": ["indian", "rhythm", "focus", "energy"],
    "jazz": ["piano", "rain", "ambient", "calm"],
    "piano": ["jazz", "rain", "ambient", "calm"],
    "rain": ["ambient", "piano", "jazz", "calm", "sleep"],
    "study": ["lofi", "focus", "calm", "bansuri"],
    "focus": ["lofi", "synth", "ambient", "study", "tabla"],
    "morning": ["upbeat", "energy", "electronic", "tabla"],
    "evening": ["chill", "sufi", "jazz", "piano", "raga", "calm"],
}


def _safe_join(root_dir: str, rel_path: str) -> Optional[str]:
    """Resolve ``rel_path`` strictly inside ``root_dir`` or return None on traversal."""
    clean_rel = str(rel_path or "").strip().replace("\\", "/")
    if not clean_rel or clean_rel.startswith("/") or ":" in clean_rel:
        return None
    parts = [p for p in clean_rel.split("/") if p]
    if not parts or any(p in (".", "..") for p in parts):
        return None
    root_real = os.path.realpath(root_dir)
    target_real = os.path.realpath(os.path.join(root_real, *parts))
    try:
        if os.path.commonpath([root_real, target_real]) != root_real:
            return None
    except ValueError:
        return None
    if target_real == root_real:
        return None
    return target_real


def bundled_music_dir() -> str:
    """Locate Tier 1 bundled ``assets/music`` directory via runtime_paths."""
    try:
        app_root = runtime_paths.prepare_runtime().app_root
    except Exception:
        app_root = os.path.dirname(os.path.abspath(__file__))

    candidates = [
        os.path.join(app_root, "assets", "music"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "music"),
        os.path.join(app_root, "app", "assets", "music"),
    ]
    for cand in candidates:
        if os.path.isfile(os.path.join(cand, "catalog.json")):
            return cand
    return candidates[1]


def packs_dir() -> str:
    """Writable Tier 2 music packs root under %APPDATA%\\KALKI\\data\\music_packs."""
    sandbox = os.environ.get("KALKI_SANDBOX_DATA_DIR", "").strip()
    if sandbox:
        return os.path.join(os.path.abspath(sandbox), "music_packs")
    try:
        user_root = runtime_paths.prepare_runtime().user_data_dir
    except Exception:
        base = os.environ.get("APPDATA") or os.path.expanduser("~/.local/share")
        user_root = os.path.join(base, "KALKI")
    return os.path.join(user_root, "data", "music_packs")


def _load_catalog() -> Dict[str, Any]:
    root = bundled_music_dir()
    cat_path = _safe_join(root, "catalog.json")
    if not cat_path or not os.path.isfile(cat_path):
        return {"version": 1, "tracks": [], "packs": []}
    try:
        with open(cat_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            return data
    except Exception as exc:
        _ = exc
    return {"version": 1, "tracks": [], "packs": []}


def _tier2_tracks() -> List[Dict[str, Any]]:
    base = packs_dir()
    if not os.path.isdir(base):
        return []
    out: List[Dict[str, Any]] = []
    try:
        for entry in sorted(os.listdir(base)):
            if not _SAFE_PACK_ID_RE.fullmatch(entry):
                continue
            pack_root = _safe_join(base, entry)
            if not pack_root or not os.path.isdir(pack_root):
                continue
            manifest_path = _safe_join(pack_root, "manifest.json")
            if not manifest_path or not os.path.isfile(manifest_path):
                continue
            try:
                with open(manifest_path, "r", encoding="utf-8") as fh:
                    manifest = json.load(fh)
            except Exception:
                continue
            for item in (manifest or {}).get("tracks") or []:
                if not isinstance(item, dict):
                    continue
                tid = str(item.get("trackId") or item.get("id") or "").strip()
                rel = str(item.get("file") or "").strip()
                resolved = _safe_join(pack_root, rel) if rel else None
                if not tid or not _SAFE_ID_RE.fullmatch(tid) or not resolved or not os.path.isfile(resolved):
                    continue
                ext = os.path.splitext(resolved)[1].lower()
                out.append({
                    "id": tid,
                    "trackId": tid,
                    "title": str(item.get("title") or tid),
                    "artist": str(item.get("artist") or "KALKI Pack"),
                    "region": str(item.get("region") or manifest.get("region") or "intl").lower(),
                    "genre": str(item.get("genre") or "ambient"),
                    "tags": [str(t).lower() for t in (item.get("tags") or [])],
                    "durationSec": float(item.get("durationSec") or 0.0),
                    "bpm": int(item.get("bpm") or 0),
                    "file": rel,
                    "localPath": resolved,
                    "mime": str(item.get("mime") or _MIME_BY_EXT.get(ext, "audio/mpeg")),
                    "offline": True,
                    "tier": 2,
                    "packId": entry,
                })
    except OSError:
        return []
    return out


def _tier1_tracks() -> List[Dict[str, Any]]:
    root = bundled_music_dir()
    catalog = _load_catalog()
    out: List[Dict[str, Any]] = []
    for item in catalog.get("tracks") or []:
        if not isinstance(item, dict):
            continue
        tid = str(item.get("trackId") or item.get("id") or "").strip()
        rel = str(item.get("file") or "").strip()
        resolved = _safe_join(root, rel) if rel else None
        if not tid or not _SAFE_ID_RE.fullmatch(tid):
            continue
        available = bool(resolved and os.path.isfile(resolved))
        ext = os.path.splitext(rel)[1].lower()
        out.append({
            "id": tid,
            "trackId": tid,
            "title": str(item.get("title") or tid),
            "artist": str(item.get("artist") or "KALKI Studio"),
            "region": str(item.get("region") or "intl").lower(),
            "genre": str(item.get("genre") or "ambient"),
            "tags": [str(t).lower() for t in (item.get("tags") or [])],
            "durationSec": float(item.get("durationSec") or 0.0),
            "bpm": int(item.get("bpm") or 0),
            "file": rel,
            "sourceUrl": str(item.get("source") or ""),
            "license": str(item.get("license") or ""),
            "licenseUrl": str(item.get("licenseUrl") or ""),
            "audioPolicy": str(item.get("audioPolicy") or ""),
            "localPath": resolved if available else "",
            "mime": str(item.get("mime") or _MIME_BY_EXT.get(ext, "audio/mpeg")),
            "offline": available,
            "tier": 1,
        })
    return out


def list_stations(region: str = "all", offline_only: bool = False) -> List[Dict[str, Any]]:
    """List curated music stations/tracks filtered by region ('all'|'intl'|'indian') and offline availability."""
    reg = str(region or "all").strip().lower()
    if reg not in ("all", "intl", "indian"):
        reg = "all"

    items = _tier1_tracks() + _tier2_tracks()
    if reg != "all":
        items = [it for it in items if it.get("region") == reg]
    if offline_only:
        items = [it for it in items if it.get("offline") and it.get("localPath")]
    return items


def resolve_local_track(track_id: str) -> Optional[Dict[str, Any]]:
    """Resolve a ``local:...`` track ID safely to an existing local audio file."""
    tid = str(track_id or "").strip()
    if not tid or not _SAFE_ID_RE.fullmatch(tid) or ".." in tid or "/" in tid or "\\" in tid:
        return None
    for item in list_stations(region="all", offline_only=True):
        if item["trackId"] == tid:
            local_path = item.get("localPath") or ""
            if local_path and os.path.isfile(local_path):
                return {
                    "trackId": tid,
                    "title": item["title"],
                    "artist": item["artist"],
                    "region": item["region"],
                    "genre": item["genre"],
                    "tags": list(item.get("tags") or []),
                    "durationSec": item.get("durationSec", 0.0),
                    "localPath": local_path,
                    "mime": item.get("mime") or "audio/mpeg",
                    "sourceUrl": item.get("sourceUrl") or "",
                    "license": item.get("license") or "",
                    "licenseUrl": item.get("licenseUrl") or "",
                    "audioPolicy": item.get("audioPolicy") or "",
                    "source": "offline",
                    "offline": True,
                }
    return None


def _expand_query_tokens(query: str) -> set[str]:
    base = set(re.findall(r"[a-z0-9-]+", str(query or "").lower()))
    expanded = set(base)
    for tok in base:
        for syn in _SYNONYMS.get(tok, ()):
            expanded.add(syn)
    return expanded


def find_matching_offline_track(query: str = "", region: str = "all") -> Optional[Dict[str, Any]]:
    """Find the best offline ``local:...`` track matching a mood/query/region."""
    candidates = list_stations(region=region, offline_only=True)
    if not candidates and region != "all":
        candidates = list_stations(region="all", offline_only=True)
    if not candidates:
        return None

    tokens = _expand_query_tokens(query)
    if not tokens:
        return candidates[0]

    best_score = -1.0
    best = candidates[0]
    for item in candidates:
        item_tokens = set(item.get("tags") or [])
        item_tokens.update(re.findall(r"[a-z0-9-]+", f"{item['title']} {item['genre']} {item['region']}".lower()))
        score = float(len(tokens & item_tokens) * 3)
        for qtok in tokens:
            if len(qtok) >= 4 and any(qtok in itok or itok in qtok for itok in item_tokens):
                score += 1.5
        if score > best_score:
            best_score = score
            best = item
    return best


def list_packs() -> List[Dict[str, Any]]:
    """List Tier 2 optional downloadable packs and their local install status."""
    catalog = _load_catalog()
    base = packs_dir()
    installed_ids = set()
    if os.path.isdir(base):
        for entry in os.listdir(base):
            if _SAFE_PACK_ID_RE.fullmatch(entry):
                manifest = _safe_join(base, f"{entry}/manifest.json")
                if manifest and os.path.isfile(manifest):
                    installed_ids.add(entry)
    out: List[Dict[str, Any]] = []
    for pack in catalog.get("packs") or []:
        if not isinstance(pack, dict):
            continue
        pid = str(pack.get("id") or "").strip()
        if not pid or not _SAFE_PACK_ID_RE.fullmatch(pid):
            continue
        out.append({
            "id": pid,
            "title": str(pack.get("title") or pid),
            "region": str(pack.get("region") or "intl"),
            "description": str(pack.get("description") or ""),
            "sizeMb": float(pack.get("sizeMb") or 0.0),
            "installed": pid in installed_ids,
            "downloadAvailable": bool(str(pack.get("manifestUrl") or "").startswith("https://")),
        })
    return out


def download_pack(pack_id: str) -> Dict[str, Any]:
    """Download a Tier 2 pack manifest and audio files into %APPDATA%\\KALKI\\data\\music_packs\\ safely."""
    pid = str(pack_id or "").strip()
    if not pid or not _SAFE_PACK_ID_RE.fullmatch(pid):
        return {"ok": False, "error": "Invalid pack ID."}

    catalog = _load_catalog()
    pack = next((p for p in (catalog.get("packs") or []) if isinstance(p, dict) and str(p.get("id") or "") == pid), None)
    if pack is None:
        return {"ok": False, "error": f"Unknown pack: {pid}"}

    manifest_url = str(pack.get("manifestUrl") or "").strip()
    parsed = urllib.parse.urlparse(manifest_url)
    if parsed.scheme != "https" or not parsed.netloc:
        return {"ok": False, "error": "Pack download URL is not configured for this build."}

    base = packs_dir()
    os.makedirs(base, exist_ok=True)
    pack_root = _safe_join(base, pid)
    if not pack_root:
        return {"ok": False, "error": "Unsafe pack destination."}

    try:
        req = urllib.request.Request(manifest_url, headers={"User-Agent": "KALKI-Desktop/2.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw_manifest = resp.read(2_000_000).decode("utf-8")
        manifest = json.loads(raw_manifest)
        if not isinstance(manifest, dict) or not isinstance(manifest.get("tracks"), list):
            return {"ok": False, "error": "Invalid pack manifest format."}
    except Exception as exc:
        return {"ok": False, "error": f"Failed to fetch pack manifest: {exc}"}

    os.makedirs(pack_root, exist_ok=True)
    saved_tracks: List[Dict[str, Any]] = []
    for item in manifest["tracks"][:25]:
        if not isinstance(item, dict):
            continue
        rel_file = str(item.get("file") or "").strip()
        src_url = str(item.get("url") or "").strip()
        tid = str(item.get("trackId") or item.get("id") or "").strip()
        dest_file = _safe_join(pack_root, rel_file)
        src_parsed = urllib.parse.urlparse(src_url)
        if not dest_file or not tid or not _SAFE_ID_RE.fullmatch(tid) or src_parsed.scheme != "https":
            continue
        os.makedirs(os.path.dirname(dest_file), exist_ok=True)
        try:
            freq = urllib.request.Request(src_url, headers={"User-Agent": "KALKI-Desktop/2.0"})
            with urllib.request.urlopen(freq, timeout=30) as fresp:
                data = fresp.read(20_000_000)
            with open(dest_file, "wb") as out_f:
                out_f.write(data)
            saved_tracks.append(item)
        except Exception:
            continue

    manifest_dest = _safe_join(pack_root, "manifest.json")
    if not manifest_dest:
        return {"ok": False, "error": "Unsafe manifest path."}
    with open(manifest_dest, "w", encoding="utf-8") as mf:
        json.dump({**manifest, "tracks": saved_tracks}, mf, indent=2)
    return {"ok": True, "packId": pid, "tracksInstalled": len(saved_tracks)}
