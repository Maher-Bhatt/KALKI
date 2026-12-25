"""Safe Known-Folder resolution, bounded fuzzy search, and non-executable OS file opening."""

from __future__ import annotations

import ctypes
from difflib import SequenceMatcher
import os
import re
import subprocess
import sys
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

import config
import tool_policy

# Safe non-executable extensions that may be opened directly via Windows Shell.
# Intentionally excludes executables, scripts, shortcuts (.lnk/.url/.scf), HTML/SVG,
# macro-enabled Office docs, disk images, and installers.
SAFE_VIDEO_EXTS = frozenset({".mp4", ".mkv", ".mov", ".avi", ".webm", ".m4v", ".wmv", ".flv"})
SAFE_AUDIO_EXTS = frozenset({".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg", ".opus"})
SAFE_IMAGE_EXTS = frozenset({".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".ico"})
SAFE_DOC_EXTS = frozenset({
    ".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx", ".ppt",
    ".odt", ".ods", ".odp", ".rtf", ".txt", ".md", ".csv", ".tsv", ".log",
})
SAFE_ARCHIVE_EXTS = frozenset({".zip", ".rar", ".7z", ".tar", ".gz"})
SAFE_OPEN_EXTS = SAFE_VIDEO_EXTS | SAFE_AUDIO_EXTS | SAFE_IMAGE_EXTS | SAFE_DOC_EXTS | SAFE_ARCHIVE_EXTS

_BLOCKED_EXACT_NAMES = frozenset({
    "api_token.txt",
    "secure_api_vault.json",
    "semantic_memory.json",
    "config.py",
    "user_config.json",
})

_SKIP_DIRS = frozenset({
    ".git", "node_modules", "__pycache__", ".venv", "venv", "$recycle.bin",
    "system volume information", "appdata",
})

_QUERY_STOPWORDS = frozenset({
    "a", "an", "the", "my", "in", "on", "at", "from", "of", "to", "for", "with",
    "section", "folder", "directory", "called", "named", "file", "open", "play",
    "show", "find", "launch", "start", "it", "there", "is", "this", "that",
})

_LATEST_RE = re.compile(r"\b(?:latest|newest|last|most\s+recent|recent)\b", re.I)

_KNOWN_FOLDER_GUIDS: Dict[str, str] = {
    "downloads": "{374DE290-123F-4565-9164-39C4925E467B}",
    "desktop": "{B4BFCC3A-DB2C-424C-B029-7FE99A87C641}",
    "documents": "{FDD39AD0-238F-46AF-ADB4-6C85480369C7}",
    "videos": "{18989B1D-99B5-455B-841C-AB7C74E4DDFC}",
    "pictures": "{33E28130-4E1E-4676-835A-98395C3BC3BB}",
    "music": "{4BD8D571-6D19-48D3-BE97-422220080E43}",
}

DEFAULT_FOLDER_ORDER: Tuple[str, ...] = (
    "downloads", "desktop", "documents", "videos", "pictures", "music",
)

_MAX_DEPTH = 4
_MAX_ENTRIES = 8000
_SCAN_BUDGET_SEC = 0.45


def _sh_known_folder(guid_str: str) -> Optional[str]:
    """Query Win32 SHGetKnownFolderPath with CoTaskMemFree cleanup outside test isolation."""
    if os.name != "nt" or os.environ.get("KALKI_TEST") == "1":
        return None
    try:
        class _GUID(ctypes.Structure):
            _fields_ = [
                ("Data1", ctypes.c_ulong),
                ("Data2", ctypes.c_ushort),
                ("Data3", ctypes.c_ushort),
                ("Data4", ctypes.c_ubyte * 8),
            ]

        ole32 = ctypes.windll.ole32
        shell32 = ctypes.windll.shell32
        ole32.CLSIDFromString.argtypes = [ctypes.c_wchar_p, ctypes.POINTER(_GUID)]
        ole32.CLSIDFromString.restype = ctypes.c_long
        ole32.CoTaskMemFree.argtypes = [ctypes.c_void_p]
        ole32.CoTaskMemFree.restype = None
        shell32.SHGetKnownFolderPath.argtypes = [
            ctypes.POINTER(_GUID), ctypes.c_uint32, ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p),
        ]
        shell32.SHGetKnownFolderPath.restype = ctypes.c_long

        guid = _GUID()
        if ole32.CLSIDFromString(guid_str, ctypes.byref(guid)) != 0:
            return None
        ptr = ctypes.c_void_p()
        hr = shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(ptr))
        try:
            if hr == 0 and ptr.value:
                val = ctypes.wstring_at(ptr.value)
                return os.path.normpath(val) if val else None
        finally:
            if ptr.value:
                ole32.CoTaskMemFree(ptr)
    except Exception:
        return None
    return None


