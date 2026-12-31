"""Offline fixtures for Store order and release metadata."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401

from pathlib import Path
import runpy
import shutil
import subprocess

import pytest

ROOT = Path(__file__).resolve().parents[1]
check_copy = runpy.run_path(str(ROOT / "tools/dev/check_public_web.py"))["check_download_copy"]
STORE = '<a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ?hl=en">Store</a>'


@pytest.mark.parametrize("link", [
    "/download/windows?format=exe",
    "https://www.getkalki.xyz/download/windows?format=msi",
    "https://github.com/Maher-Bhatt/KALKI/releases/latest",
])
def test_windows_action_order(link):
    installer = f'<a href="{link}">Install</a>'
    assert not check_copy(f"<main>{STORE}{installer}SmartScreen</main>", None)
    problems = check_copy(f"<main>{installer}{STORE}<script>SmartScreen</script></main>", None)
    assert len(problems) == 2
    assert "before" in problems[0] and "SmartScreen" in problems[1]


def test_unrelated_store_and_external_download_do_not_count():
    page = STORE.replace("9P6HJPQZBGFQ", "other") + '<a href="https://other.invalid/download/windows">EXE</a>'
    assert len(check_copy(f"<main>{page}SmartScreen</main>", None)) == 2


def test_stable_version_check_rejects_website_drift(tmp_path):
    for name in ("tests/version_check.py", "app/version.py", "app/build_tools/file_version_info.txt",
                 "desktop/package.json", "desktop/package-lock.json", "microsoft_store/AppxManifest.xml", "web/lib/site.ts"):
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, target)
    command = [sys.executable, str(tmp_path / "tests/version_check.py")]
    result = subprocess.run(command, check=True, capture_output=True, text=True)
    if "-" in result.stdout.split(" (MSIX")[0]:
        pytest.skip("Prerelease can retain the public stable version")
    (tmp_path / "web/lib/site.ts").write_text('  version: "0.0.0",', encoding="utf-8")
    mismatch = subprocess.run(command, capture_output=True, text=True)
    assert mismatch.returncode == 1 and "MISMATCH: web/lib/site.ts" in mismatch.stdout


@pytest.mark.parametrize(("old", "new", "failure"), [
    ("version 2.4.2", "version 2.4.20", "version heading"),
    ("KALKI 2.4.2", "KALKI 2.3.9", "release card"),
    ("KALKI-2.4.2", "KALKI-2.4.1", "installer filename"),
    ("SmartScreen", "<script>SmartScreen</script>", "SmartScreen"),
    ("proprietary EULA", "other terms", "proprietary EULA"),
    (STORE, "", "Microsoft Store"),
])
def test_built_release_pages(tmp_path, capsys, old, new, failure):
    check_build = runpy.run_path(str(ROOT / "tools/dev/check_public_web.py"))["check_build"]
    pages = tmp_path / ".next/server/app"
    pages.mkdir(parents=True)
    (tmp_path / "lib").mkdir()
    (tmp_path / "lib/site.ts").write_text('  version: "2.4.2",', encoding="utf-8")
    download = (
        f'<main><h1>Download · version 2.4.2</h1>{STORE}<a href="/download/windows">EXE</a>'
        '<p>SmartScreen</p><p>Latest release</p><p>KALKI 2.4.2</p><p>KALKI-2.4.2-win-x64.exe</p></main>'
    )
    faq = "<main>Source-available under a proprietary EULA</main>"
    for name, text in (("download", download), ("faq", faq)):
        (pages / f"{name}.html").write_text(text, encoding="utf-8")
    assert check_build(tmp_path) == 0
    capsys.readouterr()
    for name, text in (("download", download), ("faq", faq)):
        (pages / f"{name}.html").write_text(text.replace(old, new), encoding="utf-8")
    assert check_build(tmp_path) == 1
    assert failure in capsys.readouterr().out
