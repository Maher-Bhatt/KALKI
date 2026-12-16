"""Exercise the command router without a network connection or personal browser."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from pathlib import Path  # noqa: E402
from types import SimpleNamespace  # noqa: E402
from unittest.mock import patch  # noqa: E402
from urllib.parse import parse_qs, urlsplit  # noqa: E402
sys.path.insert(0, str(Path(__file__).parents[1] / "app"))
import command_intent  # noqa: E402
import local_commands  # noqa: E402
import vision  # noqa: E402

REQUEST = "Open Chrome, open YouTube, then search for C++ & AI, then search YouTube for Python ગુજરાતી and compare results"


def test_compound_search():
    srv = SimpleNamespace(STATE={}, command_intent=command_intent)
    with patch.dict(sys.modules, server=srv), patch.object(local_commands, "_open_youtube_tabs", return_value=2) as tabs, patch.object(vision, "take_screenshot") as capture:
        with patch.object(vision.config, "ACCOUNT_PLAN", "free", create=True):
            assert "Pro" in local_commands.handle_local(REQUEST)[1]
            tabs.assert_not_called()
        for plan in ("pro", "ultra"):
            with patch.object(vision.config, "ACCOUNT_PLAN", plan, create=True):
                reply = local_commands.handle_local(REQUEST)[1]
                assert "visible tab" in reply
                urls, chrome = tabs.call_args.args
                assert chrome and all(urlsplit(u).netloc == "www.youtube.com" for u in urls)
                assert [parse_qs(urlsplit(u).query) for u in urls] == [
                    {"search_query": ["C++ & AI"]}, {"search_query": ["Python ગુજરાતી"]}]
        capture.assert_not_called()


def test_limits_and_failures():
    with patch.object(vision, "vision_allowed", return_value=True), patch.object(local_commands, "_open_youtube_tabs", return_value=1) as tabs:
        run = local_commands._youtube_research
        assert run("open source software") is None
        assert "separate" in run("search YouTube for cats then click subscribe")[1]
        assert "four" in run("search youtube for cats" + " then search dogs" * 4)[1]
        tabs.assert_not_called()
        assert "Only 1" in run(REQUEST)[1]
        tabs.side_effect = OSError()
        assert "couldn't confirm" in run("search youtube for Indian history")[1]
