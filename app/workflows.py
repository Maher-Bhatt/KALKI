"""
KALKI workflow modes — single-phrase action chains.
"""

import os
import re
import json
import subprocess
import webbrowser

import safe_json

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
        ("open_app", "code"),
        ("play_music", "lofi focus"),
        ("focus_start", 45),
        ("set_volume", 38),
        ("speak", "Study mode locked in. Lo-fi beats running and a 45-minute focus sprint started."),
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
        ("play_music", "upbeat music"),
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
}

def load_custom_routines():
    try:
        for mode, details in safe_json.read_json(CUSTOM_ROUTINES_PATH, {}).items():
            # details contains "actions" and "aliases"
            MODES[mode] = [tuple(action) for action in details.get("actions", [])]
            MODE_ALIASES[mode] = details.get("aliases", [])
    except (OSError, AttributeError, TypeError) as e:
        print(f"Error loading custom routines: {e}")

load_custom_routines()

def add_custom_routine(name, actions, aliases=None):
    """Save a custom routine dynamically."""
    name = name.lower().strip()
    if not aliases:
        aliases = []
    
    # A locked file raises here, so saving can't overwrite routines it never read.
    data = safe_json.read_json(CUSTOM_ROUTINES_PATH, {})
    data[name] = {
        "actions": actions,
        "aliases": aliases
    }
    safe_json.write_json(CUSTOM_ROUTINES_PATH, data)
        
    MODES[name] = [tuple(action) for action in actions]
    MODE_ALIASES[name] = aliases


def is_custom_routine(name):
    """True when routine name is stored in custom_routines.json."""
    clean = str(name or "").lower().strip()
    data = safe_json.read_json(CUSTOM_ROUTINES_PATH, {})
    return isinstance(data, dict) and clean in data


def delete_custom_routine(name):
    """Remove a user-created custom routine from disk and active memory."""
    clean = str(name or "").lower().strip()
    data = safe_json.read_json(CUSTOM_ROUTINES_PATH, {})
    if not isinstance(data, dict) or clean not in data:
        return False
    del data[clean]
    safe_json.write_json(CUSTOM_ROUTINES_PATH, data)
    MODES.pop(clean, None)
    MODE_ALIASES.pop(clean, None)
    return True

def find_mode(text):
    """Match a mode from natural-language text. Handles mishearings."""
    if not text:
        return None
    t = text.lower().strip()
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
        step[0] in {"kill_app", "lock_pc"}
        for step in MODES.get(mode_name, ())
    )


def run_mode(mode_name, *, speak_fn=None, set_volume_fn=None,
             open_url_fn=None, lock_fn=None):
    """Execute a workflow. Pass in callable hooks from the server."""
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
    for step in actions:
        action = step[0]
        args = step[1:]
        try:
            if action == "open_app":
                launched = False
                try:
                    import app_launcher
                    launched = bool(app_launcher.launch(str(args[0] or "")))
                except Exception as exc:
                    _ = exc
                if not launched:
                    exe = APP_MAP.get(args[0], args[0])
                    subprocess.Popen([exe])
                log.append(f"opened {args[0]}")

            elif action == "play_music":
                import orchestrator
                q = str(args[0] if args else "upbeat music")
                tr = orchestrator.play_builtin(query=q)
                log.append(f"playing {tr.get('title', q)}")

            elif action == "kill_app":
                exe = APP_MAP.get(args[0], args[0])
                try:
                    import psutil
                    for p in psutil.process_iter(["name"]):
                        try:
                            if p.info["name"] and p.info["name"].lower() == exe.lower():
                                p.kill()
                        except Exception:
                            pass
                    log.append(f"killed {args[0]}")
                except Exception as e:
                    log.append(f"couldn't kill {args[0]}: {e}")

            elif action == "open_url":
                if open_url_fn:
                    open_url_fn(args[0])
                else:
                    webbrowser.open(args[0])
                log.append(f"opened url {args[0][:40]}")

            elif action == "set_volume":
                if set_volume_fn:
                    set_volume_fn(args[0])
                    log.append(f"volume {args[0]}")

            elif action == "focus_start":
                import focus as focus_mod
                mins = int(args[0]) if args else 25
                msg = focus_mod.command(f"start a {mins} minute focus session") or f"Started {mins}m focus"
                log.append(msg)

            elif action == "lock_pc":
                if lock_fn:
                    lock_fn()
                else:
                    subprocess.Popen(
                        ["rundll32.exe", "user32.dll,LockWorkStation"]
                    )
                log.append("locked PC")

            elif action == "speak":
                if speak_fn:
                    speak_fn(args[0])
                log.append(f"said: {args[0][:30]}")
                
            elif action == "set_state":
                global ACTIVE_STATE
                ACTIVE_STATE = args[0]
                log.append(f"state set to {args[0]}")
                
            elif action == "run_cmd":
                try:
                    import config
                    enabled = bool(getattr(config, "ALLOW_HOST_CODE_EXECUTION", False))
                except Exception:
                    enabled = False
                if not enabled:
                    log.append("blocked raw command: host execution is disabled")
                else:
                    subprocess.Popen(args[0], shell=True)
                    log.append(f"ran command {args[0][:20]}")

            else:
                log.append(f"unknown action {action}")
        except Exception as e:
            log.append(f"error in {action}: {e}")

    return {"ok": True, "mode": mode_name, "log": log}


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
