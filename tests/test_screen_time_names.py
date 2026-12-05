"""Screen Time shows names people recognise and puts known apps in the right category,
including time recorded before an app was known. Store apps resolve to the real app."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: F401,E402

from datetime import date  # noqa: E402
from unittest import mock  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
from core import productivity  # noqa: E402


def test_friendly_names():
    assert productivity.friendly_name("msedge.exe") == "Microsoft Edge"
    assert productivity.friendly_name("msedge") == "Microsoft Edge"
    assert productivity.friendly_name("WhatsApp.Root") == "WhatsApp"
    assert productivity.friendly_name("ApplicationFrameHost") == "Windows apps"
    assert productivity.friendly_name("SomeTool.exe") == "SomeTool"


def test_new_apps_get_real_categories():
    for exe, cat in [("Antigravity.exe", "Coding"), ("claude.exe", "AI assistants"), ("ChatGPT.exe", "AI assistants"),
                     ("AppleMusic.exe", "Media / Music"), ("WhatsApp.Root.exe", "Communication")]:
        assert productivity._categorize(exe, "x")[0] == cat, exe


def test_old_other_time_is_resorted_when_read():
    today = date(2026, 12, 5)
    data = {"2026-12-05": {
        "categories": {"Other": 300.0, "Browsing": 60.0},
        "category_apps": {"Other": {"claude": 200.0, "Mystery": 100.0}, "Browsing": {"msedge.exe": 60.0}},
    }}
    with mock.patch.object(productivity, "stored", lambda: data):
        week = productivity.week(today=today, days=1)
    cats = week["days"][0]["categories"]
    assert cats == {"Other": 100, "Browsing": 60, "AI assistants": 200}
    assert week["days"][0]["total"] == 360
    top = {a["app"]: a for a in week["topApps"]}
    assert top["claude"]["category"] == "AI assistants" and top["claude"]["name"] == "Claude"
    assert top["msedge.exe"]["name"] == "Microsoft Edge"


def test_store_apps_resolve_to_the_real_app():
    def enum_children(hwnd, cb, extra):
        for child in (11, 12):
            if cb(child, extra) is False:
                raise OSError("stopped early")  # what pywin32 does when the callback returns False
    pids = {11: 500, 12: 777}
    names = {777: "Netflix.exe"}
    got = productivity.resolve_uwp_exe(1, 500, enum_children, pids.get, names.__getitem__)
    assert got == "Netflix.exe"
    assert productivity.resolve_uwp_exe(1, 500, lambda h, cb, e: None, pids.get, names.__getitem__) is None


def test_daily_summary_uses_real_names_and_categories():
    yesterday = "2026-12-04"
    data = {yesterday: {
        "categories": {"Other": 3000, "Browsing": 2400},
        "category_apps": {"Other": {"claude.exe": 3000}, "Browsing": {"msedge.exe": 2400}},
    }}
    with mock.patch.object(productivity, "_load_data", return_value=data):
        text = productivity.get_daily_summary()
    assert "msedge" not in text and "Microsoft Edge" in text
    assert "ai assistants" in text and "other" not in text
