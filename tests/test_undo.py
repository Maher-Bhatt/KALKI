"""Undo for things KALKI changes: volume, closed apps, settings; by button, API and voice.

Every side effect (volume, processes, relaunching apps) is mocked.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import activity  # noqa: E402
import config  # noqa: E402
import routes_settings  # noqa: E402
import server  # noqa: E402
import undo  # noqa: E402


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(undo, "_recent", {})
    published = []
    monkeypatch.setattr(undo, "publish", lambda t, d: published.append((t, d)))
    with activity.lock:
        saved = list(activity.items)
        activity.items.clear()
    yield published
    with activity.lock:
        activity.items[:] = saved


def test_offer_then_undo_restores_and_tells_the_notch(fresh):
    restored = []
    aid = undo.offer("volume", "Set the volume to 80%", restored.append, {"level": 30})
    assert fresh[0][0] == "undo_offer" and fresh[0][1]["id"] == aid
    assert undo.undo(aid)["ok"] is True
    assert restored == [{"level": 30}]
    assert ("undo_done", {"id": aid}) in fresh
    assert undo.undo(aid)["ok"] is False  # twice is refused


def test_quick_repeats_undo_to_where_you_started():
    restored = []
    a = undo.offer("volume", "Set the volume to 40%", restored.append, {"level": 30})
    b = undo.offer("volume", "Set the volume to 50%", restored.append, {"level": 40})
    assert a == b
    undo.undo(a)
    assert restored == [{"level": 30}]


def test_a_failed_undo_can_be_tried_again():
    calls = {"n": 0}

    def flaky(_prev):
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("device busy")

    aid = undo.offer("brightness", "Set the brightness to 10%", flaky, {"level": 70})
    assert undo.undo(aid)["ok"] is False
    assert undo.undo(aid)["ok"] is True


@pytest.mark.parametrize("words", [
    "undo", "undo that", "Undo it.", "please undo the last change", "take that back", "put it back",
    "kalki, undo that", "wapas karo", "undo karo", "pehle jaisa kar do", "पहले जैसा करो", "वापस कर दो",
])
def test_undo_phrases(words):
    assert undo.is_undo_command(words)


@pytest.mark.parametrize("words", [
    "undo the shutdown", "how do i undo in word", "put it on the shelf", "undone tasks", "play wapas aaja",
])
def test_not_undo_phrases(words):
    assert not undo.is_undo_command(words)


def test_voice_undo_with_nothing_to_undo():
    assert undo.voice_undo("undo that") == "There's nothing recent I can undo."
    assert undo.voice_undo("what's the weather") is None


def test_voice_volume_change_then_undo_that(monkeypatch):
    level = {"v": 30, "muted": False}
    monkeypatch.setattr(server, "get_volume", lambda: level["v"])
    monkeypatch.setattr(server, "get_mute", lambda: level["muted"])
    monkeypatch.setattr(server, "set_volume", lambda v: level.__setitem__("v", v) or True)
    monkeypatch.setattr(server, "set_mute", lambda m: level.__setitem__("muted", m) or True)
    ok, reply = server.handle_local("set volume to 80")
    assert ok and level["v"] == 80
    ok, reply = server.handle_local("undo that")
    assert ok and level["v"] == 30
    assert reply.lower().startswith("undone")


def test_closing_an_app_can_be_undone_by_reopening_it(monkeypatch):
    proc = mock.Mock()
    proc.info = {"name": "notepad.exe"}
    proc.exe.return_value = r"C:\Windows\System32\notepad.exe"
    fake_psutil = mock.Mock()
    fake_psutil.process_iter.return_value = [proc]
    monkeypatch.setattr(server, "psutil", fake_psutil)
    ok, reply = server.handle_local("close notepad")
    assert ok and "Closed" in reply
    proc.kill.assert_called_once()
    with mock.patch.object(undo.subprocess, "Popen") as popen:
        ok, reply = server.handle_local("undo that")
    popen.assert_called_once()
    assert popen.call_args[0][0] == [r"C:\Windows\System32\notepad.exe"]


def test_settings_change_can_be_undone(monkeypatch):
    monkeypatch.setattr(config, "HUMOR_LEVEL", 1, raising=False)
    result, code = routes_settings.save_settings({"updates": {"HUMOR_LEVEL": 2}})
    assert code == 200 and result["ok"] and config.HUMOR_LEVEL == 2
    item = undo.latest_undoable()
    assert item and item["action"] == "Changed settings"
    assert undo.undo(item["id"])["ok"] is True
    assert config.HUMOR_LEVEL == 1
    # Putting it back isn't itself offered as something to undo.
    assert undo.latest_undoable() is None


def test_api_route_and_activity_route_both_use_undo():
    assert activity.POST_ROUTES["/api/activity/undo"] is activity.POST_ROUTES["/api/undo"]
    restored = []
    aid = undo.offer("bluetooth", "Turned Bluetooth off", restored.append, {"on": True})
    body, code = activity.POST_ROUTES["/api/undo"]({"id": aid})
    assert code == 200 and body["ok"] and restored == [{"on": True}]