def normalize_folder_name(raw: Optional[str]) -> str:
    low = str(raw or "").strip().lower()
    aliases = {
        "download": "downloads", "downloads": "downloads",
        "desktop": "desktop",
        "document": "documents", "documents": "documents", "docs": "documents",
        "video": "videos", "videos": "videos", "movies": "videos",
        "picture": "pictures", "pictures": "pictures", "photos": "pictures", "images": "pictures",
        "music": "music", "audio": "music", "songs": "music",
        "workspace": "workspace",
    }
    return aliases.get(low, low)


def resolve_known_folder_paths(folder: Optional[str] = None) -> List[Tuple[str, str]]:
    """Return deduplicated existing (folder_key, realpath) roots for Known Folders."""
    key = normalize_folder_name(folder) if folder else ""
    keys: Sequence[str] = (key,) if key in _KNOWN_FOLDER_GUIDS else (
        ("workspace",) if key == "workspace" else DEFAULT_FOLDER_ORDER
    )
    home = os.path.expanduser("~")
    sub_names = {
        "downloads": "Downloads",
        "desktop": "Desktop",
        "documents": "Documents",
        "videos": "Videos",
        "pictures": "Pictures",
        "music": "Music",
    }
    out: List[Tuple[str, str]] = []
    seen: set[str] = set()
    for k in keys:
        candidates: List[str] = []
        if k == "workspace":
            ws = getattr(config, "WORKSPACE_DIR", "")
            if ws:
                candidates.append(ws)
        else:
            sub = sub_names[k]
            win_path = _sh_known_folder(_KNOWN_FOLDER_GUIDS[k])
            if win_path:
                candidates.append(win_path)
            candidates.append(os.path.join(home, "OneDrive", sub))
            candidates.append(os.path.join(home, sub))
        for cand in candidates:
            if not cand or not os.path.isdir(cand) or os.path.islink(cand):
                continue
            rp = os.path.realpath(cand)
            norm_rp = os.path.normcase(rp)
            if norm_rp not in seen:
                seen.add(norm_rp)
                out.append((k, rp))
    return out


def resolve_known_folder(folder: str) -> Optional[str]:
    paths = resolve_known_folder_paths(folder)
    return paths[0][1] if paths else None


def _all_allowed_roots() -> List[Tuple[str, str]]:
    roots = resolve_known_folder_paths(None)
    ws = getattr(config, "WORKSPACE_DIR", "")
    if ws and os.path.isdir(ws) and not os.path.islink(ws):
        rp = os.path.realpath(ws)
        if os.path.normcase(rp) not in {os.path.normcase(r[1]) for r in roots}:
            roots.append(("workspace", rp))
    return roots


def _is_within_root(real_target: str, real_root: str) -> bool:
    try:
        return os.path.commonpath([os.path.normcase(real_target), os.path.normcase(real_root)]) == os.path.normcase(real_root)
    except ValueError:
        return False


def _has_unsafe_path_syntax(path_str: str) -> bool:
    s = str(path_str or "").strip()
    if not s or s.startswith("\\\\") or "\x00" in s:
        return True
    # Reject NTFS Alternate Data Streams (`:` anywhere except drive prefix `C:\`).
    if ":" in s[2:] or (len(s) >= 2 and ":" in s[:2] and not (len(s) >= 2 and s[0].isalpha() and s[1] == ":")):
        return True
    tail = os.path.basename(s.rstrip("\\/"))
    if tail.endswith((".", " ")):
        return True
    return False


