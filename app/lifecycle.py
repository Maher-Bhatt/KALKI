"""Sidecar server boot sequence, background pollers, proactive alerts, and UI cache."""
from __future__ import annotations

from datetime import datetime
import json
import os
import re
import socket
import sys
import threading
import time
from typing import Optional
import urllib.request


def _srv(name: str):
    """Resolve attributes dynamically from server so test monkeypatches apply transparently."""
    mod = sys.modules.get("server")
    if mod is None:
        import server
        mod = server
    return getattr(mod, name)


def _set_srv(name: str, value):
    """Write shared runtime globals back onto the server module."""
    mod = sys.modules.get("server")
    if mod is None:
        import server
        mod = server
    setattr(mod, name, value)


def _bind_server_socket(port: int) -> socket.socket:
    """Bind the local TCP port with retry + healthy-existing-instance detection."""
    for attempt in range(8):
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind(("127.0.0.1", port))
            sock.listen(128)
            return sock
        except OSError as e:
            sock.close()
            try:
                probe_req = urllib.request.Request(f"http://127.0.0.1:{port}/api/health")
                with urllib.request.urlopen(probe_req, timeout=0.8) as resp:
                    if resp.status == 200:
                        print(f"KALKI server is already active and healthy on port {port}.")
                        sys.exit(0)
            except (OSError, urllib.error.URLError, ValueError):
                pass
            if attempt < 7:
                time.sleep(0.4)
            else:
                print(f"Port {port} could not be bound after 8 attempts: {e}")
                sys.exit(1)
    raise RuntimeError("unreachable")


def _dispatch_proactive_alert(
    kind: str,
    title: str,
    message: str,
    *,
    spoken_text: str = "",
    severity: str = "info",
    speak_allowed: bool = True,
    desktop_notify: bool = False,
    urgent: Optional[bool] = None,
) -> bool:
    """Deliver a proactive alert, or defer non-urgent alerts quietly while Focus Mode is active."""
    import oversight, notify, orchestrator
    say = spoken_text or message
    is_focus_quiet = _srv("focus").is_active() and bool(getattr(_srv("config"), "FOCUS_DND_ENABLED", True))
    if is_focus_quiet:
        urg = urgent if urgent is not None else _srv("is_urgent")(say)
        if not urg:
            _srv("focus").defer_alert(kind, title, message)
            oversight.record_alert(kind, message, severity, title=title)
            _srv("events").publish("focus", _srv("_focus_payload")())
            _srv("events").notify_status()
            return False
    if speak_allowed and orchestrator.allow_proactive_sound():
        _srv("speak")(say, is_notification=True)
    oversight.record_alert(kind, message, severity, title=title)
    if desktop_notify and not notify.notify_desktop(title, message):
        _srv("log")(f"the {kind} notification couldn't be shown")
    return True


def _foreground_exe_name() -> str:
    """Return the active foreground process executable name on Windows ('' off-Windows)."""
    if sys.platform != "win32":
        return ""
    try:
        from core import productivity as _prod
        if not getattr(_prod, "HAS_WIN32", False):
            return ""
        import win32gui, win32process
        hwnd = win32gui.GetForegroundWindow()
        if not hwnd:
            return ""
        _, pid = win32process.GetWindowThreadProcessId(hwnd)
        if _srv("psutil") and pid:
            return str(_srv("psutil").Process(pid).name() or "").strip()
    except Exception:
        return ""
    return ""


def _check_focus_distraction(exe_name: Optional[str] = None, now: Optional[float] = None) -> bool:
    """Record a focus distraction and emit a focus_nudge event when foreground .exe matches FOCUS_DISTRACTION_APPS."""
    if not _srv("focus").is_active():
        return False
    raw_apps = getattr(_srv("config"), "FOCUS_DISTRACTION_APPS", []) or []
    if isinstance(raw_apps, str):
        raw_apps = [p.strip() for p in raw_apps.split(",")]
    targets = {str(a).strip().lower() for a in raw_apps if str(a or "").strip()}
    if not targets:
        return False
    exe = str(exe_name if exe_name is not None else _srv("_foreground_exe_name")() or "").strip()
    if not exe:
        return False
    exe_low = exe.lower()
    stem = exe_low[:-4] if exe_low.endswith(".exe") else exe_low
    if exe_low not in targets and stem not in targets and f"{stem}.exe" not in targets:
        return False

    ts = float(now if now is not None else time.time())
    with _srv("_state_lock"):
        nudge_map = _srv("STATE").setdefault("focus_nudge_last", {})
        if ts - float(nudge_map.get(exe_low, 0.0) or 0.0) < 90.0:
            return False
        nudge_map[exe_low] = ts
    res = _srv("focus").record_distraction(exe)
    _srv("events").publish("focus_nudge", {
        "app": exe,
        "distractionsCount": int(res.get("distractionsCount") or 1),
        "ts": ts,
    })
    _srv("events").publish("focus", _srv("_focus_payload")())
    _srv("events").notify_status()
    return True


