"""AI tool policy gate, action registry tracking, and tool execution dispatcher."""
from __future__ import annotations

import ctypes
import glob
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

import action_registry
import app_launcher
import approvals
import briefing
import commands_media
import config
import cybertools
import focus
import gcal
import image_gen
import integrations_hub
import mail as mailmod
import media_mod
import power
import semantic_memory
import spotify_mod
import tasks as taskmod
import tool_policy
import workflows


def _srv(name: str, fallback=None):
    mod = sys.modules.get("server")
    if mod is not None and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


def tool_result_failed(result: object) -> bool:
    text = str(result or "").strip()
    return not text or text.casefold().startswith((
        "error", "failed", "security sandbox: blocked", "blocked:", "couldn't ",
        "could not ", "i couldn't ", "media control failed:", "kalki music isn't available",
    ))


def execute_tool_call(tool_name, tool_args):
    """Every tool the AI calls comes through here, past the same policy check."""
    t0 = time.time()
    try:
        args = json.loads(tool_args)
        if not isinstance(args, dict):
            args = {}
    except (TypeError, ValueError):
        args = {}
    args = tool_policy.prepare_args(tool_name, args)
    restrict_redirects = tool_name == "read_url" and tool_policy.is_tainted()

    def execute():
        return _srv("_run_tool_call", _run_tool_call)(tool_name, args, restrict_redirects=restrict_redirects)

    risk = tool_policy.risk_for(tool_name, args)
    refused = tool_policy.refusal(tool_name, args)
    needs_review = not refused and tool_policy.needs_approval(tool_name, args)
    if needs_review and tool_policy.in_live_session():
        refused = "Blocked: this operation is unavailable in hands-free mode."
    note_tool = _srv("_note_tool")
    add_activity = _srv("add_activity")
    log = _srv("log", print)
    ai_approval_sec = int(_srv("AI_APPROVAL_SECONDS", 60))

    if refused:
        exec_id = action_registry.start_execution(tool_name, description=refused, args=args, risk=risk, status="cancelled")
        action_registry.finish_execution(exec_id, status="cancelled", error=refused, started_at=t0, tool_name=tool_name)
        if callable(note_tool):
            note_tool(tool_name, args, "refused", exec_id=exec_id, error=refused)
        return refused

    if needs_review:
        description = tool_policy.describe(tool_name, args)
        exec_id = action_registry.start_execution(tool_name, description=description, args=args, risk=risk, status="waiting")

        def _approved():
            result = execute()
            failed = str(result).startswith(("Error", "Failed"))
            action_registry.finish_execution(
                exec_id,
                status="failed" if failed else "completed",
                result_summary=str(result)[:500],
                error=str(result)[:500] if failed else "",
                started_at=t0,
                tool_name=tool_name,
            )
            if callable(add_activity):
                add_activity(
                    f"{description.splitlines()[0][:120]}: {str(result)[:120]}",
                    "ai", kind="ai_action", status="failed" if failed else "completed",
                )
            return True, str(result)

        _srv("_queue_confirmation")(description, _approved, source="ai", always=True, ttl=ai_approval_sec)
        waiting_list = approvals.waiting()
        approval_id = str(waiting_list[-1]["id"]) if waiting_list else ""
        if callable(note_tool):
            note_tool(tool_name, args, "waiting", exec_id=exec_id, approval_id=approval_id)
        log(f"[tool approval] waiting: {tool_name}")
        return (f"Not done yet: this needs the user's approval. Waiting on: {description}\n"
                f"Tell the user what you want to do and that they can say confirm, or approve it in "
                f"the Notch or Notifications, within {ai_approval_sec} seconds. Don't say it has been done.")

    exec_id = action_registry.start_execution(
        tool_name, description=tool_policy.tool_card(tool_name, args, "done")["label"],
        args=args, risk=risk, status="running",
    )
    result = execute()
    res_str = str(result)
    waiting_confirm = res_str.startswith("Not done yet:") or ("Say confirm within " in res_str)
    failed = (not waiting_confirm) and tool_result_failed(result)
    final_status = "waiting" if waiting_confirm else ("failed" if failed else "completed")
    note_status = "waiting" if waiting_confirm else ("failed" if failed else "done")
    waiting_list = approvals.waiting() if waiting_confirm else []
    approval_id = str(waiting_list[-1]["id"]) if waiting_list else ""
    action_registry.finish_execution(
        exec_id,
        status=final_status,
        result_summary=res_str[:500],
        error=res_str[:500] if failed else "",
        started_at=t0,
        tool_name=tool_name,
    )
    if callable(add_activity):
        add_activity(f"{tool_name}: {res_str[:120]}", "ai", kind="ai_action", status=final_status)
    if callable(note_tool):
        note_tool(tool_name, args, note_status, exec_id=exec_id, approval_id=approval_id, error=res_str[:240] if failed else "")
    return tool_policy.label_output(tool_name, result)


