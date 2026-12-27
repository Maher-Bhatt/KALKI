"""Offline desktop and voice command router for KALKI."""
from __future__ import annotations

import ctypes
from datetime import datetime
import glob
import os
import random as _rnd
import re as _re_local
import sys
import threading
import time
import urllib.parse


def _srv(name: str):
    """Resolve attributes dynamically from server so test monkeypatches apply transparently."""
    mod = sys.modules.get("server")
    if mod is None:
        import server
        mod = server
    return getattr(mod, name)


def _strip_for_value(raw, anchors):
    """Pull the value after the first matching anchor word."""
    low = raw.lower()
    for a in anchors:
        i = low.find(a)
        if i >= 0:
            return raw[i + len(a):].strip(" :=,.\t\"'")
    return ""



def _normalize_open_target(raw: str) -> str:
    """Strip conversational articles and suffixes from an 'open ...' target."""
    s = str(raw or "").strip(" ,.!?\"'")
    for _ in range(3):
        updated = _re_local.sub(r"^(?:please|up|the|my|a|an)\s+", "", s, flags=_re_local.IGNORECASE).strip()
        if updated == s:
            break
        s = updated
    for _ in range(3):
        updated = _re_local.sub(
            r"\s+(?:website|site|page|app|application|program|software|please|for me|now|in browser|in the browser)$",
            "",
            s,
            flags=_re_local.IGNORECASE,
        ).strip()
        if updated == s:
            break
        s = updated
    return s.strip(" ,.!?\"'")


BRIEFING_PHRASES = frozenset((
    "morning brief", "morning briefing", "daily brief", "daily briefing", "brief me", "give me a brief",
    "give me my briefing", "my briefing", "read morning briefing", "read my briefing", "read the briefing",
    "what's my day", "what's my day like", "how does my day look", "brief me in",
))


def _open_youtube_tabs(urls, chrome):
    if chrome:
        import subprocess
        for key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            root = os.environ.get(key)
            if not root:
                continue
            exe = os.path.join(root, "Google", "Chrome", "Application", "chrome.exe")
            if os.path.isfile(exe):
                subprocess.Popen([exe, *urls], shell=False)
                return len(urls)
        return 0
    count = 0
    for url in urls:
        if not _srv("webbrowser").open_new_tab(url):
            break
        count += 1
    return count


def _youtube_research(raw):
    """Only accept explicit searches. A navigation request never grants screen access."""
    sep = r"(?:,\s*(?:(?:and )?then |and )?|\s+(?:and then|then|and)\s+)"
    match = _re_local.fullmatch(
        rf"(?:(open (?:google )?chrome){sep})?(?:open youtube{sep}search|search (?:on )?youtube) (?:for )?(.+)",
        raw, _re_local.I,
    )
    if not match:
        return None
    parts = _re_local.split(sep + r"(?=search\b|analy[sz]e\b|compare\b|summari[sz]e\b|open\b|send\b|click\b|play\b|download\b|close\b)", match[2], flags=_re_local.I)
    analyze = len(parts) > 1 and _re_local.match(r"(?i)(?:analy[sz]e|compare|summari[sz]e)\b", parts[-1])
    if analyze:
        parts.pop()
    queries = [parts[0]]
    for part in parts[1:]:
        query = _re_local.fullmatch(r"search (?:(?:on )?youtube )?(?:for )?(.+)", part, _re_local.I)
        if not query:
            return True, "Please separate other actions from the YouTube searches."
        queries.append(query[1])
    if len(queries) > 1 or analyze:
        import vision
        if not vision.vision_allowed():
            return True, "Multi-search and screen analysis require Pro or Ultra. Try one YouTube search at a time."
    if len(queries) > 4 or any(not q.strip() or len(q) > 180 for q in queries):
        return True, "Use up to four searches of 180 characters each."
    urls = ["https://www.youtube.com/results?" + urllib.parse.urlencode({"search_query": q.strip()}) for q in queries]
    try:
        count = _open_youtube_tabs(urls, bool(match[1]))
    except OSError:
        return True, "I couldn't confirm the browser opened. Check your tabs before retrying."
    if count != len(urls):
        return True, f"Only {count} of {len(urls)} searches were handed to the browser. Check your browser settings."
    reply = f"Sent {count} YouTube search{'es' if count > 1 else ''} to the browser."
    if analyze:
        reply += " Once the results load, select a tab and ask ‘What’s on my screen?’ for each page. I can only see the visible tab."
    return True, reply


def _decline_power_request(text):
    command = text.casefold().replace("’", "'").strip(" ,.!?")
    if not _re_local.search(r"\b(?:do not|don't|dont|never|mat|nahi|nahin)\b|मत|नहीं", command):
        return None
    if _re_local.search(r"\b(?:note|task|remind|send|message|write|type|search|explain|translate)\b", command):
        return None
    power = _srv("power")
    for pattern, action in (
        (r"\b(?:shut\s*down|power off|turn off|band)\b|शटडाउन|बंद", power.shutdown),
        (r"\b(?:restart|reboot)\b|रीस्टार्ट", power.restart),
        (r"\b(?:sleep|hibernate|sula)\b|सुला|स्लीप", power.sleep),
        (r"\block\b|लॉक", power.lock),
    ):
        if not _re_local.search(pattern, command):
            continue
        if _re_local.search(r"\b(?:turn off|power off|band)\b|बंद", command) and not _re_local.search(
            r"\b(?:pc|computer|laptop|system|machine)\b|पीसी|कंप्यूटर|लैपटॉप|सिस्टम", command
        ):
            continue
        if _srv("approvals").cancel_actions(action):
            return True, "Cancelled the pending power request."
        return True, "No new power action requested."
    return None


def handle_local(text):
    """
    Returns (handled: bool, reply_text: str)
    If handled is True, server should NOT call the AI.

    Hinglish and Hindi commands ("awaaz 40 kar do", "notepad kholo", "चुप हो जाओ") are rewritten
    to the English command they mean (command_normalize.py). "<thing> bajao / kholo / band karo"
    is only tried when nothing handled the original words.
    """
    if not text:
        return False, ""
    # Recognize a refusal before language normalization or any desktop shortcuts.
    # Quoted note/task contents still belong to the note or task.
    if not _srv("STATE").get("pending_note_capture"):
        declined = _decline_power_request(text)
        if declined:
            return declined
    import command_normalize
    rewritten = command_normalize.normalize(text)
    result = _handle_local_core(rewritten or text)
    if not result[0] and not rewritten:
        alt = command_normalize.fallback(text)
        if alt:
            alt_result = _handle_local_core(alt)
            if alt_result[0]:
                return alt_result
    return result


_BRIGHTNESS_SET = _re_local.compile(
    r"^(?:(?:set|change|adjust|make|put|keep)\s+)?(?:the\s+)?(?:screen\s+|display\s+)?brightness\s+(?:level\s+)?(?:to\s+|at\s+)?(\d{1,3})\s*(?:%|percent)?$"
    r"|^(?:(?:set|turn|put)\s+)?(?:the\s+)?(?:screen\s+|display\s+)?brightness\s+(up|down|higher|lower|more|less)$"
    r"|^turn\s+(up|down)\s+(?:the\s+)?(?:screen\s+|display\s+)?brightness$"
    r"|^(increase|raise|boost|more|brighter|decrease|lower|reduce|less|dim|dimmer)\s+(?:the\s+)?(?:screen\s+|display\s+)?(?:brightness|screen|display)$"
    r"|^(?:make\s+)?(?:it\s+|(?:the\s+)?(?:screen|display)\s+)?(brighter|dimmer)$"
)


