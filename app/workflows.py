"""
KALKI workflow modes — single-phrase action chains.
"""

import os
import re
import json
import logging
import shlex
import subprocess
import threading
import webbrowser
from typing import Optional

import safe_json

_log = logging.getLogger("kalki.workflows")
_custom_lock = threading.RLock()
ACTIVE_STATE = None

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


def _writable_data_dir() -> str:
    sandbox = os.environ.get("KALKI_SANDBOX_DATA_DIR", "").strip()
    if sandbox:
        return os.path.abspath(sandbox)
    if os.name == "nt":
        base = os.environ.get("APPDATA") or os.path.expanduser("~\\AppData\\Roaming")
    else:
        base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return os.path.join(base, "KALKI", "data")


CUSTOM_ROUTINES_PATH = os.path.join(_writable_data_dir(), "custom_routines.json")

MODE_AUDIO_PROFILES = {
    "gaming": {
        "rate": "+15%",
        "pitch": "-3Hz",
        "volume": "-10%",
        "style": "chat",
        "description": "Rapid, low-latency, subdued game-friendly voice"
    },
    "ctf": {
        "rate": "+10%",
        "pitch": "+2Hz",
        "volume": "+0%",
        "style": "alert",
        "description": "Sharp, precise tactical hacker voice"
    },
    "dev": {
        "rate": "+5%",
        "pitch": "+0Hz",
        "volume": "+0%",
        "style": "assistant",
        "description": "Crisp developer pair programmer voice"
    },
    "focus": {
        "rate": "-5%",
        "pitch": "-2Hz",
        "volume": "-15%",
        "style": "calm",
        "description": "Calm, low-distraction deep work voice"
    },
    "study": {
        "rate": "-5%",
        "pitch": "-2Hz",
        "volume": "-15%",
        "style": "calm",
        "description": "Relaxed study mode voice"
    },
    "morning": {
        "rate": "+0%",
        "pitch": "+1Hz",
        "volume": "+0%",
        "style": "cheerful",
        "description": "Energetic morning briefing voice"
    },
    "shutdown": {
        "rate": "-10%",
        "pitch": "-4Hz",
        "volume": "-20%",
        "style": "whispering",
        "description": "Soothing wind-down voice"
    }
}


def get_mode_audio_profile(state=None):
    st = state or ACTIVE_STATE
    if st and str(st).lower() in MODE_AUDIO_PROFILES:
        return MODE_AUDIO_PROFILES[str(st).lower()]
    return None


# Action chain definitions. Each step is a (action, *args) tuple.
# Actions are interpreted by `run_mode` below.
MODES = {
    "study mode": [
        ("set_state", "study"),
        ("focus_start", 45),
        ("set_volume", 38),
        ("play_music", "lofi focus"),
        ("open_app", "code"),
        ("speak", "Your 45-minute study session has started. Lo-fi is queued."),
    ],
    "gaming mode": [
        ("set_state", "gaming"),
        ("open_app", "discord"),
        ("open_app", "steam"),
        ("set_volume", 75),
        ("kill_app", "chrome"),
        ("kill_app", "code"),
        ("speak", "Gaming rig primed. Heavy background tabs cleared, Discord and Steam up."),
    ],
    "shutdown routine": [
        ("set_state", "shutdown"),
        ("kill_app", "chrome"),
        ("kill_app", "code"),
        ("kill_app", "spotify"),
        ("kill_app", "discord"),
        ("lock_pc",),
        ("speak", "Closing everything down cleanly. Locking the workstation."),
    ],
    "focus mode": [
        ("set_state", "focus"),
        ("set_volume", 25),
        ("focus_start", 25),
        ("play_music", "ambient rain"),
        ("kill_app", "discord"),
        ("speak", "Deep focus mode engaged for 25 minutes. Distractions silenced."),
    ],
    "morning routine": [
        ("set_state", "morning"),
        ("open_url", "https://calendar.google.com"),
        ("open_url", "https://mail.google.com"),
        ("play_music", "morning upbeat"),
        ("speak", "Good morning. Calendar, Gmail, and upbeat music are up."),
    ],
    "ctf mode": [
        ("set_state", "ctf"),
        ("open_app", "code"),
        ("open_app", "terminal"),
        ("open_url", "https://www.hackthebox.com"),
        ("play_music", "synthwave"),
        ("speak", "CTF workspace hot. Terminal, Code, Hack The Box, and synthwave ready."),
    ],
    "developer mode": [
        ("set_state", "dev"),
        ("open_app", "code"),
        ("open_app", "terminal"),
        ("play_music", "synthwave"),
        ("focus_start", 50),
        ("speak", "Developer mode active. IDE, terminal, and a 50-minute coding block running."),
    ],
    "deep sprint": [
        ("set_state", "focus"),
        ("focus_start", 45),
        ("play_music", "lofi focus"),
        ("speak", "Deep sprint started. A 45-minute focus timer is running."),
    ],
    "quick break": [
        ("pause_music",),
        ("focus_start", 5),
        ("speak", "Break timer started for 5 minutes. Step back and stretch."),
    ],
    "evening wrap": [
        ("set_volume", 25),
        ("play_music", "evening chill"),
        ("speak", "Winding down for the evening. Volume lowered cleanly."),
    ],
}


