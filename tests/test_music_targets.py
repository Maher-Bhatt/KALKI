"""'play X on youtube / spotify / apple music' goes to that service, never to KALKI Music instead."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import orchestrator  # noqa: E402
import server  # noqa: E402
import spotify_mod  # noqa: E402


@pytest.fixture
def seen():
    log = []
    patches = [
        mock.patch.object(server.webbrowser, "open", lambda url, *a, **k: log.append(("url", url)) or True),
        mock.patch.object(server, "_apple_music", lambda q=None, **k: log.append(("apple", q)) or f"Opened Apple Music and started '{q}'."),
        mock.patch.object(orchestrator, "play_builtin", lambda **k: log.append(("builtin", k.get("query"))) or {"title": "T", "artist": "A"}),
        mock.patch.object(spotify_mod, "is_configured", lambda: False),
        mock.patch.object(server, "music_app", lambda: "youtube"),
        mock.patch("commands_media.get_youtube_play_url", lambda q: f"https://www.youtube.com/watch?v=x&q={q}"),
        mock.patch("commands_media.open_spotify_search", lambda q: log.append(("spotify-app", q)) or True, create=True),
    ]
    for p in patches:
        p.start()
    yield log
    for p in patches:
        p.stop()


def test_youtube_target_opens_youtube(seen):
    handled, reply = server.handle_local("play her on youtube")
    assert handled
    assert seen and seen[0][0] == "url" and "youtube.com" in seen[0][1] and "her" in seen[0][1], seen
    assert not any(k == "builtin" for k, _ in seen)


def test_spotify_target_goes_to_spotify_even_when_not_connected(seen):
    handled, reply = server.handle_local("play her on spotify")
    assert handled
    assert ("spotify-app", "her") in seen or any(k == "url" and "spotify" in v for k, v in seen), seen
    assert not any(k == "builtin" for k, _ in seen)
    assert "spotify" in reply.lower()


@pytest.mark.parametrize("phrase", ["play her on apple music", "play her on Apple Music please", "play her in apple music", "apple music pe her bajao"])
def test_apple_target_goes_to_apple_music(seen, phrase):
    handled, reply = server.handle_local(phrase)
    assert handled, phrase
    assert ("apple", "her") in seen, (phrase, seen)


def test_plain_play_uses_kalki_music(seen):
    handled, _ = server.handle_local("play her")
    assert handled
    assert seen[0] == ("builtin", "her"), seen
