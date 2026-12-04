"""Music voice commands understand natural English, Hinglish and Hindi, and never touch the
real player or volume in tests."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import commands_media  # noqa: E402
import media_mod  # noqa: E402
import server  # noqa: E402


@pytest.fixture
def calls():
    seen = []
    rec = lambda name: (lambda *a, **k: seen.append(name) or f"<{name}>")  # noqa: E731
    patches = [mock.patch.object(media_mod, n, rec(n)) for n in ("play", "pause", "next_track", "prev_track", "now_playing")]
    patches += [
        mock.patch.object(media_mod, "now_playing_json", lambda: {"title": "Golden Hour", "status": "Playing"}),
        mock.patch.object(server, "music_app", lambda: "apple_music"),
        mock.patch.object(server, "_apple_music", rec("apple")),
        mock.patch.object(server, "set_volume", lambda lvl: seen.append(f"volume={lvl}") or True),
        mock.patch.object(server, "get_volume", lambda: 40),
        mock.patch.object(server, "get_mute", lambda: False),
        mock.patch.object(server, "set_mute", rec("set_mute")),
    ]
    for p in patches:
        p.start()
    yield seen
    for p in patches:
        p.stop()


@pytest.mark.parametrize("phrase,expected", [
    ("pause the song", "pause"), ("stop the music", "pause"), ("please pause the music", "pause"),
    ("gaana band karo", "pause"), ("gaana roko", "pause"), ("गाना बंद करो", "pause"),
    ("resume the song", "play"), ("continue playing", "play"), ("gaana chalao", "play"), ("गाना चलाओ", "play"),
    ("skip this song", "next_track"), ("play the next song", "next_track"), ("next one", "next_track"),
    ("hey kalki next song", "next_track"), ("agla gaana", "next_track"), ("अगला गाना", "next_track"),
    ("previous one", "prev_track"), ("play previous song", "prev_track"), ("pichla gaana", "prev_track"),
    ("what song is playing", "now_playing"), ("which song is this", "now_playing"),
    ("turn it up", "volume=50"), ("louder", "volume=50"), ("awaaz badhao", "volume=50"), ("आवाज़ बढ़ाओ", "volume=50"),
    ("quieter", "volume=30"), ("turn the volume down", "volume=30"), ("awaaz kam karo", "volume=30"),
])
def test_natural_phrases_reach_the_right_control(calls, phrase, expected):
    handled, _reply = server.handle_local(phrase)
    assert handled
    assert calls == [expected], _reply


def test_play_the_next_song_is_not_a_search():
    # It used to search Apple Music for a song literally called "the next song".
    assert commands_media.canonical_music("play the next song") == "next"


@pytest.mark.parametrize("phrase", ["stop", "stop it", "go back", "back", "play kesariya", "next week's plan"])
def test_ambiguous_words_are_left_alone(phrase):
    # "stop" may mean stop talking, "go back" may be navigation: music needs a music word.
    assert commands_media.canonical_music(phrase) is None


def test_volume_steps_clamp_and_unmute():
    assert commands_media.volume_step("volume up") == 10
    assert commands_media.volume_step("volume down") == -10
    assert commands_media.volume_step("volume 50") is None
    with mock.patch.object(server, "get_volume", lambda: 95), \
            mock.patch.object(server, "get_mute", lambda: True), \
            mock.patch.object(server, "set_mute") as unmute, \
            mock.patch.object(server, "set_volume", return_value=True) as setv:
        handled, reply = server.handle_local("turn it up")
    assert handled and "100" in reply
    setv.assert_called_once_with(100)
    unmute.assert_called_once_with(False)


@pytest.mark.parametrize("phrase", ["play something like this", "more like this", "play similar songs", "songs like this one",
                                    "iske jaisa gaana chalao", "aise aur gaane bajao", "इसके जैसे गाने चलाओ"])
def test_play_something_like_this_is_understood(phrase):
    assert commands_media.canonical_music(phrase) == "play similar"


def test_play_something_like_this_plays_the_current_artist(calls):
    with mock.patch.object(media_mod, "now_playing_json", lambda: {"title": "Golden Hour", "artist": "JVKE", "status": "Playing"}):
        handled, reply = server.handle_local("play something like this")
    assert handled and calls == ["apple"], reply
    assert reply.startswith("More like Golden Hour")


def test_play_something_like_this_with_nothing_playing(calls):
    with mock.patch.object(media_mod, "now_playing_json", lambda: {"title": "Nothing playing"}):
        handled, reply = server.handle_local("more like this")
    assert handled and calls == [] and "Nothing is playing" in reply
