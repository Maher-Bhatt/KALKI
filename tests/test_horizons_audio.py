"""Check bundled originals resolve offline from a clean install."""
import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from pathlib import Path  # noqa: E402

import pytest  # noqa: E402


@pytest.mark.parametrize("slug", ["last-light", "night-market", "polar-lodge"])
def test_horizon_recordings_resolve(slug, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "app"))
    import music_library

    root = Path(__file__).resolve().parents[1] / "app"
    track = music_library.resolve_local_track("local:intl-" + slug)
    assert track and track["durationSec"] > 60
    path = root / "assets" / "music" / "intl" / (slug.replace("-", "_") + ".mp3")
    assert Path(track["localPath"]).resolve() == path
    assert path.stat().st_size > 900_000
