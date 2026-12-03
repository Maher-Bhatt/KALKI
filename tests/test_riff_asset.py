"""Validate the production Riff asset against the renderer's complete pose contract."""
import _isolation  # noqa: F401
import json
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_riff_glb_contains_every_supported_pose_and_accessory():
    raw = (ROOT / "assets/companion/riff/riff.glb").read_bytes()
    magic, version, size = struct.unpack_from("<III", raw)
    assert (magic, version, size) == (0x46546C67, 2, len(raw))
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20 + length])
    source = (ROOT / "desktop/src/renderer/src/pet/Mascot.tsx").read_text()
    declaration = source.split("export type Pose =", 1)[1].split("export function", 1)[0]
    poses = set(re.findall(r"'([^']+)'", declaration))
    animations = {clip["name"]: clip for clip in doc["animations"]}
    assert poses <= animations.keys()
    assert all(animations[pose]["channels"] for pose in poses)
    names = {node.get("name") for node in doc["nodes"]}
    assert {"Head", "Headphones", "WatchCase", "Hoodie", "Laptop", "Chair", "Tail"} <= names
    assert len(raw) < 2_000_000
    assert not any(image.get("uri", "").startswith("http") for image in doc.get("images", []))