def is_sensitive_local_name(name: str) -> bool:
    low = str(name or "").strip().lower()
    if not low or low.startswith(".") or low in _BLOCKED_EXACT_NAMES:
        return True
    return tool_policy.is_sensitive_filename(low)


def is_safe_open_path(path: str) -> Tuple[bool, str]:
    """Verify path is confined inside Known Folders / workspace, non-sensitive, and non-executable."""
    raw = str(path or "").strip()
    if _has_unsafe_path_syntax(raw):
        return False, "Blocked: invalid or unsafe local file path syntax."
    if os.path.islink(raw):
        return False, "Blocked: cannot open symlinked files directly."
    rp = os.path.realpath(raw)
    if not os.path.exists(rp):
        return False, "File or folder not found."
    if not any(_is_within_root(rp, root) for _, root in _all_allowed_roots()):
        return False, "Blocked: target lies outside Downloads, Desktop, Documents, Videos, Pictures, Music, or workspace."
    base = os.path.basename(rp)
    if is_sensitive_local_name(base):
        return False, f"Blocked: '{base}' is protected."
    if os.path.isdir(rp):
        return True, ""
    ext = os.path.splitext(base)[1].lower()
    if ext not in SAFE_OPEN_EXTS:
        return False, f"Blocked: I won't launch executable, script, or shortcut files ('{ext or 'no extension'}') directly."
    return True, ""


def _tokenize(text: str) -> List[str]:
    spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", str(text or ""))
    return [t for t in re.split(r"[^a-z0-9]+", spaced.lower()) if t]


def _query_tokens(query: str) -> Tuple[List[str], bool]:
    raw_toks = _tokenize(query)
    want_latest = bool(_LATEST_RE.search(query or ""))
    filtered = [t for t in raw_toks if t not in _QUERY_STOPWORDS and t not in ("latest", "newest", "last", "most", "recent")]
    if want_latest:
        filtered = [t for t in filtered if t not in ("download", "downloads")]
    if not filtered and not want_latest:
        filtered = [t for t in raw_toks if t not in ("the", "a", "an", "my", "in", "from", "open", "it")]
    return filtered, want_latest


def infer_kind_hint(text: str) -> str:
    low = str(text or "").lower()
    if any(w in low for w in ("video", "reel", "clip", "movie", "mp4", "mkv")):
        return "video"
    if any(w in low for w in ("audio", "song", "mp3", "podcast", "recording")):
        return "audio"
    if any(w in low for w in ("image", "photo", "screenshot", "picture", "png", "jpg")):
        return "image"
    if any(w in low for w in ("pdf", "document", "doc", "spreadsheet", "slides", "report")):
        return "document"
    if "folder" in low or "directory" in low:
        return "folder"
    return ""


def _kind_for_entry(name: str, is_dir: bool) -> Tuple[str, str]:
    if is_dir:
        return "folder", ""
    ext = os.path.splitext(name)[1].lower()
    if ext in SAFE_VIDEO_EXTS:
        return "video", ext
    if ext in SAFE_AUDIO_EXTS:
        return "audio", ext
    if ext in SAFE_IMAGE_EXTS:
        return "image", ext
    if ext in SAFE_DOC_EXTS:
        return "document", ext
    if ext in SAFE_ARCHIVE_EXTS:
        return "archive", ext
    return "other", ext


def _score_entry(
    name: str,
    rel_path: str,
    is_dir: bool,
    q_clean: str,
    q_tokens: List[str],
    kind_hint: str,
) -> float:
    stem = os.path.splitext(name)[0] if not is_dir else name
    stem_clean = re.sub(r"\(\d+\)$", "", " ".join(_tokenize(stem))).strip()
    name_tokens = _tokenize(stem)
    path_tokens = _tokenize(rel_path)

    score = 0.0
    if q_clean and (q_clean == stem_clean or q_clean == " ".join(_tokenize(name))):
        score = 1.0
    elif q_tokens:
        if all(t in name_tokens for t in q_tokens):
            extra = max(0, len(name_tokens) - len(q_tokens))
            score = max(score, 0.94 - min(0.12, extra * 0.02))
        elif all(t in path_tokens for t in q_tokens):
            score = max(score, 0.85)
        else:
            hits = sum(1 for t in q_tokens if any(t == nt or nt.startswith(t) for nt in name_tokens))
            if hits > 0:
                score = max(score, 0.45 + 0.35 * (hits / len(q_tokens)))
        if q_clean and q_clean in stem_clean:
            score = max(score, 0.84)
        ratio = SequenceMatcher(None, q_clean, stem_clean).ratio() if (q_clean and stem_clean) else 0.0
        if ratio >= 0.65:
            score = max(score, 0.55 + 0.35 * ratio)

    kind, _ = _kind_for_entry(name, is_dir)
    if kind_hint and kind == kind_hint and score > 0:
        score = min(1.0, score + 0.06)
    return round(score, 4)


