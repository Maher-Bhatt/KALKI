"""Generate KALKI's canonical 3D Sentinel source asset (.glb) and supersampled 2D sprite atlas.

Outputs:
- assets/companion/kalki_sentinel.glb  (spec-compliant glTF 2.0 binary 3D model with PBR materials)
- desktop/src/renderer/src/assets/companion_atlas.png  (1024x512 RGBA sprite sheet, 8 frames @ 256x256)
- desktop/src/renderer/src/assets/companion_atlas.json (frame coordinates & canonical pose metadata)
"""

from __future__ import annotations

import json
import math
import struct
from dataclasses import dataclass
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
GLB_OUT = ROOT / "assets" / "companion" / "kalki_sentinel.glb"
ATLAS_PNG = ROOT / "desktop" / "src" / "renderer" / "src" / "assets" / "companion_atlas.png"
ATLAS_JSON = ROOT / "desktop" / "src" / "renderer" / "src" / "assets" / "companion_atlas.json"

POSES = ["idle", "listen", "think", "speak", "annoyed", "rage", "sleep", "smirk"]


@dataclass
class BoxMesh:
    name: str
    center: tuple[float, float, float]
    size: tuple[float, float, float]
    material_idx: int
    base_rgba: tuple[float, float, float, float]


def _sentinel_boxes() -> list[BoxMesh]:
    """Canonical Chibi Sentinel robot assembly (shared between .glb export & atlas renderer)."""
    pearl = (0.957, 0.941, 0.910, 1.0)    # #F4F0E8 pearl ceramic
    obsidian = (0.063, 0.063, 0.078, 1.0) # #101014 OLED visor
    ember = (0.976, 0.451, 0.086, 1.0)    # #F97316 warm ember accent
    slate = (0.149, 0.149, 0.176, 1.0)    # #26262D articulated joints/trim
    return [
        # Torso & chest core
        BoxMesh("TorsoChassis", (0.0, 0.14, 0.0), (0.68, 0.48, 0.46), 0, pearl),
        BoxMesh("ChestBadge", (0.0, 0.16, 0.235), (0.18, 0.14, 0.03), 2, ember),
        # Head helmet + rounded cheek plates
        BoxMesh("SentinelHead", (0.0, 0.68, 0.0), (0.94, 0.64, 0.62), 0, pearl),
        # Visor glass & glowing pixel eyes cleanly separated along Z
        BoxMesh("VisorGlass", (0.0, 0.68, 0.285), (0.76, 0.44, 0.05), 1, obsidian),
        # Ear-cup headphones & glowing amber rings
        BoxMesh("EarCupLeft", (-0.51, 0.68, 0.0), (0.12, 0.34, 0.34), 3, slate),
        BoxMesh("EarCupRight", (0.51, 0.68, 0.0), (0.12, 0.34, 0.34), 3, slate),
        BoxMesh("EarRingLeft", (-0.575, 0.68, 0.0), (0.03, 0.20, 0.20), 2, ember),
        BoxMesh("EarRingRight", (0.575, 0.68, 0.0), (0.03, 0.20, 0.20), 2, ember),
        # Top antenna stem & beacon tip
        BoxMesh("AntennaStem", (0.0, 1.06, -0.02), (0.06, 0.16, 0.06), 3, slate),
        BoxMesh("AntennaTip", (0.0, 1.18, -0.02), (0.12, 0.12, 0.12), 2, ember),
        # Articulated arms & boots
        BoxMesh("ArmLeft", (-0.44, 0.14, 0.03), (0.18, 0.38, 0.20), 0, pearl),
        BoxMesh("ArmRight", (0.44, 0.14, 0.03), (0.18, 0.38, 0.20), 0, pearl),
        BoxMesh("BootLeft", (-0.18, -0.20, 0.04), (0.24, 0.20, 0.30), 3, slate),
        BoxMesh("BootRight", (0.18, -0.20, 0.04), (0.24, 0.20, 0.30), 3, slate),
        # Visor glowing pixel eyes well proud of obsidian glass plane
        BoxMesh("EyeLeft", (-0.16, 0.70, 0.345), (0.13, 0.15, 0.03), 2, ember),
        BoxMesh("EyeRight", (0.16, 0.70, 0.345), (0.13, 0.15, 0.03), 2, ember),
    ]


