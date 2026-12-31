"""Encode Blender's transparent frames for screen blending. Requires FFmpeg with x264 and WebP."""

import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
out = root / "web/public/reel/tour"
out.mkdir(parents=True, exist_ok=True)
for name in sys.argv[1:] or ["bolt", "mic", "stack", "timer"]:
    frames = root / "build/tour-frames"
    for i in range(1, 73):
        if not (frames / f"{name}{i:04}.png").is_file():
            raise FileNotFoundError(f"Missing {name} frame {i}")
    source = [
        "ffmpeg",
        "-nostdin",
        "-y",
        "-v",
        "error",
        "-framerate",
        "24",
        "-start_number",
        "1",
        "-i",
        str(frames / f"{name}%04d.png"),
    ]
    subprocess.run(
        source
        + [
            "-frames:v",
            "1",
            "-c:v",
            "libwebp",
            "-quality",
            "88",
            str(out / f"{name}.webp"),
        ],
        check=True,
    )
    subprocess.run(
        source
        + [
            "-frames:v",
            "72",
            "-vf",
            "format=gbrap,premultiply=inplace=1,format=yuv420p",
            "-c:v",
            "libx264",
            "-crf",
            "18",
            "-preset",
            "slow",
            "-threads",
            "4",
            "-an",
            "-movflags",
            "+faststart",
            str(out / f"{name}.mp4"),
        ],
        check=True,
    )