def find_local_files(
    query: str = "",
    *,
    folder: Optional[str] = None,
    kind: Optional[str] = None,
    limit: int = 8,
) -> Dict[str, Any]:
    """Search Windows Known Folders with bounded traversal and fuzzy filename matching."""
    roots = resolve_known_folder_paths(folder)
    if not roots:
        return {"ok": False, "matches": [], "error": "No accessible user folders found."}

    q_tokens, want_latest = _query_tokens(query)
    q_clean = " ".join(q_tokens)
    kind_hint = (str(kind or "").strip().lower()) or infer_kind_hint(query)
    cap = max(1, min(20, int(limit or 8)))

    deadline = time.monotonic() + _SCAN_BUDGET_SEC
    visited = 0
    matches: List[Dict[str, Any]] = []

    for folder_key, root_path in roots:
        stack: List[Tuple[str, int]] = [(root_path, 0)]
        while stack and visited < _MAX_ENTRIES and time.monotonic() < deadline:
            cur_dir, depth = stack.pop(0)
            try:
                with os.scandir(cur_dir) as it:
                    for entry in it:
                        visited += 1
                        if visited > _MAX_ENTRIES or time.monotonic() >= deadline:
                            break
                        name = entry.name
                        if is_sensitive_local_name(name):
                            continue
                        try:
                            if entry.is_symlink():
                                continue
                            is_dir = entry.is_dir(follow_symlinks=False)
                        except OSError:
                            continue

                        if is_dir and name.lower() in _SKIP_DIRS:
                            continue

                        full_path = os.path.realpath(entry.path)
                        if not _is_within_root(full_path, root_path):
                            continue
                        rel_path = os.path.relpath(full_path, root_path)

                        entry_kind, ext = _kind_for_entry(name, is_dir)
                        try:
                            st = entry.stat(follow_symlinks=False)
                            mtime = float(st.st_mtime)
                            size = int(st.st_size) if not is_dir else 0
                        except OSError:
                            mtime, size = 0.0, 0

                        if want_latest and not q_tokens:
                            if not is_dir and (not kind_hint or entry_kind == kind_hint):
                                matches.append({
                                    "name": name,
                                    "folder": folder_key,
                                    "path": full_path,
                                    "relPath": rel_path,
                                    "kind": entry_kind,
                                    "ext": ext,
                                    "size": size,
                                    "modified": mtime,
                                    "score": 0.9,
                                    "safeToOpen": entry_kind != "other",
                                })
                        else:
                            sc = _score_entry(name, rel_path, is_dir, q_clean, q_tokens, kind_hint)
                            if sc >= 0.52 and (not kind_hint or entry_kind == kind_hint or kind_hint == "folder" and is_dir or sc >= 0.8):
                                matches.append({
                                    "name": name,
                                    "folder": folder_key,
                                    "path": full_path,
                                    "relPath": rel_path,
                                    "kind": entry_kind,
                                    "ext": ext,
                                    "size": size,
                                    "modified": mtime,
                                    "score": sc,
                                    "safeToOpen": is_dir or ext in SAFE_OPEN_EXTS,
                                })

                        if is_dir and depth < _MAX_DEPTH:
                            stack.append((full_path, depth + 1))
            except OSError:
                continue

    if want_latest and not q_tokens:
        matches.sort(key=lambda m: m["modified"], reverse=True)
    else:
        matches.sort(key=lambda m: (m["score"], m["modified"]), reverse=True)

    return {
        "ok": True,
        "query": query,
        "folder": folder or "all",
        "matches": matches[:cap],
        "searchedFolders": [k for k, _ in roots],
    }