def _box_geometry(center: tuple[float, float, float], size: tuple[float, float, float]):
    cx, cy, cz = center
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    # 6 faces x 4 vertices each so normals remain crisp flat-faceted sentinel ceramic
    faces = [
        ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
        ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
        ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
        ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
        ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
        ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
    ]
    positions: list[tuple[float, float, float]] = []
    normals: list[tuple[float, float, float]] = []
    indices: list[int] = []
    for nrm, corners in faces:
        base = len(positions)
        for vx, vy, vz in corners:
            positions.append((cx + vx, cy + vy, cz + vz))
            normals.append(nrm)
        indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])
    return positions, normals, indices


def build_glb(path: Path) -> None:
    """Serialize _sentinel_boxes() into a valid glTF 2.0 binary (.glb) asset."""
    boxes = _sentinel_boxes()
    bin_buf = bytearray()
    buffer_views: list[dict] = []
    accessors: list[dict] = []
    meshes: list[dict] = []
    nodes: list[dict] = []

    def append_bytes(raw: bytes, target: int) -> int:
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        offset = len(bin_buf)
        bin_buf.extend(raw)
        view_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": len(raw),
            "target": target,
        })
        return view_idx

    for idx, box in enumerate(boxes):
        pos, nrm, tris = _box_geometry(box.center, box.size)
        pos_raw = b"".join(struct.pack("<3f", *p) for p in pos)
        nrm_raw = b"".join(struct.pack("<3f", *n) for n in nrm)
        idx_raw = b"".join(struct.pack("<H", i) for i in tris)

        pos_bv = append_bytes(pos_raw, 34962)
        nrm_bv = append_bytes(nrm_raw, 34962)
        idx_bv = append_bytes(idx_raw, 34963)

        min_xyz = [min(p[k] for p in pos) for k in range(3)]
        max_xyz = [max(p[k] for p in pos) for k in range(3)]

        pos_acc = len(accessors)
        accessors.append({
            "bufferView": pos_bv,
            "componentType": 5126,
            "count": len(pos),
            "type": "VEC3",
            "min": min_xyz,
            "max": max_xyz,
        })
        nrm_acc = len(accessors)
        accessors.append({
            "bufferView": nrm_bv,
            "componentType": 5126,
            "count": len(nrm),
            "type": "VEC3",
        })
        idx_acc = len(accessors)
        accessors.append({
            "bufferView": idx_bv,
            "componentType": 5123,
            "count": len(tris),
            "type": "SCALAR",
            "min": [0],
            "max": [len(pos) - 1],
        })

        meshes.append({
            "name": box.name,
            "primitives": [{
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc},
                "indices": idx_acc,
                "material": box.material_idx,
            }],
        })
        nodes.append({"name": box.name, "mesh": idx})

    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)

    gltf = {
        "asset": {"version": "2.0", "generator": "KALKI Companion Asset Pipeline"},
        "scene": 0,
        "scenes": [{"name": "KalkiSentinelScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": [
            {
                "name": "PearlCeramic",
                "pbrMetallicRoughness": {"baseColorFactor": [0.957, 0.941, 0.910, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.35},
            },
            {
                "name": "ObsidianGlass",
                "pbrMetallicRoughness": {"baseColorFactor": [0.063, 0.063, 0.078, 1.0], "metallicFactor": 0.20, "roughnessFactor": 0.14},
            },
            {
                "name": "EmberGlow",
                "pbrMetallicRoughness": {"baseColorFactor": [0.976, 0.451, 0.086, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.3},
                "emissiveFactor": [0.95, 0.38, 0.05],
            },
            {
                "name": "TrimSlate",
                "pbrMetallicRoughness": {"baseColorFactor": [0.149, 0.149, 0.176, 1.0], "metallicFactor": 0.35, "roughnessFactor": 0.5},
            },
        ],
        "buffers": [{"byteLength": len(bin_buf)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    json_chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    bin_chunk = struct.pack("<II", len(bin_buf), 0x004E4942) + bytes(bin_buf)

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + json_chunk + bin_chunk)


def _rot(p: tuple[float, float, float], yaw: float, pitch: float) -> tuple[float, float, float]:
    x, y, z = p
    cy, sy = math.cos(yaw), math.sin(yaw)
    x1 = x * cy + z * sy
    z1 = -x * sy + z * cy
    cp, sp = math.cos(pitch), math.sin(pitch)
    y2 = y * cp - z1 * sp
    z2 = y * sp + z1 * cp
    return x1, y2, z2


def render_pose_frame(pose: str, size: int = 256) -> Image.Image:
    """Render a supersampled shaded 3D pose frame cleanly matching the .glb geometry."""
    ss = size * 2
    img = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    yaw_map = {"idle": -0.22, "listen": 0.18, "think": -0.36, "speak": -0.10, "annoyed": -0.14, "rage": 0.0, "sleep": -0.26, "smirk": -0.28}
    pitch_map = {"idle": 0.16, "listen": 0.12, "think": 0.24, "speak": 0.14, "annoyed": 0.20, "rage": 0.08, "sleep": 0.30, "smirk": 0.15}
    yaw = yaw_map.get(pose, -0.22)
    pitch = pitch_map.get(pose, 0.16)

    boxes = _sentinel_boxes()
    eye_color = (239, 68, 68, 255) if pose == "rage" else (251, 146, 60, 255) if pose == "annoyed" else (56, 189, 248, 255) if pose == "think" else (249, 115, 22, 255)

    # Pose micro-transforms cleanly synced with 3D model hierarchy
    def xform(box: BoxMesh, p: tuple[float, float, float]) -> tuple[float, float, float]:
        x, y, z = p
        if pose == "sleep" and "Head" in box.name or ("Visor" in box.name and pose == "sleep") or ("Eye" in box.name and pose == "sleep"):
            y -= 0.08
        if pose == "listen" and box.name == "SentinelHead":
            x += 0.02
        if pose == "rage" and box.name in ("ArmLeft", "ArmRight"):
            y += 0.14
        return _rot((x, y, z), yaw, pitch)

    scale = ss * 0.42
    cx0, cy0 = ss * 0.5, ss * 0.64
    light_dir = (0.38, 0.72, 0.58)
    l_len = math.sqrt(sum(c * c for c in light_dir))
    lx, ly, lz = [c / l_len for c in light_dir]

    # Collect visible camera-facing quads & painter-sort back-to-front cleanly
    quads: list[tuple[float, list[tuple[float, float]], tuple[int, int, int, int]]] = []
    for box in boxes:
        if pose == "sleep" and box.name in ("EyeLeft", "EyeRight"):
            continue
        pos, _, tris = _box_geometry(box.center, box.size)
        for i in range(0, len(tris), 6):
            verts = [pos[tris[i]], pos[tris[i] + 1], pos[tris[i] + 2], pos[tris[i] + 3]]
            rv = [xform(box, v) for v in verts]
            ax, ay, az = rv[1][0] - rv[0][0], rv[1][1] - rv[0][1], rv[1][2] - rv[0][2]
            bx, by, bz = rv[2][0] - rv[0][0], rv[2][1] - rv[0][1], rv[2][2] - rv[0][2]
            nx, ny, nz = ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx
            n_len = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            nx, ny, nz = nx / n_len, ny / n_len, nz / n_len
            if nz <= 0.02:
                continue
            avg_z = sum(v[2] for v in rv) * 0.25 + (0.08 if "Eye" in box.name or "ChestBadge" in box.name else 0.0)
            shade = 0.56 + 0.44 * max(0.0, nx * lx + ny * ly + nz * lz)
            if box.material_idx == 2:
                col = eye_color if ("Eye" in box.name or pose == "rage") else (249, 115, 22, 255)
            else:
                r, g, b, a = box.base_rgba
                col = (min(255, int(r * 255 * shade)), min(255, int(g * 255 * shade)), min(255, int(b * 255 * shade)), 255)
            poly = [(cx0 + v[0] * scale, cy0 - v[1] * scale) for v in rv]
            quads.append((avg_z, poly, col))

    quads.sort(key=lambda item: item[0])
    for _, poly, col in quads:
        draw.polygon(poly, fill=col)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    build_glb(GLB_OUT)
    cols, rows = 4, 2
    frame_size = 256
    atlas = Image.new("RGBA", (cols * frame_size, rows * frame_size), (0, 0, 0, 0))
    frames_meta: dict[str, dict] = {}
    for idx, pose in enumerate(POSES):
        col = idx % cols
        row = idx // cols
        x, y = col * frame_size, row * frame_size
        atlas.paste(render_pose_frame(pose, frame_size), (x, y))
        frames_meta[pose] = {"x": x, "y": y, "w": frame_size, "h": frame_size}

    ATLAS_PNG.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(ATLAS_PNG, "PNG")
    ATLAS_JSON.write_text(json.dumps({
        "model": "assets/companion/kalki_sentinel.glb",
        "frameWidth": frame_size,
        "frameHeight": frame_size,
        "atlasWidth": cols * frame_size,
        "atlasHeight": rows * frame_size,
        "frames": frames_meta,
    }, indent=2), encoding="utf-8")
    print(f"Built {GLB_OUT} ({GLB_OUT.stat().st_size} bytes) + {ATLAS_PNG} ({len(POSES)} poses)")


if __name__ == "__main__":
    main()
