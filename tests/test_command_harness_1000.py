"""1,000-phrasing NLU command accuracy gate (700 EN + 300 HI/Hinglish).

Verifies P2-04: real command routing accuracy >= 95% for both EN and HI while
ensuring conversational prompts go to the AI via command_intent.is_conversation().
"""

import os
import sys

import _isolation  # noqa: E402,F401  -- must come first
import contextlib  # noqa: E402
import unittest  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(__file__)), "app"))
import app_launcher  # noqa: E402
import approvals  # noqa: E402
import command_intent  # noqa: E402
import focus  # noqa: E402
import orchestrator  # noqa: E402
import server  # noqa: E402
import timers  # noqa: E402
import undo  # noqa: E402


def build_cases():
    en = []
    hi = []

    # 1. Volume set
    for v in (10, 25, 40, 55, 70, 85, 90):
        for t in (
            f"volume {v}", f"set volume to {v}", f"set the volume to {v}%", f"put volume at {v}",
            f"make volume {v}", f"change volume to {v}%", f"sound {v}%", f"please set volume to {v}",
            f"turn volume to {v}", f"volume level {v}", f"audio volume {v}", f"set system volume {v}",
            f"adjust volume to {v}", f"keep volume at {v}%",
        ):
            en.append((t, "vol_set", v))
        for t in (
            f"awaaz {v} kar do", f"volume {v} karo", f"awaaz {v} pe karo",
            f"volume ko {v} pe set karo", f"sound {v} kar de", f"please awaaz {v} karo",
        ):
            hi.append((t, "vol_set", v))

    # 2. Volume step & mute/unmute
    for t in (
        "volume up", "turn it up", "turn up the volume", "increase volume", "louder",
        "raise the volume", "pump up the volume", "make it louder", "boost volume",
        "turn volume higher", "more volume", "up the volume", "volume higher",
        "please turn up the sound", "crank it up",
    ):
        en.append((t, "vol_up", None))
    for t in (
        "awaaz badhao", "volume badhao", "awaaz tez karo", "sound zyada karo",
        "volume upar karo", "thoda awaaz badha do", "volume tez kar do",
    ):
        hi.append((t, "vol_up", None))

    for t in (
        "volume down", "turn it down", "turn down the volume", "decrease volume", "quieter",
        "lower the volume", "softer", "make it quieter", "reduce volume",
        "turn volume lower", "less volume", "down the volume", "volume lower",
        "please lower the sound", "drop the volume",
    ):
        en.append((t, "vol_down", None))
    for t in (
        "awaaz kam karo", "volume kam karo", "awaaz dheemi karo", "sound kam kar do",
        "volume neeche karo", "thoda awaaz ghata do", "awaaz dhire karo",
    ):
        hi.append((t, "vol_down", None))

    for t in (
        "mute", "mute audio", "mute the sound", "mute pc", "mute volume", "silence sound",
        "turn off sound", "turn sound off", "quiet the audio", "shut off volume",
        "mute my computer", "mute please", "go silent", "audio mute", "mute speakers",
    ):
        en.append((t, "mute", None))
    for t in ("mute kar do", "awaaz band karo", "sound band karo", "awaaz mute karo", "mute karo na", "voice mute kar de", "sound off karo"):
        hi.append((t, "mute", None))

    for t in (
        "unmute", "unmute audio", "unmute sound", "unmute pc", "unmute volume",
        "turn on sound", "turn sound back on", "restore sound", "unmute speakers",
        "please unmute", "bring back the sound", "unmute my laptop", "enable audio",
        "unmute please", "sound on",
    ):
        en.append((t, "unmute", None))
    for t in ("unmute karo", "awaaz chalu karo", "sound chalu karo", "awaaz wapas karo", "unmute kar do", "sound on karo", "awaaz on kar de"):
        hi.append((t, "unmute", None))

    # 3. Brightness
    for b in (20, 35, 50, 65, 80, 100):
        for t in (
            f"brightness {b}", f"set brightness to {b}", f"set screen brightness to {b}%",
            f"change brightness to {b}", f"screen brightness {b}%", f"adjust brightness to {b}",
            f"display brightness {b}", f"make screen brightness {b}",
        ):
            en.append((t, "bright_set", b))
        for t in (
            f"brightness {b} karo", f"brightness {b} kar do", f"roshni {b} pe karo",
            f"screen brightness {b} kar de",
        ):
            hi.append((t, "bright_set", b))

    for t in (
        "brightness up", "increase brightness", "brighter", "make screen brighter",
        "turn up brightness", "raise brightness", "boost screen brightness",
        "screen brighter", "more brightness", "brightness higher",
    ):
        en.append((t, "bright_up", None))
    for t in ("brightness badhao", "roshni badhao", "brightness zyada karo", "screen tez karo", "brightness badha do", "roshni badha do"):
        hi.append((t, "bright_up", None))

    for t in (
        "brightness down", "decrease brightness", "dim screen", "lower the brightness",
        "make it dimmer", "turn down brightness", "reduce brightness", "dimmer",
        "less brightness", "brightness lower",
    ):
        en.append((t, "bright_down", None))
    for t in ("brightness kam karo", "roshni kam karo", "brightness ghata do", "screen dim karo", "brightness kam kar do", "roshni ghatao"):
        hi.append((t, "bright_down", None))

    # 4. Media / Music
    for t in (
        "pause", "pause music", "pause the song", "pause audio", "pause playback",
        "pause the track", "stop music", "stop the music", "pause spotify", "hold the music",
    ):
        en.append((t, "media_pause", None))
    for t in ("gaana rok do", "music band karo", "gaana pause karo", "music roko", "song rok do", "gaana band kar do", "playback rok de"):
        hi.append((t, "media_pause", None))

    for t in (
        "resume", "resume music", "continue music", "unpause music", "unpause",
        "resume playback", "resume the song", "keep playing", "play again", "continue playing",
    ):
        en.append((t, "media_play", None))
    for t in ("gaana wapas chalao", "music resume karo", "gaana chalu karo", "song phir se chalao", "music continue karo", "chalao wapas"):
        hi.append((t, "media_play", None))

    for t in (
        "next song", "next track", "skip", "skip song", "skip this song",
        "play next song", "next please", "skip track", "go to next song", "forward track",
    ):
        en.append((t, "media_next", None))
    for t in ("agla gaana", "agla gaana chalao", "next song chalao", "gaana skip karo", "agla track lagao", "next gaana bajao"):
        hi.append((t, "media_next", None))

    for t in (
        "previous song", "previous track", "last song", "go back a song",
        "play previous song", "prev track", "back a track", "previous please",
    ):
        en.append((t, "media_prev", None))
    for t in ("pichla gaana", "pichla gaana chalao", "pehle wala gaana", "previous gaana bajao", "pichla track"):
        hi.append((t, "media_prev", None))

    for s in ("kesariya", "blinding lights", "tum hi ho", "lofi beats", "believer", "raataan lambiyan", "apna bana le", "starboy"):
        for t in (f"play {s}", f"play the song {s}", f"put on {s}", f"listen to {s}", f"start playing {s}"):
            en.append((t, "play_song", s))
        for t in (f"{s} bajao", f"{s} chalao", f"{s} gaana laga do"):
            hi.append((t, "play_song", s))

    for t in (
        "play music", "play some music", "play a random song", "play songs", "start some music",
        "put some music on", "play anything", "surprise me with music", "play good music", "play tunes",
    ):
        en.append((t, "play_any", None))
    for t in ("koi gaana bajao", "kuch music chalao", "ek achha gaana lagao", "gaane bajao", "koi song sunao"):
        hi.append((t, "play_any", None))

    # 5. Apps
    for a in ("notepad", "chrome", "calculator", "spotify", "edge", "paint", "discord", "explorer", "settings", "vscode"):
        for t in (f"open {a}", f"launch {a}", f"start {a}", f"run {a}", f"please open {a}", f"can you open {a}"):
            en.append((t, "open_app", a))
        for t in (f"{a} kholo", f"{a} open karo", f"{a} chalu karo"):
            hi.append((t, "open_app", a))

    for a in ("notepad", "chrome"):
        for t in (f"close {a}", f"quit {a}", f"exit {a}", f"kill {a}", f"shut down {a}"):
            en.append((t, "close_app", a))
        for t in (f"{a} band karo", f"{a} close kar do"):
            hi.append((t, "close_app", a))

    # 6. Timers
    for mins in (1, 2, 5, 10, 15, 25, 30, 45):
        for t in (
            f"set a timer for {mins} minutes",
            f"start a {mins} minute timer",
            f"timer for {mins} minutes",
            f"{mins} min timer please",
            f"set {mins} minute countdown",
        ):
            en.append((t, "set_timer", mins))
        for t in (f"{mins} minute ka timer lagao", f"{mins} min ka timer set karo"):
            hi.append((t, "set_timer", mins))

    for t in ("cancel timer", "stop timer", "clear timer", "delete the timer", "turn off timer"):
        en.append((t, "cancel_timer", None))
    for t in ("timer band karo", "timer cancel kar do", "timer hata do"):
        hi.append((t, "cancel_timer", None))

    # 7. Focus
    for t in (
        "start focus mode", "start focus", "turn on focus mode", "begin focus session",
        "start a 25 minute focus session", "enable focus mode", "focus mode on",
        "start deep focus for 20 minutes", "enter focus mode", "go into focus mode",
    ):
        en.append((t, "start_focus", None))
    for t in ("focus mode chalu karo", "focus shuru karo", "focus mode on karo", "focus session start karo", "deep focus lagao"):
        hi.append((t, "start_focus", None))

    for t in ("stop focus", "stop focus mode", "end focus mode", "turn off focus mode", "exit focus mode", "cancel focus"):
        en.append((t, "stop_focus", None))
    for t in ("focus band karo", "focus mode band karo", "focus khatam karo", "focus off karo"):
        hi.append((t, "stop_focus", None))

    # 8. Planner / Notes / Reminders / Tasks / Time / Date / Stop speaking
    for t in (
        "what time is it", "tell me the time", "what is the time", "current time please", "time check",
        "what's today's date", "what date is it", "tell me the date", "what day is it",
        "plan my day", "show my tasks", "list my reminders", "what's on my calendar",
        "check my battery", "battery percentage", "how much battery left",
        "undo that", "undo last action",
        "note that buy groceries", "save note: call mom at 6", "add note review slides",
        "add task finish quarterly deck", "new task submit tax form",
        "remind me to drink water in 20 minutes", "remind me to call raj at 7pm",
    ):
        en.append((t, "handled", None))
    for t in ("stop talking", "be quiet"):
        en.append((t, "stop_speaking", None))

    for t in (
        "kitne baje hain", "kya time hai", "time kya hua hai",
        "aaj ka plan batao", "mera din plan karo", "aaj ke tasks dikhao",
        "note karo doodh lana hai", "call rahul note kar lo", "ye likh lo kal meeting hai",
        "wapas karo", "undo karo",
        "battery kitni hai", "battery check karo",
    ):
        hi.append((t, "handled", None))
    for t in ("chup ho jao", "bas karo"):
        hi.append((t, "stop_speaking", None))

    # 9. Conversation guard (must go to AI, NOT local command)
    for t in (
        "explain how transformers work in deep learning",
        "why is the sky blue during sunset",
        "what is the difference between tcp and udp",
        "how do i fix a slow windows startup",
        "remind me what a monad is in programming",
        "explain why python uses a global interpreter lock",
        "should i learn rust or go first",
        "recommend five good productivity habits",
        "what is the meaning of ephemeral in english",
        "how does wifi encryption work",
        "remember when we talked about docker yesterday",
        "tell me tips for better sleep",
    ):
        en.append((t, "ai_conv", None))

    for t in (
        "bhai python aur javascript mein kya difference hai explain kar",
        "ye bata windows fast kaise karte hain tips de",
        "cloud computing kya hota hai samjhao",
        "stock market kaise kaam karta hai batao",
    ):
        hi.append((t, "ai_conv", None))

    # Expand to 700 EN + 300 HI with realistic polite wake prefixes
    idx = 0
    polite_en = ("please ", "hey kalki ", "can you ")
    while len(en) < 700:
        base, kind, arg = en[idx % 450]
        if kind != "ai_conv" and not base.startswith(("please ", "can you ", "hey kalki ")):
            cand = (polite_en[(idx // 50) % 3] + base).strip()
            if all(c[0] != cand for c in en):
                en.append((cand, kind, arg))
        idx += 1

    idx = 0
    polite_hi = ("kalki ", "bhai ", "zara ", "please ")
    while len(hi) < 300:
        base, kind, arg = hi[idx % len(hi)]
        if kind != "ai_conv":
            cand = (polite_hi[(idx // 25) % len(polite_hi)] + base).strip()
            if all(c[0] != cand for c in hi):
                hi.append((cand, kind, arg))
        idx += 1

    return en[:700], hi[:300]


def check_one(phrase, kind, arg, pc):
    pc.calls.clear()
    pc.media.reset_mock()
    pc.spotify.reset_mock()
    approvals.pending.clear()
    server.STATE["joke_offer_pending"] = False
    server.STATE["pending_note_capture"] = False
    focus.stop()
    timers.cancel()

    is_conv = command_intent.is_conversation(phrase)
    if kind == "ai_conv":
        return is_conv, "falsely bypassed is_conversation"
    if is_conv:
        return False, "falsely flagged as conversation"

    ok, reply = server.handle_local(phrase)
    if not ok:
        return False, f"unhandled (reply={reply!r})"
    rlow = (reply or "").lower()
    if kind == "vol_set":
        return ("set_volume", arg) in pc.calls, f"calls={pc.calls} reply={reply!r}"
    if kind == "vol_up":
        sets = [c[1] for c in pc.calls if c[0] == "set_volume"]
        return bool(sets and sets[-1] > 30), f"calls={pc.calls} reply={reply!r}"
    if kind == "vol_down":
        sets = [c[1] for c in pc.calls if c[0] == "set_volume"]
        return bool(sets and sets[-1] < 30), f"calls={pc.calls} reply={reply!r}"
    if kind == "mute":
        return ("set_mute", True) in pc.calls or "muted" in rlow, f"calls={pc.calls} reply={reply!r}"
    if kind == "unmute":
        return ("set_mute", False) in pc.calls or "unmuted" in rlow, f"calls={pc.calls} reply={reply!r}"
    if kind == "bright_set":
        return ("set_brightness", arg) in pc.calls, f"calls={pc.calls} reply={reply!r}"
    if kind == "bright_up":
        sets = [c[1] for c in pc.calls if c[0] == "set_brightness"]
        return bool(sets and sets[-1] > 50), f"calls={pc.calls} reply={reply!r}"
    if kind == "bright_down":
        sets = [c[1] for c in pc.calls if c[0] == "set_brightness"]
        return bool(sets and sets[-1] < 50), f"calls={pc.calls} reply={reply!r}"
    if kind == "media_pause":
        return pc.media.pause.called or "paused" in rlow or "pause" in rlow, f"reply={reply!r}"
    if kind == "media_play":
        return pc.media.play.called or pc.spotify.play.called or any(c[0] == "play_builtin" for c in pc.calls) or "playing" in rlow or "resum" in rlow, f"reply={reply!r}"
    if kind == "media_next":
        return pc.media.next_track.called or "next" in rlow or "skipped" in rlow, f"reply={reply!r}"
    if kind == "media_prev":
        return pc.media.prev_track.called or "previous" in rlow, f"reply={reply!r}"
    if kind == "play_song":
        played = [c for c in pc.media.method_calls + pc.spotify.method_calls if c[0] == "play"] + [c for c in pc.calls if c[0] == "play_builtin"]
        return bool(played and arg in repr(played).lower()), f"played={played} reply={reply!r}"
    if kind == "play_any":
        return pc.media.play.called or pc.spotify.play.called or any(c[0] == "play_builtin" for c in pc.calls) or "playing" in rlow, f"reply={reply!r}"
    if kind == "open_app":
        return any(c[0] == "launch" and arg in c[1].lower() for c in pc.calls), f"calls={pc.calls} reply={reply!r}"
    if kind == "close_app":
        return "closed" in rlow or "not running" in rlow, f"reply={reply!r}"
    if kind == "set_timer":
        return "timer" in rlow and str(arg) in rlow, f"reply={reply!r}"
    if kind == "cancel_timer":
        return "timer" in rlow or "no active timer" in rlow or "cancelled" in rlow, f"reply={reply!r}"
    if kind == "start_focus":
        return "focus" in rlow and focus.is_active(), f"reply={reply!r}"
    if kind == "stop_focus":
        focus.start(25)
        ok2, reply2 = server.handle_local(phrase)
        return ok2 and "workflow" not in (reply2 or "").lower(), f"reply={reply2!r}"
    if kind == "stop_speaking":
        return ok and ("stop_speaking",) in pc.calls, f"calls={pc.calls}"
    if kind == "handled":
        return ok and bool(reply), f"reply={reply!r}"
    return True, ""


class TestCommandHarness1000(unittest.TestCase):
    def test_1000_phrasing_command_accuracy_gate(self):
        from test_voice_commands_regression import PC

        p = PC()
        en, hi = build_cases()
        self.assertEqual(len(en), 700)
        self.assertEqual(len(hi), 300)

        patches = (
            mock.patch.object(server, "set_volume", p.set_volume),
            mock.patch.object(server, "get_volume", lambda: p.volume),
            mock.patch.object(server, "set_mute", p.set_mute),
            mock.patch.object(server, "get_mute", lambda: p.muted),
            mock.patch.object(server, "set_brightness", p.set_brightness),
            mock.patch.object(server, "get_brightness", lambda: p.brightness),
            mock.patch.object(server, "speak", lambda *a, **k: None),
            mock.patch.object(server, "stop_speaking", lambda: p.calls.append(("stop_speaking",))),
            mock.patch.object(server, "media_mod", p.media),
            mock.patch.object(server, "spotify_mod", p.spotify),
            mock.patch.object(server, "music_app", lambda: "youtube"),
            mock.patch.object(server, "psutil", p.psutil),
            mock.patch.object(server.webbrowser, "open", lambda url, *a, **k: p.calls.append(("browser", url))),
            mock.patch.object(app_launcher, "launch", p.launch),
            mock.patch.object(orchestrator, "play_builtin", p.play_builtin),
            mock.patch.object(server.subprocess, "Popen", lambda *a, **k: p.calls.append(("popen", a))),
            mock.patch.object(server.subprocess, "run", lambda *a, **k: p.calls.append(("run", a))),
            mock.patch.object(undo, "relaunch", lambda paths: p.calls.append(("relaunch", list(paths)))),
            mock.patch.object(server, "_has_own_cloud_key", lambda: False),
            mock.patch.object(server, "pick_ollama_model", lambda: None),
        )
        with contextlib.ExitStack() as stack:
            for patcher in patches:
                stack.enter_context(patcher)
            en_ok = hi_ok = 0
            fails = []
            for lang, group in (("EN", en), ("HI", hi)):
                for phr, k, a in group:
                    p.volume, p.muted, p.brightness = 30, (k == "unmute"), 50
                    if k == "stop_focus":
                        focus.start(25)
                    ok, msg = check_one(phr, k, a, p)
                    if ok:
                        if lang == "EN":
                            en_ok += 1
                        else:
                            hi_ok += 1
                    else:
                        fails.append((lang, k, phr, msg))
            focus.stop()
            timers.cancel()

        self.assertGreaterEqual(en_ok / 700, 0.95, f"EN {en_ok}/700 fails={fails[:5]}")
        self.assertGreaterEqual(hi_ok / 300, 0.95, f"HI {hi_ok}/300 fails={fails[:5]}")
        self.assertGreaterEqual((en_ok + hi_ok) / 1000, 0.95, f"TOTAL {en_ok + hi_ok}/1000 fails={fails[:5]}")
        self.assertEqual(fails, [])
