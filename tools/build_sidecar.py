"""Build the lean multi-EXE PyInstaller sidecar (--onedir) for KALKI v2 Desktop.

Outputs shared `_internal/` runtime alongside:
  desktop/build/sidecar/KALKI_Server.exe
  desktop/build/sidecar/KALKI_Listener.exe
  desktop/build/sidecar/config.example.py
  desktop/build/sidecar/store_build.txt
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

WINDOWS = sys.platform == "win32"
SUFFIX = ".exe" if WINDOWS else ""

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / "app"
BUILD_WORK = ROOT / "build" / "sidecar_work"
SPEC_PATH = BUILD_WORK / "kalki_sidecar.spec"
OUT_PARENT = ROOT / "desktop" / "build"
FINAL_DIR = OUT_PARENT / "sidecar"
ICON = ROOT / "assets" / "kalki_icon.ico"
VER_INFO = APP_DIR / "build_tools" / "file_version_info.txt"

HIDDEN_IMPORTS = [
    "api_app",
    "uvicorn",
    "uvicorn.logging",
    "uvicorn.loops",
    "uvicorn.loops.auto",
    "uvicorn.protocols",
    "uvicorn.protocols.http",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.websockets",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan",
    "uvicorn.lifespan.on",
    "websockets",
    "fastapi",
    "starlette",
    "pydantic",
    "orchestrator",
    "semantic_memory",
    "search_fts",
    "routes_memory",
    "routes_threads",
    "routes_settings",
    "routes_productivity",
    "routes_calendar",
    "cloud_ai",
    "screen_guide",
    "webscan",
    "voice_turn",
    "wake_detect",
    "tool_policy",
    "tools",
    "workflows",
    "media_mod",
    "antivirus",
    "gcal",
    "spotify_mod",
    "github_mod",
    "speech_recognition",
    "pytesseract",
    "spotipy",
    "plyer",
    "psutil",
    "pycaw",
    "comtypes",
    "comtypes.client",
    "comtypes.gen",
    "comtypes.stream",
    "wmi",
    "win32gui",
    "win32process",
    "win32api",
    "win32con",
    "win32clipboard",
    "win32com",
    "win32com.client",
    "pythoncom",
    "pywintypes",
    "hardware_detect",
    "browser_url",
    "wifi_security",
    "winrt",
    "winrt.runtime",
    "winrt.system",
    "winrt.windows.foundation",
    "winrt.windows.foundation.collections",
    "winrt.windows.media.control",
    "winrt.windows.storage.streams",
    "winrt.windows.devices.radios",
    "wave",
    "queue",
    "persona",
    "app_launcher",
    "yt_dlp",
    "certifi",
    "PIL",
    "PIL.Image",
    "PIL.ImageGrab",
    "sqlite3",
    "action_registry",
    "integrations_hub",
    "analytics_mod",
    "image_gen",
    "scheduler_mod",
    "routes_ecosystem",
    "yt_resolver",
    "music_library",
    "music_taste",
    "speech_providers",
    "piper_speech",
    "locale_voices",
    "beat",
    "command_normalize",
    "lyrics",
    "music_lists",
    "power",
    "screen_log",
    "timers",
    "undo",
    "tts_service",
    "pc_hardware",
    "web_search_mod",
    "media_apple",
    "tool_dispatch",
    "llm_providers",
    "http_legacy",
    "chat_engine",
    "local_commands",
    "memory_hooks",
    "lifecycle",
    "edge_tts",
    "events",
    "control_guard",
    "screen_stream",
    "uia_map",
    "calculator_vision",
    "ocr_native",
    "quick_actions",
    "live_session",
    "websockets",
    "version",
    "safe_json",
    "secure_store",
    "link_intel",
    "deepscan",
    "shodan_mod",
    "core.api_vault",
    "core.cloud_sync",
    "core.file_intelligence",
    "core.location_provider",
    "core.meeting_mode",
    "core.model_manager",
    "core.productivity",
    "core.state",
    "core.telegram_mod",
    "core.telemetry",
    "core.updater",
    "core.vision_memory",
]

EXCLUDES = [
    "config",
    # CVE-2026-137940. KALKI needs image capture, never ImageMath.
    "PIL.ImageMath",
    "PIL._imagingmath",
    "pytest",
    "ruff",
    "bandit",
    "PyInstaller",
    "playwright",
    "tkinter",
    "matplotlib",
    "scipy",
    "numpy",
    "webview",
    # Piper stays available for source runs. Its optional engine is excluded from the release bundle.
    "piper",
    # ImageMath is unused by KALKI's image paths. Keep it out of both bundles.
    "PIL.ImageMath",
    "PIL._imagingmath",
]

if not WINDOWS:
    # Keep optional WinRT/COM helpers out of the portable runtime.
    HIDDEN_IMPORTS = [name for name in HIDDEN_IMPORTS if not name.startswith(
        ("winrt", "win32", "pywin", "pythoncom", "pycaw", "comtypes", "wmi")
    )]
    HIDDEN_IMPORTS.extend(["pyaudio", "pygame", "keyring.backends.macOS" if sys.platform == "darwin" else "keyring.backends.SecretService"])

SPEC_TEMPLATE = f"""# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_submodules
block_cipher = None

