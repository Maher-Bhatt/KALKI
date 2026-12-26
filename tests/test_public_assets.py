"""Only files in the two approved asset trees are public."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from pathlib import Path  # noqa: E402
import pytest  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
from http_legacy import _public_asset  # noqa: E402


def test_public_assets_are_confined_to_declared_roots(tmp_path):
    for folder in ("install", "fallback"):
        (tmp_path / folder / "assets").mkdir(parents=True)
    first, second = tmp_path / "install", tmp_path / "fallback"
    sample = second / "assets" / "sample image.png"
    sample.write_bytes(b"fixture")
    assert _public_asset("/assets/sample%20image.png", str(first), str(second)) == sample
    (first / "private.txt").write_text("test")
    for invalid in ("../private.txt", "sub%5Cfile", "sample.png:stream", "/absolute", "name.", "%00", ""):
        with pytest.raises(FileNotFoundError):
            _public_asset("/assets/" + invalid, str(first), str(second))