def _run_tool_call(tool_name, args, *, restrict_redirects=False):
    cfg = _srv("config", config)
    wb = _srv("webbrowser", webbrowser)
    mm = _srv("media_mod", media_mod)
    sp = _srv("spotify_mod", spotify_mod)
    lnch = _srv("app_launcher", app_launcher)
    ps = _srv("psutil")
    events = _srv("events")
    mail_m = _srv("mailmod", mailmod)
    gcal_m = _srv("gcal", gcal)
    focus_m = _srv("focus", focus)
    power_m = _srv("power", power)
    tasks_m = _srv("taskmod", taskmod)
    wf_m = _srv("workflows", workflows)
    plugins = _srv("PLUGINS", {})
    web_apps = _srv("WEB_APPS", {})
    app_map = _srv("APP_MAP", {})
    ai_approval_sec = int(_srv("AI_APPROVAL_SECONDS", 60))

    try:
        skill_map = {
            "search_web": "search",
            "get_calendar_events": "calendar",
            "create_calendar_event": "calendar",
            "delete_calendar_event": "calendar",
            "play_music": "spotify",
            "github": "github",
        }
        mapped = skill_map.get(tool_name)
        if mapped and not getattr(cfg, f"SKILL_{mapped.upper()}_ENABLED", True):
            return f"Error: The {mapped} skill is currently disabled. Ask the user to enable it."

        if tool_name == "search_web":
            res = _srv("ddg_instant_answer")(args.get("query")) or _srv("ddg_html_search")(args.get("query", ""))
            return json.dumps(res)
        elif tool_name == "read_emails":
            return mail_m.summary_for_speech(limit=args.get("limit", 5))
        elif tool_name == "send_email":
            return mail_m.send_email(args.get("to_address"), args.get("subject"), args.get("body"))
        elif tool_name == "get_calendar_events":
            return str(gcal_m.upcoming_events(args.get("days_ahead", 5)))
        elif tool_name == "create_calendar_event":
            return gcal_m.create_calendar_event(args.get("summary"), args.get("start_time_iso"), args.get("duration_mins", 60))
        elif tool_name == "delete_calendar_event":
            return gcal_m.delete_calendar_event(args.get("event_id"))
        elif tool_name == "check_link_safety":
            import webscan
            res = webscan.check_link_safety(args.get("url", ""))
            return res.get("summary") or json.dumps(res)
        elif tool_name == "scan_network":
            return cybertools.attack_surface_brief(args.get("target", ""))
        elif tool_name == "play_music":
            import music_taste, orchestrator, yt_resolver
            raw_query = (args.get("query") or "").strip()
            explicit_track_id = str(args.get("track_id") or args.get("trackId") or "").strip()
            norm_q = yt_resolver.normalize_music_query(raw_query, augment=False) if raw_query else ""
            plain_q = re.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", norm_q, flags=re.IGNORECASE).strip()
            is_generic = not plain_q or plain_q.lower() in {"music", "song", "songs", "track", "tracks", "audio", "playlist", "something"}
            low_q = raw_query.lower()
            set_vol_fn = _srv("set_volume")
            open_am_fn = _srv("_open_apple_music")
            music_app_fn = _srv("music_app")
            am_fn = _srv("_apple_music")
            _deps = {
                "spotify": sp, "media": mm, "open_url": wb.open,
                "set_volume": set_vol_fn, "open_apple_music": open_am_fn,
                "music_app": music_app_fn, "apple_music": am_fn,
                "play_builtin": orchestrator.play_builtin,
            }
            _svc = str(args.get("app") or args.get("service") or "").lower().replace("_", " ").strip()
            _named = commands_media.play_target(f"play {raw_query} on {_svc}" if _svc and raw_query else f"play {raw_query}")
            if _named and not explicit_track_id:
                return commands_media._play_on(_named[0], _named[1], _deps, music_app_fn() == "spotify")[1]
            configured_choice = str(getattr(cfg, "MUSIC_APP", "auto") or "auto").lower()
            preferred_app = music_app_fn()
            want_external = (
                (configured_choice in ("spotify", "apple_music") or preferred_app in ("spotify", "apple_music")
                 or "apple music" in low_q or "spotify" in low_q)
                and "youtube" not in low_q
                and "kalki" not in low_q
                and "built-in" not in low_q
                and not explicit_track_id
            )
            if want_external:
                ext_q = "some music" if is_generic else (norm_q or raw_query)
                handled = commands_media.music_command(f"play {ext_q}".lower(), _deps)
                if handled and not (
                    "apple_music" in preferred_app
                    and (
                        any(k in handled[1].lower() for k in ("press play", "couldn't", "didn't start"))
                        or ("pick a result" in handled[1].lower() and "apple" not in low_q)
                    )
                ):
                    return handled[1]
            if explicit_track_id:
                tr = orchestrator.play_builtin(query=norm_q or raw_query, track_id=explicit_track_id)
            elif is_generic:
                recs = music_taste.recommend_tracks(mood="", limit=1)
                if recs and recs[0].get("trackId"):
                    tr = orchestrator.play_builtin(query=recs[0].get("title") or "", track_id=recs[0]["trackId"])
                else:
                    tr = orchestrator.play_builtin(query=music_taste.pick_generic_query())
            else:
                q_use = norm_q or raw_query
                resolved = orchestrator.resolve_builtin_track(q_use)
                if resolved and (str(resolved.get("trackId") or "").startswith("local:") or resolved.get("offline")):
                    tr = orchestrator.play_builtin(query=q_use, track_id=resolved["trackId"])
                else:
                    tr = orchestrator.play_builtin(query=q_use)
            return f"Playing {tr['title']} ({tr['artist']}) in KALKI Music."
        elif tool_name == "companion_perform":
            import orchestrator
            return orchestrator.companion_perform(args.get("pose", "dance"), args.get("message", ""))
        elif tool_name == "inspect_screen":
            import orchestrator
            return orchestrator.inspect_screen_context(args.get("question", ""), ask_ai_fn=_srv("ask_ai"))
        elif tool_name == "guide_on_screen":
            import screen_guide
            import vision
            can_auto = bool(vision.vision_allowed())
            snap = screen_guide.guide.start(args.get("goal", ""), blocking=True, auto_run=can_auto)
            if snap.get("status") == "pointing":
                lbl = snap.get("targetLabel")
                step_txt = snap.get("instruction") or "Follow the highlight on your screen."
                mode = "Auto-Run active — say Stop or move your mouse anytime to pause. " if can_auto else ""
                return f"Screen Guide active ({mode}Step {snap.get('stepIndex', 1)} — highlighting {lbl or 'target'}): {step_txt}"
            return str(snap.get("instruction") or snap.get("error") or "Unable to start screen guide.")
        elif tool_name == "screen_numbers":
            import uia_map
            act = str(args.get("action") or "show").lower().strip()
            if act == "hide":
                uia_map.numbers_mgr.hide()
                return "Hid screen numbers."
            if act == "click":
                num = int(args.get("number") or 0)
                if num <= 0:
                    return "Specify a badge number (1..48) to click."
                res = uia_map.numbers_mgr.click_number(num)
                return f"Clicked {res.get('clicked') or num}." if res.get("ok") else str(res.get("error") or "Click paused.")
            snap = uia_map.numbers_mgr.show()
            cnt = len(snap.get("badges") or [])
            return f"Showing {cnt} numbered controls on screen." if cnt else "No interactive controls found to number."
        elif tool_name == "manage_focus":
            act = str(args.get("action") or "status").lower().strip()
            mins = int(args.get("minutes") or 25)
            if act == "start":
                msg = focus_m.command(f"start a {mins} minute focus session") or f"Started {mins} minute focus session."
            elif act == "stop":
                msg = focus_m.command("stop focus") or "Stopped focus session."
            else:
                msg = focus_m.command("focus status") or "No focus session running."
            if events is not None:
                events.notify_status()
            return msg
        elif tool_name == "get_daily_briefing":
            result = briefing.current()
            return "\n".join(f"{sec['title']} ({sec['status']}): {sec['text']}" for sec in result["sections"]) or result["text"]
        elif tool_name == "system_control":
            action = args.get("action")
            target = args.get("target", "")
            if action in ("volume_set", "brightness_set"):
                level_match = re.fullmatch(r"(?:(?:volume|brightness)\s+)?(?:to\s+)?([0-9]{1,3})\s*(?:%|percent)?", str(target).strip(), re.I)
                if not level_match or int(level_match[1]) > 100:
                    return "Error: Specify one level from 0 to 100 percent."
                level = int(level_match[1])
            q_conf = _srv("_queue_confirmation")
            ask_perm = _srv("ask_native_permission")
            if action == "lock":
                return q_conf("Lock your PC", power_m.lock, source="ai", always=True, ttl=ai_approval_sec)[1]
            elif action == "sleep":
                return q_conf("Put your PC to sleep", power_m.sleep, source="ai", always=True, ttl=ai_approval_sec)[1]
            elif action == "restart":
                return q_conf("Restart your PC", power_m.restart, source="ai", always=True, ttl=ai_approval_sec)[1]
            elif action == "shutdown":
                return q_conf("Shut down your PC", power_m.shutdown, source="ai", always=True, ttl=ai_approval_sec)[1]
            elif action == "open_url":
                raw_url = str(target or "").strip()
                if not raw_url:
                    return "Please specify a URL to open."
                low_url = raw_url.lower()
                if low_url.startswith(("\\\\", "file:", "javascript:", "vbscript:", "data:", "ms-", "search-ms:", "shell:", "smb:", "ftp:")):
                    return f"Security Sandbox: Blocked opening '{target}'."
                if tool_policy.open_requires_approval(raw_url, is_url=True) and not ask_perm(f"open URL '{raw_url}'", always=True):
                    return f"Security Sandbox: Blocked opening '{target}'."
                if not raw_url.startswith(("http://", "https://")):
                    raw_url = "https://" + raw_url
                if not wb.open(raw_url):
                    return "Error: The browser did not open that address."
                return f"Opened URL {raw_url}."
            elif action == "open_app":
                raw_tgt = str(target or "").strip()
                low_tgt = raw_tgt.lower()
                if not raw_tgt or low_tgt.startswith(("\\\\", "file:", "javascript:", "vbscript:", "data:", "ms-", "search-ms:", "shell:")) or any(c in raw_tgt for c in ("&", "|", ";", ">", "<", "`", "$", "\"")):
                    return f"Security Sandbox: Blocked opening '{target}'."
                if tool_policy.open_requires_approval(raw_tgt, is_url=False) and not ask_perm(f"open application '{target}'", always=True):
                    return f"Security Sandbox: Blocked opening '{target}'."
                clean_target = _srv("_normalize_open_target")(str(target or ""))
                if not clean_target:
                    return "Please specify an application name."
                import local_files
                ext_cand = os.path.splitext(clean_target)[1].lower()
                if ext_cand in local_files.SAFE_OPEN_EXTS and not clean_target.startswith(("http://", "https://", "www.")):
                    local_res = local_files.open_local_file(clean_target)
                    if local_res.get("ok") or local_res.get("blocked") or local_res.get("ambiguous"):
                        return str(local_res.get("result") or local_res.get("error") or "")
                if clean_target.startswith(("http://", "https://", "www.")) or ("." in clean_target and " " not in clean_target and not clean_target.endswith(".exe")):
                    url = clean_target if clean_target.startswith("http") else "https://" + clean_target
                    if not wb.open(url):
                        return "Error: The browser did not open that address."
                    return f"Opened {clean_target} in your browser."
                low_target = clean_target.lower()
                if low_target in web_apps:
                    wb.open(web_apps[low_target])
                    return f"Opened {clean_target} in your browser."
                opened = lnch.launch(clean_target)
                if opened:
                    def _dash_to_opened(name=clean_target):
                        time.sleep(0.85)
                        win = mm.find_app_window(name)
                        if win and events is not None:
                            _, (l, t, r, b), wtitle = win
                            events.publish("pet", {"pose": "dash", "targetRect": {"x": int(l), "y": int(t), "width": int(r - l), "height": int(b - t), "title": wtitle}})
                    threading.Thread(target=_dash_to_opened, daemon=True).start()
                    return f"Opened {opened}."
                mapped = app_map.get(low_target)
                if mapped:
                    try:
                        if mapped.endswith(":"):
                            os.startfile(mapped)
                        else:
                            subprocess.Popen([mapped])
                        return f"Opened {clean_target}."
                    except Exception as exc:
                        _srv("log")(f"[tool_dispatch] mapped app launch failed for {clean_target}: {exc}")
                if _srv("_open_app_by_name")(clean_target):
                    return f"Opened {clean_target}."
                return f"I couldn't find '{clean_target}' installed on this PC."
            elif action == "volume_set":
                before = _srv("_volume_snapshot")()
                if _srv("set_volume")(level):
                    _srv("_offer_volume_undo")(before, f"Set the volume to {level}%", "ai")
                    return f"System volume set to {level}%."
                return "Couldn't adjust Windows audio volume."
            elif action == "brightness_set":
                before = _srv("get_brightness")()
                ok, msg = _srv("set_brightness")(level)
                if ok:
                    _srv("_offer_brightness_undo")(before, f"Set the brightness to {level}%", "ai")
                return msg if ok else f"Error: {msg or 'Brightness could not be changed.'}"
            elif action == "media_control":
                cmd = str(target).lower().strip()
                cmd = {"resume": "play", "skip": "next", "play/pause": "play_pause", "playpause": "play_pause"}.get(cmd, cmd)
                method = {"play": "play", "pause": "pause", "next": "next_track",
                          "previous": "prev_track", "prev": "prev_track"}.get(cmd)
                if method:
                    return getattr(mm, method)()
                vk_map = {
                    "play_pause": 0xB3,
                    "stop": 0xB2, "mute": 0xAD,
                }
                vk_code = vk_map.get(cmd)
                if vk_code is None:
                    return "Error: Specify a supported playback command."
                try:
                    ctypes.windll.user32.keybd_event(vk_code, 0, 0, 0)
                    ctypes.windll.user32.keybd_event(vk_code, 0, 2, 0)
                    return f"Executed media control '{cmd}'."
                except Exception as e:
                    return f"Media control failed: {e}"
            elif action == "process_kill":
                proc_name = str(target).strip()
                if not proc_name:
                    return "Process name required."
                if not ask_perm(f"terminate process '{proc_name}'", always=True):
                    return f"Security Sandbox: Blocked terminating '{proc_name}'."
                if not ps:
                    return "psutil library is required to kill processes natively. Please install it."
                killed = 0
                denied = 0
                paths = []
                proc_exe = _srv("_proc_exe")
                for p in ps.process_iter(["name", "pid"]):
                    try:
                        if proc_name.lower() in (p.info.get("name") or "").lower():
                            paths.append(proc_exe(p))
                            p.kill()
                            killed += 1
                    except ps.AccessDenied:
                        denied += 1
                    except ps.NoSuchProcess:
                        pass
                if killed > 0:
                    _srv("_offer_reopen")(proc_name, paths, "ai")
                    return f"Terminated {killed} instance(s) of '{proc_name}'."
                if denied > 0:
                    return f"Found {denied} instance(s) of '{proc_name}', but Windows denied access (run elevated to close it)."
                return f"No running process matching '{proc_name}' found."
            elif action == "battery_status":
                if not ps:
                    return "psutil library is required to read battery status."
                try:
                    batt = ps.sensors_battery()
                    if not batt:
                        return "Battery info unavailable (desktop PC or missing battery driver)."
                    status = "Plugged in" if batt.power_plugged else "Discharging"
                    mins = "calculating..." if batt.secsleft == ps.POWER_TIME_UNLIMITED else f"{int(batt.secsleft / 60)} mins remaining"
                    return f"Battery is at {batt.percent}% ({status}). {mins}."
                except Exception as e:
                    return f"Battery status lookup failed: {e}"
            return "Unknown system action."
        elif tool_name == "read_local_document":
            name = str(args.get("filename") or "").strip()
            if not name or os.path.basename(name) != name or ".." in name or glob.has_magic(name) or "/" in name or "\\" in name:
                return "Give just a file name, with no folders or wildcards."
            if tool_policy.is_sensitive_filename(name):
                return f"I won't read {name}: it looks like it holds passwords or keys."
            docs = os.path.expanduser("~/Documents")
            matches = glob.glob(os.path.join(glob.escape(docs), "**", glob.escape(name)), recursive=True)
            if not matches:
                return "File not found in Documents."
            with open(matches[0], "r", encoding="utf-8", errors="ignore") as f:
                return f.read()[:50000]
        elif tool_name == "add_reminder":
            try:
                rid = tasks_m.add_reminder(
                    str(args.get("text") or ""), str(args.get("due") or ""),
                    repeat=str(args.get("repeat") or ""),
                )
            except ValueError as e:
                return f"Error: {e}"
            added = next((r for r in tasks_m.list_reminders() if r["id"] == rid), None)
            return f"Reminder set for {tasks_m.describe(added)}." if added else "Reminder added."
        elif tool_name == "manage_tasks":
            action = args.get("action")
            text = args.get("text", "")
            if action == "list":
                return json.dumps(tasks_m.list_tasks())
            elif action == "add":
                tid = tasks_m.add_task(text)
                return f"Task added with ID {tid}."
            elif action == "complete":
                done = tasks_m.complete_task(text)
                return f"Task completed: {done['text']}" if done else tasks_m.explain_no_match(text, include_done=False)
            elif action == "delete":
                ok = tasks_m.delete_task(text)
                return "Task deleted." if ok else tasks_m.explain_no_match(text)
            elif action == "clear_all":
                tasks_m.clear_all_tasks()
                return "All tasks cleared."
            return "Unknown task action."
        elif tool_name == "create_routine":
            name = args.get("name")
            actions = args.get("actions", [])
            aliases = args.get("aliases", [])
            if not name or not actions:
                return "Failed: name and actions are required."
            wf_m.add_custom_routine(name, actions, aliases)
            return f"Custom routine '{name}' saved with {len(actions)} actions."
        elif tool_name == "read_url":
            try:
                target_url = args.get("url") or ""
                if not _srv("_safe_public_url")(target_url):
                    return "Blocked: URL must be a public HTTP(S) destination."
                req = urllib.request.Request(target_url, headers={"User-Agent": "Mozilla/5.0"})
                with _srv("_open_public_url")(req, 10, allow_redirects=not restrict_redirects) as response:
                    html = response.read().decode("utf-8", "ignore")
                text = re.sub(r"<style[^>]*>.*?</style>", "", html, flags=re.IGNORECASE | re.DOTALL)
                text = re.sub(r"<script[^>]*>.*?</script>", "", text, flags=re.IGNORECASE | re.DOTALL)
                text = re.sub(r"<[^>]+>", " ", text)
                text = re.sub(r"\s+", " ", text).strip()
                return text[:50000]
            except Exception as e:
                return f"Failed to read URL: {e}"
        elif tool_name == "mark_emails_as_read":
            return mail_m.mark_all_read()
        elif tool_name == "store_user_memory":
            fact = args.get("fact", "")
            importance = args.get("importance", 5)
            if fact:
                semantic_memory.memory.add_memory(fact, importance=importance, memory_type="fact", metadata={"source": "assistant"})
                return "Preference stored to persistent memory bank."
            return "Failed: empty fact."
        elif tool_name == "discord_action":
            act = str(args.get("action") or "status").lower()
            if act == "status":
                return json.dumps(integrations_hub.discord_test())
            if act == "list_guilds":
                return json.dumps(integrations_hub.discord_list_guilds())
            if act == "send_message":
                r = integrations_hub.discord_send_message(str(args.get("content") or ""), str(args.get("channel_id") or ""))
                return "Discord message sent." if r.get("ok") else f"Failed: {r.get('error')}"
            return f"Failed: unknown Discord action {act}"
        elif tool_name == "telegram_action":
            act = str(args.get("action") or "status").lower()
            if act == "status":
                return json.dumps(integrations_hub.telegram_test())
            if act == "send_message":
                r = integrations_hub.telegram_send_message(str(args.get("message") or ""))
                return "Telegram message sent." if r.get("ok") else f"Failed: {r.get('error')}"
            return f"Failed: unknown Telegram action {act}"
        elif tool_name == "generate_image":
            res = image_gen.generate_design(prompt=str(args.get("prompt") or ""), resolution=str(args.get("resolution") or "1280x720"))
            if res.get("ok"):
                return f"Design generated cleanly ({res['design']['title']}) and saved to Designs workspace."
            return f"Failed: {res.get('error')}"
        elif tool_name == "find_local_files":
            import local_files
            res = local_files.find_local_files(
                query=str(args.get("query") or ""),
                folder=args.get("folder"),
                kind=args.get("kind"),
                limit=int(args.get("limit") or 8),
            )
            return json.dumps(res)
        elif tool_name == "list_folder":
            import local_files
            res = local_files.list_folder(
                folder=str(args.get("folder") or "downloads"),
                limit=int(args.get("limit") or 20),
            )
            return json.dumps(res)
        elif tool_name == "open_local_file":
            import local_files
            res = local_files.open_local_file(
                query=str(args.get("query") or ""),
                path=str(args.get("path") or ""),
                folder=args.get("folder"),
                kind=args.get("kind"),
                reveal=bool(args.get("reveal", False)),
            )
            return str(res.get("result") or res.get("error") or json.dumps(res))
        elif tool_name in plugins:
            return str(plugins[tool_name].execute(args))
        else:
            return f"Unknown tool {tool_name}"
    except Exception as e:
        return f"Error executing {tool_name}: {e}"
