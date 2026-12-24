"""Zero-install multi-locale screen OCR & bigram/token fuzzy UI label matcher.

Replaces Opensky's white-text-only WASM binarizer & English-exact matcher with:
1. Full-color WinRT `Windows.Media.Ocr` support across all KALKI locales (works cleanly
   on both light-mode and dark-mode Windows UIs with zero binarizer erasure).
2. Persistent reusable PowerShell WinRT worker fallback on Windows 10/11 when optional
   `winrt-Windows.Media.Ocr` pip projection packages aren't installed.
3. Unicode-aware character-bigram + token uniqueness scoring with a strict `0.15` margin
   to safely target UI labels without colliding on duplicate screen words.
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
from dataclasses import dataclass
import hashlib
import json
import os
import queue
import re
import subprocess
import tempfile
import threading
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple
import unicodedata

try:
    from winrt.windows.globalization import Language as _WinRtLanguage  # type: ignore
    from winrt.windows.graphics.imaging import BitmapPixelFormat, SoftwareBitmap  # type: ignore
    from winrt.windows.media.ocr import OcrEngine as _WinRtOcrEngine  # type: ignore
    from winrt.windows.storage.streams import DataWriter  # type: ignore
    HAS_WINRT_OCR_PY = True
except Exception:
    HAS_WINRT_OCR_PY = False

try:
    import pytesseract
    HAS_PYTESSERACT = True
except Exception:
    HAS_PYTESSERACT = False

LOCALE_OCR_TAGS = ("en-US", "hi-IN", "es-ES", "de-DE", "fr-FR", "ja-JP", "nl-NL")
UNIQUENESS_MIN_SCORE = 0.72
UNIQUENESS_MARGIN = 0.15

# Persistent PowerShell WinRT OCR host script (loaded once, accepts JSON {path, langTag}).
_PS_OCR_SCRIPT = r"""
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.StorageFile, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function AwaitOp($op, $resType) {
  $m = $asTaskGeneric.MakeGenericMethod($resType)
  $t = $m.Invoke($null, @($op))
  $t.GetAwaiter().GetResult()
}
while (($line = [Console]::In.ReadLine()) -ne $null) {
  try {
    $req = $line | ConvertFrom-Json
    $engine = $null
    if ($req.langTag) {
      $lang = [Windows.Globalization.Language]::new([string]$req.langTag)
      if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($lang)) {
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
      }
    }
    if (-not $engine) {
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    }
    if (-not $engine) {
      [Console]::Out.WriteLine('{"ok":false,"words":[]}')
      continue
    }
    $sf = AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync([string]$req.path)) ([Windows.Storage.StorageFile])
    $stream = AwaitOp ($sf.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = AwaitOp ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = AwaitOp ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $ocrRes = AwaitOp ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $words = @()
    foreach ($ln in $ocrRes.Lines) {
      foreach ($w in $ln.Words) {
        $r = $w.BoundingRect
        $words += [PSCustomObject]@{
          text = $w.Text
          x = [Math]::Round($r.X)
          y = [Math]::Round($r.Y)
          w = [Math]::Round($r.Width)
          h = [Math]::Round($r.Height)
        }
      }
    }
    $out = [PSCustomObject]@{ ok = $true; text = $ocrRes.Text; words = $words } | ConvertTo-Json -Compress -Depth 4
    [Console]::Out.WriteLine($out)
    $stream.Dispose()
  } catch {
    [Console]::Out.WriteLine('{"ok":false,"words":[]}')
  }
}
"""


@dataclass
class OcrWord:
    text: str
    x: int
    y: int
    w: int
    h: int


def normalize_ocr_text(text: str) -> str:
    """Normalize multilingual labels while preserving Devanagari, Kana/Kanji, and Latin scripts."""
    norm = unicodedata.normalize("NFC", str(text or "")).lower().strip()
    cleaned = "".join(ch if (ch.isspace() or unicodedata.category(ch)[0] in "LMN") else " " for ch in norm)
    words = [w for w in cleaned.split() if w]
    if words and words[0] in ("the", "a", "an"):
        words = words[1:]
    if len(words) >= 2 and words[-1] in ("button", "tab", "link", "switch", "checkbox", "icon", "item", "menu"):
        words = words[:-1]
    return " ".join(words)


def bigram_similarity(a: str, b: str) -> float:
    """Unicode character-bigram Dice similarity (handles multilingual UI labels cleanly)."""
    na = normalize_ocr_text(a).replace(" ", "")
    nb = normalize_ocr_text(b).replace(" ", "")
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    if len(na) == 1 or len(nb) == 1:
        return 1.0 if na in nb or nb in na else 0.0
    ga = {na[i : i + 2] for i in range(len(na) - 1)}
    gb = {nb[i : i + 2] for i in range(len(nb) - 1)}
    inter = len(ga & gb)
    return (2.0 * inter) / max(len(ga) + len(gb), 1)


def _group_words_to_lines(words: Sequence[OcrWord]) -> List[List[OcrWord]]:
    if not words:
        return []
    ordered = sorted(words, key=lambda w: (w.y, w.x))
    lines: List[List[OcrWord]] = []
    for word in ordered:
        mid_y = word.y + word.h / 2.0
        placed = False
        for line in lines:
            ref = line[0]
            ref_mid = ref.y + ref.h / 2.0
            tol = max(10.0, max(ref.h, word.h) * 0.65)
            if abs(mid_y - ref_mid) <= tol:
                line.append(word)
                placed = True
                break
        if not placed:
            lines.append([word])
    for line in lines:
        line.sort(key=lambda w: w.x)
    return lines


def match_ocr_words(
    words: Sequence[OcrWord],
    query: str,
    image_width: int,
    image_height: int,
    *,
    min_score: float = UNIQUENESS_MIN_SCORE,
    min_margin: float = UNIQUENESS_MARGIN,
) -> Optional[Dict[str, Any]]:
    """Find an unambiguous `[ymin, xmin, ymax, xmax]` box for `query` across OCR word lines."""
    q_norm = normalize_ocr_text(query)
    if len(q_norm) < 2 or image_width <= 0 or image_height <= 0 or not words:
        return None

    lines = _group_words_to_lines(words)
    candidates: List[Tuple[float, Tuple[int, int, int, int], str]] = []

    for line in lines:
        n = len(line)
        # Evaluate sliding spans up to 6 words so two adjacent toolbar labels on one line don't spoil a match.
        for start in range(n):
            for end in range(start + 1, min(n, start + 6) + 1):
                span = line[start:end]
                phrase = " ".join(w.text for w in span)
                p_norm = normalize_ocr_text(phrase)
                if not p_norm:
                    continue
                if p_norm == q_norm:
                    score = 1.0
                else:
                    score = bigram_similarity(q_norm, p_norm)
                    # Penalize multi-word bloat when a single word already matched cleanly.
                    if end - start > max(1, len(q_norm.split()) + 1):
                        score *= 0.88
                if score >= min_score:
                    left = min(w.x for w in span)
                    top = min(w.y for w in span)
                    right = max(w.x + w.w for w in span)
                    bottom = max(w.y + w.h for w in span)
                    candidates.append((score, (left, top, right, bottom), phrase))

    if not candidates:
        return None
    candidates.sort(key=lambda c: c[0], reverse=True)
    best_score, best_rect, best_text = candidates[0]

    # Deduplicate overlapping spans from the exact same visual control before enforcing margin.
    distinct_others = [
        (sc, rect)
        for sc, rect, _ in candidates[1:]
        if abs((rect[0] + rect[2]) / 2.0 - (best_rect[0] + best_rect[2]) / 2.0) > 24
        or abs((rect[1] + rect[3]) / 2.0 - (best_rect[1] + best_rect[3]) / 2.0) > 18
    ]
    if distinct_others and (best_score - distinct_others[0][0]) < min_margin:
        return None

    l, t, r, b = best_rect
    ymin = max(0, min(1000, int(round((t / image_height) * 1000.0))))
    xmin = max(0, min(1000, int(round((l / image_width) * 1000.0))))
    ymax = max(0, min(1000, int(round((b / image_height) * 1000.0))))
    xmax = max(0, min(1000, int(round((r / image_width) * 1000.0))))
    if ymin == ymax:
        ymax = min(1000, ymin + 16)
    if xmin == xmax:
        xmax = min(1000, xmin + 16)
    return {
        "box": [ymin, xmin, ymax, xmax],
        "score": round(best_score, 3),
        "text": best_text,
    }


class _PersistentWinRTOcrHost:
    """Lazy persistent PowerShell WinRT OCR worker (reused after warm startup)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._proc: Optional[subprocess.Popen[str]] = None

    def _ensure_proc(self) -> Optional[subprocess.Popen[str]]:
        if os.name != "nt":
            return None
        if self._proc is not None and self._proc.poll() is None:
            return self._proc
        try:
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            self._proc = subprocess.Popen(
                ["powershell", "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", _PS_OCR_SCRIPT],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                encoding="utf-8",
                creationflags=creationflags,
            )
            return self._proc
        except Exception:
            self._proc = None
            return None

    def recognize_file(self, path: str, lang_tag: Optional[str] = None, timeout_sec: float = 4.5) -> Tuple[str, List[OcrWord]]:
        with self._lock:
            proc = self._ensure_proc()
            if not proc or not proc.stdin or not proc.stdout:
                return "", []
            try:
                proc.stdin.write(json.dumps({"path": path, "langTag": lang_tag or ""}) + "\n")
                proc.stdin.flush()
                q_line: "queue.Queue[str]" = queue.Queue(maxsize=1)

                def _read_one() -> None:
                    try:
                        q_line.put(proc.stdout.readline() if proc.stdout else "")
                    except Exception:
                        q_line.put("")

                reader = threading.Thread(target=_read_one, daemon=True)
                reader.start()
                try:
                    raw_line = q_line.get(timeout=max(0.5, timeout_sec))
                except queue.Empty:
                    raise TimeoutError("WinRT OCR PowerShell host timed out")

                data = json.loads(raw_line or "{}")
                if not data.get("ok"):
                    return "", []
                words = [
                    OcrWord(
                        text=str(w.get("text") or ""),
                        x=int(w.get("x") or 0),
                        y=int(w.get("y") or 0),
                        w=int(w.get("w") or 0),
                        h=int(w.get("h") or 0),
                    )
                    for w in (data.get("words") or [])
                    if str(w.get("text") or "").strip()
                ]
                return str(data.get("text") or "").strip(), words
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
                self._proc = None
                return "", []


