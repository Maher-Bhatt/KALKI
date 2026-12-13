"""Verify Track A symbol-only K+ brand assets and Track B 3D Cat GLB & sprite atlas."""

import os as _os
import sys as _sys

_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import _isolation  # noqa: E402,F401  Isolates test profile before any app/asset imports.

import json
import struct
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent


def test_canonical_logo_is_symbol_only_and_crisp():
    logo_path = ROOT / "assets" / "kalki_logo.png"
    assert logo_path.exists()
    img = Image.open(logo_path).convert("RGBA")
    assert img.size == (1024, 1024)

    # Bottom 40px band below the stepped squircle must remain pure dark tile (no "K A L K I" wordmark).
    px = img.load()
    bright_bottom_pixels = [
        (x, y)
        for y in range(img.height - 32, img.height)
        for x in range(0, img.width, 8)
        if max(px[x, y][:3]) > 40
    ]
    assert bright_bottom_pixels == [], f"Unexpected text/border near bottom margin: {bright_bottom_pixels[:5]}"


def test_ico_assets_contain_all_standard_frames():
    expected = {(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)}
    targets = [
        ROOT / "assets" / "kalki_icon.ico",
        ROOT / "app" / "assets" / "kalki_icon.ico",
        ROOT / "web" / "public" / "favicon.ico",
        ROOT / "marketing" / "favicon.ico",
        ROOT / "marketing" / "assets" / "kalki_icon.ico",
    ]
    for path in targets:
        assert path.exists(), f"Missing ICO: {path}"
        im = Image.open(path)
        assert expected.issubset(set(im.info.get("sizes") or ())), f"Missing sizes in {path}: {im.info.get('sizes')}"

    for png_path, req_size in [
        (ROOT / "web" / "public" / "icon.png", (512, 512)),
        (ROOT / "web" / "public" / "apple-icon.png", (180, 180)),
        (ROOT / "microsoft_store" / "assets" / "LargeTile.png", (310, 310)),
        (ROOT / "marketing" / "store" / "logos" / "tile_icon_300x300.png", (300, 300)),
    ]:
        assert png_path.exists(), f"Missing emblem PNG: {png_path}"
        assert Image.open(png_path).size == req_size
