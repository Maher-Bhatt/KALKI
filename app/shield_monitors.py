"""The background monitors behind the Security page's shield toggles.

Each toggle maps to code that really runs, and status() reports what is actually
happening, so the UI never has to guess:

  download_watcher  Scans new files in Downloads (Windows Defender + heuristics).
  process_monitor   Checks running processes for miners and programs run from Temp.
  clipboard_guard   Warns about pipe-to-shell commands and swapped crypto addresses.
  phishing_shield   Checks the active browser tab's address. It reads browsing
                    activity, so it's off until the user turns it on.

None of these send anything off this PC. Alerts never contain clipboard text or
full URLs, only what's needed to act on them.

Limits, stated honestly: these poll on a timer, so they warn after something
happens rather than blocking it. Windows Defender remains the real-time protection.
"""

import logging
import os
import threading
import time
from typing import Any, Dict, Optional
from urllib.parse import urlparse

import antivirus
import oversight

_log = logging.getLogger("kalki.shields")

_PARTIAL_DOWNLOAD = (".crdownload", ".part", ".partial", ".tmp", ".download", ".opdownload")
_MAX_SEEN = 5000


def _alert(kind: str, message: str, severity: str = "warning") -> None:
    oversight.record_alert(kind, message, severity)
    try:
        import config
        sound_enabled = bool(getattr(config, "NOTIFY_SECURITY_SOUND", True))
        speak_enabled = bool(getattr(config, "NOTIFY_SECURITY_SPEAK", True))
    except Exception:
        sound_enabled = True
        speak_enabled = True
    if sound_enabled:
        try:
            import notify
            notify.notify_desktop("KALKI security alert", message)
        except Exception as exc:
            _log.debug("shield notify_desktop skipped: %s", exc)
    if speak_enabled:
        try:
            import sys
            srv = sys.modules.get("server")
            if srv is not None and hasattr(srv, "speak"):
                srv.speak(message, is_notification=True)
        except Exception as exc:
            _log.debug("shield speak skipped: %s", exc)


class DownloadWatcher:
    def __init__(self, folder: Optional[str] = None, settle_seconds: float = 5):
        self.folder = folder or os.path.join(os.path.expanduser("~"), "Downloads")
        self.settle_seconds = settle_seconds
        self._seen: Optional[set] = None

    def available(self) -> bool:
        return os.path.isdir(self.folder)

    def _snapshot(self) -> Dict[str, float]:
        files: Dict[str, float] = {}

        def _walk(folder: str, depth: int = 0) -> None:
            if depth > 3 or len(files) >= 2000:
                return
            try:
                with os.scandir(folder) as entries:
                    for entry in entries:
                        if len(files) >= 2000:
                            break
                        try:
                            if entry.is_dir(follow_symlinks=False):
                                _walk(entry.path, depth + 1)
                            elif entry.is_file(follow_symlinks=False) and not entry.name.lower().endswith(_PARTIAL_DOWNLOAD):
                                files[entry.path] = entry.stat().st_mtime
                        except OSError:
                            continue
            except OSError as exc:
                _log.debug("download watcher scandir skipped: %s", exc)

        _walk(self.folder)
        return files

    def poll(self) -> None:
        files = self._snapshot()
        if self._seen is None:
            # Files already here are old news. Quick Scan covers them.
            self._seen = {(path, mtime) for path, mtime in files.items()}
            return
        now = time.time()
        for path, mtime in files.items():
            key = (path, mtime)
            if key in self._seen or now - mtime < self.settle_seconds:
                continue
            self._seen.add(key)
            self._handle(path)
        if len(self._seen) > _MAX_SEEN:
            self._seen = {(path, mtime) for path, mtime in files.items()}

    def _handle(self, path: str) -> None:
        verdict = antivirus.scan_file(path)
        name = os.path.basename(path)
        v = verdict.get("verdict")
        if verdict.get("scan_status") == "not_scanned":
            _alert("shield_download", f"Couldn't scan the new download '{name}'. Open it with care.", "warning")
        elif (v or ("clean" if verdict.get("clean") else "threat")) == "threat":
            _alert("shield_download", f"Windows Defender detected a threat in the new download '{name}'. Review it in Security.", "critical")
        elif v == "suspicious":
            _alert("shield_download", f"New download '{name}' looks suspicious. Review it in Security.", "warning")
        elif v == "unchecked":
            ext = os.path.splitext(name)[1].lower()
            if ext in antivirus.DANGEROUS_EXTENSIONS or ext in antivirus.MACRO_EXTENSIONS:
                _alert(
                    "shield_download",
                    f"New download '{name}' couldn't be verified by Windows Defender. Open with care.",
                    "warning",
                )


