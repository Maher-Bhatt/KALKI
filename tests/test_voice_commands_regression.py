"""Every quick voice command, said the way people say it: English, Hinglish and Hindi.

Each phrase goes through server.handle_local (the router the voice and chat paths use) and must
reach the right action. Nothing real happens: volume, brightness, media keys, Spotify, app launch,
process control, the browser and speech are all fakes.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402

from unittest import mock  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import app_launcher  # noqa: E402
import approvals  # noqa: E402
import command_normalize  # noqa: E402
import focus  # noqa: E402
import orchestrator  # noqa: E402
import server  # noqa: E402
import timers  # noqa: E402
import undo  # noqa: E402


class FakeProc:
    def __init__(self, name):
        self.info = {"name": name}
        self.killed = False

    def kill(self):
        self.killed = True

    def exe(self):
        return rf"C:\Windows\{self.info['name']}"


class PC:
    """Records what each command tried to do."""

    def __init__(self):
        self.volume, self.muted, self.brightness = 30, False, 50
        self.calls = []
        self.procs = [FakeProc("notepad.exe"), FakeProc("chrome.exe")]
        self.media = mock.MagicMock()
        self.media.now_playing_json.return_value = {"title": "Nothing playing"}
        self.media.find_app_window.return_value = None
        self.spotify = mock.MagicMock()
        self.spotify.is_ready.return_value = False
        self.psutil = mock.MagicMock()
        self.psutil.process_iter.side_effect = lambda *a, **k: list(self.procs)

    def did(self, name):
        return any(c[0] == name for c in self.calls)

    def set_volume(self, level):
        self.calls.append(("set_volume", level))
        self.volume = int(level)
        return True

    def set_mute(self, on):
        self.calls.append(("set_mute", bool(on)))
        self.muted = bool(on)
        return True

    def set_brightness(self, level):
        self.calls.append(("set_brightness", int(level)))
        self.brightness = int(level)
        return True, f"Brightness set to {int(level)}%."

    def launch(self, name):
        self.calls.append(("launch", name))
        return name.title()

    def play_builtin(self, **kw):
        self.calls.append(("play_builtin", kw))
        return {"ok": True, "title": kw.get("query") or "Song", "artist": "", "videoId": "abcdefghijk"}


@pytest.fixture
def pc(tmp_path):
    p = PC()
    focus.stop()
    timers.cancel()
    with approvals.lock:
        approvals.pending.clear()
    with mock.patch.object(server, "set_volume", p.set_volume), \
            mock.patch.object(server, "get_volume", lambda: p.volume), \
            mock.patch.object(server, "set_mute", p.set_mute), \
            mock.patch.object(server, "get_mute", lambda: p.muted), \
            mock.patch.object(server, "set_brightness", p.set_brightness), \
            mock.patch.object(server, "get_brightness", lambda: p.brightness), \
            mock.patch.object(server, "speak", lambda *a, **k: None), \
            mock.patch.object(server, "stop_speaking", lambda: p.calls.append(("stop_speaking",))), \
            mock.patch.object(server, "media_mod", p.media), \
            mock.patch.object(server, "spotify_mod", p.spotify),             mock.patch.object(server, "music_app", lambda: "youtube"), \
            mock.patch.object(server, "psutil", p.psutil), \
            mock.patch.object(server.webbrowser, "open", lambda url, *a, **k: p.calls.append(("browser", url))), \
            mock.patch.object(app_launcher, "launch", p.launch), \
            mock.patch.object(orchestrator, "play_builtin", p.play_builtin), \
            mock.patch.object(server.subprocess, "Popen", lambda *a, **k: p.calls.append(("popen", a))), \
            mock.patch.object(undo, "relaunch", lambda paths: p.calls.append(("relaunch", list(paths)))),             mock.patch.object(server, "_has_own_cloud_key", lambda: False), \
            mock.patch.object(server, "pick_ollama_model", lambda: None):
        server.STATE["joke_offer_pending"] = False
        server.STATE.pop("pending_confirmation", None)
        # Undo history is shared; settle what earlier tests left so "undo that" means this test's change.
        for _ in range(50):
            entry = undo.latest_undoable()
            if not entry:
                break
            undo.undo(entry["id"])
        p.calls.clear()
        p.volume, p.muted, p.brightness = 30, False, 50
        yield p
    focus.stop()
    timers.cancel()


def say(text):
    return server.handle_local(text)


# ── Volume ────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("words", [
    "volume 40", "set volume to 40", "awaaz 40 kar do", "volume ko 40 pe karo", "awaaz 40 pe kar do please",
    "आवाज़ 40 करो", "आवाज 40 कर दो", "आवाज़ ४० करो",
])
def test_set_volume(pc, words):
    ok, reply = say(words)
    assert ok and ("set_volume", 40) in pc.calls, (words, reply, pc.calls)


@pytest.mark.parametrize("words,direction", [
    ("volume up", 1), ("turn it up", 1), ("volume badhao", 1), ("awaaz badhao", 1), ("आवाज़ बढ़ाओ", 1),
    ("volume down", -1), ("awaaz kam karo", -1), ("आवाज़ कम करो", -1),
])
def test_step_volume(pc, words, direction):
    ok, reply = say(words)
    sets = [c[1] for c in pc.calls if c[0] == "set_volume"]
    assert ok and sets and (sets[-1] - 30) * direction > 0, (words, reply, pc.calls)


@pytest.mark.parametrize("words", ["mute", "mute kar do", "awaaz band karo", "आवाज़ बंद करो", "म्यूट करो"])
def test_mute(pc, words):
    ok, reply = say(words)
    assert ok and "Muted" in reply, (words, reply)


@pytest.mark.parametrize("words", ["unmute", "unmute karo", "awaaz chalu karo", "आवाज़ चालू करो"])
def test_unmute(pc, words):
    pc.muted = True
    ok, reply = say(words)
    assert ok and "Unmuted" in reply, (words, reply)


# ── Brightness ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("words", ["brightness 70", "set brightness to 70", "set the screen brightness to 70%",
                                   "brightness 70 kar do", "ब्राइटनेस 70 करो"])
def test_set_brightness(pc, words):
    ok, reply = say(words)
    assert ok and ("set_brightness", 70) in pc.calls and "70" in reply, (words, reply)


@pytest.mark.parametrize("words,expected", [
    ("brightness up", 65), ("increase the brightness", 65), ("brightness badhao", 65), ("ब्राइटनेस बढ़ाओ", 65),
    ("lower the brightness", 35), ("brightness kam karo", 35), ("ब्राइटनेस कम करो", 35),
])
def test_step_brightness(pc, words, expected):
    ok, _ = say(words)
    assert ok and ("set_brightness", expected) in pc.calls, (words, pc.calls)


def test_brightness_change_can_be_undone(pc):
    say("brightness 80")
    ok, reply = say("undo that")
    assert ok and "Undone" in reply and pc.brightness == 50


# ── Music ─────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("words", ["pause", "pause the music", "gaana rok do", "music band karo", "गाना रोको", "गाना बंद करो"])
def test_pause(pc, words):
    ok, _ = say(words)
    assert ok and pc.media.pause.called, words


@pytest.mark.parametrize("words", ["next song", "skip this song", "agla gaana", "agla gaana chalao", "अगला गाना", "अगला गाना चलाओ"])
def test_next_song(pc, words):
    ok, _ = say(words)
    assert ok and pc.media.next_track.called, words


@pytest.mark.parametrize("words,song", [
    ("play kesariya", "kesariya"), ("kesariya bajao", "kesariya"), ("kesariya gaana chalao", "kesariya"),
    ("kesariya laga do", "kesariya"), ("केसरिया बजाओ", "केसरिया"), ("केसरिया चलाओ", "केसरिया"),
])
def test_play_a_song(pc, words, song):
    ok, _ = say(words)
    played = [c for c in pc.media.method_calls + pc.spotify.method_calls if c[0] == "play"]
    builtin = [c for c in pc.calls if c[0] == "play_builtin"]
    assert ok and (played or builtin), (words, pc.calls)
    assert song in repr(played + builtin).lower() or song in repr(played + builtin), (words, played, builtin)


@pytest.mark.parametrize("words", ["play some music", "koi gaana bajao", "kuch music chalao", "कोई गाना चलाओ"])
def test_play_any_music(pc, words):
    ok, _ = say(words)
    assert ok and (pc.media.play.called or pc.spotify.play.called or pc.did("play_builtin")), words


def test_library_phrases_keep_their_own_handler(pc):
    ok, reply = say("meri pasand ke gaane chalao")
    assert ok and "liked" in reply  # not "play meri pasand ke gaane"


# ── Apps ──────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("words,app", [
    ("open notepad", "notepad"), ("notepad kholo", "notepad"), ("notepad open karo", "notepad"),
    ("नोटपैड खोलो", "notepad"), ("calculator khol do", "calculator"), ("कैलकुलेटर खोलो", "calculator"),
])
def test_open_app(pc, words, app):
    ok, reply = say(words)
    assert ok and ("launch", app) in pc.calls, (words, reply, pc.calls)


@pytest.mark.parametrize("words", ["close notepad", "notepad band karo", "notepad close kar do", "नोटपैड बंद करो"])
def test_close_app_closes_only_that_app(pc, words):
    ok, reply = say(words)
    assert ok and "Closed notepad" in reply, (words, reply)
    assert [p.killed for p in pc.procs] == [True, False]


def test_close_app_not_running(pc):
    pc.procs = []
    assert say("chrome band karo") == (True, "chrome was not running.")


# ── Focus, timers, planner ────────────────────────────────────────────────────

@pytest.mark.parametrize("words", ["start focus mode", "start a focus session for 25 minutes",
                                   "focus mode chalu karo", "focus shuru karo", "फोकस मोड शुरू करो"])
def test_start_focus(pc, words):
    ok, reply = say(words)
    assert ok and reply.startswith("Focus session started") and focus.is_active(), (words, reply)


@pytest.mark.parametrize("words", ["stop focus", "stop focus mode", "focus band karo", "फोकस बंद करो"])
def test_stop_focus_is_not_a_workflow(pc, words):
    say("start focus mode")
    ok, reply = say(words)
    assert ok and "Run the workflow" not in reply and "focus" in reply.lower(), (words, reply)
    assert not focus.is_active()


@pytest.mark.parametrize("words", ["set a timer for 5 minutes", "5 minute ka timer lagao", "5 मिनट का टाइमर लगाओ"])
def test_timer(pc, words):
    ok, reply = say(words)
    assert ok and reply.startswith("Timer set for 5 minutes") and len(timers.active()) == 1, (words, reply)


@pytest.mark.parametrize("words", ["plan my day", "aaj ka plan batao", "mera din plan karo", "आज का प्लान बताओ"])
def test_plan_my_day(pc, words):
    expected = server._daily_plan_reply()
    assert say(words) == (True, expected), words


# ── Notes ─────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("words,content", [
    ("note doodh lana hai", "doodh lana hai"),
    ("note karo doodh lana hai", "doodh lana hai"),
    ("doodh lana hai note kar lo", "doodh lana hai"),
    ("नोट करो दूध लाना है", "दूध लाना है"),
])
def test_take_a_note(pc, words, content):
    ok, reply = say(words)
    assert ok and f"'{content}'" in reply, (words, reply)


# ── Speech, time, undo ────────────────────────────────────────────────────────

@pytest.mark.parametrize("words", ["stop", "stop talking", "chup", "chup ho jao", "bas karo", "चुप", "चुप हो जाओ"])
def test_stop_talking(pc, words):
    assert say(words) == (True, "") and pc.did("stop_speaking"), words


@pytest.mark.parametrize("words", ["what time is it", "what's the time", "kitne baje hain", "kya time hai", "कितने बजे हैं", "टाइम क्या है"])
def test_what_time_is_it(pc, words):
    ok, reply = say(words)
    assert ok and reply.startswith("It is "), (words, reply)


@pytest.mark.parametrize("words", ["undo that", "undo kar do", "wapas karo", "वापस करो"])
def test_undo_puts_the_volume_back(pc, words):
    say("volume 70")
    ok, reply = say(words)
    assert ok and "Undone" in reply and pc.volume == 30, (words, reply)


# ── Conversation still reaches the AI ─────────────────────────────────────────

@pytest.mark.parametrize("words", [
    "why is the sky blue", "aaj mausam kaisa hai", "mujhe ek kahani sunao bachpan ki",
    "कल क्या करना चाहिए", "open source licenses explained", "dil ki baat band karo mat",
])
def test_conversation_is_left_to_the_ai(pc, words):
    ok, _ = say(words)
    assert not ok, words
    assert not any(c[0] in ("launch", "set_volume", "set_brightness", "play_builtin") for c in pc.calls)
    assert not any(p.killed for p in pc.procs)


# ── The normalizer on its own ─────────────────────────────────────────────────

@pytest.mark.parametrize("text,expected", [
    ("awaaz 40 kar do", "volume 40"), ("40 pe awaaz karo", "volume 40"), ("आवाज़ ४० करो", "volume 40"),
    ("ज़रा आवाज़ बंद करो", "mute"), ("brightness badhao", "brightness up"), ("note karo: doodh", "note doodh"),
    ("volume 40", None), ("play kesariya", None), ("hello", None),
])
def test_normalize(text, expected):
    assert command_normalize.normalize(text) == expected


@pytest.mark.parametrize("text,expected", [
    ("kesariya bajao", "play kesariya"), ("koi gaana bajao", "play music"), ("agla gaana chalao", None),
    ("meri pasand ke gaane chalao", None), ("spotify kholo", "open spotify"), ("एप्पल म्यूज़िक खोलो", "open apple music"),
    ("gaana band karo", None), ("timer band karo", None), ("chrome band karo", "close chrome"),
    ("open chrome", None), ("chrome kohl", "open chrome"), ("notepad band kar", "close notepad"),
])
def test_fallback(text, expected):
    assert command_normalize.fallback(text) == expected


@pytest.mark.parametrize("text,expected", [
    ("avaz 30 kar do", "volume 30"), ("awaaz tees kar do", "volume 30"), ("volum pachas karo", "volume 50"),
    ("awaaz badao", "volume up"), ("sound niche karo", "volume down"), ("roshani tees par karo", "brightness 30"),
    ("aaj ki date kya hai", "what's the date"), ("agla gaana bajao", "next track"), ("gaana roko", "pause music"),
])
def test_asr_noise_and_spoken_hinglish_numbers(text, expected):
    assert command_normalize.normalize(text) == expected
