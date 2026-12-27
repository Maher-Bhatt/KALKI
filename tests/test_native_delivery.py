"""Delivery regression tests. No network, private keys or platform binaries required."""
import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from io import BytesIO
import hashlib
import tarfile

from pathlib import Path
import runpy

import pytest

recover = runpy.run_path(str(Path(__file__).resolve().parents[1] / "tools" / "collect_preview.py"))["recover"]


def bundle(tmp_path, members):
    path = tmp_path / "packages.tar"
    with tarfile.open(path, "w") as output:
        for name, data in members:
            item = tarfile.TarInfo(name)
            item.size = len(data)
            output.addfile(item, BytesIO(data))
    dest = tmp_path / "staging"
    dest.mkdir()
    return path, dest


def test_recover_exact_set(tmp_path):
    names = ["preview.deb", "preview.AppImage"]
    files = [(name, name.encode()) for name in names]
    sums = "".join(f"{hashlib.sha256(data).hexdigest()}  {name}\n" for name, data in files)
    archive, dest = bundle(tmp_path, files + [("SHA256SUMS.txt", sums.encode())])
    recover(archive, dest, names)
    for name, data in files:
        assert (dest / name).read_bytes() == data


@pytest.mark.parametrize("extra", ["unexpected", "../outside", "preview.dmg"])
def test_reject_unexpected_entries(tmp_path, extra):
    archive, dest = bundle(tmp_path, [
        ("preview.dmg", b"fixture"), ("SHA256SUMS.txt", b"fixture"), (extra, b"extra")
    ])
    with pytest.raises(ValueError, match="archive members"):
        recover(archive, dest, ["preview.dmg"])
    assert not list(dest.iterdir())


def test_reject_bad_checksum(tmp_path):
    archive, dest = bundle(tmp_path, [("preview.dmg", b"fixture"), ("SHA256SUMS.txt", b"invalid")])
    with pytest.raises(ValueError, match="checksum"):
        recover(archive, dest, ["preview.dmg"])
