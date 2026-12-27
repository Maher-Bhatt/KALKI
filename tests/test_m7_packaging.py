"""M7 packaging, runtime isolation, build config, and crash redaction tests."""
import _isolation  # noqa: F401
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
import pytest

ROOT = Path(__file__).resolve().parent.parent


@pytest.mark.parametrize("saved", [False, True])
def test_packaged_template_keeps_profile_choices(tmp_path, monkeypatch, saved):
    import runpy
    from types import SimpleNamespace

    monkeypatch.syspath_prepend(str(ROOT / "app"))
    import runtime_paths
    import version
    from core import api_vault

    monkeypatch.setattr(runtime_paths, "prepare_runtime", lambda: SimpleNamespace(user_data_dir=str(tmp_path)))
    monkeypatch.setattr(api_vault, "migrate_settings_to_vault", lambda *_: None)
    monkeypatch.setattr(api_vault, "list_secrets", lambda: {})
    if saved:
        (tmp_path / "user_config.json").write_text(json.dumps({
            "ENABLE_DESKTOP_PET": True, "TTS_PROVIDER": "sapi", "CURRENT_VERSION": "v2.4.5",
        }), encoding="utf-8")
    cfg = runpy.run_path(str(ROOT / "app/config.example.py"))
    assert cfg["CURRENT_VERSION"] == version.VERSION
    assert cfg["ENABLE_DESKTOP_PET"] is saved
    assert cfg["TTS_PROVIDER"] == ("sapi" if saved else "edge")
    assert cfg["TELEMETRY_ENABLED"] is False


def test_find_app_root_prefers_sidecar_over_outer_shell(tmp_path, monkeypatch):
    app_dir = str(ROOT / "app")
    if app_dir not in sys.path:
        sys.path.insert(0, app_dir)
    import runtime_paths

    outer = tmp_path / "KALKI"
    sidecar = outer / "resources" / "sidecar"
    appdata = tmp_path / "appdata"
    sidecar.mkdir(parents=True)
    appdata.mkdir(parents=True)

    (outer / "KALKI.exe").write_bytes(b"MZ")
    (sidecar / "config.example.py").write_text("PORT = 8888\nOWNER_NAME = 'YourName'\n", encoding="utf-8")
    (sidecar / "store_build.txt").write_text("beta\n", encoding="utf-8")

    monkeypatch.setenv("APPDATA", str(appdata))
    monkeypatch.setattr(runtime_paths.sys, "platform", "win32")
    monkeypatch.setattr(runtime_paths, "_entry_dir", lambda: str(sidecar))

    resolved_root = runtime_paths._find_app_root(str(sidecar))
    assert Path(resolved_root) == sidecar

    # Clean up sys.path additions after testing prepare_runtime
    orig_path = list(runtime_paths.sys.path)
    orig_cwd = os.getcwd()
    try:
        rp = runtime_paths.prepare_runtime()
        assert Path(rp.app_root) == sidecar
        assert rp.using_user_config is True
        assert Path(rp.config_path) == appdata / "KALKI" / "config.py"
        assert (appdata / "KALKI" / "config.py").exists()
        assert not (sidecar / "config.py").exists()
    finally:
        os.chdir(orig_cwd)
        runtime_paths.sys.path[:] = orig_path


def test_electron_builder_and_fuses_security_invariants():
    builder_yml = (ROOT / "desktop" / "electron-builder.yml").read_text(encoding="utf-8")
    assert '"!**/*.map"' in builder_yml
    assert "kalki" in builder_yml
    assert "afterPack.mjs" in builder_yml
    assert "nsis" in builder_yml
    assert "msi" in builder_yml
    # The versioned installers are public, but clients must use the stable website feed.
    assert "provider: github" not in builder_yml
    feed = builder_yml.split("\npublish:\n", 1)[1].splitlines()
    assert [line.strip() for line in feed if line.strip() and not line.strip().startswith("#")] == [
        "provider: generic", "url: https://www.getkalki.xyz/updates", "channel: latest",
    ]

    fuses_js = (ROOT / "desktop" / "scripts" / "afterPack.mjs").read_text(encoding="utf-8")
    for flag in (
        "RunAsNode]: false",
        "EnableCookieEncryption]: true",
        "EnableNodeOptionsEnvironmentVariable]: false",
        "EnableNodeCliInspectArguments]: false",
        "EnableEmbeddedAsarIntegrityValidation]: true",
        "OnlyLoadAppFromAsar]: true",
    ):
        assert flag in fuses_js

    build_sidecar = (ROOT / "tools" / "build_sidecar.py").read_text(encoding="utf-8")
    assert '"config"' in build_sidecar
    assert "store_build.txt" in build_sidecar
    assert "config.example.py" in build_sidecar


def test_crash_redactor_scrubs_secrets_paths_and_emails():
    if not shutil.which("node"):
        pytest.skip("Node.js unavailable")

    js = """
import { redactCrashText, parseSentryDsn } from './desktop/src/main/redact.ts';
const sample = [
  'Error in C:\\\\Users\\\\maher\\\\AppData\\\\Local\\\\Programs\\\\KALKI at /home/alice/.config',
  'Authorization: Bearer my.secret.jwt.token_12345',
  'X-KALKI-Token=topsecretvalue',
  'Keys: gsk_abcdefghijklmnopqrstuvwxyz AIzaSyD_1234567890abcdefghij sk_test_1234567890 gho_1234567890abcdef',
  'URL: https://www.getkalki.xyz/cb?code=secretcode99&token=tok123',
  'Email: maher.bhatt@example.com'
].join('\\n');
const clean = redactCrashText(sample);
const dsnOk = parseSentryDsn('https://abc123@o456.ingest.us.sentry.io/789012');
const dsnBad = parseSentryDsn('not-a-url');
console.log(JSON.stringify({ clean, dsnOk, dsnBad }));
"""
    proc = subprocess.run(
        ["node", "--no-warnings", "--input-type=module", "-e", js],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    data = json.loads(proc.stdout.strip())
    clean = data["clean"]

    assert "maher" not in clean.lower()
    assert "alice" not in clean.lower()
    assert "my.secret.jwt.token_12345" not in clean
    assert "topsecretvalue" not in clean
    assert "gsk_abcdefghijklmnopqrstuvwxyz" not in clean
    assert "AIzaSyD_1234567890abcdefghij" not in clean
    assert "sk_test_1234567890" not in clean
    assert "gho_1234567890abcdef" not in clean
    assert "secretcode99" not in clean
    assert "tok123" not in clean
    assert "maher.bhatt@example.com" not in clean
    assert r"C:\Users\<user>" in clean
    assert "/home/<user>" in clean

    assert data["dsnOk"] == {
        "endpoint": "https://o456.ingest.us.sentry.io/api/789012/envelope/",
        "authHeader": "Sentry sentry_version=7, sentry_key=abc123, sentry_client=kalki-desktop/2",
    }
    assert data["dsnBad"] is None
