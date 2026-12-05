"""Every screen capture is logged with why and shown in the notch; nothing is captured for real."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402
from unittest import mock  # noqa: E402

import pytest  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import activity  # noqa: E402
import screen_log  # noqa: E402
import server  # noqa: E402
import vision  # noqa: E402


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    sent = []
    monkeypatch.setattr(screen_log, "publish", lambda t, d: sent.append((t, d)))
    monkeypatch.setattr(screen_log, "window_title", lambda: "Report.docx - Word")
    monkeypatch.setattr(screen_log, "_last", {})
    with activity.lock:
        saved = list(activity.items)
        activity.items.clear()
    yield sent
    with activity.lock:
        activity.items[:] = saved


def _screen_items():
    with activity.lock:
        return [a for a in activity.items if a["kind"] == "screen"]


def _fake_grab():
    img = mock.Mock()
    img.width, img.height = 800, 600
    return img


def test_a_capture_is_logged_with_reason_and_window_and_signalled(clean):
    with mock.patch.object(vision, "ImageGrab") as grab:
        grab.grab.return_value = _fake_grab()
        with screen_log.reason('you asked "what is this error"', "voice"):
            assert vision.take_screenshot() is not None
    items = _screen_items()
    assert len(items) == 1
    assert items[0]["action"] == 'Captured the screen: you asked "what is this error"'
    assert items[0]["source"] == "voice"
    assert "Report.docx - Word" in items[0]["detail"] and "wasn't saved" in items[0]["detail"]
    assert clean[0][0] == "screen_capture" and clean[0][1]["window"] == "Report.docx - Word"


def test_guide_steps_count_as_one_entry_but_each_is_signalled(clean):
    with screen_log.reason("guide step"):
        for _ in range(5):
            screen_log.note_capture()
    assert len(_screen_items()) == 1
    assert sum(1 for t, _ in clean if t == "screen_capture") == 5


def test_a_capture_without_a_reason_is_still_logged():
    screen_log.note_capture()
    assert _screen_items()[0]["action"] == "Captured the screen: Looked at your screen"


def test_failed_capture_logs_nothing():
    with mock.patch.object(vision, "ImageGrab") as grab:
        grab.grab.side_effect = OSError("no display")
        assert vision.take_screenshot() is None
    assert _screen_items() == []


def test_screenshot_command_is_logged_as_a_saved_file(monkeypatch):
    img = mock.Mock()
    fake = mock.Mock()
    fake.grab.return_value = img
    monkeypatch.setattr(server, "ImageGrab", fake)
    ok, reply = server.handle_local("take a screenshot")
    assert ok and "saved" in reply.lower()
    img.save.assert_called_once()
    item = _screen_items()[0]
    assert item["action"] == "Captured the screen: you asked for a screenshot"
    assert "Saved to your Desktop" in item["detail"]
