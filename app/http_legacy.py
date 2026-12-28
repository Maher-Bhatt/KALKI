"""Legacy BaseHTTPRequestHandler bridge and ThreadingHTTPServer runtime for KALKI."""
from __future__ import annotations

import base64
from datetime import datetime, timezone
import http.client
from http.server import BaseHTTPRequestHandler, HTTPServer
import io
import json
import os
from pathlib import Path
from socketserver import ThreadingMixIn
import subprocess
import sys
import threading
import time
import traceback
from types import SimpleNamespace
import urllib.parse
import urllib.request
import webbrowser


def _public_asset(path: str, *roots: str) -> Path:
    """Resolve an existing asset beneath a trusted assets folder, including on Windows."""
    if not path.startswith("/assets/"):
        raise FileNotFoundError
    name = urllib.parse.unquote(path[len("/assets/"):], errors="strict")
    parts = name.split("/")
    if any(c in name for c in ("\\", ":", "\0")) or any(
        not part or part.endswith((" ", ".")) for part in parts
    ):
        raise FileNotFoundError
    for root in roots:
        if not root:
            continue
        try:
            parent = Path(root).resolve(strict=True)
            assets = (parent / "assets").resolve(strict=True)
            if assets != parent / "assets":
                continue
            target = assets.joinpath(*parts).resolve(strict=True)
            if target.is_relative_to(assets) and target.is_file():
                return target
        except (OSError, RuntimeError, ValueError):
            continue
    raise FileNotFoundError


def _srv(name: str):
    """Resolve attributes dynamically from server so test patches on server.* take effect."""
    mod = sys.modules.get("server")
    if mod is None:
        import server
        mod = server
    return getattr(mod, name)


class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
    """
    Asynchronous HTTP Server.
    Inherits from ThreadingMixIn to handle requests concurrently in separate threads.
    """
    daemon_threads = True
    allow_reuse_address = True


