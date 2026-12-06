"""Starting a routine that's already on doesn't open its apps again; "restart" does."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
import threading  # noqa: E402
import time  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import workflows as wf  # noqa: E402

import pytest  # noqa: E402


@pytest.fixture
def guard(monkeypatch):
    calls = []
    procs = set()
    monkeypatch.setitem(wf.MODES, "test gaming mode", [("open_app", "steam"), ("open_app", "discord")])
    monkeypatch.setitem(wf.MODES, "test quiet mode", [("volume", 10)])
    monkeypatch.setattr(wf, "_running_processes", lambda: set(procs))
    monkeypatch.setattr(wf, "_LAST_ON", {"mode": None, "at": 0.0})
    monkeypatch.setattr(wf, "_RUNNING", set())

    def fake_steps(mode, **kw):
        calls.append(mode)
        return {"ok": True, "mode": mode, "message": f"Started {mode}."}

    monkeypatch.setattr(wf, "_run_mode_steps", fake_steps)
    return calls, procs


def test_second_start_while_apps_open_does_not_repeat(guard):
    calls, procs = guard
    assert wf.run_mode("test gaming mode")["ok"]
    procs.update({"steam.exe"})
    again = wf.run_mode("test gaming mode")
    assert again["alreadyOn"] and "already on" in again["message"]
    assert calls == ["test gaming mode"]


def test_runs_again_once_its_apps_are_closed(guard):
    calls, procs = guard
    wf.run_mode("test gaming mode")
    assert not wf.run_mode("test gaming mode").get("alreadyOn")  # nothing open: run it again
    assert calls == ["test gaming mode", "test gaming mode"]


def test_force_restarts_it(guard):
    calls, procs = guard
    wf.run_mode("test gaming mode")
    procs.add("discord.exe")
    assert not wf.run_mode("test gaming mode", force=True).get("alreadyOn")
    assert len(calls) == 2


def test_routine_without_apps_counts_as_on_for_a_while(guard):
    calls, _ = guard
    wf.run_mode("test quiet mode")
    assert wf.run_mode("test quiet mode")["alreadyOn"]
    assert not wf.routine_is_on("test quiet mode", now=time.time() + wf._ON_WITHOUT_APPS_S + 1)


def test_another_routine_clears_the_on_state(guard):
    calls, procs = guard
    wf.run_mode("test gaming mode")
    procs.add("steam.exe")
    wf.run_mode("test quiet mode")
    assert not wf.run_mode("test gaming mode").get("alreadyOn")


def test_two_starts_at_once_run_it_one_time(guard, monkeypatch):
    calls, _ = guard
    gate = threading.Event()

    def slow(mode, **kw):
        calls.append(mode)
        gate.wait(2)
        return {"ok": True}

    monkeypatch.setattr(wf, "_run_mode_steps", slow)
    t = threading.Thread(target=wf.run_mode, args=("test gaming mode",))
    t.start()
    time.sleep(0.05)
    second = wf.run_mode("test gaming mode")
    gate.set()
    t.join()
    assert second["alreadyRunning"]
    assert calls == ["test gaming mode"]


def test_open_app_step_skips_an_app_that_is_already_open(monkeypatch):
    monkeypatch.setattr(wf, "_running_processes", lambda: {"spotify.exe"})
    assert wf.app_is_open("spotify")
    assert not wf.app_is_open("discord")
