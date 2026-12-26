"""Adaptive Windows screen capture & frame-diff streamer for KALKI Live Copilot.

Avoids Electron desktopCapturer IPC & main-thread WH_MOUSE_LL stalls by capturing
single-monitor BitBlt frames on a dedicated low-priority Python worker thread:
- Uses Win32 GDI BitBlt (~5-10ms) with clean HDC/HBITMAP RAII release and ImageGrab fallback.
- Respects Electron SetWindowDisplayAffinity (WDA_EXCLUDEFROMCAPTURE) on Notch/Pet overlays.
- Computes a tiny 32x18 luma digest so unchanged frames cost zero JPEG encoding or WS traffic.
- Shares the freshest captured PIL Image (<450ms) with `vision.py` to avoid duplicate screen grabs.
- Backs off smoothly during active human mouse/keyboard control so manual desktop input never lags.
"""

from __future__ import annotations

import io
import os
import threading
import time
from typing import Any, Callable, Dict, Optional, Tuple

try:
    from PIL import Image, ImageGrab
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

MAX_WIDTH = 1280
JPEG_QUALITY = 72
DEFAULT_IDLE_INTERVAL_SEC = 1.15
DEFAULT_ACTIVE_INTERVAL_SEC = 1.0
HUMAN_BACKOFF_INTERVAL_SEC = 0.35
FRESH_CACHE_SEC = 0.45
DIFF_THRESHOLD = 2.2  # mean luminance delta out of 255


def _primary_bounds() -> Tuple[int, int, int, int]:
    if os.name != "nt":
        return (0, 0, 1920, 1080)
    try:
        import ctypes
        u32 = ctypes.windll.user32
        w = int(u32.GetSystemMetrics(0) or 1920)
        h = int(u32.GetSystemMetrics(1) or 1080)
        return (0, 0, max(1, w), max(1, h))
    except Exception:
        return (0, 0, 1920, 1080)


def grab_region_bitblt(x: int, y: int, width: int, height: int) -> Optional["Image.Image"]:
    """Grab a physical screen rectangle on Windows using fast GDI BitBlt (<10ms)."""
    if not HAS_PIL or os.name != "nt" or width <= 0 or height <= 0:
        return None
    try:
        import ctypes
        from ctypes import wintypes

        class BITMAPINFOHEADER(ctypes.Structure):
            _fields_ = [
                ("biSize", wintypes.DWORD),
                ("biWidth", wintypes.LONG),
                ("biHeight", wintypes.LONG),
                ("biPlanes", wintypes.WORD),
                ("biBitCount", wintypes.WORD),
                ("biCompression", wintypes.DWORD),
                ("biSizeImage", wintypes.DWORD),
                ("biXPelsPerMeter", wintypes.LONG),
                ("biYPelsPerMeter", wintypes.LONG),
                ("biClrUsed", wintypes.DWORD),
                ("biClrImportant", wintypes.DWORD),
            ]

        class BITMAPINFO(ctypes.Structure):
            _fields_ = [
                ("bmiHeader", BITMAPINFOHEADER),
                ("bmiColors", wintypes.DWORD * 3),
            ]

        user32 = ctypes.windll.user32
        gdi32 = ctypes.windll.gdi32
        SRCCOPY = 0x00CC0020
        CAPTUREBLT = 0x40000000
        DIB_RGB_COLORS = 0

        user32.GetDC.argtypes = [wintypes.HWND]
        user32.GetDC.restype = wintypes.HDC
        user32.ReleaseDC.argtypes = [wintypes.HWND, wintypes.HDC]
        gdi32.CreateCompatibleDC.argtypes = [wintypes.HDC]
        gdi32.CreateCompatibleDC.restype = wintypes.HDC
        gdi32.CreateCompatibleBitmap.argtypes = [wintypes.HDC, ctypes.c_int, ctypes.c_int]
        gdi32.CreateCompatibleBitmap.restype = wintypes.HBITMAP
        gdi32.SelectObject.argtypes = [wintypes.HDC, ctypes.c_void_p]
        gdi32.SelectObject.restype = ctypes.c_void_p
        gdi32.BitBlt.argtypes = [
            wintypes.HDC, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
            wintypes.HDC, ctypes.c_int, ctypes.c_int, wintypes.DWORD,
        ]
        gdi32.GetDIBits.argtypes = [
            wintypes.HDC, wintypes.HBITMAP, wintypes.UINT, wintypes.UINT,
            ctypes.c_void_p, ctypes.POINTER(BITMAPINFO), wintypes.UINT,
        ]
        gdi32.DeleteObject.argtypes = [ctypes.c_void_p]
        gdi32.DeleteDC.argtypes = [wintypes.HDC]

        src_dc = user32.GetDC(None)
        if not src_dc:
            return None
        mem_dc = None
        bmp = None
        old_obj = None
        try:
            mem_dc = gdi32.CreateCompatibleDC(src_dc)
            bmp = gdi32.CreateCompatibleBitmap(src_dc, width, height)
            if not mem_dc or not bmp:
                return None
            old_obj = gdi32.SelectObject(mem_dc, bmp)
            if not old_obj:
                return None
            ok = gdi32.BitBlt(mem_dc, 0, 0, width, height, src_dc, x, y, SRCCOPY | CAPTUREBLT)
            if not ok:
                return None

            bmi = BITMAPINFO()
            bmi.bmiHeader.biSize = ctypes.sizeof(BITMAPINFOHEADER)
            bmi.bmiHeader.biWidth = width
            bmi.bmiHeader.biHeight = -height  # top-down DIB
            bmi.bmiHeader.biPlanes = 1
            bmi.bmiHeader.biBitCount = 32
            bmi.bmiHeader.biCompression = 0  # BI_RGB

            # GetDIBits requires the source bitmap to be deselected.
            if not gdi32.SelectObject(mem_dc, old_obj):
                return None
            old_obj = None
            buf = ctypes.create_string_buffer(width * height * 4)
            lines = gdi32.GetDIBits(mem_dc, bmp, 0, height, buf, ctypes.byref(bmi), DIB_RGB_COLORS)
            if lines != height:
                return None
            return Image.frombytes("RGB", (width, height), buf, "raw", "BGRX", 0, 1)
        finally:
            if mem_dc and old_obj:
                gdi32.SelectObject(mem_dc, old_obj)
            if bmp:
                gdi32.DeleteObject(bmp)
            if mem_dc:
                gdi32.DeleteDC(mem_dc)
            user32.ReleaseDC(None, src_dc)
    except Exception:
        return None