LOCAL_SERVICE_PAGE = b"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>KALKI local service</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0a09;color:#f8efe2;
font:15px "Segoe UI",system-ui,sans-serif}main{max-width:420px;padding:2rem;text-align:center}
p{color:#ab9f90;line-height:1.5}</style></head><body><main><h1>KALKI is running</h1>
<p>This is KALKI's local service. It has no page of its own: open the KALKI app from the Start menu or the tray.</p>
</main></body></html>"""


class Handler(BaseHTTPRequestHandler):
    """
    Primary Request Handler for the KALKI API.
    
    This class handles all incoming HTTP traffic from the local frontend (`index.html`),
    routes API calls to the appropriate subsystems (e.g., /api/status, /api/wake, /api/ask),
    and serves static files like the main interface and assets.
    """

    # quiet default logging
    def log_message(self, fmt, *args):
        pass

    # Only the local HUD may talk to the API. Blocks a malicious website you
    # visit from POSTing to localhost:8888 (which could run code / read vault).
    MAX_BODY = 32 * 1024 * 1024   # 32 MB cap (images come through here)
    PUBLIC_GET_PATHS = {"/api/health", "/favicon.ico"}

    def _is_public_path(self, path):
        return path in self.PUBLIC_GET_PATHS or path.startswith("/assets/")

    def _authorized(self):
        return _srv("runtime_security").token_matches(self.headers.get(_srv("runtime_security").TOKEN_HEADER, ""))

    def _require_auth(self, path):
        if self._is_public_path(path):
            return True
        client_ip = self.client_address[0] if getattr(self, "client_address", None) else "127.0.0.1"
        sensitive_paths = ("/auth", "/cyber", "/system/exec", "/system/process/kill", "/system/command")
        limit = 15 if any(p in path for p in sensitive_paths) else 120
        if not _srv("_check_rate_limit")(client_ip, path, max_requests=limit, window_sec=60):
            self._json({"ok": False, "error": "Rate limit exceeded. Please wait before retrying."}, status=429)
            return False
        if self._authorized():
            return True
        self._json({"ok": False, "error": "authentication required"}, status=401)
        return False

    def _own_authorities(self):
        port = self.server.server_address[1]
        return {f"127.0.0.1:{port}", f"localhost:{port}", f"[::1]:{port}"}

    def _host_allowed(self):
        """Blocks DNS rebinding: a foreign name resolving to 127.0.0.1 is refused."""
        return (self.headers.get("Host") or "").strip().lower() in self._own_authorities()

    def _origin_allowed(self):
        """No Origin means not a cross-site browser request (listener, curl).
        Anything else must be exactly this app. "null" and other ports are refused."""
        origin = self.headers.get("Origin")
        if origin is None:
            return True
        return origin.strip().lower() in {f"http://{a}" for a in self._own_authorities()}

    def _request_allowed(self):
        if self._host_allowed() and self._origin_allowed():
            return True
        self._json({"ok": False, "error": "forbidden origin"}, status=403)
        return False

    # CORS: echo the Origin only when it is this app. Never a wildcard.
    def _cors(self):
        origin = self.headers.get("Origin")
        if origin is not None and self._origin_allowed():
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-KALKI-Token")

    def _json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _text(self, txt, status=200, ctype="text/plain; charset=utf-8"):
        body = txt.encode("utf-8") if isinstance(txt, str) else txt
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    # Extension -> Content-Type for the frontend bundle. Anything not listed
    # is refused rather than served as octet-stream: app/ui/ holds only these
    # file types, so an unexpected extension means something is wrong.
    def do_OPTIONS(self):
        if not self._request_allowed():
            return
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            return {}
        if length <= 0:
            return {}
        if length > self.MAX_BODY:
            _srv("log")(f"rejected oversized body ({length} bytes) on {self.path}")
            # Drain a little so the socket isn't left half-read, then bail.
            try:
                self.rfile.read(min(length, 4096))
            except OSError:
                pass
            return {"__too_large__": True}
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            return {}
        return parsed if isinstance(parsed, dict) else {"__not_object__": True}

    def _safe_call(self, fn):
        """Wrap any handler. One bad request will NOT crash the server."""
        try:
            fn()
        except Exception as e:
            # WinError 10053 = browser closed the connection mid-poll (normal, not an error)
            if "10053" in str(e) or "10054" in str(e):
                return
            _srv("runtime_log").log_event(_srv("LOG_PATH"), "error", "handler_error", path=self.path.split("?")[0],
                                  detail=str(e), trace=traceback.format_exc(limit=8))
            try:
                self._json({"ok": False, "error": str(e)}, status=500)
            except OSError:
                pass

    # ── GET ─────────────────────────────────────────
    def do_GET(self):
        if self._request_allowed():
            self._safe_call(self._do_get_inner)

    def _do_get_inner(self):
        # removed local import
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if not self._require_auth(path):
            return

        route = (_srv("routes_pet").GET_ROUTES.get(path) or _srv("routes_settings").GET_ROUTES.get(path)
                 or _srv("routes_calendar").GET_ROUTES.get(path) or _srv("briefing").GET_ROUTES.get(path)
                 or _srv("focus").GET_ROUTES.get(path) or _srv("routes_screen_time").GET_ROUTES.get(path)
                 or _srv("skillsmod").GET_ROUTES.get(path) or _srv("learning").GET_ROUTES.get(path))
        if route:
            query_body = {k: v[0] if len(v) == 1 else v for k, v in urllib.parse.parse_qs(parsed.query).items()}
            payload, status = route(query_body)
            self._json(payload, status=status)
            return

        if path == "/api/skills/list":
            self._do_post_inner()
            return

        if path == "/api/tts/voices":
            self._json(_srv("tts_voices_payload")())
            return

        if path == "/api/health":
            self._json({**_srv("health_payload")(), "ts": time.time()}); return

        if path == "/" or path == "/index.html":
            try:
                crash_log_path = os.path.join(_srv("DATA_DIR"), "crash.log")
                if os.path.exists(crash_log_path):
                    # KSEC-05: the recovery page shows no log contents (they can hold
                    # paths and user text, and were rendered as raw HTML). The log stays on disk.
                    crash_details = "Details are saved in crash.log in KALKI's data folder."
                    html = f"""<!DOCTYPE html><html><head><title>KALKI Recovery</title><style>
                    body {{ background: #111; color: #fff; font-family: monospace; padding: 2rem; }}
                    </style></head><body>
                    <h1>KALKI Safe Mode</h1>
                    <p style="color:#ff5555;">System recovered from a critical error.</p>
                    <pre style="background:#000; padding:1rem; border:1px solid #333; overflow-x:auto;">{crash_details}</pre>
                    </body></html>"""
                    self._text(html, ctype="text/html; charset=utf-8")
                    return
                
                lock_path = os.path.join(_srv("DATA_DIR"), "updating.lock")
                if os.path.exists(lock_path):
                    if time.time() - os.path.getmtime(lock_path) < 300:
                        html = """<!DOCTYPE html><html><head><title>KALKI Updating</title>
                        <meta http-equiv="refresh" content="3">
                        <style>body { background: #111; color: #fff; font-family: sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; }</style>
                        </head><body><h2>KALKI is updating... Please wait.</h2></body></html>"""
                        self._text(html, ctype="text/html; charset=utf-8")
                        return
                    else:
                        try:
                            os.remove(lock_path)
                        except OSError as exc:
                            _srv("log")(f"stale updating.lock removal skipped: {exc}")

                # The v1 browser interface is gone: KALKI's interface is the desktop app.
                self._text(LOCAL_SERVICE_PAGE, ctype="text/html; charset=utf-8")
            except Exception as e:
                self._text(f"KALKI's local service hit an error: {e}", status=500)
            return


        if path == "/api/support":
            url = getattr(_srv("config"), "SUPPORT_URL", "https://buymeacoffee.com/maherbhatt")
            webbrowser.open(url)
            self._json({"ok": True})
            return

        if path == "/api/metrics":
            try:
                from core import model_manager
                data = model_manager.get_usage_metrics()
                self._json({"ok": True, "metrics": data})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/github/status":
            try:
                result = _srv("github_mod").get_notifications(limit=5)
                self._json({
                    "ok": bool(result.get("ok")),
                    "configured": bool(result.get("configured")),
                    "count": result.get("count", 0),
                    "notifications": result.get("notifications", []),
                    "pollInterval": result.get("pollInterval", 60),
                    "notModified": result.get("notModified", False),
                    "error": result.get("error", ""),
                })
            except Exception as e:
                self._json({"ok": False, "configured": False, "error": str(e)})
            return

        if path == "/api/dashboard":
            try:
                import core.productivity
                with core.productivity._lock:
                    prod_data = core.productivity._load_data()
                
                try:
                    tracker_status = core.productivity.tracking_status()
                except Exception:
                    tracker_status = {"available": False, "active": False}
                dashboard_data = {
                    "productivity": prod_data,
                    "screenTime": tracker_status,
                    "uptimeSec": int(time.time() - _srv("STATE")["started_at"]),
                    "state": _srv("STATE").get("workflow", _srv("STATE").get("current_routine", "idle")),
                    "focus": _srv("_focus_payload")(),
                    "memCount": _srv("cached_mem_count")()
                }
                self._json({"ok": True, "data": dashboard_data})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/clipboard_response":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            phrase = qs.get("phrase", [""])[0] or ""
            self._json(_srv("_handle_clipboard_response")(phrase))
            return


        if path == "/api/antivirus/status":
            import antivirus
            self._json(antivirus.get_antivirus_status())
            return

        if path == "/api/oversight/status":
            self._json({
                "ok": True,
                "alerts": _srv("oversight").recent_alerts(),
                "watchedSites": _srv("watchdog").list_sites(),
                "thresholds": {
                    "cpu": getattr(_srv("config"), "CPU_HIGH_PCT", 85),
                    "ram": getattr(_srv("config"), "RAM_HIGH_PCT", 85),
                    "disk_gb": getattr(_srv("config"), "DISK_LOW_GB", 5),
                    "battery_low": getattr(_srv("config"), "BATTERY_LOW_PCT", 20)
                }
            })
            return

        if path == "/api/system/telemetry":
            try:
                cpu_pct, _ram_pct, _disk_pct = _srv("cached_hardware_stats")()
                _ps = _srv("psutil")
                cpu_cores = _ps.cpu_count(logical=True) or os.cpu_count() or 1
                try:
                    freq = _ps.cpu_freq()
                except Exception:
                    freq = None
                mem = _ps.virtual_memory()
                try:
                    disk = _ps.disk_usage(os.path.abspath(os.sep))
                except Exception:
                    try:
                        disk = _ps.disk_usage(os.path.expanduser("~"))
                    except Exception:
                        disk = None
                try:
                    net = _ps.net_io_counters()
                except Exception:
                    net = None
                now_t = time.time()
                prev_net = getattr(self, "_last_net", None)
                dt = (now_t - prev_net[0]) if prev_net else 0.0
                if net is not None:
                    up_kbps = round(max(0.0, (net.bytes_sent - prev_net[1]) / 1024.0 / dt), 1) if (prev_net and dt > 0.2) else 0.0
                    down_kbps = round(max(0.0, (net.bytes_recv - prev_net[2]) / 1024.0 / dt), 1) if (prev_net and dt > 0.2) else 0.0
                    type(self)._last_net = (now_t, net.bytes_sent, net.bytes_recv)
                else:
                    up_kbps = 0.0
                    down_kbps = 0.0
                try:
                    uptime_sec = round(max(0.0, now_t - _ps.boot_time()))
                except Exception:
                    uptime_sec = 0
                bat = None
                try:
                    b = _ps.sensors_battery()
                    if b:
                        bat = {"percent": round(b.percent), "plugged": bool(b.power_plugged)}
                except Exception as exc:
                    _ = exc
                try:
                    _vol = _srv("get_volume_details", lambda: {"level": _srv("get_volume")(), "muted": _srv("get_mute")(), "supported": _srv("PYCAW_OK")})()
                except Exception as vol_exc:
                    _srv("log")(f"telemetry volume error: {vol_exc}")
                    _vol = {"level": None, "muted": None, "supported": False, "reason": str(vol_exc)}
                try:
                    _bright_info = _srv("get_brightness_details")()
                    _bright = _bright_info.get("level")
                except Exception as br_exc:
                    _srv("log")(f"telemetry brightness error: {br_exc}")
                    _bright_info = {"supported": False, "level": None, "backend": "", "reason": str(br_exc)}
                    _bright = None
                try:
                    _radios = _srv("get_radios_status")()
                except Exception as r_exc:
                    _radios = {"supported": False, "bluetoothOn": None, "wifiOn": None, "reason": str(r_exc)}
                self._json({
                    "ok": True,
                    "cpu_percent": cpu_pct,
                    "cpu_cores": cpu_cores,
                    "cpu_freq_mhz": round(freq.current) if freq else None,
                    "memory": {
                        "total_mb": round(mem.total / (1024*1024)),
                        "used_mb": round(mem.used / (1024*1024)),
                        "percent": mem.percent
                    },
                    "disk": {
                        "total_gb": round(disk.total / (1024*1024*1024), 1),
                        "used_gb": round(disk.used / (1024*1024*1024), 1),
                        "percent": disk.percent
                    } if disk is not None else {"total_gb": None, "used_gb": None, "percent": None},
                    "network": {
                        "bytes_sent": net.bytes_sent,
                        "bytes_recv": net.bytes_recv,
                        "up_kbps": up_kbps,
                        "down_kbps": down_kbps,
                    } if net is not None else {"bytes_sent": 0, "bytes_recv": 0, "up_kbps": 0.0, "down_kbps": 0.0},
                    "battery": bat,
                    "uptime_sec": uptime_sec,
                    "volume": _vol,
                    "brightness": _bright,
                    "brightness_info": _bright_info,
                    "radios": _radios,
                    "hardware": getattr(_srv("config"), "HARDWARE_PROFILE", {}),
                    "os": sys.platform,
                    "hostname": os.environ.get("COMPUTERNAME", os.environ.get("HOSTNAME", "Desktop"))
                })
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/processes":
            try:
                _ps = _srv("psutil")
                procs = []
                live_pids = set()
                ncores = max(1, _ps.cpu_count(logical=True) or 1)
                for p in _ps.process_iter(['pid', 'name', 'memory_info']):
                    try:
                        pid = p.info['pid']
                        live_pids.add(pid)
                        cached_p = _srv("_PROC_CPU_CACHE").get(pid)
                        if cached_p is None:
                            _srv("_PROC_CPU_CACHE")[pid] = p
                            raw_cpu = p.cpu_percent(interval=None)
                        else:
                            raw_cpu = cached_p.cpu_percent(interval=None)
                        mem_mb = round(p.info['memory_info'].rss / (1024*1024), 1) if p.info.get('memory_info') else 0
                        procs.append({
                            "pid": pid,
                            "name": p.info['name'],
                            "mem_mb": mem_mb,
                            "cpu": round(min(100.0, float(raw_cpu or 0.0) / ncores), 1),
                        })
                    except (_ps.NoSuchProcess, _ps.AccessDenied):
                        pass
                for dead_pid in list(_srv("_PROC_CPU_CACHE").keys()):
                    if dead_pid not in live_pids:
                        _srv("_PROC_CPU_CACHE").pop(dead_pid, None)
                procs.sort(key=lambda x: (x["mem_mb"], x["cpu"]), reverse=True)
                self._json({"ok": True, "processes": procs[:60]})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/status":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            hidden = qs.get("hidden", ["0"])[0] == "1"
            is_listener = "client=listener" in self.path
            self._json(_srv("build_status_payload")(hidden=hidden, is_listener=is_listener))
            return

        if path == "/api/search/all":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            q = (qs.get("q") or qs.get("query") or [""])[0]
            limit = (qs.get("limit") or ["20"])[0]
            self._json(_srv("search_fts").search_all(q, limit))
            return

        if path == "/api/models":
            models = ["auto"]
            if getattr(_srv("config"), "GEMINI_API_KEY", "") and not getattr(_srv("config"), "GEMINI_API_KEY", "").startswith("PASTE_"):
                models += ["gemini-2.5-flash", "gemini-flash-latest"]
            if getattr(_srv("config"), "OPENAI_API_KEY", "") and not getattr(_srv("config"), "OPENAI_API_KEY", "").startswith("PASTE_"):
                models += ["gpt-4o-mini", "gpt-4o"]
            if getattr(_srv("config"), "ANTHROPIC_API_KEY", "") and not getattr(_srv("config"), "ANTHROPIC_API_KEY", "").startswith("PASTE_"):
                models += ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"]
            if getattr(_srv("config"), "GROQ_API_KEY", "") and not getattr(_srv("config"), "GROQ_API_KEY", "").startswith("PASTE_"):
                models += _srv("AVAILABLE_GROQ_MODELS")
            if _srv("cloud_ai").configured():
                models.append("kalki-cloud")
            self._json({"models": models})
            return

        if path == "/api/settings/export":
            content = _srv("routes_settings").export_text()  # Never includes a secret.
            if content is not None:
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Disposition', 'attachment; filename="kalki_config_backup.json"')
                self.end_headers()
                self.wfile.write(content.encode("utf-8"))
            else:
                self._json({"ok": False, "error": "No config file exists."})
            return

        if path == "/api/history":
            # The rolling context window the model actually sees. The frontend
            # owns conversation organisation in IndexedDB; this lets it
            # reconcile voice turns recorded while the window was closed.
            hist = _srv("load_history")()
            self._json({
                "ok": True,
                "history": hist,
                "maxHistory": getattr(_srv("config"), "MAX_HISTORY", 20),
            })
            return

        if path == "/api/memories":
            self._json({"memories": _srv("load_memory")()})
            return

        if path == "/api/memory/list":
            payload, status = _srv("routes_memory").list_memories({})
            self._json(payload, status=status)
            return

        if path == "/api/threads/list":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            body_arg = {}
            if qs.get("since"):
                try:
                    body_arg["since"] = int(float(qs["since"][0]))
                except (ValueError, TypeError) as err:
                    _ = err
            if qs.get("summary") in (["1"], ["true"]):
                body_arg["summary"] = True
            payload, status = _srv("routes_threads").list_threads(body_arg)
            self._json(payload, status=status)
            return

        if path == "/api/threads/search":
            from urllib.parse import urlparse, parse_qs
            qs = parse_qs(urlparse(self.path).query)
            q = (qs.get("q") or qs.get("query") or [""])[0]
            payload, status = _srv("routes_threads").search_threads({"q": q})
            self._json(payload, status=status)
            return

        if path == "/api/wifi/overview":
            self._handle_wifi("overview", {})
            return

        if path == "/api/wifi/nearby":
            self._handle_wifi("nearby", {})
            return

        if path == "/api/cloud/usage":
            self._json(_srv("cloud_ai").usage())
            return

        if path == "/api/workflow/list":
            custom_map = _srv("workflows").get_custom_routines()
            self._json({
                "ok": True,
                "routines": [
                    {
                        "name": name,
                        "actions": [list(step) for step in steps],
                        "aliases": _srv("workflows").MODE_ALIASES.get(name, []),
                        "custom": name in custom_map,
                    }
                    for name, steps in _srv("workflows").MODES.items()
                ],
            })
            return

        if path == "/api/music/playlists":
            import orchestrator
            self._json({"ok": True, "playlists": orchestrator.load_playlists()})
            return

        if path == "/api/screen/context":
            import orchestrator
            self._json({"ok": True, "window": orchestrator.active_window_title()})
            return

        if path == "/api/media/now" or path == "/api/media/now_json":
            try:
                self._json(_srv("_media_now_payload")())
            except Exception as e:
                self._json({"ok": False, "status": "Error", "error": str(e), "title": "Nothing playing", "artist": ""}, status=500)
            return

        if path == "/favicon.ico":
            path = "/assets/kalki_icon.ico"

        if path.startswith("/assets/"):
            try:
                local_path = str(_public_asset(path, _srv("APP_ROOT"), _srv("BASE_DIR")))
                with open(local_path, "rb") as f:
                    content = f.read()
                ctype = "image/png" if local_path.endswith(".png") else "image/x-icon" if local_path.endswith(".ico") else "application/octet-stream"
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(content)))
                self.end_headers()
                self.wfile.write(content)
            except Exception:
                self._text("Not found", status=404)
            return

        self._text("Not found", status=404)

    # ── POST ────────────────────────────────────────
    def do_POST(self):
        if self._request_allowed():
            self._safe_call(self._do_post_inner)

    def _handle_wifi(self, action, body):
        ssid = str(body.get("ssid") or "").strip()
        if action == "overview":
            self._json(_srv("wifi_security").overview())
        elif action == "nearby":
            self._json(_srv("wifi_security").scan_nearby())
        elif action == "reveal":
            if not _srv("ask_native_permission")(f"show the saved password for Wi-Fi network '{ssid}'", always=True):
                self._json({"ok": False, "kind": "denied", "error": "You declined the request."}, status=403)
                return
            result = _srv("wifi_security").reveal_password(ssid)
            if result.get("ok"):
                _srv("add_activity")(f"Showed the Wi-Fi password for {ssid}", "user", kind="security")
            self._json(result)
        elif action == "audit":
            if not _srv("ask_native_permission")("check the strength of every saved Wi-Fi password", always=True):
                self._json({"ok": False, "kind": "denied", "error": "You declined the request."}, status=403)
                return
            result = _srv("wifi_security").audit_passwords()
            if result.get("ok"):
                _srv("add_activity")("Checked saved Wi-Fi password strength", "user", kind="security")
            self._json(result)
        elif action == "forget":
            if not _srv("ask_native_permission")(f"forget Wi-Fi network '{ssid}'. Reconnecting will need its password", always=True):
                self._json({"ok": False, "kind": "denied", "error": "You declined the request."}, status=403)
                return
            result = _srv("wifi_security").forget_network(ssid)
            if result.get("ok"):
                _srv("add_activity")(f"Forgot Wi-Fi network {ssid}", "user", kind="security")
            self._json(result)
        elif action == "autoconnect":
            enabled = bool(body.get("enabled"))
            result = _srv("wifi_security").set_auto_connect(ssid, enabled)
            if result.get("ok"):
                _srv("add_activity")(result["message"], "user", kind="security")
            self._json(result)
        else:
            self._json({"ok": False, "error": "unknown Wi-Fi action"}, status=404)

    def _handle_update_install(self):
        import core.updater as updater
        available = updater.STATE_UPDATE_AVAILABLE
        if not available.get("version"):
            self._json({"ok": False, "error": "No update is available."}, status=400)
            return
        if not _srv("ask_native_permission")(f"download and install KALKI {available['version']}", always=True):
            self._json({"ok": False, "kind": "denied", "error": "You declined the update."}, status=403)
            return
        threading.Thread(target=updater.install_available_update, args=(_srv("APP_ROOT"),), daemon=True).start()
        self._json({"ok": True})

    def _do_post_inner(self):
        _srv("tool_policy").reset()
        path = urllib.parse.urlparse(self.path).path

        if not self._authorized():
            self._json({"ok": False, "error": "authentication required"}, status=401)
            return

        body = self._read_json()
        if body.get("__not_object__"):
            self._json({"ok": False, "error": "request body must be a JSON object"}, status=400)
            return

        route = (_srv("routes_productivity").POST_ROUTES.get(path) or _srv("routes_memory").POST_ROUTES.get(path)
                 or _srv("routes_threads").POST_ROUTES.get(path) or _srv("routes_pet").POST_ROUTES.get(path)
                 or _srv("approvals").POST_ROUTES.get(path) or _srv("activity").POST_ROUTES.get(path)
                 or _srv("routes_settings").POST_ROUTES.get(path) or _srv("routes_calendar").POST_ROUTES.get(path)
                 or _srv("routes_setup").POST_ROUTES.get(path) or _srv("routes_backup").POST_ROUTES.get(path)
                 or _srv("focus").POST_ROUTES.get(path) or _srv("routes_screen_time").POST_ROUTES.get(path)
                 or _srv("location_provider").POST_ROUTES.get(path) or _srv("voice_turn").POST_ROUTES.get(path)
                 or _srv("skillsmod").POST_ROUTES.get(path) or _srv("learning").POST_ROUTES.get(path)
                 or _srv("cloud_ai").POST_ROUTES.get(path))
        if route:
            payload, status = route(body)
            _srv("events").notify_status()
            self._json(payload, status=status)
            return
        if body.get("__too_large__"):
            self._json({"ok": False, "error": "request too large"}, status=413)
            return

        if path == "/api/clipboard_response":
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            phrase = body.get("phrase") if "phrase" in body else (qs.get("phrase", [""])[0] or "")
            self._json(_srv("_handle_clipboard_response")(phrase))
            return

        if path == "/api/listener_state":
            _srv("STATE")["listener_mic_muted"] = bool(body.get("muted"))
            _srv("events").notify_status()
            self._json({"ok": True})
            return

        
        if path == "/api/skills/list":
            skills = [
                {"id": "calendar", "name": "Google Calendar", "enabled": bool(getattr(_srv("config"), "SKILL_CALENDAR_ENABLED", True)), "needs": ["Google credentials"]},
                {"id": "spotify", "name": "Spotify", "enabled": bool(getattr(_srv("config"), "SKILL_SPOTIFY_ENABLED", True)), "needs": ["Spotify credentials"]},
                {"id": "github", "name": "GitHub", "enabled": bool(getattr(_srv("config"), "SKILL_GITHUB_ENABLED", True)), "needs": ["GitHub token"]},
                {"id": "search", "name": "Web Search", "enabled": bool(getattr(_srv("config"), "SKILL_SEARCH_ENABLED", True)), "needs": []},
            ]
            self._json({"ok": True, "skills": skills})
            return

        if path == "/api/skills/toggle":
            raw_id = str(body.get("id") or body.get("name") or "").strip().lower()
            valid = {"calendar", "spotify", "github", "search"}
            if raw_id not in valid:
                self._json({"ok": False, "error": f"Unknown skill '{raw_id}'"}, status=400)
                return
            enabled = bool(body.get("enabled"))
            key = f"SKILL_{raw_id.upper()}_ENABLED"
            setattr(_srv("config"), key, enabled)
            try:
                _srv("routes_settings").persist_user_settings({key: enabled})
            except Exception as exc:
                _ = exc
            self._json({"ok": True, "id": raw_id, "enabled": enabled})
            return
            

        if path == "/api/recovery/clear":
            try:
                os.remove(os.path.join(_srv("DATA_DIR"), "crash.log"))
            except FileNotFoundError:
                pass  # Already gone.
            self._json({"ok": True})
            return

        if path == "/api/cloud_restore":
            try:
                from core import cloud_sync
                uid = getattr(_srv("config"), "OWNER_NAME", "default_user")

                passphrase = body.get("passphrase")
                if not passphrase:
                    passphrase = getattr(_srv("config"), "CLOUD_SYNC_PASSPHRASE", "")
                
                _data_dir = _srv("DATA_DIR")
                m1 = cloud_sync.restore_memory_from_cloud(uid, os.path.join(_data_dir, "memory.json"), passphrase)
                m2 = cloud_sync.restore_history_from_cloud(uid, os.path.join(_data_dir, "history.json"), passphrase)
                
                restored = (["memory"] if m1 else []) + (["history"] if m2 else [])
                if restored:
                    _srv("db").reimport_legacy(restored, _data_dir)
                    self._json({"ok": True, "message": "Restore successful."})
                else:
                    self._json({"ok": False, "error": "No cloud backups found or restore failed."})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        if path == "/api/meeting/start":
            import core.meeting_mode
            if core.meeting_mode.start_meeting():
                self._json({"ok": True, "message": "Meeting recording started."})
            else:
                self._json({"ok": False, "error": "Already recording."})
            return
            
        if path == "/api/meeting/stop":
            import core.meeting_mode
            if core.meeting_mode.stop_meeting():
                self._json({"ok": True, "message": "Meeting recording stopped, processing action items."})
            else:
                self._json({"ok": False, "error": "Not recording."})
            return

        if path == "/api/tts/test":
            phrase = (body.get("text") or "").strip() or (f"Voice check complete{_srv("_owner_addr")()}." if _srv("_owner_addr")() else "Voice check complete — loud and clear.")
            ok = _srv("speak")(phrase)
            self._json({
                "ok": bool(ok),
                "provider": _srv("_tts_provider")(),
                "lastProvider": _srv("STATE").get("last_tts_provider", ""),
                "lastError": _srv("STATE").get("last_tts_error", ""),
                "probeError": _srv("PYGAME_PROBE_ERROR"),
            })
            return

        if path == "/api/stop":
            ok = _srv("stop_speaking")()
            self._json({"ok": ok}); return

        if path == "/api/wake":
            cmd = (body.get("cmd") or "").strip()
            ui_alive = _srv("is_ui_alive")()

            # Always try to surface KALKI — function focuses existing tab if
            # one is open, otherwise launches Chrome. No duplicate tabs.
            if getattr(_srv("config"), "OPEN_BROWSER_ON_WAKE", True):
                threading.Thread(target=_srv("open_browser_to_ui"), daemon=True).start()

            # Always flag wake so any live UI engages listening
            _srv("STATE")["wake_pending"] = True
            _srv("STATE")["wake_requested_at"] = time.time()
            _srv("events").publish("wake", {"cmd": cmd, "ts": _srv("STATE")["wake_requested_at"]})
            _srv("events").notify_status()

            # Inline command path — handle now, speak result
            if cmd:
                handled, reply = _srv("handle_local")(cmd)
                if not handled:
                    try:
                        convo = _srv("_shared_context")() + [{"role": "user", "content": cmd}]
                        with _srv("_ReplyInProgress")():
                            reply = _srv("ask_ai")(convo)
                    except Exception as e:
                        reply = f"My link hiccuped — say that again? ({str(e)[:80]})"
                
                # Act on any [TASK: ...] style text, then remove it from what gets spoken.
                reply = _srv("_apply_reply_actions")(reply)

                # Record exchange so UI can render it
                reply = _srv("maybe_add_joke_offer")(cmd, reply)
                _srv("_share_exchange")(cmd, reply, "voice")
                _srv("append_history")(cmd, reply)
                _srv("speak")(reply)
                self._json({"ok": True, "reply": reply, "handled": handled})
                return

            # No inline — short ack if UI was already up, full greeting if first wake
            if ui_alive:
                _srv("speak")(f"Yes{_srv("_owner_addr")()}?")
                self._json({"ok": True, "ack": True})
            else:
                greet = _srv("build_greeting")()
                _srv("speak")(greet)
                self._json({"ok": True, "reply": greet, "greeting": True})
            return


        if path == "/api/antivirus/scan/file":
            import antivirus
            f_path = body.get("path", "")
            res = antivirus.scan_file(f_path)
            self._json(res)
            return

        if path == "/api/antivirus/scan/quick":
            import antivirus
            res = antivirus.scan_quick()
            self._json(res)
            return

        if path == "/api/antivirus/scan/processes":
            import antivirus
            res = antivirus.scan_processes()
            self._json(res)
            return

        if path == "/api/antivirus/scan/url":
            import antivirus
            url = body.get("url", "")
            res = antivirus.scan_url(url)
            self._json(res)
            return

        if path == "/api/antivirus/quarantine":
            import antivirus
            f_path = body.get("path", "")
            threat = body.get("threat", "Generic.Threat")
            res = antivirus.quarantine_file(f_path, threat)
            self._json(res)
            return

        if path == "/api/antivirus/threats/resolve":
            import antivirus
            t_id = body.get("id", "")
            # KSEC-04: no default action. A missing or unknown action changes nothing on disk.
            action = str(body.get("action") or "").strip().lower()
            if action not in ("restore", "delete"):
                self._json({"ok": False, "error": "Choose restore or delete."}, 400)
                return
            res = antivirus.resolve_quarantine(t_id, action)
            self._json(res)
            return

        if path == "/api/antivirus/settings":
            import antivirus
            updates = body.get("updates", {})
            try:
                res = antivirus.update_shield_settings(updates)
            except ValueError as exc:
                self._json({"ok": False, "error": str(exc)}, 400)
                return
            except OSError:
                self._json({"ok": False, "error": "Could not save shield settings. Check disk space and folder access."}, 500)
                return
            self._json({"ok": True, "shields": res})
            return

        if path == "/api/antivirus/clipboard":
            import antivirus
            text = body.get("text", "")
            res = antivirus.inspect_clipboard(text)
            self._json({"ok": True, "result": res})
            return

        if path == "/api/antivirus/shields/sweep":
            import antivirus
            res = antivirus.sweep_active_shields()
            self._json(res, status=200 if res.get("ok") else 500)
            return

        if path == "/api/antivirus/defender/update":
            import antivirus
            res = antivirus.update_defender_signatures()
            self._json(res, status=200 if res.get("ok") else 500)
            return

        if path == "/api/oversight/watchdog/add":
            url = body.get("url", "")
            label = body.get("label", url)
            _srv("watchdog").add_site(url, label)
            self._json({"ok": True})
            return

        if path == "/api/oversight/watchdog/remove":
            url = body.get("url", "")
            _srv("watchdog").remove_site(url)
            self._json({"ok": True})
            return

        if path == "/api/oversight/watchdog/check":
            url = body.get("url", "")
            res = _srv("watchdog").check_site(url)
            self._json({"ok": True, "result": res})
            return

        if path == "/api/chat":
            stream_req = bool(body.get("stream", False))
            if not stream_req:
                payload, status = _srv("run_chat_turn")(body, emit=None)
                self._json(payload, status=status)
                return

            stream_started = False

            def _emit_sse(frame):
                nonlocal stream_started
                if not stream_started:
                    stream_started = True
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/event-stream')
                    self.send_header('Cache-Control', 'no-cache')
                    self.send_header('Connection', 'close')
                    self.end_headers()
                self.wfile.write(f"data: {json.dumps(frame)}\n\n".encode())
                self.wfile.flush()

            res = _srv("run_chat_turn")(body, emit=_emit_sse)
            if res is not None and not stream_started:
                payload, status = res
                self._json(payload, status=status)
            return

        if path == "/api/report":
            response = str(body.get("response") or "").strip()
            reason = str(body.get("reason") or "other").strip().lower()
            details = str(body.get("details") or "").strip()
            prompt = str(body.get("prompt") or "").strip()
            allowed_reasons = {"harmful", "hateful", "sexual", "privacy", "misleading", "other"}
            if not response:
                self._json({"ok": False, "error": "response is required"}, status=400)
                return
            if reason not in allowed_reasons:
                self._json({"ok": False, "error": "invalid report reason"}, status=400)
                return
            report = {
                "id": f"report-{int(time.time() * 1000)}",
                "createdAt": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds") + "Z",
                "reason": reason,
                "details": details[:1200],
                "prompt": prompt[:4000],
                "response": response[:12000],
                "model": _srv("STATE").get("model", "auto"),
            }
            try:
                with open(_srv("REPORTS_PATH"), "a", encoding="utf-8") as report_file:
                    report_file.write(json.dumps(report, ensure_ascii=False) + "\n")
                _srv("log")(f"AI response report saved: {report['id']} ({reason})")
                self._json({"ok": True, "reportId": report["id"]})
            except Exception as exc:
                self._json({"ok": False, "error": f"could not save report: {exc}"}, status=500)
            return

        # ── Sovereign Desktop System Operations ───────────
        if path == "/api/system/files/list":
            req_path = body.get("path") or _srv("WORKSPACE_DIR")
            safe_target, err = _srv("_validate_safe_path")(req_path)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            if not os.path.isdir(safe_target):
                self._json({"ok": False, "error": f"Directory not found: {safe_target}"}, status=404)
                return
            try:
                items = []
                for entry in os.scandir(safe_target):
                    try:
                        stat = entry.stat()
                        items.append({
                            "name": entry.name,
                            "path": entry.path,
                            "is_dir": entry.is_dir(),
                            "size": stat.st_size if not entry.is_dir() else 0,
                            "modified": stat.st_mtime
                        })
                    except OSError:
                        pass  # A file that vanished or can't be read is left out of the list.
                items.sort(key=lambda x: (not x["is_dir"], x["name"].lower()))
                self._json({"ok": True, "path": safe_target, "items": items})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/read":
            req_path = (body.get("path") or "").strip()
            safe_target, err = _srv("_validate_safe_path")(req_path)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            if not os.path.isfile(safe_target):
                self._json({"ok": False, "error": f"File not found: {req_path}"}, status=404)
                return
            try:
                with open(safe_target, "r", encoding="utf-8", errors="replace") as f:
                    file_content = f.read()
                self._json({"ok": True, "path": safe_target, "content": file_content})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/write":
            req_path = (body.get("path") or "").strip()
            file_content = body.get("content")
            if not req_path or file_content is None:
                self._json({"ok": False, "error": "path and content required"}, status=400)
                return
            safe_target, err = _srv("_validate_safe_path")(req_path, write=True)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            try:
                os.makedirs(os.path.dirname(safe_target), exist_ok=True)
                with open(safe_target, "w", encoding="utf-8") as f:
                    f.write(file_content)
                self._json({"ok": True, "path": safe_target, "bytes": len(file_content)})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/files/reveal":
            req_path = (body.get("path") or "").strip()
            safe_target, err = _srv("_validate_safe_path")(req_path)
            if err:
                self._json({"ok": False, "error": err}, status=403)
                return
            if not os.path.exists(safe_target):
                self._json({"ok": False, "error": "Path not found"}, status=404)
                return
            try:
                if sys.platform == "win32":
                    _srv("_reveal_in_explorer")(safe_target)
                elif sys.platform == "darwin":
                    subprocess.Popen(["open", "-R", safe_target])
                else:
                    subprocess.Popen(["xdg-open", os.path.dirname(safe_target)])
                self._json({"ok": True})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/system/process/kill":
            pid = body.get("pid")
            confirmed = body.get("confirmed", False)
            if not pid:
                self._json({"ok": False, "error": "pid required"}, status=400)
                return
            try:
                target_pid = int(pid)
                if target_pid <= 4 or target_pid == os.getpid():
                    self._json({"ok": False, "error": "Cannot terminate critical system process or self."}, status=403)
                    return
                proc = _srv("psutil").Process(target_pid)
                proc_name = proc.name().lower()
                protected_names = {
                    "csrss.exe", "lsass.exe", "services.exe", "smss.exe", "wininit.exe",
                    "explorer.exe", "msmpeng.exe", "securityhealthservice.exe", "antigravity.exe"
                }
                if proc_name in protected_names:
                    self._json({"ok": False, "error": f"Process '{proc_name}' is protected and cannot be terminated."}, status=403)
                    return
                if not confirmed:
                    self._json({
                        "ok": False,
                        "requires_confirmation": True,
                        "prompt": f"Terminate process '{proc_name}' (PID {target_pid})?"
                    }, status=200)
                    return
                proc.kill()
                self._json({"ok": True, "message": f"Killed process {target_pid} ({proc_name})"})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path.startswith("/api/wifi/"):
            self._handle_wifi(path.rsplit("/", 1)[-1], body)
            return

        if path == "/api/update/install":
            self._handle_update_install()
            return

        if path == "/api/auth/logout":
            _srv("runtime_security").rotate_auth_token()
            self._json({"ok": True, "message": "Logged out and token rotated."})
            return

        if path == "/api/command":
            cmd = (body.get("cmd") or "").strip()
            handled, reply = _srv("handle_local")(cmd)
            if handled:
                reply = _srv("maybe_add_joke_offer")(cmd, reply)
                _srv("speak")(reply)
            _srv("_remember_from_turn")(cmd, reply)
            self._json({"handled": handled, "reply": reply})
            return

        if path == "/api/memory":
            fact = (body.get("fact") or "").strip()
            if not fact:
                self._json({"ok": False, "error": "empty fact"}, status=400)
                return
            n = _srv("add_memory")(fact)
            self._json({"ok": True, "count": n})
            return


        if path == "/api/model":
            model = (body.get("model") or "").strip()
            if model:
                _srv("STATE")["model"] = model
                _srv("events").notify_status()
            self._json({"ok": True, "model": _srv("STATE")["model"]})
            return

        if path == "/api/search/all":
            q = (body.get("q") or body.get("query") or "").strip()
            limit = body.get("limit", 20)
            self._json(_srv("search_fts").search_all(q, limit))
            return

        if path == "/api/search":
            q = (body.get("q") or body.get("query") or "").strip()
            if not q:
                self._json({"ok": False, "error": "missing query"}, status=400)
                return
            try:
                data = _srv("web_search")(q, n=int(body.get("n") or 6))
                self._json({"ok": True, "query": q, **data})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        # ── Vault ──────────────────────────────────────
        if path == "/api/vault/save":
            label = (body.get("label") or "").strip()
            if not label:
                self._json({"ok": False, "error": "label required"}, status=400); return
            res = _srv("vault").save_entry(
                label,
                username=(body.get("username") or "").strip(),
                password=(body.get("password") or "").strip(),
                url=(body.get("url") or "").strip(),
                notes=(body.get("notes") or "").strip(),
            )
            if isinstance(res, dict) and res.get("error"):
                self._json({"ok": False, "error": res["error"]}, status=500); return
            self._json({"ok": True, "label": label}); return

        if path == "/api/vault/get":
            label = (body.get("label") or "").strip()
            e = _srv("vault").find_entry(label) if label else None
            self._json({"ok": bool(e), "entry": e}); return

        if path == "/api/vault/delete":
            label = (body.get("label") or "").strip()
            self._json({"ok": _srv("vault").delete_entry(label)}); return

        if path == "/api/parse_document":
            name = (body.get("name") or "").strip()
            data_b64 = (body.get("data") or "").strip()
            if not name or not data_b64:
                self._json({"ok": False, "error": "name and data required"}, status=400); return
            try:
                from core import file_intelligence
                file_bytes = base64.b64decode(data_b64)
                text = file_intelligence.parse_binary_document(name, file_bytes)
                self._json({"ok": True, "text": text[:100000]})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/telemetry/checkin":
            if getattr(_srv("config"), "TELEMETRY_ENABLED", False) is not True:
                self._json({"ok": False, "error": "telemetry disabled"}); return
            try:
                from core import telemetry
                event_name = (body.get("event") or "heartbeat").strip()
                properties = body.get("properties") or {}
                properties["version"] = getattr(_srv("config"), "CURRENT_VERSION", "v1.0.17")
                properties["os"] = os.name
                telemetry.log_event_anonymous(event_name, properties)
                self._json({"ok": True, "secretStatus": _srv("_settings_status")(_srv("SECRET_SETTING_KEYS"))})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return



        # ── Vision: uploaded image ─────────────────────
        if path == "/api/vision/image":
            img_b64 = (body.get("image") or "").strip()
            question = (body.get("question") or "").strip()
            if not img_b64:
                self._json({"ok": False, "error": "image required"}, status=400); return
            result = _srv("vision").analyze_user_image(img_b64, question)
            if not body.get("quiet"):
                _srv("speak")(result.get("reply", ""))
            self._json({"ok": True, **result}); return

        # ── Vision: screenshot ─────────────────────────
        if path == "/api/screen":
            question = (body.get("question") or "").strip()
            with _srv("screen_log").reason("the screen tile or a screen question"):
                result = _srv("vision").analyze_screen(question or "What is on screen right now?")
            if result["mode"] == "ocr":
                try:
                    result["reply"] = _srv("ask_ai")([{
                        "role": "user",
                        "content": (f"OCR text from screen:\n{result['ocr'][:4000]}\n\n"
                                    f"Question: {result['question']}"),
                    }])
                except Exception as e:
                    result["reply"] = f"AI failed on OCR: {e}"
            _srv("speak")(result.get("reply", ""))
            self._json({"ok": True, **result}); return

        if path == "/api/screen/capture":
            try:
                with _srv("screen_log").reason("you attached the screen to a chat"):
                    img_b64 = _srv("vision").screenshot_b64()
                if img_b64:
                    self._json({"ok": True, "image": f"data:image/jpeg;base64,{img_b64}"})
                else:
                    self._json({"ok": False, "error": "Screen capture returned no image"})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        # ── Code generation / execution ────────────────
        if path == "/api/system/exec":
            self._json({
                "ok": False,
                "error": "Direct /api/system/exec execution is removed; use confirmation-gated workflows.",
                "blocked": "endpoint_removed",
            }, status=403); return

        if path == "/api/code/confirm":
            coder_mod = _srv("coder")
            if not coder_mod.host_execution_enabled():
                self._json({
                    "ok": False,
                    "error": "Host code execution is disabled (ALLOW_HOST_CODE_EXECUTION=False).",
                    "blocked": "host_execution_disabled",
                    "warning": coder_mod.HOST_EXEC_WARNING,
                }, status=403); return
            code = body.get("code") or ""
            lang = (body.get("lang") or body.get("language") or "python").strip()
            if not code.strip():
                self._json({"ok": False, "error": "code required"}, status=400); return
            if not _srv("ask_native_permission")(f"authorize running {lang} code on this PC ({len(code)} chars)", always=True):
                self._json({"ok": False, "error": "Execution confirmation declined.", "blocked": "denied"}, status=403); return
            token = coder_mod.issue_exec_confirmation_token(coder_mod.code_digest(code, lang))
            self._json({"ok": True, "execToken": token, "warning": coder_mod.HOST_EXEC_WARNING}); return

        if path == "/api/code/generate":
            coder_mod = _srv("coder")
            prompt = (body.get("prompt") or "").strip()
            lang = (body.get("lang") or "python").strip()
            should_run = bool(body.get("run"))
            if not prompt:
                self._json({"ok": False, "error": "prompt required"}, status=400); return
            try:
                code, raw = coder_mod.generate_code(_srv("ask_ai"), prompt, lang=lang)
                path_out = coder_mod.save_script(prompt.replace(" ", "_")[:30] or "script", code, lang)
                run_result = None
                if should_run:
                    if not coder_mod.host_execution_enabled():
                        self._json({
                            "ok": False,
                            "code": code,
                            "path": path_out,
                            "error": "Script generated and saved, but host execution is disabled.",
                            "blocked": "host_execution_disabled",
                            "warning": coder_mod.HOST_EXEC_WARNING,
                        }, status=403); return
                    exec_token = str(body.get("execToken") or "").strip()
                    native_ok = False
                    if body.get("confirmed") is True and not exec_token:
                        native_ok = bool(_srv("ask_native_permission")(
                            f"run generated {lang} script ({os.path.basename(path_out)}) on this PC", always=True
                        ))
                    elif not exec_token or body.get("confirmed") is not True:
                        self._json({
                            "ok": False,
                            "code": code,
                            "path": path_out,
                            "requiresConfirmation": True,
                            "blocked": "confirmation_required",
                            "error": "Explicit confirmed: true and signed execToken (or native approval) required to execute generated code.",
                            "warning": coder_mod.HOST_EXEC_WARNING,
                        }, status=403); return
                    run_result = coder_mod.run_script(path_out, lang, confirm_token=exec_token, native_approved=native_ok)
                    if run_result.get("blocked"):
                        self._json({"ok": False, "code": code, "path": path_out, **run_result}, status=403); return
                self._json({"ok": True, "code": code, "path": path_out, "run": run_result})
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/code/run":
            coder_mod = _srv("coder")
            code = body.get("code") or ""
            lang = (body.get("lang") or body.get("language") or "python").strip()
            if not coder_mod.host_execution_enabled():
                self._json({
                    "ok": False,
                    "error": "Host code execution is disabled (ALLOW_HOST_CODE_EXECUTION=False).",
                    "blocked": "host_execution_disabled",
                    "warning": coder_mod.HOST_EXEC_WARNING,
                }, status=403); return
            exec_token = str(body.get("execToken") or "").strip()
            if body.get("confirmed") is not True:
                self._json({
                    "ok": False,
                    "requiresConfirmation": True,
                    "blocked": "confirmation_required",
                    "error": "Explicit confirmed: true and signed confirmation required to execute host code.",
                    "warning": coder_mod.HOST_EXEC_WARNING,
                }, status=403); return
            native_ok = False
            if not exec_token:
                native_ok = bool(_srv("ask_native_permission")(
                    f"execute {lang} code directly on this PC ({len(code)} chars)", always=True
                ))
                if not native_ok:
                    self._json({
                        "ok": False,
                        "blocked": "confirmation_required",
                        "error": "Execution declined or missing signed execToken.",
                        "warning": coder_mod.HOST_EXEC_WARNING,
                    }, status=403); return
            out = coder_mod.run_inline(code, lang=lang, confirm_token=exec_token, native_approved=native_ok)
            status_code = 403 if out.get("blocked") else 200
            self._json({"ok": not bool(out.get("error") or out.get("blocked")), **out}, status=status_code); return

        # ── Cyber toolkit ──────────────────────────────
        if path == "/api/cyber/hash":
            text_in = body.get("text") or ""
            algo    = (body.get("algo") or "sha256").strip()
            self._json({"ok": True, "algo": algo, "hash": _srv("cybertools").hash_text(text_in, algo)}); return

        if path == "/api/cyber/identify":
            self._json({"ok": True, "guesses": _srv("cybertools").identify_hash(body.get("hash") or "")}); return

        if path == "/api/cyber/crack":
            r = _srv("cybertools").crack_hash_dict(
                body.get("hash") or "",
                wordlist_path=body.get("wordlist") or None,
            )
            self._json({"ok": True, **r}); return

        if path == "/api/cyber/portscan":
            host = (body.get("host") or "").strip()
            ports = body.get("ports") or None
            allowed, reason = _srv("cybertools").authorize_scan_target(host)
            if not allowed:
                self._json({"ok": False, "host": host, "error": reason, "blocked": "unverified_target"}, status=403); return
            r = _srv("cybertools").port_scan(host, ports=ports)
            self._json({"ok": True, "host": host, "open": r}); return

        if path == "/api/cyber/dns":
            self._json({"ok": True, **_srv("cybertools").dns_lookup((body.get("host") or "").strip())}); return

        if path == "/api/cyber/dns-summary":
            res = _srv("cybertools").dns_record_summary((body.get("host") or "").strip())
            self._json({"ok": "error" not in res, **res}); return

        if path == "/api/cyber/headers":
            raw_url = (body.get("url") or "").strip()
            res = _srv("cybertools").http_headers(raw_url)
            if body.get("detailed") and "error" not in res:
                ct = _srv("cybertools")
                _cleaned, host = ct._clean_target(raw_url)
                hdrs = res.get("headers") or {}
                res["header_findings"] = ct._security_header_findings(hdrs)
                if str(res.get("url") or raw_url).lower().startswith("https://") and host:
                    res["tls"] = ct.tls_certificate_summary(host)
                res["policy_files"] = ct.well_known_checks(str(res.get("url") or raw_url))
            self._json({"ok": True, **res}); return

        if path == "/api/cyber/encode":
            self._json({"ok": True, "out": _srv("cybertools").encode(body.get("text",""), body.get("fmt","base64"))}); return

        if path == "/api/cyber/decode":
            try:
                self._json({"ok": True, "out": _srv("cybertools").decode(body.get("text",""), body.get("fmt","base64"))})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})
            return

        # ── Tasks ──────────────────────────────────────
        # ── Listener pause/resume ──────────────────────
        if path == "/api/listener/pause":
            _srv("STATE")["listener_paused"] = True
            _srv("events").notify_status()
            self._json({"ok": True, "paused": True}); return
        if path == "/api/listener/resume":
            _srv("STATE")["listener_paused"] = False
            _srv("events").notify_status()
            self._json({"ok": True, "paused": False}); return

        # ── Calendar ───────────────────────────────────
        # ── Spotify ────────────────────────────────────
        if path == "/api/spotify/play":
            self._json({"reply": _srv("spotify_mod").play(body.get("query"))}); return
        if path == "/api/spotify/pause":
            self._json({"reply": _srv("spotify_mod").pause()}); return
        if path == "/api/spotify/next":
            self._json({"reply": _srv("spotify_mod").next_track()}); return
        if path == "/api/spotify/now":
            self._json({"reply": _srv("spotify_mod").now_playing()}); return

        if path == "/api/media/play":
            import orchestrator
            res = orchestrator.control_builtin("play")
            self._json(res or {"reply": _srv("media_mod").play()}); return
        if path == "/api/media/pause":
            import orchestrator
            res = orchestrator.control_builtin("pause")
            self._json(res or {"reply": _srv("media_mod").pause()}); return
        if path == "/api/media/next":
            import orchestrator
            res = orchestrator.control_builtin("next")
            self._json(res or {"reply": _srv("media_mod").next_track()}); return
        if path == "/api/media/prev":
            import orchestrator
            res = orchestrator.control_builtin("prev")
            self._json(res or {"reply": _srv("media_mod").prev_track()}); return
        if path == "/api/media/now" or path == "/api/media/now_json":
            try:
                self._json(_srv("_media_now_payload")()); return
            except Exception as e:
                self._json({"ok": False, "status": "Error", "error": str(e), "title": "Nothing playing", "artist": ""}, status=500); return

        if path == "/api/music/search":
            import orchestrator
            q = str(body.get("query") or body.get("q") or "").strip()
            lim = max(1, min(12, int(body.get("limit") or 8)))
            tracks = orchestrator.search_youtube_tracks(q, limit=lim) if q else orchestrator._station_queue()
            self._json({"ok": True, "tracks": tracks}); return

        if path == "/api/music/import_url":
            import orchestrator
            self._json(orchestrator.import_playlist_from_url(body.get("url") or "", body.get("title") or "")); return
        if path == "/api/music/import_image":
            import orchestrator
            self._json(orchestrator.import_playlist_from_image(body.get("image") or "", body.get("title") or "")); return
        if path == "/api/music/play":
            import orchestrator
            self._json(orchestrator.play_builtin(
                track_id=str(body.get("trackId") or "").strip()[:97],
                query=body.get("query") or "",
                video_id=body.get("videoId") or "",
                title=body.get("title") or "",
                artist=body.get("artist") or "",
                playlist_id=body.get("playlistId") or "",
            )); return
        if path == "/api/music/playlists":
            import orchestrator
            action = str(body.get("action") or "list")
            pls = orchestrator.load_playlists()
            if action == "create":
                item = {
                    "id": f"pl-{int(time.time() * 1000)}",
                    "title": str(body.get("title") or "Untitled playlist")[:80],
                    "provider": "kalki",
                    "sourceUrl": "",
                    "tracks": body.get("tracks") if isinstance(body.get("tracks"), list) else [],
                }
                pls.insert(0, item)
                orchestrator.save_playlists(pls)
                self._json({"ok": True, "playlist": item, "playlists": pls}); return
            if action == "add_track":
                pid = str(body.get("id") or body.get("playlistId") or "")
                res = orchestrator.add_track_to_playlist(pid, query=str(body.get("query") or ""), url=str(body.get("url") or ""))
                self._json(res, status=200 if res.get("ok") else 400); return
            if action == "remove_track":
                pid = str(body.get("id") or body.get("playlistId") or "")
                tid = str(body.get("trackId") or "")
                res = orchestrator.remove_track_from_playlist(pid, tid)
                self._json(res, status=200 if res.get("ok") else 400); return
            if action == "delete":
                pid = str(body.get("id") or "")
                pls = [p for p in pls if p.get("id") != pid]
                orchestrator.save_playlists(pls)
                self._json({"ok": True, "playlists": pls}); return
            self._json({"ok": True, "playlists": pls}); return
        if path == "/api/screen/context":
            import orchestrator
            ans = orchestrator.inspect_screen_context(body.get("question") or "", ask_ai_fn=_srv("ask_ai"))
            self._json({"ok": True, "window": orchestrator.active_window_title(), "summary": ans}); return

        # ── WhatsApp ───────────────────────────────────
        if path == "/api/whatsapp/send":
            r = _srv("whatsapp_mod").send_message(
                body.get("to") or "", body.get("message") or "")
            self._json(r); return

        # ── Notes ──────────────────────────────────────
        # ── YouTube DL ─────────────────────────────────
        if path == "/api/ytdl":
            self._json(_srv("ytdl").download(
                body.get("url") or "",
                audio_only=bool(body.get("audio")),
            )); return

        # ── Workflows ──────────────────────────────────
        if path == "/api/workflow":
            mode_name = str(body.get("mode") or "").strip()
            canonical = _srv("workflows").canonical_mode_name(mode_name) or mode_name.lower()

            def _run_workflow_dict():
                return _srv("workflows").run_mode(
                    canonical,
                    speak_fn=_srv("speak"),
                    set_volume_fn=_srv("set_volume"),
                    open_url_fn=webbrowser.open,
                    trigger_type=str(body.get("triggerType") or "manual"),
                    force=bool(body.get("force")),
                )

            def _run_workflow_confirm():
                r = _run_workflow_dict()
                msg = str(r.get("message") or r.get("error") or f"Executed {canonical}.")
                return bool(r.get("ok")), msg

            if _srv("workflows").requires_confirmation(canonical):
                handled, msg = _srv("_queue_confirmation")(f"Run the workflow {canonical}", _run_workflow_confirm)
                self._json({"ok": bool(handled), "pendingApproval": True, "result": msg, "message": msg})
                return
            result = _run_workflow_dict()
            status_code = 200 if (not isinstance(result, dict) or result.get("ok", True)) else 400
            self._json(result if isinstance(result, dict) else {"ok": True, "result": result}, status=status_code)
            return

        if path == "/api/workflow/custom":
            name = (body.get("name") or "").strip()
            actions = body.get("actions", [])
            aliases = body.get("aliases", [])
            if not name or not actions:
                self._json({"ok": False, "error": "name and actions required"}, status=400); return
            try:
                _srv("workflows").add_custom_routine(name, actions, aliases)
                self._json({"ok": True, "message": f"Routine '{name}' saved successfully."})
            except ValueError as e:
                self._json({"ok": False, "error": str(e)}, status=400)
            except Exception as e:
                self._json({"ok": False, "error": str(e)}, status=500)
            return

        if path == "/api/workflow/custom/delete":
            name = (body.get("name") or "").strip()
            if not name:
                self._json({"ok": False, "error": "name required"}, status=400); return
            removed = _srv("workflows").delete_custom_routine(name)
            self._json({"ok": removed, "error": "" if removed else "Custom routine not found"}, status=200 if removed else 404)
            return

        # ── Cyber (extended) ───────────────────────────
        if path == "/api/cyber/cve":
            self._json({"ok": True, **_srv("cybertools").cve_lookup(body.get("id") or "")}); return
        if path == "/api/cyber/subdomains":
            res = _srv("cybertools").subdomain_enum(
                body.get("domain") or "", limit=int(body.get("limit") or 50))
            if res.get("blocked") == "unverified_target":
                self._json({"ok": False, **res}, status=403); return
            self._json({"ok": "error" not in res, **res}); return
        if path == "/api/cyber/revshell":
            self._json({
                "ok": False,
                "error": "Reverse shell payload generation is disabled in KALKI."
            }, status=403); return
        if path == "/api/cyber/dorks":
            self._json({"ok": True, "dorks": _srv("cybertools").github_dorks(
                body.get("target") or "")}); return
        if path == "/api/cyber/surface":
            target = (body.get("target") or body.get("host") or "").strip()
            raw_ports = body.get("ports")
            ports = [int(p) for p in raw_ports if str(p).isdigit()] if isinstance(raw_ports, list) else None
            result = _srv("cybertools").attack_surface_brief(
                target,
                include_subdomains=bool(body.get("includeSubdomains")),
                ports=ports or None,
                timeout=getattr(_srv("config"), "CYBER_SCAN_TIMEOUT_SEC", 0.45),
            )
            if result.get("blocked") == "unverified_target":
                self._json({"ok": False, **result}, status=403); return
            self._json({
                "ok": "error" not in result,
                **result,
                "summary": _srv("_clean_title_punct")(_srv("cybertools").summarize_attack_surface(
                    result, getattr(_srv("config"), "OWNER_TITLE", ""))),
            }); return

        # ── Mail ───────────────────────────────────────
        if path == "/api/mail/check":
            self._json({"ok": True,
                        "summary": _srv("mailmod").summary_for_speech(
                            only_important=bool(body.get("importantOnly")),
                            limit=int(body.get("limit") or 5))}); return
        if path == "/api/mail/inbox":
            self._json(_srv("mailmod").check_inbox(
                limit=int(body.get("limit") or 10),
                only_unread=bool(body.get("onlyUnread", True)))); return

        self._text("Not found", status=404)


class _MemoryHandler(Handler):
    """In-memory adapter executing legacy Handler methods for FastAPI bridge requests."""

    def __init__(self, method: str, target: str, headers: dict, body: bytes, client_ip: str, server_port: int):
        self.command = method.upper()
        self.path = target
        self.request_version = "HTTP/1.1"
        self.close_connection = True
        self.client_address = (client_ip or "127.0.0.1", 0)
        self.server = SimpleNamespace(server_address=("127.0.0.1", int(server_port or _srv("config").PORT)))
        msg = http.client.HTTPMessage()
        for k, v in (headers or {}).items():
            if k.lower() == "content-length":
                continue
            msg[k] = v
        if body:
            msg["Content-Length"] = str(len(body))
        elif "content-length" in {k.lower() for k in (headers or {})}:
            msg["Content-Length"] = "0"
        self.headers = msg
        self.rfile = io.BytesIO(body or b"")
        self.wfile = io.BytesIO()
        self._resp_status = 200
        self._resp_headers = []

    def send_response(self, code, message=None):
        self._resp_status = int(code)

    def send_header(self, keyword, value):
        self._resp_headers.append((str(keyword), str(value)))

    def end_headers(self):
        pass

    def log_message(self, format, *args):
        pass


def dispatch_legacy_http(
    method: str,
    target: str,
    headers: dict,
    body: bytes = b"",
    client_ip: str = "127.0.0.1",
    server_port: int = 0,
):
    """Dispatch an HTTP request through Handler cleanly on the current worker thread."""
    _srv("tool_policy").reset()
    _srv("_take_tool_cards")()
    handler = _MemoryHandler(method, target, headers, body, client_ip, server_port or _srv("config").PORT)
    verb = handler.command
    if verb == "HEAD":
        verb = "GET"
    fn = getattr(handler, f"do_{verb}", None)
    if fn is None:
        return 405, [("Content-Type", "application/json")], json.dumps({"ok": False, "error": "method not allowed"}).encode()
    fn()
    resp_body = b"" if handler.command == "HEAD" else handler.wfile.getvalue()
    return handler._resp_status, handler._resp_headers, resp_body
