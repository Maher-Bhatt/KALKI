"""Confidence-aware media classification & Cinema Quiet Guard tests (Track D)."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from pathlib import Path as _Path
from unittest.mock import patch

_ROOT = _Path(__file__).resolve().parent.parent
_sys.path.insert(0, str(_ROOT / "app"))


def test_classify_media_context_confidence_and_no_false_youtube_claim():
    import media_mod

    sp = media_mod._classify_media_context("Spotify.exe", "Midnight City", "M83", duration=240)
    assert sp["source"] == "Spotify"
    assert sp["mediaKind"] == "audio"
    assert sp["confidence"] == "high"

    am = media_mod._classify_media_context("AppleInc.AppleMusicWin_n8", "Starboy", "The Weeknd", duration=210)
    assert am["source"] == "Apple Music"
    assert am["mediaKind"] == "audio"
    assert am["confidence"] == "high"

    # Generic Chromium playback with opaque title MUST NOT claim "YouTube in browser"
    with patch.object(media_mod, "_browser_window_title_hint", return_value="Document — Google Chrome"):
        br = media_mod._classify_media_context("chrome.exe", "Episode 4", "Stream", duration=2700)
        assert br["source"] == "Browser media"
        assert br["confidence"] == "low"
        assert br["mediaKind"] == "cinema"

    with patch.object(media_mod, "_browser_window_title_hint", return_value="Stranger Things | Netflix - Google Chrome"):
        nf = media_mod._classify_media_context("chrome.exe", "Stranger Things", "", duration=3000)
        assert nf["source"] == "Netflix"
        assert nf["mediaKind"] == "cinema"
        assert nf["confidence"] == "medium"


def test_cinema_quiet_guard_triggers_during_active_cinema_playback():
    import media_mod
    import orchestrator

    with patch.object(orchestrator, "in_quiet_hours", return_value=False), patch.object(
        orchestrator, "is_windows_fullscreen_busy", return_value=False
    ):
        with patch.dict(
            media_mod._LAST_MEDIA_CACHE,
            {"status": "Playing", "mediaKind": "cinema", "confidence": "high", "source": "Netflix"},
            clear=True,
        ):
            assert orchestrator.is_quiet_now() is True

        # Low-confidence ambiguous browser video does NOT forcibly mute quietly
        with patch.dict(
            media_mod._LAST_MEDIA_CACHE,
            {"status": "Playing", "mediaKind": "video", "confidence": "low", "source": "Browser media"},
            clear=True,
        ):
            assert orchestrator.is_quiet_now() is False