def _collect_important_unread_emails() -> list[dict]:
    """Fetch important non-bulk unread emails from IMAP and Google OAuth Gmail."""
    items: list[dict] = []
    seen_local: set[str] = set()

    if _srv("mailmod").is_configured():
        try:
            res = _srv("mailmod").check_inbox(limit=10, only_unread=True)
            if isinstance(res, dict) and "emails" in res:
                for e in res["emails"]:
                    if e.get("isBulk") or not e.get("important"):
                        continue
                    uid_part = str(e.get("uid") or "").strip()
                    msg_id = str(e.get("messageId") or "").strip()
                    key = msg_id or (f"imap-uid-{uid_part}" if uid_part else f"imap:{e.get('from','')}:{e.get('subject','')}")
                    if key in seen_local:
                        continue
                    seen_local.add(key)
                    items.append({**e, "_seen_key": key, "_source": "imap"})
        except Exception as exc:
            _srv("log")(f"IMAP email poll error: {exc}")

    if _srv("gcal").has_google_token():
        try:
            gres = _srv("gcal").gmail_important_unread(limit=15)
            if isinstance(gres, dict) and "emails" in gres:
                for e in gres["emails"]:
                    if e.get("isBulk"):
                        continue
                    key = str(e.get("id") or e.get("messageId") or "").strip()
                    if not key:
                        key = f"gmail:{e.get('from','')}:{e.get('subject','')}:{e.get('date','')}"
                    dedup_sig = (str(e.get("from") or "").strip().lower(), str(e.get("subject") or "").strip().lower())
                    if key in seen_local or any(
                        (str(x.get("from") or "").strip().lower(), str(x.get("subject") or "").strip().lower()) == dedup_sig
                        for x in items
                    ):
                        continue
                    seen_local.add(key)
                    items.append({**e, "_seen_key": key, "_source": "gmail"})
        except Exception as exc:
            _srv("log")(f"Gmail OAuth poll error: {exc}")

    return items


def _poll_important_emails() -> list[dict]:
    """Poll IMAP + Google OAuth for unseen important emails via STATE['seen_email_ids'] and alert/defer cleanly."""
    combined = _srv("_collect_important_unread_emails")()
    current_ids = {item["_seen_key"] for item in combined}

    with _srv("_state_lock"):
        seen = _srv("STATE").get("seen_email_ids")
        if not isinstance(seen, set):
            seen = set()
        bootstrapped = bool(_srv("STATE").get("_email_poll_bootstrapped", False))
        if not bootstrapped:
            seen.update(current_ids)
            _srv("STATE")["seen_email_ids"] = seen
            _srv("STATE")["_email_poll_bootstrapped"] = True
            new_items: list[dict] = []
        else:
            new_items = [item for item in combined if item["_seen_key"] not in seen]
            seen.update(current_ids)
            if len(seen) > 500:
                extra = [x for x in seen if x not in current_ids][:250]
                seen = current_ids | set(extra)
            _srv("STATE")["seen_email_ids"] = seen

    if new_items:
        speak_ok = bool(getattr(_srv("config"), "NOTIFY_EMAIL_SPEAK", True) and getattr(_srv("config"), "NOTIFY_EMAIL_SOUND", True))
        latest = new_items[0]
        raw_from = str(latest.get("from") or "Unknown")
        short_from = raw_from.split("<")[0].strip().strip('"') or raw_from[:30]
        short_subj = str(latest.get("subject") or "(no subject)")[:60]
        if len(new_items) == 1:
            msg = f"Important email from {short_from}: {short_subj}"
            spoken = f"You have a new important email from {short_from} about {short_subj}."
        else:
            msg = f"{len(new_items)} new important emails, including from {short_from}: {short_subj}"
            spoken = f"You have {len(new_items)} new important emails, including one from {short_from} about {short_subj}."
        _srv("_dispatch_proactive_alert")(
            "email",
            "Email",
            msg,
            spoken_text=spoken,
            severity="info",
            speak_allowed=speak_ok,
            desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)),
        )
    return new_items


def _refresh_ui_cache() -> None:
    """Refresh cached calendar events, unread important email count (IMAP + Google OAuth), and Spotify track."""
    if _srv("gcal").is_configured():
        ev = _srv("gcal").today_events()
        if isinstance(ev, list):
            _srv("STATE")["cached_today_events"] = [
                {"summary": e.get("summary", "untitled"),
                 "when": _srv("gcal")._format_when(e),
                 "id": e.get("id", "")}
                for e in ev[:5]
            ]
    if _srv("gcal").has_google_token() or _srv("mailmod").is_configured():
        _srv("STATE")["cached_unread_count"] = len(_srv("_collect_important_unread_emails")())
    if _srv("spotify_mod").is_configured():
        np = _srv("spotify_mod").now_playing()
        _srv("STATE")["cached_now_playing"] = np if "Nothing" not in np else None


