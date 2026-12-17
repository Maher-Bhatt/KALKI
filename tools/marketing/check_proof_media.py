"""Check durations and media streams for the four Windows proof clips and five Store screenshots."""

import argparse
import json
from pathlib import Path
import subprocess


def probe(path: Path, ffprobe: str) -> dict:
    result = subprocess.run(
        [
            ffprobe, "-v", "error", "-show_entries",
            "format=duration,format_name:stream=codec_type,codec_name,width,height",
            "-of", "json", str(path.resolve()),
        ],
        check=False,
        capture_output=True,
        text=True,
        timeout=30,
    )
    if result.returncode:
        raise ValueError(result.stderr.strip() or "ffprobe could not read the file")
    return json.loads(result.stdout)


def check_media(path: Path, ffprobe: str, target_seconds: int | None) -> str:
    data = probe(path, ffprobe)
    streams = data.get("streams", [])
    image = next((item for item in streams if item.get("codec_type") == "video"), {})
    width, height = image.get("width", 0), image.get("height", 0)
    if not width or not height:
        raise ValueError("missing readable image or video dimensions")
    if target_seconds is None:
        if image.get("codec_name") not in {"png", "mjpeg"}:
            raise ValueError("expected a PNG or JPEG screenshot")
        return f"{width}x{height}"

    media = data.get("format", {})
    if "mp4" not in media.get("format_name", "").split(","):
        raise ValueError("expected an MP4 video")
    seconds = float(media.get("duration", "nan"))
    if not target_seconds - 2 <= seconds <= target_seconds + 2:
        raise ValueError(f"{seconds:.1f}s duration differs from the {target_seconds}s target by more than 2s")
    if not any(item.get("codec_type") == "audio" for item in streams):
        raise ValueError("missing audio track for the spoken command")
    return f"{seconds:.1f}s, {width}x{height}, audio present"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffprobe", default="ffprobe", help="FFprobe program path")
    parser.add_argument("--hero", required=True, type=Path)
    parser.add_argument("--english", required=True, type=Path)
    parser.add_argument("--hinglish", required=True, type=Path)
    parser.add_argument("--music-notch", required=True, type=Path)
    parser.add_argument("screenshots", nargs=5, type=Path)
    args = parser.parse_args()
    clips = [(args.hero, 30), (args.english, 10), (args.hinglish, 10), (args.music_notch, 10)]
    files = [*clips, *((path, None) for path in args.screenshots)]
    if len({path.resolve() for path, _ in files}) != len(files):
        parser.error("each clip and screenshot must have its own file")

    failed = False
    for path, seconds in files:
        try:
            print(f"{path}: {check_media(path, args.ffprobe, seconds)}")
        except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
            print(f"{path}: {exc}")
            failed = True
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