hiddenimports = {HIDDEN_IMPORTS!r}
excludes = {EXCLUDES!r}
pathex = [{str(APP_DIR)!r}]
icon_file = {str(ICON) if WINDOWS and ICON.exists() else None!r}
ver_file = {str(VER_INFO) if WINDOWS and VER_INFO.exists() else None!r}

a_srv = Analysis(
    [{str(APP_DIR / "server.py")!r}],
    pathex=pathex,
    binaries=[],
    datas=[({str(APP_DIR / "assets" / "music")!r}, "assets/music")],
    hiddenimports=hiddenimports + (collect_submodules("winrt") if {WINDOWS!r} else []),
    hookspath=[],
    hooksconfig={{}},
    runtime_hooks=[],
    excludes=excludes,
    noarchive=False,
)
pyz_srv = PYZ(a_srv.pure, a_srv.zipped_data, cipher=block_cipher)
exe_srv = EXE(
    pyz_srv,
    a_srv.scripts,
    [],
    exclude_binaries=True,
    name="KALKI_Server",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    icon=icon_file,
    version=ver_file,
)

a_lst = Analysis(
    [{str(APP_DIR / "listener.py")!r}],
    pathex=pathex,
    binaries=[],
    datas=[],
    hiddenimports=["version", "wake_detect", "runtime_paths", "runtime_security", "settings_schema", "speech_recognition", "certifi"],
    hookspath=[],
    hooksconfig={{}},
    runtime_hooks=[],
    excludes=excludes,
    noarchive=False,
)
pyz_lst = PYZ(a_lst.pure, a_lst.zipped_data, cipher=block_cipher)
exe_lst = EXE(
    pyz_lst,
    a_lst.scripts,
    [],
    exclude_binaries=True,
    name="KALKI_Listener",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    icon=icon_file,
    version=ver_file,
)