class ProcessMonitor:
    def __init__(self):
        self._reported: set = set()

    def available(self) -> bool:
        return antivirus.psutil is not None

    def poll(self) -> None:
        result = antivirus.scan_processes()
        if not isinstance(result, dict) or result.get("ok") is not True or not isinstance(result.get("suspicious"), list):
            raise RuntimeError("Process check did not return a complete result.")
        current = set()
        for item in result.get("suspicious", []):
            key = (item.get("pid"), item.get("reason"))
            current.add(key)
            if key not in self._reported:
                severity = "critical" if item.get("severity") in ("Critical", "High") else "warning"
                _alert("shield_process", f"{item.get('name')} (PID {item.get('pid')}): {item.get('reason')}", severity)
        self._reported = current


class ClipboardGuard:
    def __init__(self, swap_window_seconds: float = 15):
        self.swap_window = swap_window_seconds
        self._last_text: Optional[str] = None
        self._last_addresses: Dict[str, tuple] = {}

    def available(self) -> bool:
        if os.name != "nt":
            return False
        try:
            import win32clipboard  # noqa: F401
            return True
        except ImportError:
            return False

    def check(self, text: Optional[str], now: Optional[float] = None) -> Optional[Dict[str, Any]]:
        if not text or text == self._last_text:
            return None
        self._last_text = text
        now = time.time() if now is None else now
        finding = None
        result = antivirus.inspect_clipboard(text)
        if not result.get("clean"):
            finding = {"type": "command"}
            _alert("shield_clipboard",
                   "Your clipboard holds a command that downloads and runs code. Don't paste it unless you trust the source.",
                   "warning")
        for coin, addresses in (result.get("crypto_detected") or {}).items():
            address = addresses[0]
            previous = self._last_addresses.get(coin)
            if previous and previous[0] != address and now - previous[1] <= self.swap_window:
                finding = {"type": "address_swap", "coin": coin}
                _alert("shield_clipboard",
                       f"Your copied {coin} address changed within seconds, to one ending ...{address[-6:]}. "
                       "Clipboard malware does this. Check the address before sending anything.",
                       "critical")
            self._last_addresses[coin] = (address, now)
        return finding

    def poll(self) -> None:
        import clipboard_mod
        self.check(clipboard_mod.read_text())


_HEADER_ADVISORY_TITLES = {
    "Missing HSTS header",
    "Missing Content-Security-Policy",
    "Missing X-Frame-Options",
    "Missing X-Content-Type-Options",
    "Missing Referrer-Policy",
    "Missing Permissions-Policy",
    "Server version disclosed",
    "Technology disclosed via X-Powered-By",
    "Permissive CORS",
    "Cookie without Secure flag",
    "Cookie without HttpOnly flag",
    "Cookie without SameSite",
    "Site unreachable over HTTPS",
    "TLS check inconclusive",
}


class LinkGuard:
    def __init__(self):
        self._reported: set = set()
        self._last_url: Optional[str] = None

    def available(self) -> bool:
        if os.name != "nt":
            return False
        try:
            import comtypes  # noqa: F401
            return True
        except ImportError:
            return False

    def check(self, url: Optional[str]) -> None:
        if not url or url == self._last_url:
            return
        self._last_url = url
        verdict = antivirus.scan_url(url)
        findings = list(verdict.get("findings") or [])

        try:
            import webscan
            link_res = webscan.check_link_safety(url)
            if isinstance(link_res, dict) and link_res.get("ok"):
                raw_findings = link_res.get("findings") or []
                relevant = [
                    str(f.get("title") or f.get("detail") or "")
                    for f in raw_findings
                    if isinstance(f, dict)
                    and f.get("severity") in ("CRITICAL", "HIGH", "MEDIUM")
                    and f.get("title") not in _HEADER_ADVISORY_TITLES
                ]
                findings.extend([r for r in relevant if r and r not in findings])
                if not raw_findings and link_res.get("risk") in ("unsafe", "caution"):
                    findings.append(str(link_res.get("summary") or f"Link flagged as {link_res.get('risk')}"))
        except Exception as exc:
            _log.debug("webscan check_link_safety skipped: %s", exc)

        if not findings:
            return
        host = urlparse(url).hostname or "this site"
        if host not in self._reported:
            self._reported.add(host)
            _alert("shield_link", f"The site '{host}' looks suspicious: {'; '.join(findings)[:160]}", "warning")

    def poll(self) -> None:
        import browser_url
        self.check(browser_url.get_active_url())