APP_MAP = {
    "chrome": "chrome.exe",
    "code": "code.exe",
    "spotify": "spotify.exe",
    "discord": "discord.exe",
    "steam": "steam.exe",
    "terminal": "wt.exe",
    "edge": "msedge.exe",
}


def list_modes():
    return list(MODES.keys())


def canonical_mode_name(raw: str) -> str:
    """Resolve user/alias routine identifier to a canonical MODES key or return ''."""
    t = str(raw or "").lower().strip()
    if not t:
        return ""
    if t in MODES:
        return t
    if f"{t} mode" in MODES:
        return f"{t} mode"
    if t.endswith(" mode") and t[:-5].strip() in MODES:
        return t[:-5].strip()
    matched = find_mode(t)
    return matched or ""


# Common Google STT mishearings + casual aliases per mode.
# Lowercase. Checked as substring.
MODE_ALIASES = {
    "study mode":       ["study", "studying", "study session", "study time",
                         "focus session", "let's study"],
    "gaming mode":      ["gaming", "game mode", "let's game", "play games",
                         "gaming time"],
    "shutdown routine": ["wind down", "shutdown mode"],
    "focus mode":       ["focus", "focused mode", "concentrate", "deep work"],
    "morning routine":  ["morning", "morning mode", "wake up"],
    "ctf mode":         ["ctf", "cgf", "cgf mode", "city of mode", "see tee eff", "city of",
                         "capture the flag", "cyber mode", "hacking mode",
                         "set up mode", "ceftc mode", "ceeteeef",
                         "ctf time", "ctf session"],
    "developer mode":   ["developer mode", "dev mode", "coding mode"],
    "deep sprint":      ["deep sprint", "sprint mode", "deep focus", "pomodoro sprint"],
    "quick break":      ["quick break", "stretch break", "take a break"],
    "evening wrap":     ["evening wrap", "chill mode", "end of day", "wrap up"],
}

def load_custom_routines():
    with _custom_lock:
        try:
            for mode, details in safe_json.read_json(CUSTOM_ROUTINES_PATH, {}).items():
                # details contains "actions" and "aliases"
                MODES[mode] = [tuple(action) for action in details.get("actions", [])]
                MODE_ALIASES[mode] = details.get("aliases", [])
        except (OSError, AttributeError, TypeError) as e:
            _log.error("Error loading custom routines: %s", e)

load_custom_routines()

_BUILTIN_MODES = frozenset(k for k in MODES.keys() if k not in safe_json.read_json(CUSTOM_ROUTINES_PATH, {}))


def add_custom_routine(name, actions, aliases=None):
    """Save a custom routine dynamically (thread-safe; never overwrites built-ins)."""
    clean = str(name or "").lower().strip()
    if not clean:
        raise ValueError("Routine name cannot be empty.")
    if clean in _BUILTIN_MODES:
        raise ValueError(f"Cannot overwrite built-in routine '{clean}'. Duplicate it under a new name instead.")
    if not aliases:
        aliases = []

    with _custom_lock:
        # A locked file raises here, so saving can't overwrite routines it never read.
        data = safe_json.read_json(CUSTOM_ROUTINES_PATH, {})
        data[clean] = {
            "actions": actions,
            "aliases": aliases
        }
        safe_json.write_json(CUSTOM_ROUTINES_PATH, data)

        MODES[clean] = [tuple(action) for action in actions]
        MODE_ALIASES[clean] = aliases


def is_custom_routine(name):
    """True when routine name is stored in custom_routines.json."""
    clean = str(name or "").lower().strip()
    with _custom_lock:
        data = safe_json.read_json(CUSTOM_ROUTINES_PATH, {})
        return isinstance(data, dict) and clean in data