coll = COLLECT(
    exe_srv,
    a_srv.binaries,
    a_srv.zipfiles,
    a_srv.datas,
    exe_lst,
    a_lst.binaries,
    a_lst.zipfiles,
    a_lst.datas,
    strip=False,
    upx=False,
    name="sidecar",
)
"""


def verify_sidecar(directory: Path) -> None:
    """Check our own local PyInstaller output before packaging it into an installer."""
    import marshal

    from PyInstaller.archive.readers import CArchiveReader

    def check_code(entry: str, path: Path, code) -> None:
        if code != compile(path.read_bytes(), code.co_filename, "exec", dont_inherit=True):
            raise RuntimeError(f"{entry} has stale code for {path.name}. Rebuild the engine.")

    for name in ("config.example.py", "store_build.txt", "_internal"):
        if not (directory / name).exists():
            raise RuntimeError(f"Missing engine resource: {name}")
    if (directory / "config.example.py").read_bytes() != (APP_DIR / "config.example.py").read_bytes():
        raise RuntimeError("The packaged configuration template is out of date.")
    if (directory / "config.py").exists() or (directory / ".env").exists():
        raise RuntimeError("Developer settings found in the engine output.")
    if any(directory.rglob("_imagingmath*.pyd")) or any(directory.rglob("_imagingmath*.so")):
        raise RuntimeError("Unexpected Pillow ImageMath native extension in the Windows package.")
    required = {
        "Server": {"version", "runtime_paths", "api_app", "live_session", "screen_stream",
                   "control_guard", "uia_map", "tts_service", "edge_tts", "PIL.Image", "local_commands"},
        "Listener": {"version", "runtime_paths", "settings_schema", "wake_detect", "speech_recognition"},
    }
    for entry, modules in required.items():
        archive = CArchiveReader(str(directory / f"KALKI_{entry}{SUFFIX}"))
        check_code(entry, APP_DIR / f"{entry.lower()}.py", marshal.loads(archive.extract(entry.lower())))
        bundle = archive.open_embedded_archive(next(key for key in archive.toc if key.endswith(".pyz")))
        if {"PIL.ImageMath", "PIL._imagingmath"}.intersection(bundle.toc):
            raise RuntimeError(f"Unexpected Pillow ImageMath in {entry}.")
        if entry == "Server":
            # Inspect the frozen dependency itself, independently of pip's environment.
            from packaging.version import Version

            pin = next(line.split("==")[1] for line in (APP_DIR / "requirements.lock.txt")
                       .read_text(encoding="utf-8").splitlines() if line.startswith("pypdf=="))
            if Version(pin) < Version("7.2.0") or pin not in bundle.extract("pypdf._version").co_consts:
                raise RuntimeError("Rebuild with the locked, patched pypdf version.")
        missing = modules.difference(bundle.toc)
        if missing or "config" in bundle.toc:
            raise RuntimeError(f"Invalid {entry} modules. Missing {sorted(missing)}, embedded config: {'config' in bundle.toc}")
        # Catch stale incremental builds, including changes made while analysis ran.
        for path in (*APP_DIR.glob("*.py"), *(APP_DIR / "core").glob("*.py")):
            module = ".".join(path.relative_to(APP_DIR).with_suffix("").parts)
            if module not in bundle.toc:
                continue
            check_code(entry, path, bundle.extract(module))
    print("Verified packaged server and listener modules and configuration.")


def main() -> None:
    BUILD_WORK.mkdir(parents=True, exist_ok=True)
    OUT_PARENT.mkdir(parents=True, exist_ok=True)
    if FINAL_DIR.exists():
        shutil.rmtree(FINAL_DIR)
    SPEC_PATH.write_text(SPEC_TEMPLATE, encoding="utf-8")

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--distpath",
        str(OUT_PARENT),
        "--workpath",
        str(BUILD_WORK / "build"),
        str(SPEC_PATH),
    ]
    print(f"Building KALKI server and listener for {sys.platform}...", flush=True)
    subprocess.run(cmd, cwd=str(APP_DIR), check=True)

    # Copy non-secret runtime defaults needed by sidecar.ts & listener.py
    if (APP_DIR / "config.example.py").exists():
        shutil.copy2(APP_DIR / "config.example.py", FINAL_DIR / "config.example.py")
    # Signal read-only packaged layout so listener.py writes logs into %APPDATA%\KALKI\data
    (FINAL_DIR / "store_build.txt").write_text("packaged\n", encoding="utf-8")
    # Copy bundled offline music assets directly under sidecar/assets/music
    music_src = APP_DIR / "assets" / "music"
    if music_src.is_dir():
        shutil.copytree(music_src, FINAL_DIR / "assets" / "music", dirs_exist_ok=True)
    # Never ship accidental developer config.py
    dev_cfg = FINAL_DIR / "config.py"
    if dev_cfg.exists():
        dev_cfg.unlink()

    verify_sidecar(FINAL_DIR)
    print(f"Sidecar build complete -> {FINAL_DIR}", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        verify_sidecar(FINAL_DIR)
    elif sys.argv[1:]:
        raise SystemExit("Usage: python tools/build_sidecar.py [--check]")
    else:
        main()