_ps_host = _PersistentWinRTOcrHost()


def _recognize_via_winrt_py(img: Any, lang_tag: Optional[str] = None) -> Tuple[str, List[OcrWord]]:
    if not HAS_WINRT_OCR_PY:
        return "", []
    try:
        rgba = img.convert("RGBA")
        w, h = rgba.size
        raw_bytes = rgba.tobytes("raw", "BGRA")

        async def _run() -> Tuple[str, List[OcrWord]]:
            writer = DataWriter()
            writer.write_bytes(raw_bytes)
            buf = writer.detach_buffer()
            bmp = SoftwareBitmap.create_copy_from_buffer(buf, BitmapPixelFormat.BGRA8, w, h)
            engine = None
            if lang_tag:
                lang = _WinRtLanguage(lang_tag)
                if _WinRtOcrEngine.is_language_supported(lang):
                    engine = _WinRtOcrEngine.try_create_from_language(lang)
            if engine is None:
                engine = _WinRtOcrEngine.try_create_from_user_profile_languages()
            if engine is None:
                return "", []
            res = await engine.recognize_async(bmp)
            words: List[OcrWord] = []
            for ln in res.lines:
                for wd in ln.words:
                    rc = wd.bounding_rect
                    words.append(OcrWord(text=wd.text, x=round(rc.x), y=round(rc.y), w=round(rc.width), h=round(rc.height)))
            return str(res.text or "").strip(), words

        return asyncio.run(_run())
    except Exception:
        return "", []