def list_folder(folder: str = "downloads", limit: int = 20) -> Dict[str, Any]:
    """List top safe non-sensitive items in a Known Folder sorted by most recently modified."""
    roots = resolve_known_folder_paths(folder or "downloads")
    if not roots:
        return {"ok": False, "items": [], "error": f"Folder '{folder}' not found."}
    items: List[Dict[str, Any]] = []
    cap = max(1, min(40, int(limit or 20)))
    for folder_key, root_path in roots:
        try:
            with os.scandir(root_path) as it:
                for entry in it:
                    name = entry.name
                    if is_sensitive_local_name(name):
                        continue
                    try:
                        if entry.is_symlink():
                            continue
                        is_dir = entry.is_dir(follow_symlinks=False)
                        st = entry.stat(follow_symlinks=False)
                    except OSError:
                        continue
                    full_path = os.path.realpath(entry.path)
                    if not _is_within_root(full_path, root_path):
                        continue
                    kind, ext = _kind_for_entry(name, is_dir)
                    items.append({
                        "name": name,
                        "folder": folder_key,
                        "path": full_path,
                        "kind": kind,
                        "ext": ext,
                        "size": int(st.st_size) if not is_dir else 0,
                        "modified": float(st.st_mtime),
                        "safeToOpen": is_dir or ext in SAFE_OPEN_EXTS,
                    })
        except OSError:
            continue
    items.sort(key=lambda x: x["modified"], reverse=True)
    return {"ok": True, "folder": roots[0][0], "rootPath": roots[0][1], "items": items[:cap]}


def _launch_shell_path(path: str, reveal: bool = False) -> None:
    if reveal:
        if sys.platform == "win32":
            subprocess.Popen(["explorer", f"/select,{path}"])
        elif sys.platform == "darwin":
            subprocess.Popen(["open", "-R", path])
        return
    if sys.platform == "win32":
        os.startfile(path)
    elif sys.platform == "darwin":
        subprocess.Popen(["open", path])
    else:
        subprocess.Popen(["xdg-open", path])


def open_local_file(
    query: str = "",
    *,
    path: str = "",
    folder: Optional[str] = None,
    kind: Optional[str] = None,
    reveal: bool = False,
) -> Dict[str, Any]:
    """Find and safely open a local non-executable file or folder via the OS default handler."""
    chosen: Optional[Dict[str, Any]] = None
    target_path = str(path or "").strip()

    if target_path:
        ok, err = is_safe_open_path(target_path)
        if not ok:
            return {"ok": False, "blocked": True, "error": err}
        chosen = {
            "name": os.path.basename(target_path),
            "path": os.path.realpath(target_path),
            "folder": folder or "local",
        }
    else:
        res = find_local_files(query, folder=folder, kind=kind, limit=5)
        cands = res.get("matches") or []
        if not cands:
            where = f" in {folder}" if folder else ""
            return {"ok": False, "error": f"Could not find '{query or 'any matching file'}'{where}."}
        top = cands[0]
        if len(cands) > 1 and not _LATEST_RE.search(query or "") and top["score"] < 0.85 and (top["score"] - cands[1]["score"]) < 0.08:
            names = ", ".join(c["name"] for c in cands[:3])
            return {
                "ok": False,
                "ambiguous": True,
                "matches": cands[:3],
                "error": f"Multiple matches found ({names}). Which one should I open?",
            }
        chosen = top

    safe_ok, safe_err = is_safe_open_path(chosen["path"])
    if not safe_ok:
        return {"ok": False, "blocked": True, "error": safe_err}

    try:
        _launch_shell_path(chosen["path"], reveal=bool(reveal))
    except Exception as exc:
        return {"ok": False, "error": f"Could not open '{chosen['name']}': {exc}"}

    action_word = "Revealed" if reveal else "Opened"
    return {
        "ok": True,
        "opened": chosen["name"],
        "path": chosen["path"],
        "folder": chosen.get("folder", ""),
        "result": f"{action_word} {chosen['name']}.",
    }
