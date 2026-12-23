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
    "events",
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

SPEC_TEMPLATE = f"""# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_submodules
block_cipher = None

hiddenimports = {HIDDEN_IMPORTS!r}
excludes = {EXCLUDES!r}
pathex = [{str(APP_DIR)!r}]
icon_file = {str(ICON) if ICON.exists() else None!r}
ver_file = {str(VER_INFO) if VER_INFO.exists() else None!r}

a_srv = Analysis(
    [{str(APP_DIR / "server.py")!r}],
    pathex=pathex,
    binaries=[],
    datas=[({str(APP_DIR / "assets" / "music")!r}, "assets/music")],
    hiddenimports=hiddenimports + collect_submodules("winrt"),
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
    hiddenimports=["wake_detect", "runtime_paths", "runtime_security", "settings_schema", "speech_recognition", "certifi"],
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
    print("Building lean KALKI v2 sidecar (KALKI_Server.exe + KALKI_Listener.exe)...", flush=True)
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

    print(f"Sidecar build complete -> {FINAL_DIR}", flush=True)


if __name__ == "__main__":
    main()
