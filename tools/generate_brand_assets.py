"""Generate clean symbol-only KALKI K+ emblem brand assets across desktop, web, and store targets.

Design rules (Track A):
- Square icons contain ONLY the stepped pixel-squircle K + orange '+' sparkle (NO 'K A L K I' wordmark).
- Windows/macOS/web favicons & app icons use transparent outer padding outside the stepped squircle.
- Full-bleed dark tiles (Store base logo) center the emblem on solid near-black #09090B.
- Multi-resolution .ico files bundle 16, 24, 32, 48, 64, 128, and 256 RGBA frames cleanly.
"""

from __future__ import annotations

import os
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent

# Grid = 32x32 logical pixel art cells rendered onto a 1024x1024 master (32px per cell).
GRID = 32
CELL = 32
SIZE = GRID * CELL  # 1024

BG_TILE = (9, 9, 11, 255)
SQUIRCLE_FILL = (10, 10, 14, 255)
BORDER_COLOR = (90, 92, 102, 255)
HIGHLIGHT_HI = (232, 234, 240, 255)
HIGHLIGHT_MID = (168, 172, 184, 255)
HIGHLIGHT_LO = (116, 120, 130, 255)
WHITE = (248, 248, 250, 255)
ORANGE = (249, 115, 22, 255)


def _squircle_row_bounds(y: int) -> tuple[int, int] | None:
    """Return inclusive [x0, x1] inner-and-border span for stepped squircle row y in 1..30."""
    if y < 1 or y > 30:
        return None
    inset_map = {
        1: 6, 2: 4, 3: 3, 4: 2, 5: 2,
        26: 2, 27: 2, 28: 3, 29: 4, 30: 6,
    }
    inset = inset_map.get(y, 1)
    return inset, 31 - inset


def render_emblem(size: int = SIZE, *, transparent_outside: bool = True) -> Image.Image:
    """Render the symbol-only K+ pixel-squircle emblem onto a crisp RGBA image."""
    master = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0) if transparent_outside else BG_TILE)
    draw = ImageDraw.Draw(master)

    def paint_cell(gx: int, gy: int, color: tuple[int, int, int, int]) -> None:
        if 0 <= gx < GRID and 0 <= gy < GRID:
            x0, y0 = gx * CELL, gy * CELL
            draw.rectangle([x0, y0, x0 + CELL - 1, y0 + CELL - 1], fill=color)

    # 1) Squircle interior & crisp 1-cell stepped perimeter border
    for y in range(1, 31):
        span = _squircle_row_bounds(y)
        if not span:
            continue
        x0, x1 = span
        prev_span = _squircle_row_bounds(y - 1)
        next_span = _squircle_row_bounds(y + 1)
        for x in range(x0, x1 + 1):
            is_edge = (
                x == x0
                or x == x1
                or prev_span is None
                or next_span is None
                or x < prev_span[0]
                or x > prev_span[1]
                or x < next_span[0]
                or x > next_span[1]
            )
            paint_cell(x, y, BORDER_COLOR if is_edge else SQUIRCLE_FILL)

    # 2) Top-left glossy specular pixel arc inside squircle
    arc_cells = [
        (8, 4, HIGHLIGHT_LO),
        (7, 4, HIGHLIGHT_MID),
        (6, 4, HIGHLIGHT_HI),
        (5, 5, HIGHLIGHT_HI),
        (4, 6, HIGHLIGHT_HI),
        (4, 7, HIGHLIGHT_MID),
        (4, 8, HIGHLIGHT_LO),
    ]
    for gx, gy, col in arc_cells:
        paint_cell(gx, gy, col)

    # 3) Signature stepped diagonal-sliced 'K' in crisp white (centered cleanly inside 32x32 grid)
    # Left upper wedge with clean diagonal slice on lower-right edge
    left_top_rows = {
        10: (8, 12),
        11: (8, 12),
        12: (8, 12),
        13: (8, 11),
        14: (8, 10),
        15: (8, 9),
    }
    for gy, (x0, x1) in left_top_rows.items():
        for gx in range(x0, x1 + 1):
            paint_cell(gx, gy, WHITE)

    # Diagonal main bar from upper-right (17..20, 10) down-left to lower-left heel (8..11, 22)
    diag_rows = {
        10: (17, 20),
        11: (16, 19),
        12: (15, 18),
        13: (14, 17),
        14: (13, 16),
        15: (12, 15),
        16: (11, 14),
        17: (10, 13),
        18: (9, 13),
        19: (8, 12),
        20: (8, 11),
        21: (8, 11),
        22: (8, 11),
    }
    for gy, (x0, x1) in diag_rows.items():
        for gx in range(x0, x1 + 1):
            paint_cell(gx, gy, WHITE)

    # Lower-right kick leg branching cleanly down-right from waist with open notch above it
    leg_rows = {
        17: (14, 16),
        18: (15, 18),
        19: (16, 19),
        20: (17, 20),
        21: (18, 22),
        22: (19, 23),
    }
    for gy, (x0, x1) in leg_rows.items():
        for gx in range(x0, x1 + 1):
            paint_cell(gx, gy, WHITE)

    # 4) Vibrant orange 4-arm pixel sparkle '+' in upper-right quadrant (exact cross matching hero badge)
    sparkle = [
        (22, 5), (22, 6),
        (20, 7), (21, 7), (23, 7), (24, 7),
        (22, 8), (22, 9),
    ]
    for gx, gy in sparkle:
        paint_cell(gx, gy, ORANGE)

    if size == SIZE:
        return master
    return master.resize((size, size), Image.Resampling.LANCZOS)


def save_ico(master: Image.Image, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    frames = [master.resize(sz, Image.Resampling.LANCZOS) for sz in sizes]
    frames[-1].save(target, format="ICO", sizes=sizes, append_images=frames[:-1])


def main() -> None:
    emblem_trans = render_emblem(1024, transparent_outside=True)
    emblem_solid = render_emblem(1024, transparent_outside=False)

    # 1) Canonical solid logo for Store square assets + docs
    (ROOT / "assets").mkdir(exist_ok=True)
    emblem_solid.save(ROOT / "assets" / "kalki_logo.png", "PNG")

    # 2) Multi-frame transparent squircle .ico files
    ico_targets = [
        ROOT / "assets" / "kalki_icon.ico",
        ROOT / "app" / "assets" / "kalki_icon.ico",
        ROOT / "marketing" / "assets" / "kalki_icon.ico",
        ROOT / "marketing" / "favicon.ico",
        ROOT / "web" / "app" / "favicon.ico",
    ]
    for target in ico_targets:
        save_ico(emblem_trans, target)

    # 3) Web favicons & touch icons (symbol-only)
    emblem_trans.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "web" / "app" / "icon.png", "PNG")
    emblem_solid.resize((180, 180), Image.Resampling.LANCZOS).save(ROOT / "web" / "app" / "apple-icon.png", "PNG")

    # 4) Marketing Store square emblems (zero cropped wordmark)
    store_dir = ROOT / "marketing" / "store" / "logos"
    if store_dir.exists():
        emblem_solid.resize((300, 300), Image.Resampling.LANCZOS).save(store_dir / "tile_icon_300x300.png", "PNG")
        emblem_solid.resize((1080, 1080), Image.Resampling.LANCZOS).save(store_dir / "box_art_1080x1080.png", "PNG")
        emblem_solid.resize((2160, 2160), Image.Resampling.LANCZOS).save(store_dir / "box_art_2160x2160.png", "PNG")

    print("Brand assets generated cleanly.")


if __name__ == "__main__":
    main()