def delete_custom_routine(name):
    """Remove a user-created custom routine from disk and active memory."""
    clean = str(name or "").lower().strip()
    with _custom_lock:
        data = safe_json.read_json(CUSTOM_ROUTINES_PATH, {})
        if not isinstance(data, dict) or clean not in data:
            return False
        del data[clean]
        safe_json.write_json(CUSTOM_ROUTINES_PATH, data)
        MODES.pop(clean, None)
        MODE_ALIASES.pop(clean, None)
        return True

def find_mode(text):
    """Match a mode from natural-language text or enabled saved voice triggers."""
    if not text:
        return None
    t = text.lower().strip()
    try:
        import scheduler_mod
        trig = scheduler_mod.find_voice_trigger(t, stamp_run=True)
        if trig and trig.get("routineName") in MODES:
            return trig["routineName"]
    except Exception as exc:
        _log.debug("voice trigger lookup skipped: %s", exc)
    # 1) Exact mode name appears in text
    for mode in MODES.keys():
        if mode in t:
            return mode
    # 2) All words from the mode name appear (order-free)
    for mode in MODES.keys():
        words = mode.split()
        if all(w in t for w in words):
            return mode
    activation = re.search(
        r"\b(start|activate|enable|engage|begin|launch|enter|switch to|turn on)\b",
        t,
    )
    # 3) Aliases only match as a complete command or with an activation verb.
    for mode, aliases in MODE_ALIASES.items():
        for a in aliases:
            if t == a or (activation and re.search(
                    r"\b" + re.escape(a) + r"\b", t)):
                return mode
    return None


def requires_confirmation(mode_name):
    return any(
        step[0] in {"kill_app", "lock_pc", "announce_discord", "announce_telegram", "run_cmd"}
        for step in MODES.get(mode_name, ())
    )


_RUN_LOCK = threading.Lock()
_RUNNING: set = set()
# The routine that ran last and is still "on" (its apps open), so running it again doesn't
# open everything a second time. Cleared when another routine runs.
_LAST_ON: dict = {"mode": None, "at": 0.0}
_ON_WITHOUT_APPS_S = 15 * 60  # a routine with no apps to check counts as "on" for 15 minutes


def _process_name(app: str) -> str:
    exe = APP_MAP.get(str(app).lower(), str(app))
    exe = os.path.basename(exe.strip('"'))
    return exe if exe.lower().endswith(".exe") else exe + ".exe"


def _running_processes() -> set:
    try:
        import psutil
        return {str(p.info["name"]).lower() for p in psutil.process_iter(["name"]) if p.info.get("name")}
    except Exception:
        return set()


def app_is_open(app: str, running: Optional[set] = None) -> bool:
    """Is this app's process running? False when it can't be checked (then it's launched)."""
    running = _running_processes() if running is None else running
    return _process_name(app).lower() in running


def routine_is_on(mode_name: str, now: Optional[float] = None, running: Optional[set] = None) -> bool:
    """The routine ran last and is still in effect: at least one of its apps is open, or (with no
    apps) it ran in the last 15 minutes."""
    import time as _t
    if _LAST_ON.get("mode") != mode_name:
        return False
    apps = [s[1] for s in MODES.get(mode_name, ()) if s and s[0] == "open_app" and len(s) > 1]
    if apps:
        running = _running_processes() if running is None else running
        return any(app_is_open(a, running) for a in apps)
    return ((now or _t.time()) - float(_LAST_ON.get("at") or 0)) < _ON_WITHOUT_APPS_S


def run_mode(mode_name, *, speak_fn=None, set_volume_fn=None,
             open_url_fn=None, lock_fn=None, trigger_type="manual", force=False):
    """Execute a workflow. Pass in callable hooks from the server.

    A routine never runs twice at once, and running one that's still on (see routine_is_on)
    says so instead of repeating its steps; force=True runs it anyway ("restart ...")."""
    resolved = _resolve_mode(mode_name)
    if resolved is None:
        return {"ok": False, "error": f"Unknown mode: {str(mode_name).lower().strip()}",
                "available": list(MODES.keys())}
    with _RUN_LOCK:
        if resolved in _RUNNING:
            msg = f"{resolved.title()} is already starting."
            return {"ok": True, "mode": resolved, "alreadyRunning": True, "message": msg, "result": msg,
                    "log": [], "steps": []}
        if not force and routine_is_on(resolved):
            msg = f"{resolved.title()} is already on. Say restart {resolved} to run it again."
            return {"ok": True, "mode": resolved, "alreadyOn": True, "message": msg, "result": msg,
                    "log": [], "steps": []}
        _RUNNING.add(resolved)
    try:
        out = _run_mode_steps(resolved, speak_fn=speak_fn, set_volume_fn=set_volume_fn,
                              open_url_fn=open_url_fn, lock_fn=lock_fn, trigger_type=trigger_type)
    finally:
        with _RUN_LOCK:
            _RUNNING.discard(resolved)
    if out.get("ok"):
        import time as _t
        _LAST_ON.update(mode=resolved, at=_t.time())
    return out