def grab_patch_bytes(cx: int, cy: int, radius: int, sample_size: int) -> Optional[bytes]:
    """Grab a tiny square grayscale patch around (cx, cy) via single-screen BitBlt."""
    if not HAS_PIL or os.name != "nt":
        return None
    size = max(2, radius * 2)
    img = grab_region_bitblt(int(cx - radius), int(cy - radius), size, size)
    if img is None:
        return None
    try:
        return img.convert("L").resize((sample_size, sample_size), Image.Resampling.BILINEAR).tobytes()
    except Exception:
        return None


def capture_screen_image(display_bounds: Optional[Dict[str, Any]] = None) -> Optional["Image.Image"]:
    """Capture target display using BitBlt fast-path with PIL ImageGrab fallback."""
    if not HAS_PIL:
        return None
    if isinstance(display_bounds, dict):
        x = int(display_bounds.get("x") or 0)
        y = int(display_bounds.get("y") or 0)
        w = int(display_bounds.get("width") or 0)
        h = int(display_bounds.get("height") or 0)
    else:
        x, y, w, h = _primary_bounds()
    if w <= 0 or h <= 0:
        return None

    img = grab_region_bitblt(x, y, w, h)
    if img is None:
        try:
            if isinstance(display_bounds, dict):
                img = ImageGrab.grab(bbox=(x, y, x + w, y + h), all_screens=True)
            else:
                img = ImageGrab.grab(all_screens=False)
        except Exception:
            return None
    return img


def _frame_digest(img: "Image.Image") -> bytes:
    """Compute compact 32x18 grayscale digest for near-zero-cost frame-diff gating."""
    return img.convert("L").resize((32, 18), Image.Resampling.BILINEAR).tobytes()


def _digest_changed(prev: Optional[bytes], cur: bytes, threshold: float = DIFF_THRESHOLD) -> bool:
    if prev is None or len(prev) != len(cur):
        return True
    diff = sum(abs(a - b) for a, b in zip(prev, cur)) / len(cur)
    return diff >= threshold


