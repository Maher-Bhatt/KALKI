"""Spoken/typed yes-no answers to a waiting approval, and the shutdown flow end to end
(subprocess is mocked: nothing real is ever run)."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import approvals
import power
import pytest
import server


@pytest.mark.parametrize("text", ["yes", "Yes please!", "okay", "ok do it", "haan", "haan kar do",
                                  "yes shut it down", "theek hai", "bilkul", "sure go ahead", "do it",
                                  "हाँ", "हाँ कर दो", "ठीक है"])
def test_affirmative(text):
    assert approvals.is_affirmative(text) and not approvals.is_negative(text)


@pytest.mark.parametrize("text", ["no", "nahi", "mat karo", "no dont", "wait", "yes but not now", "नहीं"])
def test_negative(text):
    assert approvals.is_negative(text) and not approvals.is_affirmative(text)


@pytest.mark.parametrize("text", ["what time is it", "tell me a joke about shutdown", "yes what is the weather", ""])
def test_neither(text):
    assert not approvals.is_affirmative(text) and not approvals.is_negative(text)


def _run(request, reply):
    calls = []
    fake = lambda args, *a, **k: calls.append(list(args)) or mock.Mock(returncode=0)  # noqa: E731
    with approvals.lock:
        approvals.pending.clear()
    with mock.patch.object(os, "name", "nt"), mock.patch.object(power.subprocess, "run", fake):
        server.handle_local(request)
        handled, text = server.handle_local(reply)
    with approvals.lock:
        approvals.pending.clear()
    return handled, text, any("shutdown.exe" in " ".join(c) for c in calls)


@pytest.mark.parametrize("reply", ["yes", "haan kar do", "confirm", "ok do it"])
def test_shutdown_runs_after_natural_yes(reply):
    handled, _, ran = _run("shut down the pc", reply)
    assert handled and ran


@pytest.mark.parametrize("reply", ["no", "nahi", "cancel"])
def test_shutdown_cancelled_by_no(reply):
    handled, text, ran = _run("shut down the pc", reply)
    assert handled and not ran and "ancel" in text


def test_yes_without_pending_is_not_swallowed():
    with approvals.lock:
        approvals.pending.clear()
    assert approvals.answer_spoken("yes") is None


def test_cancel_shutdown_aborts_countdown_instead_of_queueing_one():
    with approvals.lock:
        approvals.pending.clear()
    done = mock.Mock(returncode=0)
    with mock.patch.object(os, "name", "nt"), mock.patch.object(power.subprocess, "run", return_value=done) as run:
        handled, text = server.handle_local("cancel the shutdown")
    assert handled and "Cancelled" in text
    assert run.call_args[0][0][0].lower().endswith("shutdown.exe") and run.call_args[0][0][1:] == ["/a"]
    assert approvals.count() == 0


def test_commands_that_start_with_a_no_word_do_not_cancel_approvals():
    # "stop the music" while a shutdown waits must pause the music, not answer the shutdown.
    for text in ("stop the music", "don't play this song", "wait for me", "cancel my alarm for tomorrow"):
        assert not approvals.is_negative(text), text
