"""Offline tests for the downloaded Windows artifact gate."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from base64 import b64encode
import gzip
import hashlib
import json

import pytest

import importlib.util
from pathlib import Path

# app/tools.py can already be imported during full suite collection.
spec = importlib.util.spec_from_file_location(
    "verify_release_bundle", Path(__file__).resolve().parents[1] / "tools" / "verify_release_bundle.py"
)
bundle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bundle)


def seal(directory):
    lines = [
        f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
        for path in directory.iterdir() if path.name != bundle.MANIFEST
    ]
    (directory / bundle.MANIFEST).write_text("".join(lines), encoding="ascii")


def write_map(directory, chunks, **changes):
    entry = {
        "name": "file", "offset": 0,
        "checksums": [b64encode(hashlib.blake2b(chunk, digest_size=18).digest()).decode() for chunk in chunks],
        "sizes": [len(chunk) for chunk in chunks],
        **changes,
    }
    path = directory / "KALKI-1.0.0-beta.1-win-x64.exe.blockmap"
    path.write_bytes(gzip.compress(json.dumps({"version": "2", "files": [entry]}).encode()))


@pytest.fixture
def assets(tmp_path, monkeypatch):
    monkeypatch.setattr(bundle, "ROOT", tmp_path)
    (tmp_path / "app").mkdir()
    (tmp_path / "app/requirements.lock.txt").write_text(
        'Sample_Lib==2.1; sys_platform == "win32"\n', encoding="utf-8"
    )
    (tmp_path / "desktop").mkdir()
    (tmp_path / "desktop/package-lock.json").write_text(json.dumps({"packages": {
        "": {"version": "1.0.0-beta.1"},
        "node_modules/a/node_modules/@org/sample": {
            "version": "2.1", "integrity": "sha512-" + b64encode(bytes(64)).decode(),
        },
        "node_modules/bundled": {"version": "1"},
    }}))
    directory = tmp_path / "assets"
    directory.mkdir()
    for ext in (".exe", ".msi", "-unsigned.msix"):
        (directory / f"KALKI-1.0.0-beta.1-win-x64{ext}").write_bytes(b"fixture")
    write_map(directory, [b"fix", b"ture"])
    for name in ("beta.yml", "latest.yml"):
        (directory / name).write_bytes(b"version: 1.0.0-beta.1")
    for name in bundle.SBOMS:
        (directory / name).write_text(json.dumps({
            "bomFormat": "CycloneDX", "components": [{"name": "sample-lib", "version": "2.1"}],
        }), encoding="utf-8")
    (directory / "SBOM-desktop.cdx.json").write_text(json.dumps({
        "bomFormat": "CycloneDX", "metadata": {"component": {"version": "1.0.0-beta.1"}},
        "components": [
            {"name": "@org/sample", "version": "2.1", "hashes": [{"alg": "SHA-512", "content": "00" * 64}]},
            {"name": "bundled", "version": "1"},
        ],
    }))
    seal(directory)
    return directory


def test_prerelease_inventory(assets):
    bundle.verify(assets, "1.0.0-beta.1", "beta")
    (assets / "latest.yml").unlink()
    seal(assets)
    bundle.verify(assets, "1.0.0-beta.1", "beta")


@pytest.mark.parametrize(("name", "data", "error"), [
    ("unplanned.exe", b"extra", "Unexpected release files"),
    ("KALKI-1.0.0-beta.1-win-x64.msi", b"", "Empty release file"),
])
def test_reject_even_when_checksummed(assets, name, data, error):
    (assets / name).write_bytes(data)
    seal(assets)
    with pytest.raises(ValueError, match=error):
        bundle.verify(assets, "1.0.0-beta.1", "beta")


def test_stale_python_inventory(assets):
    path = assets / "SBOM-python.cdx.json"
    path.write_text(path.read_text().replace("2.1", "2.0"))
    seal(assets)
    with pytest.raises(ValueError, match="Python SBOM differs"):
        bundle.verify(assets, "1.0.0-beta.1", "beta")


@pytest.mark.parametrize(("change", "error"), [
    (lambda d: d.pop("metadata"), "application version"),
    (lambda d: d["components"].pop(), "Missing desktop"),
    (lambda d: d["components"].append(d["components"][0]), "Duplicate"),
    (lambda d: d["components"][0].update(version="2.0"), "unexpected desktop"),
    (lambda d: d["components"][0].pop("hashes"), "integrity mismatch"),
    (lambda d: d["components"][0]["hashes"][0].update(content="ff" * 64), "integrity mismatch"),
])
def test_resealed_desktop_inventory(assets, change, error):
    path = assets / "SBOM-desktop.cdx.json"
    document = json.loads(path.read_text())
    change(document)
    path.write_text(json.dumps(document))
    seal(assets)
    with pytest.raises(ValueError, match=error):
        bundle.verify(assets, "1.0.0-beta.1", "beta")


@pytest.mark.parametrize(("chunks", "changes", "message"), [
    ([b"fix", b"turd"], {}, "mismatch at chunk 1"),
    ([b"fix"], {}, "whole installer"),
    ([b"fixture!"], {}, "mismatch at chunk 0"),
    ([b"fixture"], {"offset": 1}, "offset"),
    ([b"fixture"], {"checksums": []}, "inventory"),
    ([b"fixture"], {"sizes": [True]}, "size"),
])
def test_resealed_blockmap(assets, chunks, changes, message):
    write_map(assets, chunks, **changes)
    seal(assets)
    with pytest.raises(ValueError, match=message):
        bundle.verify(assets, "1.0.0-beta.1", "beta")


@pytest.mark.parametrize(("change", "error"), [
    ("stagingPercentage: 100", "Duplicate"),
    ("path: wrong.exe", "Duplicate"),
    ("version: 1.0.0-beta.2", "Duplicate"),
    ("", None),
])
def test_downloaded_channel_metadata(assets, change, error):
    spec = importlib.util.spec_from_file_location(
        "verify_updater_metadata", Path(__file__).resolve().parents[1] / "tools" / "verify_updater_metadata.py"
    )
    updater = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(updater)
    version = "1.0.0-beta.1"
    filename = f"KALKI-{version}-win-x64.exe"
    digest = b64encode(hashlib.sha512((assets / filename).read_bytes()).digest()).decode()
    metadata = (
        f"version: {version}\nstagingPercentage: 20\npath: {filename}\nsha512: {digest}\n"
        f"files:\n  - url: {filename}\n    size: 7\n    sha512: {digest}\n"
    )
    (assets / "beta.yml").write_text(metadata)
    latest = assets / "latest.yml"
    latest.write_text(metadata + change)
    seal(assets)
    bundle.verify(assets, version, "beta")
    if error:
        with pytest.raises(ValueError, match=error):
            updater.verify(assets, version, "beta", 20)
        return
    updater.verify(assets, version, "beta", 20)
    for old, new, reason in [
        ("size: 7", "size: 7.0", "hash or size"),
        ("size: 7", "size: 7\n    size: 7", "Duplicate"),
        ("Percentage: 20", "Percentage: 100", "staging percentage"),
        (digest, "stale", "hash or size"),
    ]:
        latest.write_text(metadata.replace(old, new))
        with pytest.raises(ValueError, match=reason):
            updater.verify(assets, version, "beta", 20)