def _resolve_mode(mode_name):
    mode_name = str(mode_name or "").lower().strip()
    if mode_name not in MODES:
        if f"{mode_name} mode" in MODES:
            mode_name = f"{mode_name} mode"
        elif mode_name.endswith(" mode") and mode_name[:-5].strip() in MODES:
            mode_name = mode_name[:-5].strip()
        else:
            matched = find_mode(mode_name)
            if matched:
                mode_name = matched
    return mode_name if mode_name in MODES else None


def _run_mode_steps(mode_name, *, speak_fn=None, set_volume_fn=None,
                    open_url_fn=None, lock_fn=None, trigger_type="manual"):
    global ACTIVE_STATE
    import time as _time
    t0 = _time.perf_counter()
    started_ts = _time.time()
    mode_name = mode_name.lower().strip()
    if mode_name not in MODES:
        if f"{mode_name} mode" in MODES:
            mode_name = f"{mode_name} mode"
        elif mode_name.endswith(" mode") and mode_name[:-5].strip() in MODES:
            mode_name = mode_name[:-5].strip()
        else:
            matched = find_mode(mode_name)
            if matched:
                mode_name = matched
    if mode_name not in MODES:
        return {"ok": False, "error": f"Unknown mode: {mode_name}",
                "available": list(MODES.keys())}

    actions = MODES[mode_name]
    log = []
    step_records = []
    run_status = "completed"
    err_msg = ""
    for step in actions:
        action = step[0]
        args = step[1:]
        step_entry = {"action": action, "args": list(args), "status": "completed", "detail": ""}
        try:
            if action == "open_app" and app_is_open(str(args[0] or "")):
                # Already open: don't start a second copy.
                detail = f"{args[0]} already open"
                log.append(detail)
                step_entry["detail"] = detail
            elif action == "open_app":
                launched = False
                try:
                    import app_launcher
                    launched = bool(app_launcher.launch(str(args[0] or "")))
                except Exception as exc:
                    _ = exc
                if not launched:
                    exe = APP_MAP.get(args[0], args[0])
                    subprocess.Popen([exe])
                detail = f"opened {args[0]}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action == "play_music":
                import orchestrator
                q = str(args[0] if args else "")
                if not q:
                    try:
                        import music_taste
                        q = music_taste.pick_generic_query(context_mode=str(ACTIVE_STATE or ""))
                    except Exception:
                        q = "upbeat music"
                tr = orchestrator.play_builtin(query=q)
                if not tr or tr.get("ok") is False or not (tr.get("trackId") or tr.get("videoId") or tr.get("title")):
                    raise RuntimeError((tr or {}).get("error") or "Unable to queue music.")
                detail = f"queued {tr.get('title', q)}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action == "kill_app":
                exe = APP_MAP.get(args[0], args[0])
                try:
                    import psutil
                    for p in psutil.process_iter(["name"]):
                        try:
                            if p.info["name"] and p.info["name"].lower() == exe.lower():
                                p.kill()
                        except Exception as exc:
                            _ = exc
                    detail = f"killed {args[0]}"
                except Exception as e:
                    detail = f"couldn't kill {args[0]}: {e}"
                    step_entry["status"] = "failed"
                    run_status = "failed"
                    err_msg = detail
                log.append(detail)
                step_entry["detail"] = detail

            elif action == "open_url":
                if open_url_fn:
                    open_url_fn(args[0])
                else:
                    webbrowser.open(args[0])
                detail = f"opened url {args[0][:40]}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action in ("set_volume", "volume"):
                if set_volume_fn:
                    set_volume_fn(args[0])
                elif mode_name == "study mode":
                    import orchestrator
                    orchestrator.set_music_volume(int(args[0]))
                detail = f"volume {args[0]}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action == "focus_start":
                import focus as focus_mod
                mins = int(args[0]) if args else 25
                session = focus_mod.start(mins)
                msg = f"Started {session['minutes']}m focus"
                log.append(msg)
                step_entry["detail"] = msg

            elif action == "lock_pc":
                if lock_fn:
                    lock_fn()
                elif os.name == "nt":
                    import ctypes
                    ctypes.windll.user32.LockWorkStation()
                log.append("locked PC")
                step_entry["detail"] = "locked PC"

            elif action == "speak":
                if speak_fn:
                    speak_fn(args[0])
                detail = f"said: {args[0][:30]}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action == "set_state":
                ACTIVE_STATE = args[0]
                detail = f"state set to {args[0]}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action in ("wait_seconds", "delay"):
                secs = max(1, min(120, int(args[0]) if args else 2))
                _time.sleep(secs)
                detail = f"waited {secs}s"
                log.append(detail)
                step_entry["detail"] = detail

            elif action == "condition":
                cond = str(args[0] if args else "")
                detail = f"condition checked: {cond}"
                log.append(detail)
                step_entry["detail"] = detail

            elif action in ("announce_discord", "discord_post"):
                import integrations_hub
                res = integrations_hub.discord_send_message(str(args[0] or ""))
                if not res.get("ok"):
                    raise RuntimeError(res.get("error") or "Discord announcement failed")
                log.append("announced on Discord")
                step_entry["detail"] = "announced on Discord"

            elif action in ("announce_telegram", "telegram_post"):
                import integrations_hub
                res = integrations_hub.telegram_send_message(str(args[0] or ""))
                if not res.get("ok"):
                    raise RuntimeError(res.get("error") or "Telegram announcement failed")
                log.append("announced on Telegram")
                step_entry["detail"] = "announced on Telegram"

            elif action == "run_cmd":
                try:
                    import config
                    enabled = bool(getattr(config, "ALLOW_HOST_CODE_EXECUTION", False))
                except Exception:
                    enabled = False
                if not enabled:
                    detail = "blocked raw command: host execution is disabled"
                    step_entry["status"] = "failed"
                    run_status = "failed"
                else:
                    parts = shlex.split(str(args[0] or ""), posix=(os.name != "nt"))
                    if not parts:
                        raise ValueError("empty command")
                    cmd_preview = " ".join(parts)[:80]
                    _log.warning("Workflow run_cmd requested host command: %s", cmd_preview)
                    try:
                        import server as _srv_mod
                        approved = bool(_srv_mod.ask_native_permission(
                            f"run unsandboxed host command in routine: {cmd_preview}", always=True
                        ))
                    except Exception:
                        approved = False
                    if not approved:
                        detail = "blocked raw command: explicit interactive host approval denied or unavailable"
                        step_entry["status"] = "failed"
                        run_status = "failed"
                    else:
                        subprocess.Popen(parts, shell=False)
                        detail = f"ran command {args[0][:20]}"
                log.append(detail)
                step_entry["detail"] = detail

            else:
                detail = f"unknown action {action}"
                step_entry["status"] = "failed"
                run_status = "failed"
                log.append(detail)
                step_entry["detail"] = detail
        except Exception as e:
            if mode_name == "study mode" and action == "open_app" and isinstance(e, FileNotFoundError):
                # Keep the study session usable on machines without VS Code.
                step_entry.update(status="skipped", detail="Optional editor is not installed.")
                step_records.append(step_entry)
                log.append(step_entry["detail"])
                continue
            detail = f"error in {action}: {e}"
            step_entry["status"] = "failed"
            step_entry["detail"] = str(e)
            run_status = "failed"
            err_msg = str(e)
            log.append(detail)
            step_records.append(step_entry)
            break
        step_records.append(step_entry)

    dur_ms = int((_time.perf_counter() - t0) * 1000)
    persist_err = ""
    try:
        import scheduler_mod
        scheduler_mod.record_run(
            mode_name,
            trigger_type=trigger_type,
            status=run_status,
            steps=step_records,
            error=err_msg,
            duration_ms=dur_ms,
            started_at=started_ts,
            raise_on_error=True,
        )
    except Exception as exc:
        persist_err = f"History could not be saved: {exc}"
        _log.error("run_mode(%s) failed to record run history: %s", mode_name, exc)

    out = {"ok": run_status == "completed", "mode": mode_name, "log": log, "steps": step_records, "error": err_msg}
    if persist_err:
        out["historyPersisted"] = False
        out["persistError"] = persist_err
    return out


def get_custom_routines():
    """Return loaded custom routines dictionary."""
    load_custom_routines()
    if os.path.exists(CUSTOM_ROUTINES_PATH):
        try:
            with open(CUSTOM_ROUTINES_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}