def _brightness_command(t):
    """'brightness 60', 'brightness up', 'lower the brightness': changes it and offers Undo."""
    m = _BRIGHTNESS_SET.match(t)
    if not m:
        return None
    before = _srv("get_brightness")()
    if m.group(1):
        level = int(m.group(1))
    else:
        word = m.group(2) or m.group(3) or m.group(4) or m.group(5)
        step = 15 if word in ("up", "higher", "more", "increase", "raise", "boost", "brighter") else -15
        if before is None:
            return True, "I can't read this display's brightness, so I can't step it."
        level = int(before) + step
    level = max(0, min(100, level))
    ok, msg = _srv("set_brightness")(level)
    if ok:
        _srv("_offer_brightness_undo")(before, f"Set the brightness to {level}%")
    return True, msg


_WAKE_LEAD = _re_local.compile(
    r"^(?:(?:hey|ok|okay|hi)\s+)?kalki[\s,]+|^(?:hey|ok|okay|hi|please|plz|pls|can\s+you|could\s+you|would\s+you)[\s,]+",
    _re_local.IGNORECASE,
)
_POLITE_TRAIL = _re_local.compile(r"[\s,]+(?:please|plz|pls|for\s+me|now|right\s+now)$", _re_local.IGNORECASE)


def _handle_local_core(text):
    if not text:
        return False, ""
    import clipboard_mod, cybertools
    import notes as notesmod
    raw = text.strip()
    t = raw.lower()
    # Ordinary sentences or multi-action / companion / screen requests go to the AI orchestrator.
    if not _srv("STATE").get("pending_note_capture") and _srv("command_intent").is_conversation(raw):
        return False, ""
    if not _srv("STATE").get("pending_note_capture"):
        for _ in range(3):
            stripped_raw = _WAKE_LEAD.sub("", raw, count=1).strip(" ,")
            if stripped_raw == raw:
                break
            raw = stripped_raw
        t = raw.lower()
        if not t.startswith(("take a note", "take note", "note ", "add note", "add task", "new task", "remind ")):
            t_clean = _POLITE_TRAIL.sub("", t).strip(" ,.!")
            if t_clean:
                t = t_clean
    if not _srv("STATE").get("pending_note_capture"):
        research = _youtube_research(raw)
        if research:
            return research
    import orchestrator
    if not _srv("STATE").get("pending_note_capture") and orchestrator.has_compound_or_orchestrated_intent(raw):
        if _srv("_has_own_cloud_key")() or _srv("cloud_ai").configured() or _srv("pick_ollama_model")():
            return False, ""
        # Deterministic offline multi-action fallback
        cards_done = []
        replies = []
        if any(w in t for w in ("music", "song", "play", "playlist")):
            import music_taste, yt_resolver
            clean_q = yt_resolver.normalize_music_query(t, augment=False)
            plain_q = _re_local.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", clean_q, flags=_re_local.IGNORECASE).strip()
            if not plain_q or plain_q.lower() in ("music", "song", "songs", "track", "tracks", "audio", "playlist", "something"):
                clean_q = music_taste.pick_generic_query()
            tr = orchestrator.play_builtin(query=clean_q)
            _srv("_note_tool")("play_music", {"query": tr.get("title", "music")}, "done")
            replies.append(f"Playing {tr['title']}.")
            cards_done.append("music")
        if any(w in t for w in ("dance", "celebrate", "wave", "stretch", "pet", "companion")):
            pose = "celebrate" if "celebrate" in t else "wave" if "wave" in t else "stretch" if "stretch" in t else "dance"
            orchestrator.companion_perform(pose=pose, message="On it!")
            _srv("_note_tool")("companion_perform", {"pose": pose}, "done")
            replies.append(f"Companion is {pose}ing.")
            cards_done.append("pet")
        if cards_done:
            return True, " ".join(replies)
    reply = _srv("commands_chat").pc_command(t, _srv("WORKSPACE_DIR"))
    if reply is not None:
        return True, reply

    pending_result = _srv("_consume_confirmation")(t)
    if pending_result is not None:
        return pending_result

    if _srv("STATE").get("joke_offer_pending"):
        if t in ("yes", "yeah", "yep", "sure", "ok", "okay", "haan", "ha",
                 "tell me", "tell me a joke", "go on", "do it"):
            _srv("STATE")["joke_offer_pending"] = False
            return True, _srv("fetch_online_joke")()
        if t in ("no", "nope", "nah", "not now", "later", "chup", "stop"):
            _srv("STATE")["joke_offer_pending"] = False
            return True, _rnd.choice([
                "Alright, no joke.",
                "Fine, serious mode.",
                "Saved you from my comedy.",
            ])

    # ════════════════════════════════════════════════════
    # STOP — interrupt KALKI speaking
    # ════════════════════════════════════════════════════
    if t in ("stop", "stop talking", "shut up", "quiet", "be quiet",
             "silence", "shush", "cancel", "stop it", "enough"):
        _srv("stop_speaking")()
        return True, ""

    # ════════════════════════════════════════════════════
    # FOCUS + PERSONAL PLANNING (local and deterministic)
    # ════════════════════════════════════════════════════
    if t in BRIEFING_PHRASES:
        _srv("speak")("One moment.")
        return True, _srv("briefing").current()["text"]

    if t in ("plan my day", "daily plan", "plan the day"):
        return True, _srv("_daily_plan_reply")()

    if t in ("what needs my attention", "attention brief", "what needs attention", "anything urgent"):
        return True, _srv("_attention_reply")()

    # ── Known-Folder local files/videos/folders (before Open/Close so prose like "in downloads there is..." works) ──
    _local_folder_hint_m = _re_local.match(
        r"^(?:in|from|inside)\s+(?:the\s+)?(downloads?|desktop|documents?|videos?|pictures?|music)\s+"
        r"(?:section|folder|directory)?\s*,?\s*(?:there\s+is\s+(?:a\s+|an\s+)?"
        r"(?:(?:video|audio|image|photo|pdf|doc|document|media)\s+)?file\s+(?:called|named)\s+)?"
        r"(.+?)(?:,?\s*(?:open|play|launch|show)\s+(?:it|this|that))?$",
        t,
    )
    _local_in_folder_m = _re_local.match(
        r"^(?:open|play|launch|show|find)\s+(?:the\s+)?(.+?)\s+(?:from|in)\s+(?:the\s+)?"
        r"(downloads?|desktop|documents?|videos?|pictures?|music)(?:\s+(?:section|folder|directory))?$",
        t,
    )
    _local_latest_m = _re_local.match(
        r"^(?:open|play|show)\s+(?:the\s+|my\s+)?(latest|newest|most\s+recent|recent)\s+"
        r"(?:(download|downloads|video|file|photo|image|document|pdf)\s*)?"
        r"(?:(?:from|in)\s+(?:the\s+)?(downloads?|desktop|documents?|videos?|pictures?|music))?$",
        t,
    )
    _local_reveal_m = _re_local.match(
        r"^(?:open|show|reveal)\s+(?:the\s+)?folder\s+(?:containing|for|with)\s+(.+)$",
        t,
    )
    if _local_folder_hint_m or _local_in_folder_m or _local_latest_m or _local_reveal_m:
        import local_files
        if _local_folder_hint_m:
            fld = _local_folder_hint_m.group(1)
            q = _local_folder_hint_m.group(2).strip(" ,.!?")
            res = local_files.open_local_file(q, folder=fld, kind=local_files.infer_kind_hint(t))
        elif _local_in_folder_m:
            q = _local_in_folder_m.group(1).strip(" ,.!?")
            fld = _local_in_folder_m.group(2)
            res = local_files.open_local_file(q, folder=fld, kind=local_files.infer_kind_hint(t))
        elif _local_reveal_m:
            q = _local_reveal_m.group(1).strip(" ,.!?")
            res = local_files.open_local_file(q, reveal=True)
        else:
            fld = (_local_latest_m.group(3) or "downloads")
            item_hint = (_local_latest_m.group(2) or "")
            res = local_files.open_local_file(f"latest {item_hint}".strip(), folder=fld, kind=local_files.infer_kind_hint(item_hint))
        return True, str(res.get("result") or res.get("error") or "Done.")

    # Timers come before Focus and music: "how much time is left" means the timer when one is running,
    # and "stop the timer" isn't a music command.
    # "Undo that" puts back the most recent change KALKI made (volume, brightness, closed app...).
    undo_reply = _srv("undo").voice_undo(t)
    if undo_reply is not None:
        return True, undo_reply

    import timers as _timers
    result = _timers.timer_command(t)
    if result is not None:
        return result

    reply = _srv("focus").command(t)
    if reply is not None:
        return True, reply

    result = _brightness_command(t)
    if result is not None:
        import quick_actions
        quick_actions.followups.record("brightness", "up" if any(w in t for w in ("up", "higher", "more", "increase", "raise", "boost", "brighter")) else "down")
        return result

    import quick_actions

    def _step_volume(delta: int):
        cur = _srv("get_volume")()
        if cur is None:
            return False, "I couldn't read the volume on this PC."
        lvl = max(0, min(100, int(cur) + int(delta)))
        before = _srv("_volume_snapshot")()
        if _srv("get_mute")() and delta > 0:
            _srv("set_mute")(False)
        if _srv("set_volume")(lvl):
            _srv("_offer_volume_undo")(before, f"Turned the volume {'up' if delta > 0 else 'down'} to {lvl}%", "voice")
            return True, f"Volume {'up' if delta > 0 else 'down'} to {lvl} percent{_srv('_owner_addr')()}."
        return False, "Couldn't adjust volume."

    def _step_brightness(delta: int):
        before = _srv("get_brightness")()
        if before is None:
            return False, "I can't read this display's brightness."
        lvl = max(0, min(100, int(before) + int(delta)))
        ok, msg = _srv("set_brightness")(lvl)
        if ok:
            _srv("_offer_brightness_undo")(before, f"Set the brightness to {lvl}%")
        return ok, msg

    quick_res = quick_actions.handle_screen_and_followup_command(
        t, raw, volume_step_fn=_step_volume, brightness_step_fn=_step_brightness
    )
    if quick_res is not None:
        return quick_res

    # ════════════════════════════════════════════════════
    # SMALL TALK & PERSONALITY (instant, no API call)
    # ════════════════════════════════════════════════════
    try:
        import tools as _tools
        _tool_names = [f["function"]["name"] for f in _tools.TOOLS_SCHEMA]
    except Exception:
        _tool_names = []
    reply = _srv("commands_chat").smalltalk_command(t, tools=_tool_names, modes=list(_srv("workflows").MODES.keys()), spice=_srv("_maybe_spicy"))
    if reply is not None:
        return True, reply

    if t in ("tell me a joke", "tell a joke", "joke", "make me laugh",
             "say something funny", "another joke"):
        _srv("STATE")["joke_offer_pending"] = False
        return True, _srv("fetch_online_joke")()

    # Music and WhatsApp live in commands_media.py.
    import orchestrator as _orch_local
    _media_deps = {
        "spotify": _srv("spotify_mod"), "media": _srv("media_mod"), "open_url": _srv("webbrowser").open,
        "set_volume": _srv("set_volume"), "open_apple_music": _srv("_open_apple_music"),
        "music_app": _srv("music_app"), "apple_music": _srv("_apple_music"),
        "play_builtin": _orch_local.play_builtin,
    }
    # Liked songs, playlists by name, "what was that song?" and the queue come before "play <anything>".
    import music_lists
    import music_taste as _taste_local
    lib = music_lists.library_command(t, {
        "now_playing": lambda: (lambda b: b if b and b.get("status") == "Playing" else _srv("media_mod").now_playing_json())(_orch_local.current_builtin_track()),
        "play_list": _orch_local.play_list, "playlists": _orch_local.load_playlists,
        "save_playlists": _orch_local.save_playlists, "resolve": _orch_local.resolve_builtin_track,
        "set_feedback": _taste_local.set_feedback, "queue": _orch_local.current_queue_state,
    })
    if lib is not None:
        return lib
    result = (_srv("commands_media").music_command(t, _media_deps)
              or _srv("commands_media").whatsapp_command(t, raw, _srv("whatsapp_mod"), _srv("_queue_confirmation")))
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # NOTES
    # ════════════════════════════════════════════════════
    reply = _srv("commands_productivity").notes_command(t, raw)
    if reply is not None:
        return True, reply

    result = _srv("commands_media").youtube_command(t, raw, _srv("ytdl"), _srv("speak"))
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # WORKFLOW MODES (fuzzy match — handles STT mishearings)
    # ════════════════════════════════════════════════════
    # Explicit commands must win over fuzzy mode-matching. A URL, a domain, or a
    # clear action verb means "do this command", not "enter a mode" — otherwise
    # "scan ctf.example.com" wrongly triggers CTF mode.
    _explicit = ("://" in t
                 or _re_local.search(r"\b[a-z0-9][a-z0-9-]*\.[a-z]{2,}\b", t)
                 or _re_local.search(
                     r"^(scan|analyz|analys|inspect|audit|play|open|launch|quit|exit|kill|mute|unmute|remind|"
                     r"download|decode|encode|hash|crack|watch|search|send|add|"
                     r"show|hide|click|scroll|more|again|close|reopen|refresh|redo|save|set|take|lookup|find|check|what|when|where|who|how|turn|enable)\b",
                     t))
    mode_matched = None if _explicit else _srv("workflows").find_mode(t)
    if mode_matched:
        def _run_workflow():
            res = _srv("workflows").run_mode(
                mode_matched,
                speak_fn=_srv("speak"),
                set_volume_fn=_srv("set_volume"),
                open_url_fn=_srv("webbrowser").open,
                trigger_type="voice",
                # "restart gaming mode" / "run focus mode again" runs it even if it's still on
                force=bool(_re_local.search(r"^(restart|rerun|re-run)\b|\bagain\b", t)),
            )
            msg = str(res.get("message") or res.get("error") or f"Started {mode_matched}.")
            return bool(res.get("ok")), msg
        if _srv("workflows").requires_confirmation(mode_matched):
            return _srv("_queue_confirmation")(
                f"Run the workflow {mode_matched}", _run_workflow
            )
        return _run_workflow()

    # ════════════════════════════════════════════════════
    # CLIPBOARD AND WATCHED SITES
    # ════════════════════════════════════════════════════
    result = _srv("commands_desktop").clipboard_and_sites_command(t, raw, {
        "clipboard": clipboard_mod, "watchdog": _srv("watchdog"), "browser_url": _srv("browser_url"), "speak": _srv("speak")})
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # MORNING SECURITY BRIEF
    # ════════════════════════════════════════════════════
    if t in ("security brief", "security briefing", "cyber security brief"):
        _srv("speak")(f"Pulling your briefing{_srv("_owner_addr")()}. One moment.")
        return True, _srv("build_security_brief")()

    # Defensive attack-surface brief: passive DNS, headers, TLS, and quick ports.
    surface_intent = any(k in t for k in (
        "attack surface", "surface brief", "exposure brief", "defensive recon",
        "cyber brief", "threat brief", "security posture"))
    if surface_intent:
        target = None
        if _re_local.search(
                r"\b(this|current|the)\s+(web\s*site|website|site|page|tab|url)\b",
                t, _re_local.IGNORECASE):
            target = _srv("browser_url").get_active_url()
            if not target:
                return True, ("I couldn't read your browser's address bar"
                              f"{_srv("_owner_addr")()}. Say attack surface, then the domain.")
        if not target:
            m = _re_local.search(
                r"(?:attack\s+surface|surface\s+brief|exposure\s+brief|"
                r"defensive\s+recon|cyber\s+brief|threat\s+brief|"
                r"security\s+posture)(?:\s+(?:for|of|on))?\s+"
                r"([a-z0-9.\-]+\.[a-z]{2,}(?:/\S*)?|https?://\S+)",
                t, _re_local.IGNORECASE)
            if m:
                target = m.group(1).strip().rstrip(".?!")
        if not target:
            return True, f"Give me a domain for the surface brief{_srv("_owner_addr")()}."
        include_subs = any(k in t for k in ("deep", "full", "subdomain", "everything"))
        host = target.replace("https://", "").replace("http://", "").split("/")[0]
        _srv("speak")(f"Building a passive attack-surface brief for {host}{_srv("_owner_addr")()}.")
        result = cybertools.attack_surface_brief(
            target,
            include_subdomains=include_subs,
            timeout=getattr(_srv("config"), "CYBER_SCAN_TIMEOUT_SEC", 0.45),
        )
        if "error" in result:
            return True, result["error"]
        spoken = _srv("_clean_title_punct")(cybertools.summarize_attack_surface(result, getattr(_srv("config"), "OWNER_TITLE", "")))
        return True, f"{spoken}\n\n```\n{cybertools.render_attack_surface(result)}\n```"

    result = _srv("commands_desktop").capture_command(t, text, _srv("STATE"), {
        "notes": notesmod, "memory": _srv("semantic_memory").memory, "clipboard": clipboard_mod, "log": _srv("log")})
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # CYBER: CVE, subdomain, reverse shell, github dorks
    # ════════════════════════════════════════════════════
    m = _re_local.search(
        r"(?:lookup|search|find|tell me about)\s+(cve[-\s]?\d{4}[-\s]?\d{4,})",
        t, _re_local.IGNORECASE,
    )
    if m:
        cve_id = m.group(1).upper().replace(" ", "-")
        r = cybertools.cve_lookup(cve_id)
        if "error" in r:
            return True, f"CVE lookup failed: {r['error']}"
        return True, (f"{r['id']}, severity {r.get('severity','?')}, "
                      f"score {r.get('score','?')}. {r['summary'][:300]}")

    if t in ("recent critical cves", "latest critical cves",
             "any new critical cves", "critical cves"):
        r = cybertools.recent_critical_cves(limit=4)
        if isinstance(r, dict) and "error" in r:
            return True, f"CVE feed error: {r['error']}"
        lines = [f"{c['id']}: {c['summary'][:160]}" for c in r]
        return True, ". Next: ".join(lines) if lines else "No new critical CVEs."

    m = _re_local.search(
        r"(?:find|enumerate|enum|list)\s+subdomains?\s+(?:of\s+|for\s+)?(\S+)",
        t, _re_local.IGNORECASE,
    )
    if m:
        domain = m.group(1).strip().lstrip("https://").lstrip("http://").rstrip("/")
        r = cybertools.subdomain_enum(domain, limit=30)
        if "error" in r:
            return True, f"Subdomain enum failed: {r['error']}"
        return True, (f"Found {r['count']} subdomains for {domain}. "
                      f"Top: {', '.join(r['subdomains'][:6])}")

    # "reverse shell python 10.10.14.5 4444"
    m = _re_local.match(
        r"(?:generate\s+|make\s+|give\s+me\s+)?reverse\s+shell\s+"
        r"(\w+)\s+(\S+)\s+(\d+)$",
        t, _re_local.IGNORECASE,
    )
    if m:
        return True, "Reverse shell payload generation is disabled in KALKI for endpoint defense compliance."

    # "github dorks for X"
    m = _re_local.search(
        r"github\s+dorks?\s+(?:for\s+)?(.+)$", t, _re_local.IGNORECASE)
    if m:
        target = m.group(1).strip()
        dorks = cybertools.github_dorks(target)
        return True, f"{len(dorks)} dorks generated for {target}. First: {dorks[0]['name']}."

    # ════════════════════════════════════════════════════
    # TASKS
    # ════════════════════════════════════════════════════
    reply = _srv("commands_productivity").tasks_command(t, raw)
    if reply is not None:
        return True, reply
    # ════════════════════════════════════════════════════
    # REMINDERS  ("remind me to X in 10 minutes" / "at 5pm")
    # ════════════════════════════════════════════════════
    reply = _srv("commands_productivity").reminders_command(t, raw)
    if reply is not None:
        return True, reply

    # ════════════════════════════════════════════════════
    # MAIL
    # ════════════════════════════════════════════════════
    reply = _srv("commands_chat").mail_command(t, _srv("mailmod"))
    if reply is not None:
        return True, reply

    # PC control and clipboard coding live in commands_desktop.py.
    result = _srv("commands_desktop").pc_control_command(t, {
        "lock": lambda: ctypes.windll.user32.LockWorkStation(), "queue": _srv("_queue_confirmation"),
        "clipboard": clipboard_mod,
        "fix_code": lambda prompt: _srv("ask_ai")([{"role": "user", "content": prompt}])})
    if result is not None:
        return result

    # GitHub account notifications.
    if t in ("check my github", "check github", "any github notifications", "github notifications", "read my github"):
        return True, _srv("github_mod").check_notifications(limit=5)

    # Alerts management ("clear all alerts", "mark all alerts read").
    if t in ("clear all alerts", "clear alerts", "clear my alerts", "dismiss all alerts", "dismiss alerts"):
        import oversight
        cnt = oversight.clear_alerts()
        return True, f"Cleared {cnt} alert{'s' if cnt != 1 else ''}." if cnt else "No active alerts to clear."
    if t in ("mark all alerts read", "mark alerts read", "acknowledge all alerts", "ack all alerts", "read all alerts"):
        import oversight
        cnt = oversight.ack_all_alerts()
        return True, f"Marked {cnt} alert{'s' if cnt != 1 else ''} as read." if cnt else "All alerts are already read."
    
    # Calendar, microphone and "who am I" live in commands_assistant.py.
    reply = (_srv("commands_assistant").calendar_command(t) or _srv("commands_assistant").listener_command(t, _srv("STATE"))
             or _srv("commands_assistant").owner_command(t, _srv("load_memory")))
    if reply is not None:
        return True, reply

    result = _srv("commands_private").vault_command(t, raw, {
        "vault": _srv("vault"), "copy_briefly": _srv("_copy_secret_briefly"), "queue": _srv("_queue_confirmation"),
        "random_password": cybertools.random_password})
    if result is not None:
        return result

    result = _srv("commands_private").screen_command(t, raw, {
        "analyze_screen": _srv("_analyze_screen_asked"), "ask": lambda messages: _srv("ask_ai")(messages)})
    if result is not None:
        return result

    # ════════════════════════════════════════════════════
    # HASH / CRYPTO
    # ════════════════════════════════════════════════════
    # "md5 of X" / "sha256 of X"
    m = _re_local.search(r"^(md5|md4|sha1|sha224|sha256|sha384|sha512|ntlm)\s+of\s+(.+)$",
                          t, flags=_re_local.IGNORECASE)
    if m:
        algo, payload = m.group(1), raw.split(None, 2)[2]
        h = cybertools.hash_text(payload, algo)
        return True, f"{algo.upper()}: {h}"

    # "hash X with sha256"
    m = _re_local.search(r"^hash\s+(.+?)\s+with\s+(md5|sha1|sha256|sha512|ntlm)$",
                          t, flags=_re_local.IGNORECASE)
    if m:
        return True, f"{m.group(2).upper()}: {cybertools.hash_text(m.group(1), m.group(2))}"

    # "identify hash X"
    m = _re_local.search(r"identify(?:\s+the)?\s+hash\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        guesses = cybertools.identify_hash(m.group(1))
        return True, f"Possible hash types: {', '.join(guesses)}."

    # "crack hash X" / "crack this hash X"
    m = _re_local.search(r"crack(?:\s+this)?\s+hash\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        h = m.group(1)
        result = cybertools.crack_hash_dict(h)
        if "password" in result:
            return True, (f"Cracked. {result['algo']} → {result['password']}. "
                          f"Tried {result['tried']} words.")
        if "error" in result:
            return True, f"Crack failed: {result['error']}"
        return True, f"Not in wordlist after {result.get('tried',0)} tries."

    # ════════════════════════════════════════════════════
    # ENCODE / DECODE
    # ════════════════════════════════════════════════════
    m = _re_local.search(r"^(?:encode|encoded?\s+as)\s+(\S+)\s+(.+)$", t, flags=_re_local.IGNORECASE)
    if m:
        fmt, payload = m.group(1), raw.split(None, 2)[2]
        try: return True, f"{fmt}: {cybertools.encode(payload, fmt)}"
        except Exception as e: return True, f"Encode failed: {e}"

    m = _re_local.search(r"^(base64|hex|url|rot13|morse|binary)\s+(?:encode\s+)?(.+)$",
                          t, flags=_re_local.IGNORECASE)
    if m:
        fmt, payload = m.group(1), raw.split(None, 1)[1].split(None, 1)
        if len(payload) > 1:
            try:
                return True, f"{fmt}: {cybertools.encode(payload[1], fmt)}"
            except (ValueError, KeyError):
                pass

    m = _re_local.search(r"^decode\s+(\S+)\s+(.+)$", t, flags=_re_local.IGNORECASE)
    if m:
        fmt, payload = m.group(1), raw.split(None, 2)[2]
        try: return True, f"Decoded: {cybertools.decode(payload, fmt)}"
        except Exception as e: return True, f"Decode failed: {e}"

    # ════════════════════════════════════════════════════
    # NETWORK / RECON
    # ════════════════════════════════════════════════════
    m = _re_local.search(r"^(?:port\s*scan|scan\s+ports?\s+on)\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        host = m.group(1)
        allowed, reason = cybertools.authorize_scan_target(host)
        if not allowed:
            return True, reason
        ports = cybertools.port_scan(host)
        if not ports: return True, f"No common ports open on {host}."
        return True, f"Open ports on {host}: {', '.join(str(p) for p in ports)}."

    m = _re_local.search(r"^(?:dns|resolve|ip\s+of)\s+(\S+)", t, flags=_re_local.IGNORECASE)
    if m:
        r = cybertools.dns_lookup(m.group(1))
        if "ip" in r: return True, f"{r['host']} resolves to {r['ip']}."
        return True, f"DNS lookup failed: {r.get('error','unknown')}"

    if t in ("what's my ip", "what is my ip", "my ip", "my public ip", "public ip"):
        return True, f"Your public IP is {cybertools.public_ip()}."

    if t in ("ip info", "ipinfo", "where am i"):
        info = cybertools.ip_info()
        if "error" in info: return True, f"IP info failed: {info['error']}"
        return True, (f"You appear to be in {info.get('city','?')}, "
                      f"{info.get('region','?')}, {info.get('country_name','?')}. "
                      f"ISP: {info.get('org','?')}. IP: {info.get('ip','?')}.")

    m = _re_local.search(r"^(?:headers?\s+(?:for|of)|http\s+headers?\s+for?)\s+(\S+)",
                          t, flags=_re_local.IGNORECASE)
    if m:
        r = cybertools.http_headers(m.group(1))
        if "error" in r: return True, f"Header fetch failed: {r['error']}"
        srv = r["headers"].get("Server", "?")
        return True, f"{r['url']} → {r['status']}. Server: {srv}. {len(r['headers'])} headers."

    m = _re_local.search(r"^ping\s+(\S+)$", t, flags=_re_local.IGNORECASE)
    if m and _srv("command_intent").looks_like_host(m.group(1)):
        r = cybertools.ping(m.group(1))
        if "error" in r: return True, f"Ping failed: {r['error']}"
        lines = [l for l in r["output"].splitlines() if "time" in l.lower() or "loss" in l.lower()]
        return True, "Ping: " + " | ".join(lines[:3]) if lines else "Ping complete."

    # ════════════════════════════════════════════════════
    # WIFI (own networks)
    # ════════════════════════════════════════════════════
    if t in ("list wifi", "list my wifi", "wifi profiles", "saved wifi"):
        if not _srv("wifi_security").is_supported():
            return True, "Wi-Fi security is only available on Windows."
        names = [p.get("ssid") for p in _srv("wifi_security").export_profiles() if p.get("ssid")]
        if not names:
            return True, "There are no saved Wi-Fi networks on this PC."
        return True, f"Saved Wi-Fi networks: {', '.join(names[:15])}."

    if t in ("wifi check", "wifi audit", "audit wifi", "audit my wifi", "check wifi", "check my wifi",
             "wifi security", "is my wifi safe", "is my wifi secure"):
        return True, _srv("wifi_security").spoken_summary()

    if t in ("nearby wifi", "scan wifi", "scan for wifi", "wifi nearby", "wifi networks nearby"):
        result = _srv("wifi_security").scan_nearby()
        if not result.get("ok"):
            return True, result.get("error", "I couldn't scan for Wi-Fi networks.")
        reply = f"I can see {len(result['networks'])} Wi-Fi networks nearby."
        risky = [n["ssid"] for n in result["networks"] if n["risk"] in ("critical", "high") and n["ssid"]]
        if risky:
            reply += f" Weak or open: {', '.join(risky[:6])}."
        for item in result["impostors"][:2]:
            reply += " " + item["message"]
        return True, reply

    m = _re_local.search(r"wi-?fi\s+password(?:\s+(?:for|of))?\s+(.+)$", raw, flags=_re_local.IGNORECASE)
    if m:
        ssid = m.group(1).strip().strip("\"'")
        if not _srv("ask_native_permission")(f"copy the saved password for Wi-Fi network '{ssid}'", always=True):
            return True, f"OK{_srv("_owner_addr")(prefix=' ')}, I won't touch that password."
        result = _srv("wifi_security").reveal_password(ssid)
        if not result.get("ok"):
            return True, result.get("error", "I couldn't read that password.")
        _srv("add_activity")(f"Copied the Wi-Fi password for {ssid}", "voice", kind="security")
        if _srv("_copy_secret_briefly")(result["password"]):
            return True, (f"The password for {ssid} is on your clipboard{_srv("_owner_addr")()}, and clears in a minute. "
                          "I never say passwords aloud.")
        return True, "I read it, but couldn't reach the clipboard. Open Security, then Wi-Fi, to view it."

    # ════════════════════════════════════════════════════
    # CODE — generate & optionally run
    # ════════════════════════════════════════════════════
    # "write/make a python script that ..." → generate, save
    # "write and run / run a python script that ..." → generate, save, RUN
    m = _re_local.search(
        r"^(?:make|write|create|generate)(?:\s+and\s+(?P<run>run|execute))?"
        r"\s+(?:a\s+)?(?P<lang>python|py|powershell|ps|batch|bat|js|node|javascript|html|bash)?"
        r"\s*(?:script|code|program)\s+(?:that|to|which)\s+(?P<task>.+)$",
        t, flags=_re_local.IGNORECASE,
    )
    if m:
        lang = (m.group("lang") or "python").lower()
        should_run = bool(m.group("run"))
        task = raw[-len(m.group("task")):].strip() if m.group("task") else raw
        try:
            code, raw_resp = _srv("coder").generate_code(_srv("ask_ai"), task, lang=lang)
            path = _srv("coder").save_script(task.replace(" ", "_")[:30] or "script", code, lang)
            msg = f"Code saved to {os.path.basename(path)}."
            if should_run:
                def _run_generated():
                    out = _srv("coder").run_script(path, lang, native_approved=True)
                    if "error" in out:
                        return True, f"Run error: {out['error']}"
                    stdout = (out.get("stdout") or "").strip()
                    short = stdout.splitlines()[-1][:200] if stdout else "no output"
                    return True, f"Exit {out['code']}. Output: {short}"
                return _srv("_queue_confirmation")(
                    f"Run generated {lang} code", _run_generated
                )
            return True, msg
        except Exception as e:
            return True, f"Code generation failed: {e}"

    # "run this code: ..." / "execute python: ..."
    m = _re_local.search(
        r"^(?:run|execute)\s+(?:this\s+)?(?P<lang>python|py|powershell|ps|batch|bat)?"
        r"\s*(?:code|script)?\s*[:\-]\s*(?P<code>.+)$",
        raw, flags=_re_local.IGNORECASE | _re_local.DOTALL,
    )
    if m and len(m.group("code").strip()) > 4:
        lang = (m.group("lang") or "python").lower()
        code = m.group("code")
        def _run_inline():
            out = _srv("coder").run_inline(code, lang=lang, native_approved=True)
            if "error" in out:
                return True, f"Run error: {out['error']}"
            short = ((out.get("stdout") or out.get("stderr") or "")
                     .strip().splitlines()[-1:] or ["no output"])[0]
            return True, f"Exit {out.get('code')}. Output: {short[:200]}"
        return _srv("_queue_confirmation")(f"Run this {lang} code", _run_inline)

    # ── Time / Date ─────────────────────────────────────
    if "what time" in t or "current time" in t or t in ("time", "time check"):
        now = datetime.now().strftime("%I:%M %p").lstrip("0")
        return True, f"It is {now}{_srv("_owner_addr")()}."

    if "what date" in t or "what's the date" in t or t in ("date", "tell me the date", "date check") or "today's date" in t:
        d = datetime.now().strftime("%A, %B %d, %Y")
        return True, f"Today is {d}{_srv("_owner_addr")()}."

    if t in ("today", "what day is it", "what day"):
        d = datetime.now().strftime("%A")
        return True, f"It is {d}{_srv("_owner_addr")()}."

    def _play_youtube_music_query(raw_q: str):
        import music_taste, orchestrator as _orch_yt, yt_resolver
        cleaned = _re_local.sub(r"^(?:play|listen\s+to|put\s+on|stream)\s+", "", raw_q.strip(), flags=_re_local.IGNORECASE)
        cleaned = _re_local.sub(r"\s+(?:on|via|from)\s+youtube(?:\s+music)?(?:\s+please)?$", "", cleaned, flags=_re_local.IGNORECASE)
        cleaned = _re_local.sub(r"\byoutube(?:\s+music)?\b", "", cleaned, flags=_re_local.IGNORECASE).strip()
        norm_q = yt_resolver.normalize_music_query(cleaned, augment=False)
        plain_q = _re_local.sub(r"^(?:the|some|a|an|any|good|nice|my)\s+", "", norm_q, flags=_re_local.IGNORECASE).strip()
        is_generic = not plain_q or plain_q.lower() in {"music", "song", "songs", "track", "tracks", "audio", "playlist", "something"}
        if is_generic:
            seed = music_taste.pick_generic_query()
            try:
                tr = _orch_yt.play_builtin(query=seed)
                return True, f"Playing {tr['title']} ({tr['artist']}) in KALKI Music{_srv("_owner_addr")()}."
            except Exception:
                url = yt_resolver.resolve_youtube_music_url(seed)
                _srv("webbrowser").open(url)
                return True, f"Playing {seed} on YouTube{_srv("_owner_addr")()}."
        play_q = norm_q or cleaned
        url = yt_resolver.resolve_youtube_music_url(play_q)
        _srv("webbrowser").open(url)
        return True, f"Playing {play_q} on YouTube{_srv("_owner_addr")()}."

    # ── Play X on YouTube (must come BEFORE plain "open youtube") ──
    m = _re_local.match(
        r"^play\s+(.+?)\s+on\s+youtube(?:\s+music)?$", t, _re_local.IGNORECASE)
    if m:
        return _play_youtube_music_query(m.group(1).strip())

    # ── Open / Close app ────────────────────────────────
    _open_cmd = _re_local.match(
        r"^(?:open|launch|start|run)\s+(.+)$",
        t,
    )
    _open_non_cmd = bool(
        _open_cmd and _re_local.match(
            r"^(?:source\b|questions?\b|mind(?:ed)?\b|over\b|away\b|errands\b|(?:a|an|the|this|that)\s+"
            r"(?:pr|pull\s+request|issue|ticket|branch|discussion|chapter|debate|conversation|topic|tab\s+about)\b)",
            _open_cmd.group(1).strip(),
        )
    )
    if _open_cmd and not _open_non_cmd:
        # Special folders (supports OneDrive redirection & moved Windows Known Folders)
        import local_files
        for fname in ("downloads", "documents", "desktop", "pictures", "music", "videos"):
            if f"open {fname}" in t or (t.endswith(fname) and "open" in t):
                target_dir = local_files.resolve_known_folder(fname) or os.path.join(os.path.expanduser("~"), fname.capitalize())
                os.startfile(target_dir)
                return True, f"Opening {fname.capitalize()}."

        # What comes after "open"
        after = _normalize_open_target(_open_cmd.group(1))
        if not after:
            return True, "Open what?"

        # 0) Direct URL / domain first
        if after.startswith(("http://", "https://", "www.")):
            url = after if after.startswith("http") else "https://" + after
            _srv("webbrowser").open(url)
            return True, "Opening that link."
        if "." in after and " " not in after and not after.endswith(".") and not after.endswith(".exe"):
            _srv("webbrowser").open("https://" + after)
            return True, f"Opening {after}."

        # 1) Known web apps (exact match before local search so "open the youtube" opens immediately)
        if after in _srv("WEB_APPS"):
            _srv("webbrowser").open(_srv("WEB_APPS")[after])
            return True, f"Opening {after}{_srv('_owner_addr')()}."

        # 2) Any installed app, found the way the Start menu finds it (Store apps included)
        opened = _srv("app_launcher").launch(after)
        if opened:
            def _dash_local_app(name=after):
                time.sleep(0.85)
                win = _srv("media_mod").find_app_window(name)
                if win:
                    _, (l, t_top, r, b), wtitle = win
                    _srv("events").publish("pet", {"pose": "dash", "targetRect": {"x": int(l), "y": int(t_top), "width": int(r - l), "height": int(b - t_top), "title": wtitle}})
            threading.Thread(target=_dash_local_app, daemon=True).start()
            return True, f"Opening {opened}."

        # 3) Native app map (best match — longest first)
        for name in sorted(_srv("APP_MAP").keys(), key=len, reverse=True):
            if after == name or after.startswith(name + " "):
                try:
                    target = _srv("APP_MAP")[name]
                    if target.endswith(":"):  # a link like music:, not a program
                        os.startfile(target)
                    else:
                        _srv("subprocess").Popen([target])
                    return True, f"Opening {name}{_srv('_owner_addr')()}."
                except Exception as e:
                    return True, f"I couldn't open {name}. {e}"

        # 4) Direct Windows Shell execution (open any installed app by name)
        clean_app = _re_local.sub(r"\b(app|application|program|software)\b", "", after).strip()
        if clean_app:
            if _srv("_open_app_by_name")(clean_app):
                return True, f"Opening {clean_app}{_srv('_owner_addr')()}."

        # 4b) Local Known Folders file/folder match (Downloads, Desktop, Documents, Videos, etc.)
        found_local = local_files.find_local_files(after, limit=3)
        if found_local.get("matches"):
            top_score = found_local["matches"][0]["score"]
            if top_score >= 0.72:
                opened_res = local_files.open_local_file(after)
                if opened_res.get("ok") or opened_res.get("blocked") or opened_res.get("ambiguous"):
                    return True, str(opened_res.get("result") or opened_res.get("error") or "")

        # 4c) Multi-word web app fallback (e.g. "open youtube home") if no local file matched
        for name in sorted(_srv("WEB_APPS").keys(), key=len, reverse=True):
            if after.startswith(name + " "):
                _srv("webbrowser").open(_srv("WEB_APPS")[name])
                return True, f"Opening {name}{_srv('_owner_addr')()}."

        # 5) Fallback: Google search for what they said
        _srv("webbrowser").open(f"https://www.google.com/search?q={urllib.parse.quote(after)}")
        return True, f"Searching for {after}{_srv("_owner_addr")()}."

    _close_cmd = _re_local.match(r"^(close|quit|exit|kill|shut\s+down)\s+(.+)$", t)
    _close_raw_target = _close_cmd.group(2).strip() if _close_cmd else ""
    if _close_cmd and not (
        _close_cmd.group(1).startswith("shut")
        and _close_raw_target in ("pc", "the pc", "my pc", "computer", "the computer", "my computer", "laptop", "the laptop", "my laptop", "system", "the system", "machine", "the machine")
    ):
        target = _re_local.sub(r"\s+(?:app|application|program|window)$", "", _close_raw_target).strip()
        exe = _srv("APP_MAP").get(target, target if target.endswith(".exe") else target + ".exe")
        _ps = _srv("psutil")
        if _ps:
            killed = 0
            paths = []
            for p in _ps.process_iter(["name"]):
                try:
                    if p.info["name"] and p.info["name"].lower() == exe.lower():
                        paths.append(_srv("_proc_exe")(p))
                        p.kill()
                        killed += 1
                except (_ps.NoSuchProcess, _ps.AccessDenied, _ps.ZombieProcess, OSError):
                    pass
            if killed:
                _srv("_offer_reopen")(target, paths, "voice")
                return True, f"Closed {target}{_srv("_owner_addr")()}."
            return True, f"{target} was not running."
        return True, "Process control unavailable."

    # ── Volume ──────────────────────────────────────────
    step = _srv("commands_media").volume_step(t)
    if step:
        current = _srv("get_volume")()
        if current is None:
            return True, "I couldn't read the volume on this PC."
        lvl = max(0, min(100, current + step))
        before = _srv("_volume_snapshot")()
        if _srv("get_mute")() and step > 0:
            _srv("set_mute")(False)
        if _srv("set_volume")(lvl):
            import quick_actions
            quick_actions.followups.record("volume", "up" if step > 0 else "down")
            _srv("_offer_volume_undo")(before, f"Turned the volume {'up' if step > 0 else 'down'} to {lvl}%", "voice")
            return True, f"Volume {'up' if step > 0 else 'down'} to {lvl} percent{_srv("_owner_addr")()}."
        return True, "I couldn't change the volume."
    _vol_m = _re_local.match(
        r"^(?:(?:set|put|make|change|turn|adjust|keep)\s+)?(?:the\s+)?(?:system\s+|audio\s+)?(?:volume|sound)"
        r"(?:\s+level)?\s*(?:to|at|=)?\s*(\d{1,3})\s*(?:%|percent)?$",
        t,
    )
    if _vol_m:
        lvl = int(_vol_m.group(1))
        before = _srv("_volume_snapshot")()
        if 0 <= lvl <= 100 and _srv("set_volume")(lvl):
            _srv("_offer_volume_undo")(before, f"Set the volume to {lvl}%", "voice")
            return True, f"Volume set to {lvl} percent{_srv("_owner_addr")()}."
        return True, "Please specify a volume between zero and one hundred."
    if t.startswith("volume") or "set volume" in t:
        digits = "".join(c for c in t if c.isdigit())
        if digits:
            lvl = int(digits)
            before = _srv("_volume_snapshot")()
            if 0 <= lvl <= 100 and _srv("set_volume")(lvl):
                _srv("_offer_volume_undo")(before, f"Set the volume to {lvl}%", "voice")
                return True, f"Volume set to {lvl} percent{_srv("_owner_addr")()}."
        return True, "Please specify a volume between zero and one hundred."

    _unmute_rx = _re_local.match(
        r"^(?:unmute(?:\s+(?:the\s+|my\s+)?(?:pc|computer|laptop|system|audio|sound|volume|speakers?))?|"
        r"turn\s+(?:back\s+)?on\s+(?:the\s+)?(?:sound|audio|volume)|"
        r"turn\s+(?:the\s+)?(?:sound|audio|volume)\s+(?:back\s+)?on|"
        r"restore\s+(?:the\s+)?(?:sound|audio)|bring\s+back\s+(?:the\s+)?(?:sound|audio)|"
        r"enable\s+(?:the\s+)?(?:sound|audio)|(?:sound|audio)\s+on)$",
        t,
    )
    if _unmute_rx:
        before = _srv("_volume_snapshot")()
        _srv("set_mute")(False)
        _srv("_offer_volume_undo")(before, "Unmuted the PC", "voice")
        return True, "Unmuted."
    _mute_rx = _re_local.match(
        r"^(?:mute(?:\s+(?:the\s+|my\s+)?(?:pc|computer|laptop|system|audio|sound|volume|speakers?|mic))?|"
        r"silence\s+(?:the\s+)?(?:sound|audio|volume)|quiet\s+(?:the\s+)?(?:audio|sound)|"
        r"(?:turn|shut)\s+(?:off\s+(?:the\s+)?(?:sound|audio|volume)|(?:the\s+)?(?:sound|audio|volume)\s+off)|"
        r"go\s+silent|(?:audio|sound)\s+mute)$",
        t,
    )
    if _mute_rx:
        before = _srv("_volume_snapshot")()
        _srv("set_mute")(True)
        _srv("_offer_volume_undo")(before, "Muted the PC", "voice")
        return True, "Muted."

    # ── Screenshot ──────────────────────────────────────
    if "screenshot" in t or "screen shot" in t:
        _ig = _srv("ImageGrab")
        if _ig is None:
            return True, "Pillow is not installed yet."
        desktop = os.path.join(os.path.expanduser("~"), "Desktop")
        fname = "screenshot_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".png"
        path = os.path.join(desktop, fname)
        try:
            img = _ig.grab()
            with _srv("screen_log").reason("you asked for a screenshot", "voice"):
                _srv("screen_log").note_capture(kind="file")
            img.save(path)
            return True, f"Screenshot saved to your desktop{_srv("_owner_addr")()}."
        except Exception as e:
            return True, f"Screenshot failed. {e}"

    # ── Lock / Sleep / Restart / Shutdown ──────────────
    # Natural phrasing ("put my computer on sleep", "shut down my laptop")
    # varies a lot more than a handful of exact phrases can cover. If none of
    # these match, the message falls through to the chat LLM — which has no
    # tool to actually run these, so it just talks about doing it. Matching
    # on verb + PC-ish noun (or a bare one-word command) covers this properly.
    _PC_NOUNS = ("pc", "computer", "laptop", "system", "machine")

    def _power_cmd(t, verbs):
        if t in verbs:
            return True
        return (any(_re_local.search(rf"\b{v}\b", t) for v in verbs)
                and any(_re_local.search(rf"\b{n}\b", t) for n in _PC_NOUNS))

    # "Cancel shutdown" must be checked first: it contains "shutdown" too.
    if _re_local.search(r"\b(cancel|abort|stop|undo)\b.*\b(shut ?down|restart|reboot|turn(?:ing)? off|power(?:ing)? off)\b", t):
        power = _srv("power")
        if _srv("approvals").cancel_actions(power.shutdown, power.restart):
            return True, "Cancelled the pending power request."
        return True, power.cancel()[1]

    if _power_cmd(t, ("lock", "lock screen")):
        return _srv("_queue_confirmation")("Lock your PC", _srv("power").lock)

    if _power_cmd(t, ("sleep", "hibernate")):
        return _srv("_queue_confirmation")("Put your PC to sleep", _srv("power").sleep)

    if _power_cmd(t, ("restart", "reboot")):
        return _srv("_queue_confirmation")("Restart your PC", _srv("power").restart)

    if _power_cmd(t, ("shutdown", "shut down", "turn off", "power off")):
        return _srv("_queue_confirmation")("Shut down your PC", _srv("power").shutdown)

    # ── Battery / System info ──────────────────────────
    _battery_cmd = (
        t in ("battery", "battery?", "battery status", "battery level", "battery percentage", "battery percent", "check battery", "check my battery")
        or bool(_re_local.fullmatch(
            r"(?:(?:what(?:'s|\s+is)|how(?:'s|\s+is|\s+much)|check|show|tell\s+me)\s+)?"
            r"(?:my\s+|the\s+|this\s+)?(?:laptop\s+|pc\s+|system\s+|computer\s+)?"
            r"battery(?:\s+(?:level|status|percent|percentage|left|remaining))?\??",
            t,
        ))
    )
    if _battery_cmd:
        _ps = _srv("psutil")
        if not _ps:
            return True, "psutil is not installed."
        b = _ps.sensors_battery()
        if b is None:
            return True, "No battery detected."
        plug = "plugged in" if b.power_plugged else "on battery"
        return True, f"Battery is at {int(b.percent)} percent and {plug}{_srv("_owner_addr")()}."

    if "system info" in t or "system status" in t or t == "status":
        _ps = _srv("psutil")
        if not _ps:
            return True, "psutil is not installed."
        cpu = _ps.cpu_percent(interval=0.4)
        ram = _ps.virtual_memory().percent
        disk = _ps.disk_usage(os.path.abspath(os.sep)).percent
        b = _srv("commands_chat").optional_battery_reading(_ps)
        batt = f" Battery {int(b.percent)} percent." if b else ""
        return True, f"CPU at {cpu} percent. Memory at {ram} percent. Disk at {disk} percent.{batt}"

    # ── Weather (free wttr.in) ─────────────────────────
    weather = _re_local.fullmatch(r"(?:what(?:'s| is) the )?weather(?: (?:today|now|like|outside))?(?: in (.+?))?\??", t)
    if weather:
        w = _srv("fetch_weather_line")(location=weather.group(1) or "")
        if w:
            return True, f"{w}{_srv("_owner_addr")()}."
        return True, "I couldn't reach the weather service."

    # ── Search ─────────────────────────────────────────
    # "google X" → open Google; "search the web for X" / "look up X" → handled by AI w/ injected context
    if t.startswith("google "):
        q = t[len("google "):].strip()
        if q:
            _srv("webbrowser").open(f"https://www.google.com/search?q={urllib.parse.quote(q)}")
            return True, f"Opening Google results for {q}."

    # Quick web look-ups (return summary spoken aloud, no AI cost)
    if t.startswith("define ") or t.startswith("definition of "):
        q = t.split(" ", 1)[1] if t.startswith("define ") else t[len("definition of "):]
        q = q.strip()
        try:
            data = _srv("web_search")(q + " definition", n=3)
            ab = (data.get("abstract") or "").strip()
            if ab:
                return True, ab
            if data.get("results"):
                return True, data["results"][0]["snippet"] or data["results"][0]["title"]
        except Exception as e:
            _srv("log")(f"quick web answer failed: {e}")
        return True, "I couldn't find a definition right now."

    if t.startswith("wiki ") or t.startswith("wikipedia "):
        q = t.split(" ", 1)[1].strip()
        try:
            data = _srv("web_search")(q + " wikipedia", n=3)
            ab = (data.get("abstract") or "").strip()
            if ab:
                return True, ab
        except Exception as e:
            _srv("log")(f"wikipedia lookup failed: {e}")
        return True, "I couldn't reach Wikipedia right now."

    if t in ("news", "headlines", "top news") or t.startswith("news about "):
        topic = t.replace("news about ", "").strip()
        if topic in ("news", "headlines", "top news"): topic = ""
        try:
            data = _srv("web_search")(("top news headlines " + topic).strip(), n=4)
            lines = [r["title"] for r in data.get("results", [])[:4] if r.get("title")]
            if lines:
                return True, "Top headlines: " + ". Next: ".join(lines[:4]) + "."
        except Exception as e:
            _srv("log")(f"news lookup failed: {e}")
        return True, "I couldn't fetch the news right now."

    if t.startswith("play ") and "youtube" in t:
        return _play_youtube_music_query(t)

    # ── Find file ──────────────────────────────────────
    if t.startswith("find file") or t.startswith("find a file") or t.startswith("find files"):
        name = t.split("file", 1)[1].lstrip("s").strip(" .-:") if "file" in t else ""
        if not name:
            return True, "What file should I look for?"
        import local_files
        res = local_files.find_local_files(name, limit=5)
        matches = res.get("matches") or []
        if not matches:
            return True, f"No files found matching {name}."
        first = matches[0]["name"]
        return True, f"Found {len(matches)} file{'s' if len(matches)!=1 else ''}, starting with {first} in {matches[0]['folder']}."

    # ── Memory ─────────────────────────────────────────
    for trig in _srv("MEMORY_TRIGGERS"):
        if t.startswith(trig + " ") or f" {trig} " in (" " + t):
            fact = text
            for kw in _srv("MEMORY_TRIGGERS"):
                fact = fact.replace(kw, "")
                fact = fact.replace(kw.capitalize(), "")
            fact = fact.strip(" ,.:;-")
            if fact:
                _srv("add_memory")(fact)
                return True, _rnd.choice([
                    "I'll remember that.",
                    "Filed under things to remember.",
                    "Got it. Won't forget.",
                    "Locked in.",
                ])

    if "what do you remember" in t or "what do you know about me" in t or t == "memory":
        mems = _srv("load_memory")()
        if not mems:
            return True, "I have no memories saved yet."
        last = mems[-1]["fact"]
        return True, f"I have {len(mems)} memories. The latest: {last}."

    # Imperative multi-step UI goal ("make a discord server", "make a new server on the discord", etc.)
    _ui_goal_match = _re_local.search(
        r"\b(?:make|create|build|setup|set\s+up|start)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+)?(discord\s+server|server\s+(?:in|on)\s+(?:the\s+)?discord|spotify\s+playlist|playlist\s+(?:in|on)\s+(?:the\s+)?spotify|obs\s+scene)\b",
        t,
    )
    if _ui_goal_match:
        import screen_guide
        import vision
        target_phrase = _ui_goal_match.group(1).strip()
        app_label = "Discord" if "discord" in target_phrase else "Spotify" if "spotify" in target_phrase else target_phrase.split()[0].title()
        can_auto = bool(vision.vision_allowed())
        snap = screen_guide.guide.start(raw, blocking=False, auto_run=can_auto)
        _srv("events").publish("pet", {"pose": "dash", "message": f"Heading to {app_label}!"})
        if can_auto and (_srv("_has_own_cloud_key")() or _srv("cloud_ai").configured() or _srv("pick_ollama_model")()):
            return True, f"Opening {app_label} and running visual automation automatically — say Stop or move your mouse anytime to pause."
        if _srv("_has_own_cloud_key")() or _srv("cloud_ai").configured() or _srv("pick_ollama_model")():
            return True, f"Opening {app_label} with visual guidance. Upgrade to Pro or Ultra for hands-free Auto-Run."
        return True, f"Opened {app_label}. Sign in to KALKI Pro/Ultra (or add a Gemini/Groq key) so I can guide and complete steps automatically."

    return False, ""