_MONITORS = {
    "download_watcher": (DownloadWatcher(), 10),
    "process_monitor": (ProcessMonitor(), 60),
    "clipboard_guard": (ClipboardGuard(), 2),
    "phishing_shield": (LinkGuard(), 5),
}
_state: Dict[str, Dict[str, Any]] = {key: {"last_check": None, "last_error": None} for key in _MONITORS}
_threads: Dict[str, threading.Thread] = {}
_start_lock = threading.Lock()
_poll_locks = {key: threading.Lock() for key in _MONITORS}


def _poll_once(key: str, monitor: Any) -> None:
    # Each watcher owns mutable snapshots. A manual sweep must never race its
    # scheduled poll or mark a disabled watcher as freshly checked.
    with _poll_locks[key]:
        if not antivirus.get_shield_settings().get(key):
            raise RuntimeError("Shield was disabled during the check.")
        monitor.poll()
        _state[key]["last_check"] = time.time()
        _state[key]["last_error"] = None


def _loop(key: str, monitor: Any, interval: float) -> None:
    com_ready = False
    while True:
        try:
            if antivirus.get_shield_settings().get(key) and monitor.available():
                if key == "phishing_shield" and not com_ready:
                    import comtypes
                    comtypes.CoInitialize()
                    com_ready = True
                _poll_once(key, monitor)
        except Exception as exc:
            _state[key]["last_error"] = str(exc)[:200]
        time.sleep(interval)


def start() -> None:
    """Start every monitor thread once. Each one checks its toggle on every cycle."""
    with _start_lock:
        for key, (monitor, interval) in _MONITORS.items():
            if key not in _threads or not _threads[key].is_alive():
                thread = threading.Thread(target=_loop, args=(key, monitor, interval), daemon=True, name=f"shield-{key}")
                thread.start()
                _threads[key] = thread


def status() -> Dict[str, Dict[str, Any]]:
    """What each monitor is really doing right now."""
    settings = antivirus.get_shield_settings()
    report = {}
    for key, (monitor, interval) in _MONITORS.items():
        enabled = bool(settings.get(key))
        try:
            available = monitor.available()
        except Exception:
            available = False
        thread = _threads.get(key)
        report[key] = {
            "enabled": enabled,
            "available": available,
            "running": bool(enabled and available and thread is not None and thread.is_alive()),
            "interval_seconds": interval,
            "last_check": _state[key]["last_check"],
            "last_error": _state[key]["last_error"],
        }
    return report


def sweep() -> Dict[str, Any]:
    """Run one immediate check pass across all currently enabled and available shields."""
    settings = antivirus.get_shield_settings()
    checked = []
    skipped = []
    errors: Dict[str, str] = {}
    for key, (monitor, _interval) in _MONITORS.items():
        if not settings.get(key):
            skipped.append(key)
            continue
        com_initialized = False
        try:
            if not monitor.available():
                skipped.append(key)
                errors[key] = "Enabled but unavailable on this device."
                continue
            if key == "phishing_shield" and os.name == "nt":
                try:
                    import comtypes
                    comtypes.CoInitialize()
                    com_initialized = True
                except Exception:
                    pass
            _poll_once(key, monitor)
            checked.append(key)
        except Exception as exc:
            msg = str(exc)[:200]
            _state[key]["last_error"] = msg
            errors[key] = msg
        finally:
            if com_initialized:
                try:
                    import comtypes
                    comtypes.CoUninitialize()
                except Exception:
                    pass
    return {
        "ok": True,
        "checked": checked,
        "skipped": skipped,
        "errors": errors,
        "monitors": status(),
    }
