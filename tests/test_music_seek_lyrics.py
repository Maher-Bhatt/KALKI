"""Music: seek the playing track, and synced lyrics from LRCLIB cached on the PC."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import tempfile  # noqa: E402
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import lyrics  # noqa: E402
import media_mod  # noqa: E402
import server  # noqa: E402

LRC = "[00:01.50] first line\n[00:05.00] second line\n[01:02.5] later\nnot a lyric row\n"


def test_parse_lrc_reads_times_and_skips_noise():
    rows = lyrics.parse_lrc(LRC)
    assert [r["t"] for r in rows] == [1.5, 5.0, 62.5]
    assert rows[0]["line"] == "first line"
    assert lyrics.line_at(rows, 0.5) == ""
    assert lyrics.line_at(rows, 6) == "second line"
    assert lyrics.line_at(rows, 999) == "later"


def test_lyrics_are_fetched_once_then_cached():
    calls = []

    def fake_fetch(title, artist, duration):
        calls.append((title, artist, duration))
        return {"syncedLyrics": LRC, "plainLyrics": "first line\nsecond line"}

    with tempfile.TemporaryDirectory() as d:
        lyrics.configure(d)
        a = lyrics.get("Golden Hour (Official Video)", "JVKE", 209.4, fetch=fake_fetch)
        b = lyrics.get("Golden Hour (Official Video)", "JVKE", 209.4, fetch=fake_fetch)
    lyrics.configure(server.DATA_DIR)
    assert a["ok"] and a["source"] == "LRCLIB" and len(a["synced"]) == 3
    assert b == a
    assert calls == [("Golden Hour", "JVKE", 209.4)]  # noise stripped, looked up once


def test_lyrics_failures_are_reported_not_raised():
    def broken(*_a):
        raise OSError("offline")

    with tempfile.TemporaryDirectory() as d:
        lyrics.configure(d)
        r = lyrics.get("Some Song", "Someone", fetch=broken)
        missing = lyrics.get("Nothing playing", "")
    lyrics.configure(server.DATA_DIR)
    assert r["ok"] is False and "unreachable" in r["error"]
    assert missing == {"ok": True, "synced": [], "plain": "", "source": ""}


def test_seek_rejects_bad_positions_without_touching_windows():
    with mock.patch.object(media_mod, "_run_coro") as run:
        for bad in (None, "abc", float("nan"), -5, 10**9):
            assert media_mod.seek(bad) is False
        run.assert_not_called()


def test_seek_sends_100ns_ticks():
    session = mock.Mock()
    seen = {}

    async def change(ticks):
        seen["ticks"] = ticks
        return True

    session.try_change_playback_position_async = change

    async def manager():
        return object()

    with mock.patch.object(media_mod, "_winrt_available", True), \
            mock.patch.object(media_mod, "_get_manager", manager), \
            mock.patch.object(media_mod, "_select_best_session", return_value=session):
        assert media_mod.seek(12.5) is True
    assert seen["ticks"] == 125_000_000


def test_app_volume_finds_the_playing_apps_process():
    cases = {
        "Spotify.exe": "spotify", "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App": "applemusic", "MSEdge": "msedge",
        "Chrome": "chrome", "308046B0AF4A39CB": "firefox", r"C:\Program Files\foobar2000\foobar2000.exe": "foobar2000", "": "",
    }
    for aumid, key in cases.items():
        assert media_mod._process_key(aumid) == key, aumid


def test_app_volume_rejects_bad_steps_and_no_media():
    assert media_mod.app_volume_step("loud")["ok"] is False

    def _fake_run_coro(coro, *args, **kwargs):
        if hasattr(coro, "close"):
            coro.close()
        return {"aumid": ""}

    with mock.patch.object(media_mod, "_winrt_available", True), \
            mock.patch.object(media_mod, "_run_coro", side_effect=_fake_run_coro):
        assert media_mod.app_volume_step(5) == {"ok": False, "error": "Nothing is playing."}


def test_watcher_pushes_when_you_scrub_in_the_player():
    import time as _t
    now = _t.monotonic()
    playing = {"status": "Playing"}
    assert media_mod._position_jumped((40.0, now - 1.0), {**playing, "position": 41.2}) is False  # normal play
    assert media_mod._position_jumped((40.0, now - 1.0), {**playing, "position": 90.0}) is True  # scrubbed ahead
    assert media_mod._position_jumped((40.0, now - 1.0), {**playing, "position": 5.0}) is True  # scrubbed back
    assert media_mod._position_jumped((40.0, now - 1.0), {**playing, "position": 0.0}) is False  # no timeline
    assert media_mod._position_jumped(None, {**playing, "position": 90.0}) is False
    assert media_mod._position_jumped((40.0, now - 1.0), {"status": "Paused", "position": 90.0}) is False
