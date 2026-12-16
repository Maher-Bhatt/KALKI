"""Locate Standard Windows Calculator keys when WinUI exposes no button tree."""

KEYS = (
    ("%", "ce", "c", "backspace"),
    ("reciprocal", "square", "square root", "/"),
    ("7", "8", "9", "*"),
    ("4", "5", "6", "-"),
    ("1", "2", "3", "+"),
    ("sign", "0", ".", "="),
)
ALIASES = {
    "plus": "+", "add": "+", "minus": "-", "subtract": "-", "−": "-",
    "times": "*", "multiply": "*", "×": "*", "divide": "/", "÷": "/",
    "equal": "=", "equals": "=", "decimal": ".", "point": ".",
    "clear": "c", "clear entry": "ce", "percent": "%",
    **{name: str(i) for i, name in enumerate("zero one two three four five six seven eight nine".split())},
}


def _edges(line):
    # A button outline can produce several consecutive edges. Keep one centre per seam.
    groups = []
    for i in range(1, len(line)):
        if abs(line[i] - line[i - 1]) >= 10:
            if not groups or i - groups[-1][-1] > 6:
                groups.append([])
            groups[-1].append(i)
    return [(g[0] + g[-1]) / 2 for g in groups]


def _axis(line, center, before, after):
    edges = _edges(line)
    left = [x for x in edges if x < center]
    right = [x for x in edges if x > center]
    if len(left) < before or len(right) < after:
        return None
    grid = left[-before:] + right[:after]
    step = (grid[-1] - grid[0]) / (len(grid) - 1)
    if step < 25 or abs((grid[before - 1] + grid[before]) / 2 - center) > step * .13:
        return None
    if any(abs(b - a - step) > step * .13 for a, b in zip(grid, grid[1:])):
        return None
    return grid


def keypad_box(img, words, query):
    """Require unique Calculator, Standard and CE anchors and a measured 4 by 6 grid."""
    key = query.lower().strip()
    key = ALIASES.get(key, key)
    pos = next(((r, row.index(key)) for r, row in enumerate(KEYS) if key in row), None)
    if pos is None:
        return None
    anchors = [[w for w in words if w.text.lower() == name] for name in ("calculator", "standard", "ce")]
    if any(len(items) != 1 for items in anchors):
        return None
    title, mode, clear = [items[0] for items in anchors]
    if not title.y < mode.y < clear.y or clear.h < 5:
        return None
    gray = img.convert("L")
    width, height = gray.size
    cx, cy = clear.x + clear.w / 2, clear.y + clear.h / 2
    sy = int(cy - clear.h * 1.55)
    if not 0 <= sy < height:
        return None
    xs = _axis(gray.crop((0, sy, width, sy + 1)).tobytes(), cx, 2, 3)
    if not xs or not all(xs[0] <= w.x < xs[2] for w in (title, mode)):
        return None
    # Independently measure both sides to reject truncated, overlapped or different layouts.
    columns = [int(xs[i] + (xs[i + 1] - xs[i]) * .24) for i in (0, 2)]
    grids = [_axis(gray.crop((x, 0, x + 1, height)).tobytes(), cy, 1, 6) for x in columns]
    ys, other = grids
    if not ys or not other or any(abs(a - b) > 4 for a, b in zip(ys, other)):
        return None
    r, c = pos
    return [round(1000 * ys[r] / height), round(1000 * xs[c] / width),
            round(1000 * ys[r + 1] / height), round(1000 * xs[c + 1] / width)]
