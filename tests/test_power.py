"""power.py: shutdown, restart, cancel, lock and sleep say honestly what Windows did.
Nothing real runs: subprocess and the Win32 calls are faked."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import pytest  # noqa: E402
import power  # noqa: E402
import server  # noqa: E402
import approvals  # noqa: E402

pytestmark = pytest.mark.skipif(os.name != "nt", reason="Windows power actions")


def _with_code(code):
    calls = []

    def fake(args, *a, **k):
        calls.append(list(args))
        return mock.Mock(returncode=code)
    return calls, mock.patch.object(power.subprocess, "run", fake)


def test_shutdown_uses_the_system_exe_and_a_countdown():
    calls, patch = _with_code(0)
    with patch:
        ok, msg = power.shutdown()
    assert ok and "20 seconds" in msg and "cancel the shutdown" in msg
    assert calls[0][0].lower().endswith("shutdown.exe") and calls[0][1:] == ["/s", "/t", "20"]


def test_restart_counts_down_too():
    calls, patch = _with_code(0)
    with patch:
        ok, _ = power.restart()
    assert ok and calls[0][1:] == ["/r", "/t", "10"]


@pytest.mark.parametrize("code, words", [(1190, "already counting down"), (5, "access denied"), (87, "code 87")])
def test_a_refused_shutdown_is_reported_not_claimed(code, words):
    _, patch = _with_code(code)
    with patch:
        ok, msg = power.shutdown()
    assert not ok and words in msg


def test_shutdown_exe_missing_is_reported():
    with mock.patch.object(power.subprocess, "run", side_effect=OSError("gone")):
        ok, msg = power.shutdown()
    assert not ok and "couldn't reach Windows" in msg


def test_cancel_with_nothing_pending():
    _, patch = _with_code(1116)
    with patch:
        ok, msg = power.cancel()
    assert not ok and "no shutdown" in msg


def test_lock_reports_a_refusal():
    with mock.patch.object(power.ctypes, "windll") as windll:
        windll.user32.LockWorkStation.return_value = 0
        assert power.lock() == (False, "Windows refused to lock the PC.")
        windll.user32.LockWorkStation.return_value = 1
        assert power.lock() == (True, "Locking your PC.")


def test_sleep_replies_first_and_suspends_on_its_own_thread():
    started = []
    with mock.patch.object(power.ctypes, "windll"), \
            mock.patch.object(power.threading, "Thread", lambda target, **k: mock.Mock(start=lambda: started.append(target))):
        ok, msg = power.sleep()
    assert ok and msg == "Going to sleep." and len(started) == 1


@pytest.mark.parametrize("request_text, action", [
    ("shut down the pc", "shutdown"), ("shutdown", "shutdown"), ("turn off my laptop", "shutdown"),
    ("restart the computer", "restart"), ("reboot", "restart"),
    ("put my pc to sleep", "sleep"), ("lock my computer", "lock"),
    ("pc band kar do", "shutdown"), ("computer restart karo", "restart"), ("laptop ko sula do", "sleep"),
    ("कंप्यूटर बंद करो", "shutdown"), ("pc lock karo", "lock"),
])
def test_spoken_power_commands_run_the_real_action_after_yes(request_text, action):
    with approvals.lock:
        approvals.pending.clear()
    ran = []
    fakes = {name: (lambda n=name: ran.append(n) or (True, "done")) for name in ("shutdown", "restart", "sleep", "lock")}
    with mock.patch.multiple(power, **fakes):
        handled, _ = server.handle_local(request_text)
        assert handled, request_text
        assert approvals.count() == 1, f"{request_text!r} should wait for approval"
        server.handle_local("yes")
    with approvals.lock:
        approvals.pending.clear()
    assert ran == [action], request_text