class NativeScreenStreamer:
    """Adaptive background streamer feeding changed screen frames to Live Copilot."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._running = False
        self._stop_ev = threading.Event()
        self._wake_ev = threading.Event()
        self._worker: Optional[threading.Thread] = None
        self._callback: Optional[Callable[[bytes], Optional[bool]]] = None
        self._last_img: Optional["Image.Image"] = None
        self._last_bounds_key: Tuple[int, int, int, int] = (0, 0, 0, 0)
        self._last_captured_at: float = 0.0
        self._last_digest: Optional[bytes] = None
        self._force_next_send = False

    def is_running(self) -> bool:
        with self._lock:
            return self._running

    def start(self, on_jpeg: Callable[[bytes], Optional[bool]]) -> None:
        if not HAS_PIL or os.name != "nt":
            return
        with self._lock:
            self._callback = on_jpeg
            self._last_digest = None
            self._force_next_send = True
            if self._running and self._worker and self._worker.is_alive():
                self._wake_ev.set()
                return
            # A previous worker may still be returning from a blocking screen grab.
            # Never clear its stop signal when starting another session.
            self._stop_ev = threading.Event()
            self._wake_ev = threading.Event()
            self._running = True
            self._worker = threading.Thread(
                target=self._run,
                args=(self._stop_ev, self._wake_ev),
                daemon=True,
                name="kalki-screen-stream",
            )
            self._worker.start()

    def stop(self) -> None:
        with self._lock:
            self._running = False
            self._callback = None
            self._last_img = None
            self._last_digest = None
            self._last_captured_at = 0.0
            self._stop_ev.set()
            self._wake_ev.set()

    def trigger_now(self) -> None:
        """Hint the streamer to push a fresh frame soon (e.g. right after a tool action)."""
        with self._lock:
            self._force_next_send = True
            self._wake_ev.set()

    def cache_external_image(
        self,
        img: "Image.Image",
        bounds_key: Optional[Tuple[int, int, int, int]] = None,
    ) -> None:
        if img is None:
            return
        with self._lock:
            if not self._running:
                return
            self._last_img = img.copy()
            if bounds_key:
                self._last_bounds_key = bounds_key
            self._last_captured_at = time.monotonic()

    def get_recent_image(
        self,
        display_bounds: Optional[Dict[str, Any]] = None,
        max_age_sec: float = FRESH_CACHE_SEC,
    ) -> Optional["Image.Image"]:
        bounds_key = (
            (
                int(display_bounds.get("x") or 0),
                int(display_bounds.get("y") or 0),
                int(display_bounds.get("width") or 0),
                int(display_bounds.get("height") or 0),
            )
            if isinstance(display_bounds, dict)
            else _primary_bounds()
        )
        with self._lock:
            if (
                self._last_img is not None
                and self._last_bounds_key == bounds_key
                and (time.monotonic() - self._last_captured_at) <= max_age_sec
            ):
                return self._last_img.copy()
        return None

    @staticmethod
    def _recent_human_activity() -> Tuple[bool, int]:
        """Single-call Win32 GetLastInputInfo check so streaming backs off during mouse/keyboard interaction."""
        if os.name != "nt":
            return False, 0
        try:
            import ctypes
            from ctypes import wintypes

            class LASTINPUTINFO(ctypes.Structure):
                _fields_ = [("cbSize", wintypes.UINT), ("dwTime", wintypes.DWORD)]

            lii = LASTINPUTINFO()
            lii.cbSize = ctypes.sizeof(LASTINPUTINFO)
            u32 = ctypes.windll.user32
            if not u32.GetLastInputInfo(ctypes.byref(lii)):
                return False, 0
            tick = int(ctypes.windll.kernel32.GetTickCount() or 0)
            age_ms = (tick - int(lii.dwTime)) & 0xFFFFFFFF
            return age_ms < 250, int(lii.dwTime)
        except Exception:
            return False, 0

    @staticmethod
    def _encode(img: "Image.Image") -> bytes:
        # Cap both dimensions for portrait displays. Retain the full image for local OCR.
        frame = img
        for limit, quality in ((MAX_WIDTH, JPEG_QUALITY), (960, 60), (640, 50)):
            ratio = min(1.0, limit / max(img.size))
            if ratio < 1:
                frame = img.resize(tuple(max(1, round(side * ratio)) for side in img.size),
                                   Image.Resampling.BILINEAR)
            buf = io.BytesIO()
            frame.save(buf, format="JPEG", quality=quality)
            if buf.tell() <= 250_000:
                return buf.getvalue()
        return b""

    def _run(self, stop: threading.Event, wake: threading.Event) -> None:
        while not stop.is_set():
            wake.clear()
            with self._lock:
                if stop.is_set() or not self._running or self._callback is None:
                    return
                force = self._force_next_send
                self._force_next_send = False
                cb = self._callback
            human_busy, _ = self._recent_human_activity()
            if human_busy and not force:
                wake.wait(HUMAN_BACKOFF_INTERVAL_SEC)
                continue

            interval = DEFAULT_IDLE_INTERVAL_SEC
            try:
                bounds = _primary_bounds()
                img = capture_screen_image()
                if stop.is_set():
                    return
                if img is not None:
                    digest = _frame_digest(img)
                    with self._lock:
                        if stop.is_set() or cb is not self._callback:
                            continue
                        self._last_img = img
                        self._last_bounds_key = bounds
                        self._last_captured_at = time.monotonic()
                        changed = force or _digest_changed(self._last_digest, digest)
                    if changed:
                        jpeg = self._encode(img)
                        if stop.is_set():
                            return
                        # Only suppress duplicates after the session accepts the frame.
                        sent = bool(jpeg) and cb(jpeg) is not False
                        with self._lock:
                            if not stop.is_set() and cb is self._callback:
                                self._last_digest = digest if sent else None
                        interval = DEFAULT_ACTIVE_INTERVAL_SEC
            except Exception:
                # A transient capture/encoder failure must not kill the worker.
                with self._lock:
                    if not stop.is_set() and cb is self._callback:
                        self._last_digest = None
            wake.wait(interval)


screen_streamer = NativeScreenStreamer()
