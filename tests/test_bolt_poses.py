"""Bolt, the robot companion, draws every pose the app can ask for."""
import _isolation  # noqa: F401
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PET = ROOT / "desktop/src/renderer/src/pet"


def test_bolt_has_an_animation_for_every_pose():
    source = (PET / "Mascot.tsx").read_text(encoding="utf-8")
    declaration = source.split("export type Pose =", 1)[1].split("export function", 1)[0]
    poses = set(re.findall(r"'([^']+)'", declaration))
    bolt = (PET / "Bolt.tsx").read_text(encoding="utf-8")
    handled = set(re.findall(r"case '([^']+)':", bolt))
    assert len(poses) >= 40
    assert poses - handled == set()


def test_no_cat_left_in_the_companion():
    for name in ("PetWindow.tsx", "Bolt.tsx", "Mascot.tsx"):
        text = (PET / name).read_text(encoding="utf-8").lower()
        assert "whisker" not in text and "riff3d" not in text, name
    assert not (ROOT / "assets/companion/riff").exists()