_OCR_CACHE_LOCK = threading.Lock()
_OCR_CACHE: "OrderedDict[str, Tuple[str, List[OcrWord]]]" = OrderedDict()
_OCR_CACHE_MAX = 4


def _image_cache_key(img: Any, lang_tag: Optional[str]) -> Optional[str]:
    try:
        # Sample resized thumbnail bytes so cache keys compute in sub-millisecond even on 4K images.
        thumb = img.convert("L").resize((96, 54))
        digest = hashlib.blake2b(thumb.tobytes(), digest_size=12).hexdigest()
        return f"{img.size[0]}x{img.size[1]}:{lang_tag or ''}:{digest}"
    except Exception:
        return None


def recognize_image(img: Any, lang_tag: Optional[str] = None) -> Tuple[str, List[OcrWord]]:
    """Run local Windows OCR on a PIL Image with zero external binaries."""
    if img is None:
        return "", []

    ck = _image_cache_key(img, lang_tag)
    if ck:
        with _OCR_CACHE_LOCK:
            cached = _OCR_CACHE.get(ck)
            if cached is not None:
                _OCR_CACHE.move_to_end(ck)
                return cached[0], list(cached[1])

    def _store(txt: str, words: List[OcrWord]) -> Tuple[str, List[OcrWord]]:
        if ck and (txt or words):
            with _OCR_CACHE_LOCK:
                _OCR_CACHE[ck] = (txt, list(words))
                _OCR_CACHE.move_to_end(ck)
                while len(_OCR_CACHE) > _OCR_CACHE_MAX:
                    _OCR_CACHE.popitem(last=False)
        return txt, words

    if HAS_WINRT_OCR_PY:
        txt, words = _recognize_via_winrt_py(img, lang_tag=lang_tag)
        if txt or words:
            return _store(txt, words)

    if os.name == "nt":
        tmp_path = ""
        try:
            fd, tmp_path = tempfile.mkstemp(prefix="kalki_ocr_", suffix=".png")
            os.close(fd)
            img.save(tmp_path, format="PNG")
            txt, words = _ps_host.recognize_file(tmp_path, lang_tag=lang_tag)
            if txt or words:
                return _store(txt, words)
        except Exception:
            pass
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except Exception:
                    pass

    if HAS_PYTESSERACT:
        try:
            txt = pytesseract.image_to_string(img).strip()
            return _store(txt, [])
        except Exception:
            pass

    return "", []


def extract_text(img: Any, lang_tag: Optional[str] = None) -> Optional[str]:
    txt, _ = recognize_image(img, lang_tag=lang_tag)
    return txt or None


def find_text_box(img: Any, query: str, lang_tag: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if img is None:
        return None
    w, h = img.size
    _, words = recognize_image(img, lang_tag=lang_tag)
    if not words:
        return None
    return match_ocr_words(words, query, w, h)