def main():
    use_legacy = os.environ.get("KALKI_LEGACY_HTTP") == "1"
    server = None
    bound_sock = None
    web_app = None
    if use_legacy:
        # Fallback mode: stdlib ThreadingHTTPServer
        for attempt in range(8):
            try:
                server = _srv("ThreadingHTTPServer")(("127.0.0.1", _srv("config").PORT), _srv("Handler"))
                _srv("config").PORT = server.server_address[1]
                break
            except OSError as e:
                try:
                    probe_req = urllib.request.Request(f"http://127.0.0.1:{_srv("config").PORT}/api/health")
                    with urllib.request.urlopen(probe_req, timeout=0.8) as resp:
                        if resp.status == 200:
                            print(f"KALKI server is already active and healthy on port {_srv("config").PORT}.")
                            sys.exit(0)
                except (OSError, urllib.error.URLError, ValueError):
                    pass
                if attempt < 7:
                    time.sleep(0.4)
                else:
                    print(f"Port {_srv("config").PORT} could not be bound after 8 attempts: {e}")
                    sys.exit(1)
    else:
        bound_sock = _bind_server_socket(_srv("config").PORT)
        _srv("config").PORT = bound_sock.getsockname()[1]
        # Build the web layer now, before the background threads below start (media and beat
        # watchers, voice warm-up, ...). Built after them, FastAPI's route setup competed with
        # them for the CPU and took ~6 s instead of ~1 s, with the app on "Starting engine".
        import uvicorn  # noqa: F401
        import api_app
        web_app = api_app.create_app()

    if _srv("_launch_nonce"):
        _set_srv("_launch_port", _srv("config").PORT)
        print(json.dumps({"type": "kalki-sidecar-ready", "port": _srv("_launch_port")}), flush=True)
    print(f"KALKI server online -> http://localhost:{_srv("config").PORT}")

    try:
        tmpl_path = os.path.join(_srv("APP_ROOT"), "config.example.py")
        if os.path.exists(tmpl_path):
            with open(tmpl_path, "r", encoding="utf-8") as f:
                tmpl = f.read()
            keys = set(re.findall(r'^([A-Z_][A-Z0-9_]*)\s*=', tmpl, re.MULTILINE))
            missing = [k for k in keys if not hasattr(_srv("config"), k)]
            if missing:
                _srv("log")(f"WARNING: config.py is missing keys present in config.example.py: {missing}. Using defaults for these.")
    except Exception as e:
        _srv("log")(f"config drift check failed: {e}")

    # Optional services (updater, telemetry, Telegram, vision memory, cloud sync, screen time)
    # start on a background thread once the engine is answering. Run one after another before
    # serving, their imports kept the app on "Starting engine" for 10+ seconds.
    def _start_optional_services():
        try:
            import core.updater as updater

            def _on_update(version):
                _srv("log")(f"Update available: {version}")
            updater.start_update_daemon(_srv("APP_ROOT"), _on_update)
        except Exception as e:
            print(f"Failed to start auto-updater: {e}")
        try:
            from core import telemetry
            telemetry.init_telemetry(_srv("config"))
        except Exception as e:
            _srv("log")(f"Failed to init telemetry: {e}")
        try:
            import core.productivity
            if getattr(_srv("config"), "SCREEN_TIME_ENABLED", None) is None and core.productivity.is_enabled():
                # Tracking from before screen time had a switch: save that it's on, so it stays on.
                _srv("routes_settings").save_settings({"SCREEN_TIME_ENABLED": True})
            core.productivity.start_tracking()
        except Exception as e:
            _srv("log")(f"Failed to start productivity tracker: {e}")
        try:
            import core.telegram_mod
            core.telegram_mod.start_telegram_bot()
        except Exception as e:
            _srv("log")(f"Failed to start telegram bot: {e}")
        try:
            import core.vision_memory
            core.vision_memory.start_vision_memory()
        except Exception as e:
            _srv("log")(f"Failed to start vision memory: {e}")
        try:
            from core import cloud_sync
            cloud_sync.init_cloud_sync(_srv("config"))
        except Exception as e:
            _srv("log")(f"Failed to init cloud sync: {e}")

    # When running as Electron sidecar, Electron's Shell owns startup greeting & briefing speech
    # cleanly in one place so Python pygame.mixer never talks over WebAudio at boot.
    electron_host = os.environ.get("KALKI_ELECTRON_HOST") == "1"
    def _briefing_on():
        return bool(getattr(_srv("config"), "BRIEFING_ON_START", True))
    briefing_due = False
    if not electron_host:
        try:
            import core.productivity as _prod
            briefing_due = _briefing_on() and _srv("briefing").due_today()
            _srv("briefing").start_day_watch(_srv("speak"), _briefing_on, _prod._idle_seconds)
        except Exception as e:
            _srv("log")(f"day-start briefing couldn't start: {e}")

        # Startup greeting (no API). Skipped when the day's briefing is about to play, so KALKI doesn't talk twice.
        if getattr(_srv("config"), "GREET_ON_START", True) and not briefing_due:
            def _greet():
                time.sleep(2.5)
                _srv("speak")(_srv("build_greeting")())
            threading.Thread(target=_greet, daemon=True, name="startup-greet").start()

    _srv("shield_monitors").start()
    _srv("scheduler_mod").start_scheduler_loop(
        lambda name, trig: _srv("workflows").run_mode(
            name,
            speak_fn=_srv("speak"),
            set_volume_fn=_srv("set_volume"),
            open_url_fn=_srv("webbrowser").open,
            trigger_type=trig,
        )
    )
    _srv("app_launcher").warm()  # the list of installed apps, so "open spotify" finds Store apps too

    # Voice timers ring through the same alert path as reminders, even in Focus (you set them).
    import timers as _timers

    def _timer_done(timer):
        what = f"Your {timer['label']} timer" if timer.get("label") else "Your timer"
        said = f"{what} is done{_srv("_owner_addr")()}."
        _dispatch_proactive_alert("timer", "Timer done", said, spoken_text=said, severity="info",
                                  speak_allowed=True, desktop_notify=True, urgent=True)
    _timers.configure(on_done=_timer_done, on_change=_srv("events").notify_status)

    # Reminder firing loop
    def _reminder_loop():
        try:
            _srv("_focus_changed")(_srv("focus").is_active())  # a session that was running when KALKI closed carries on
        except Exception as e:
            _srv("log")(f"focus restore error: {e}")
        while True:
            try:
                _srv("_announce_finished_focus")()
            except Exception as e:
                _srv("log")(f"focus check error: {e}")
            try:
                _check_focus_distraction()
            except Exception as e:
                _srv("log")(f"focus distraction check error: {e}")
            try:
                due = _srv("taskmod").pop_due_reminders()
                for r in due:
                    text = r["text"]
                    if r.get("late_minutes", 0) >= 3:
                        try:
                            was = datetime.fromisoformat(r["due"]).strftime("%I:%M %p").lstrip("0")
                        except (TypeError, ValueError):
                            was = "earlier"
                        spoken = f"You missed a reminder from {was}: {text}"
                    else:
                        spoken = f"Reminder{_srv("_owner_addr")()}: {text}"
                    speak_ok = bool(getattr(_srv("config"), "NOTIFY_REMINDER_SPEAK", True) and getattr(_srv("config"), "NOTIFY_REMINDER_SOUND", True))
                    _dispatch_proactive_alert(
                        "reminder",
                        "Reminder",
                        spoken,
                        spoken_text=spoken,
                        severity="info",
                        speak_allowed=speak_ok,
                        desktop_notify=True,
                    )
                    _srv("log")(f"reminder fired: {r['text']}")
            except Exception as e:
                _srv("log")(f"reminder loop error: {e}")
            time.sleep(getattr(_srv("config"), "REMINDER_POLL_SEC", 30))
    threading.Thread(target=_reminder_loop, daemon=True).start()

    # ── Proactive system alerts (battery, RAM, CPU, email, github) ──
    def _alerts_loop():
        last_alert = {}
        cooldowns = {
            "battery_super_critical": 5 * 60,
            "battery_critical": 8 * 60,
            "battery_low":      25 * 60,
            "battery_half":     60 * 60,
            "ram_high":         12 * 60,
            "cpu_sustained":    6 * 60,
            "disk_low":         120 * 60,
            "network_drop":     60,
        }
        cpu_high_streak = 0
        time.sleep(15)
        last_github_count = -1  # settle after boot
        
        last_power_plugged = None
        last_network_ok = True
        last_clipboard = ""
        
        def check_network():
            try:
                socket.create_connection(("8.8.8.8", 53), timeout=3)
                return True
            except OSError:
                return False

        while True:
            try:
                if not getattr(_srv("config"), "ALERTS_ENABLED", True) or not _srv("psutil"):
                    time.sleep(60); continue
                now_t = time.time()
                in_focus_quiet = _srv("focus").is_active() and bool(getattr(_srv("config"), "FOCUS_DND_ENABLED", True))

                net_ok = check_network()
                if net_ok and not last_network_ok:
                    _dispatch_proactive_alert(
                        "network", "Network", "Internet connection restored",
                        spoken_text="Internet connection restored.",
                        severity="info",
                        desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)),
                    )
                elif not net_ok and last_network_ok:
                    _dispatch_proactive_alert(
                        "network", "Network", "Internet connection lost",
                        spoken_text="Internet connection lost.",
                        severity="warning",
                        desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)),
                    )
                last_network_ok = net_ok

                # Clipboard Monitor expiration check
                if "clipboard_prompt_pending" in _srv("STATE"):
                    pending = _srv("STATE")["clipboard_prompt_pending"]
                    if time.time() - pending["ts"] > 10:
                        del _srv("STATE")["clipboard_prompt_pending"]
                        _srv("STATE")["wake_pending"] = False  # Disengage UI mic

                # Clipboard Monitor (suppressed during Focus silence)
                clip_text = _srv("clipboard_mod").read_text()
                if clip_text and clip_text != last_clipboard:
                    last_clipboard = clip_text
                    lower_clip = clip_text.lower()
                    is_error_log = any(k in lower_clip for k in ["error", "exception", "traceback", "failed"])
                    looks_like_code = any(k in clip_text for k in ["def ", "class ", "function ", "import ", "{", "};", "SELECT ", "<html"])
                    if len(clip_text) > 150 and (is_error_log or looks_like_code):
                        kind = "an error log" if is_error_log else "some code"
                        if in_focus_quiet:
                            _srv("focus").defer_alert("clipboard", "Clipboard", f"Copied {kind} ready to analyze.")
                        else:
                            _srv("STATE")["clipboard_prompt_pending"] = {
                                "kind": kind,
                                "text": clip_text,
                                "ts": time.time(),
                            }
                            import orchestrator
                            if orchestrator.allow_proactive_sound():
                                _srv("speak")(f"I noticed you copied {kind}. Want me to analyze it?")
                            _srv("STATE")["wake_pending"] = True  # engage the mic for the reply

                b = _srv("psutil").sensors_battery()
                if b:
                    pct = int(b.percent)
                    hide_ui = bool(_srv("STATE").get("frontend_hidden", False))
                    if last_power_plugged is not None:
                        if b.power_plugged and not last_power_plugged:
                            if pct < 100:
                                if getattr(b, 'secsleft', _srv("psutil").POWER_TIME_UNLIMITED) not in (_srv("psutil").POWER_TIME_UNLIMITED, -1):
                                    mins = b.secsleft // 60
                                    _dispatch_proactive_alert("battery", "Battery", f"Charging started. {mins}m to full.", spoken_text=f"Charging started. Estimated time to full is {mins} minutes.", desktop_notify=hide_ui)
                                else:
                                    _dispatch_proactive_alert("battery", "Battery", "Charging started.", desktop_notify=hide_ui)
                            else:
                                _dispatch_proactive_alert("battery", "Battery", "Power connected. Battery full.", spoken_text="Power connected. Battery is already fully charged.", desktop_notify=hide_ui)
                        elif not b.power_plugged and last_power_plugged:
                            _dispatch_proactive_alert("battery", "Battery", "Running on battery power.", desktop_notify=hide_ui)
                    last_power_plugged = b.power_plugged

                    if b.power_plugged and pct == 100 and \
                       now_t - last_alert.get("battery_full", 0) > 60 * 60:
                        _dispatch_proactive_alert("battery", "Battery", "Battery is fully charged.", spoken_text="Battery is fully charged. You may disconnect the power.", desktop_notify=hide_ui)
                        last_alert["battery_full"] = now_t
                        
                    if not b.power_plugged:
                        if pct <= getattr(_srv("config"), 'BATTERY_SUPER_CRITICAL_PCT', 5) and \
                           now_t - last_alert.get("battery_super_critical", 0) > cooldowns["battery_super_critical"]:
                            _dispatch_proactive_alert("battery", "Battery Critical", f"Battery at {pct}%. Shutting down soon.", spoken_text=f"Warning! Battery at {pct} percent. System will shut down soon.", severity="critical", desktop_notify=hide_ui, urgent=True)
                            last_alert["battery_super_critical"] = now_t
                        elif pct <= _srv("config").BATTERY_CRITICAL_PCT and \
                           now_t - last_alert.get("battery_critical", 0) > cooldowns["battery_critical"]:
                            _dispatch_proactive_alert("battery", "Battery Critical", f"Critical battery: {pct}%", spoken_text=f"Critical battery at {pct} percent. Plug in immediately.", severity="critical", desktop_notify=hide_ui, urgent=True)
                            last_alert["battery_critical"] = now_t
                        elif pct <= _srv("config").BATTERY_LOW_PCT and \
                             now_t - last_alert.get("battery_low", 0) > cooldowns["battery_low"]:
                            _dispatch_proactive_alert("battery", "Battery Low", f"Battery low: {pct}%", spoken_text=f"Battery is at {pct} percent.", severity="warning", desktop_notify=hide_ui)
                            last_alert["battery_low"] = now_t
                        elif pct <= getattr(_srv("config"), 'BATTERY_HALF_PCT', 50) and \
                             now_t - last_alert.get("battery_half", 0) > cooldowns["battery_half"]:
                            _dispatch_proactive_alert("battery", "Battery", f"Battery at {pct}%", spoken_text=f"Battery is at half capacity, {pct} percent.", desktop_notify=hide_ui)
                            last_alert["battery_half"] = now_t

                try:
                    disk = _srv("psutil").disk_usage('C:\\')
                    free_gb = disk.free / (1024 ** 3)
                    if free_gb < getattr(_srv("config"), 'DISK_LOW_GB', 5) and \
                       now_t - last_alert.get("disk_low", 0) > cooldowns["disk_low"]:
                        _dispatch_proactive_alert("disk", "Disk Space", f"Low disk space: {int(free_gb)} GB remaining", spoken_text=f"Warning: Local disk space is critically low. Only {int(free_gb)} gigabytes remaining.", severity="critical", desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)), urgent=True)
                        last_alert["disk_low"] = now_t
                except Exception as exc:
                    _ = exc

                ram = _srv("psutil").virtual_memory().percent
                if ram >= _srv("config").RAM_HIGH_PCT and \
                   now_t - last_alert.get("ram_high", 0) > cooldowns["ram_high"]:
                    _dispatch_proactive_alert("ram", "Memory Usage", f"High memory usage: {int(ram)}%", spoken_text=f"Memory usage is high at {int(ram)} percent.", severity="warning", desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)))
                    last_alert["ram_high"] = now_t

                cpu = _srv("psutil").cpu_percent(interval=1)
                cpu_alert_enabled = getattr(_srv("config"), "CPU_ALERTS_ENABLED", True)
                if cpu_alert_enabled:
                    limit_streak = 27 if _srv("workflows").ACTIVE_STATE in ["dev", "ctf"] else 3
                    limit_cpu = 100.0 if _srv("workflows").ACTIVE_STATE in ["dev", "ctf"] else _srv("config").CPU_HIGH_PCT
                    
                    if cpu >= limit_cpu:
                        cpu_high_streak += 1
                    else:
                        cpu_high_streak = 0

                    if cpu_high_streak >= limit_streak and \
                       now_t - last_alert.get("cpu_sustained", 0) > cooldowns["cpu_sustained"]:
                        _dispatch_proactive_alert("cpu", "CPU Usage", f"High CPU usage: {int(cpu)}%", spoken_text=f"CPU usage is sustained at {int(cpu)} percent.", severity="warning", desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)))
                        last_alert["cpu_sustained"] = now_t
                        cpu_high_streak = 0
                else:
                    cpu_high_streak = 0

                # Proactive Email Alert (UID/Message-ID tracking across IMAP + Google OAuth)
                _poll_important_emails()
                    
                # Proactive GitHub Alert
                if _srv("github_mod").is_configured():
                    notes = _srv("github_mod").check_notifications(limit=10)
                    if isinstance(notes, str) and "unread GitHub notification" in notes:
                        parts = notes.split("unread")
                        if len(parts) > 0:
                            nums = re.findall(r'\d+', parts[0])
                            if nums:
                                count = int(nums[0])
                                if last_github_count != -1 and count > last_github_count:
                                    diff = count - last_github_count
                                    _dispatch_proactive_alert(
                                        "github",
                                        "GitHub",
                                        f"{diff} new GitHub notifications",
                                        spoken_text=f"You have {diff} new GitHub notifications.",
                                        desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)),
                                    )
                                last_github_count = count
            except Exception as e:
                _srv("log")(f"alerts loop error: {e}")
            time.sleep(45)
    threading.Thread(target=_alerts_loop, daemon=True).start()

    # ── UI cache loop — keeps today's events + unread mail ready for status feed ──
    def _ui_cache_loop():
        time.sleep(10)
        while True:
            try:
                _refresh_ui_cache()
            except Exception as e:
                _srv("log")(f"ui cache loop error: {e}")
            time.sleep(60)
    threading.Thread(target=_ui_cache_loop, daemon=True).start()

    # Calendar pre-event alert loop — fires ~15 min before each event
    _srv("STATE")["announced_events"] = set()
    _srv("STATE")["announced_events_day"] = None

    def _calendar_alert_loop():
        # Wait for first OAuth + first /api/status ping cycle
        time.sleep(20)
        while True:
            try:
                if _srv("gcal").is_configured():
                    today_key = datetime.now().strftime("%Y-%m-%d")
                    if _srv("STATE").get("announced_events_day") != today_key:
                        _srv("STATE")["announced_events"] = set()
                        _srv("STATE")["announced_events_day"] = today_key

                    events = _srv("gcal").events_in_window(minutes_ahead=16)
                    # Timezone-aware "now" so comparison with event start (which
                    # carries its own offset, e.g. +05:30) is correct.
                    now_aware = datetime.now().astimezone()
                    for e in events:
                        eid = e.get("id")
                        if not eid or eid in _srv("STATE")["announced_events"]:
                            continue
                        start_str = (e.get("start") or {}).get("dateTime")
                        if not start_str:
                            continue
                        try:
                            t = datetime.fromisoformat(
                                start_str.replace("Z", "+00:00")
                            )
                            # both timezone-aware → no offset bug
                            delta_min = (t - now_aware).total_seconds() / 60.0
                        except Exception as ex:
                            _srv("log")(f"calendar alert parse error: {ex}")
                            continue
                        if -1 < delta_min <= 16:
                            title = e.get("summary", "an event")
                            mins = max(1, int(round(delta_min)))
                            cal_line = f"Reminder{_srv("_owner_addr")()}. {title} starts in {mins} minute{'s' if mins != 1 else ''}."
                            speak_ok = bool(getattr(_srv("config"), "NOTIFY_CALENDAR_SPEAK", True) and getattr(_srv("config"), "NOTIFY_CALENDAR_SOUND", True))
                            _dispatch_proactive_alert(
                                "calendar",
                                "Calendar",
                                f"Event '{title}' starts in {mins} min",
                                spoken_text=cal_line,
                                severity="info",
                                speak_allowed=speak_ok,
                                desktop_notify=bool(_srv("STATE").get("frontend_hidden", False)),
                            )
                            _srv("log")(f"calendar alert fired: {title} in {mins} min")
                            _srv("STATE")["announced_events"].add(eid)
            except Exception as e:
                _srv("log")(f"calendar alert loop error: {e}")
            time.sleep(60)
    threading.Thread(target=_calendar_alert_loop, daemon=True).start()

    # ── Site Watchdog: proactive down / recovered / cert-expiry alerts ──
    def _watchdog_loop():
        time.sleep(45)
        last = {}   # url -> {"up": bool, "cert_alerted": set()}
        while True:
            try:
                speak_ok = bool(getattr(_srv("config"), "NOTIFY_WATCHDOG_SPEAK", True) and getattr(_srv("config"), "NOTIFY_WATCHDOG_SOUND", True))
                hide_ui = bool(_srv("STATE").get("frontend_hidden", False))
                for r in _srv("watchdog").check_all():
                    url = r["url"]
                    prev = last.get(url, {"up": True, "cert_alerted": set()})
                    if not r["up"] and prev["up"]:
                        _dispatch_proactive_alert(
                            "site-down",
                            "Site Down",
                            f"{r['host']} is down",
                            spoken_text=f"Alert{_srv("_owner_addr")()}. {r['host']} is down.",
                            severity="critical",
                            speak_allowed=speak_ok,
                            desktop_notify=hide_ui,
                            urgent=True,
                        )
                        _srv("log")(f"watchdog: {r['host']} DOWN ({r.get('error')})")
                    elif r["up"] and not prev["up"]:
                        _dispatch_proactive_alert(
                            "site-down",
                            "Site Recovered",
                            f"{r['host']} is back up",
                            spoken_text=f"{r['host']} is back up{_srv("_owner_addr")()}.",
                            severity="info",
                            speak_allowed=speak_ok,
                            desktop_notify=hide_ui,
                        )
                    alerted = set(prev.get("cert_alerted", set()))
                    cd = r.get("cert_days")
                    if cd is not None and cd >= 0:
                        for th in (2, 7, 14):
                            if cd <= th and th not in alerted:
                                _dispatch_proactive_alert(
                                    "cert-expiring",
                                    "SSL Expiry",
                                    f"{r['host']} SSL expires in {cd} days",
                                    spoken_text=f"Heads up{_srv("_owner_addr")()}. {r['host']} SSL certificate expires in {cd} days.",
                                    severity="warning",
                                    speak_allowed=speak_ok,
                                    desktop_notify=hide_ui,
                                    urgent=(cd <= 2),
                                )
                                alerted.add(th)
                                break
                    last[url] = {"up": r["up"], "cert_alerted": alerted}
            except Exception as e:
                _srv("log")(f"watchdog loop error: {e}")
            time.sleep(getattr(_srv("config"), "WATCHDOG_POLL_SEC", 600))
    threading.Thread(target=_watchdog_loop, daemon=True).start()

    def fetch_groq_models():
        if not _srv("config").GROQ_API_KEY or _srv("config").GROQ_API_KEY.startswith("PASTE_"):
            return
        try:
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/models",
                headers={
                    "Authorization": f"Bearer {_srv("config").GROQ_API_KEY}",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                }
            )
            with urllib.request.urlopen(req, timeout=10) as r:
                data = json.loads(r.read())
                models = [m["id"] for m in data.get("data", [])]
                if models:
                    _set_srv("AVAILABLE_GROQ_MODELS", models)
                    print(f"Loaded {len(models)} Groq models dynamically.")
        except Exception as e:
            print(f"Failed to fetch Groq models: {e}")
            
    threading.Thread(target=fetch_groq_models, daemon=True).start()

    def _resolve_location_after_startup():
        """Resolve optional GPS/IP location without delaying the local UI."""
        try:
            if _srv("location_provider").enabled():
                fix = _srv("location_provider").refresh()  # this PC's location from Windows, for the weather
                if not fix.get("ok"):
                    _srv("log")(f"device location: {fix.get('reason')}")
            loc = _srv("location_provider").get_resolved_location()
            _srv("config").OWNER_CITY = loc.get("city", _srv("config").OWNER_CITY)
            _srv("config").OWNER_STATE = loc.get("state", _srv("config").OWNER_STATE)
            _srv("config").OWNER_COUNTRY = loc.get("country", _srv("config").OWNER_COUNTRY)
            print(f"Location resolved: {_srv("config").OWNER_CITY}, {_srv("config").OWNER_STATE}, {_srv("config").OWNER_COUNTRY}")
        except Exception as e:
            _srv("log")(f"Failed to resolve location: {e}")

    # Windows GPS and IP lookups can take several seconds. The dashboard can
    # render with the configured/fallback location until this finishes.
    threading.Thread(target=_resolve_location_after_startup, daemon=True).start()

    # A few seconds later, so the engine is answering the app first.
    _optional = threading.Timer(4.0, _start_optional_services)
    _optional.daemon = True
    _optional.name = "kalki-optional-services"
    _optional.start()

    def _detect_hardware_after_startup():
        """Populate hardware telemetry without blocking the HTTP listener."""
        try:
            import hardware_detect
            hw = hardware_detect.detect_hardware()
            _srv("config").HARDWARE_PROFILE = hw
            cfg_path = _srv("USER_CONFIG_PATH")
            user_cfg = {}
            if os.path.exists(cfg_path):
                with open(cfg_path, "r", encoding="utf-8-sig") as f:
                    user_cfg = json.load(f)
            user_cfg["HARDWARE_PROFILE"] = hw
            os.makedirs(os.path.dirname(cfg_path), exist_ok=True)
            with open(cfg_path, "w", encoding="utf-8") as f:
                json.dump(user_cfg, f, indent=4)
        except Exception as e:
            print(f"Failed to save hardware profile: {e}")

    # WMI is slow or temporarily unavailable on some Windows installations.
    # It is telemetry only, so it must never delay the desktop shell.
    threading.Thread(target=_detect_hardware_after_startup, daemon=True).start()
    threading.Thread(target=_srv("_prewarm_tts"), daemon=True, name="kalki-tts-prewarm").start()
    import beat
    _srv("media_mod").start_media_watcher(
        lambda snap: (
            beat.set_playing((snap or {}).get("status") == "Playing" and (snap or {}).get("mediaKind") not in ("video", "cinema")),
            _srv("events").publish("music", _srv("_media_now_payload")()),
            _srv("events").notify_status(),
        ),
        interval_sec=1.0,
    )
    # Bolt dances in time: tempo from the speaker level, only while music plays.
    if getattr(_srv("config"), "BEAT_SYNC_ENABLED", True):
        beat.start_beat_watcher(lambda d: _srv("events").publish("beat", d))
    _srv("events").start_status_loop(_srv("build_status_payload"))

    try:
        if server is not None:
            server.serve_forever()
        else:
            import uvicorn
            import api_app
            uv_cfg = uvicorn.Config(
                web_app if web_app is not None else api_app.create_app(),
                host="127.0.0.1",
                port=_srv("config").PORT,
                log_level="warning",
                ws="websockets-sansio",
            )
            uv_server = uvicorn.Server(uv_cfg)
            if threading.current_thread() is not threading.main_thread():
                uv_server.install_signal_handlers = lambda: None
            uv_server.run(sockets=[bound_sock])
    except KeyboardInterrupt:
        print("Shutting down KALKI server.")
    finally:
        _optional.cancel()
        _srv("events").stop()
        if bound_sock is not None:
            try:
                bound_sock.close()
            except OSError as exc:
                _srv("log")(f"socket close error: {exc}")
