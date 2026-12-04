"""Voice timers: natural phrasing in English, Hinglish and Hindi, second-accurate firing, cancel."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import threading  # noqa: E402
import time  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import server  # noqa: E402
import timers  # noqa: E402


@pytest.fixture(autouse=True)
def clean():
    done, changes = [], []
    timers.configure(on_done=done.append, on_change=lambda: changes.append(1))
    timers.cancel()
    yield done
    timers.cancel()


@pytest.mark.parametrize("phrase,seconds,label", [
    ("set a timer for 5 minutes", 300, ""), ("start a 10 minute timer", 600, ""), ("5 minute timer", 300, ""),
    ("timer for 30 seconds", 30, ""), ("set a 1 hour 30 minutes timer for pasta", 5400, "pasta"),
    ("set a timer for half an hour", 1800, ""), ("hey kalki set a timer for 3 minutes for the tea please", 180, "tea"),
    ("5 minute ka timer lagao", 300, ""), ("paanch minute ka timer", 300, ""), ("timer lagao 2 minute", 120, ""),
    ("5 मिनट का टाइमर लगाओ", 300, ""), ("१० मिनट का टाइमर", 600, ""),
])
def test_start_phrases(phrase, seconds, label):
    assert timers.parse(phrase) == ("start", seconds, label)


@pytest.mark.parametrize("phrase,kind", [
    ("cancel the timer", "cancel"), ("stop the timer", "cancel"), ("timer band karo", "cancel"), ("टाइमर बंद करो", "cancel"),
    ("how much time is left", "left"), ("how long left on the timer", "left"), ("timer kitna bacha hai", "left"),
    ("set a timer", "ask"),
])
def test_other_phrases(phrase, kind):
    assert timers.parse(phrase)[0] == kind


@pytest.mark.parametrize("phrase", ["remind me in 5 minutes", "play music for 5 minutes", "stop the music", "focus for 25 minutes"])
def test_unrelated_phrases_are_left_alone(phrase):
    assert timers.parse(phrase) is None


def test_timer_fires_on_time_and_leaves_the_list(clean):
    rang = threading.Event()
    timers.configure(on_done=lambda t: (clean.append(t), rang.set()), on_change=lambda: None)
    started = time.monotonic()
    timers.start(1, "eggs")
    assert [t["label"] for t in timers.active()] == ["eggs"]
    assert rang.wait(3)
    assert 0.9 <= time.monotonic() - started < 2.5
    assert clean[0]["label"] == "eggs" and timers.active() == []


def test_cancel_stops_a_timer_before_it_rings(clean):
    timers.start(1)
    assert timers.cancel() == 1
    time.sleep(1.3)
    assert clean == [] and timers.active() == []


def test_limits_are_enforced():
    with pytest.raises(ValueError):
        timers.start(0)
    with pytest.raises(ValueError):
        timers.start(timers.MAX_SECONDS + 1)
    handled, reply = timers.timer_command("timer for 25 hours")
    assert handled and "24 hours" in reply


def test_voice_round_trip_through_handle_local():
    handled, reply = server.handle_local("set a timer for 5 minutes for pasta")
    assert handled and reply == "Pasta timer set for 5 minutes."
    status = server._active_timers()
    assert len(status) == 1 and status[0]["label"] == "pasta" and status[0]["seconds"] == 300
    handled, reply = server.handle_local("how much time is left")
    assert handled and reply.endswith("left on pasta.") and reply[0] in "45"
    handled, reply = server.handle_local("stop the timer")
    assert handled and reply == "Timer cancelled." and server._active_timers() == []


def test_time_left_without_a_timer_is_left_to_focus():
    assert timers.timer_command("how much time is left") is None
    assert timers.timer_command("how long left on the timer") == (True, "No timer is running.")
