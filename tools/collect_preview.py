"""Recover a successful native preview build with the local recipient key."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
TARGETS = {
    "mac-arm64": ("macOS/Apple-Silicon-arm64", ("dmg",)),
    "mac-x64": ("macOS/Intel-x64", ("dmg",)),
    "linux-x64": ("Linux/x64", ("AppImage", "deb")),
}


def digest(file):
    with file.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def recover(archive, folder, names):
    with tarfile.open(archive, "r:") as tar:
        members = tar.getmembers()
        expected = {*names, "SHA256SUMS.txt"}
        if len(members) != len(expected) or {item.name for item in members} != expected:
            raise ValueError("Unexpected archive members")
        for item in members:
            if not item.isfile() or item.size <= 0 or item.size > 2_000_000_000:
                raise ValueError("Unexpected member type or size")
            with tar.extractfile(item) as data, (folder / item.name).open("xb") as out:
                shutil.copyfileobj(data, out)
    expected_lines = sorted(f"{digest(folder / name)}  {name}" for name in names)
    if sorted((folder / "SHA256SUMS.txt").read_text().splitlines()) != expected_lines:
        raise ValueError("Package checksum mismatch")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=int)
    parser.add_argument("platform", choices=TARGETS)
    parser.add_argument("keys", type=Path, help="Directory with recipient.pem and key.pem")
    args = parser.parse_args()
    version = json.loads((ROOT / "desktop/package.json").read_text())["version"]
    subdir, extensions = TARGETS[args.platform]
    suffix = {"deb": "linux-amd64", "AppImage": "linux-x86_64"}
    names = [f"KALKI-{version}-preview-{suffix.get(ext, args.platform)}.{ext}" for ext in extensions]
    dest = ROOT / "dist" / f"KALKI-{version}" / subdir
    if dest.exists():
        raise FileExistsError(f"Keep previous previews separate before collecting again: {dest}")
    info = json.loads(subprocess.check_output([
        "gh", "run", "view", str(args.run), "--json", "workflowName,jobs,headSha,url"
    ], cwd=ROOT))
    if info["workflowName"] != "Native desktop previews" or not any(
        job["name"] == "Test " + args.platform and job["conclusion"] == "success"
        for job in info["jobs"]
    ):
        raise ValueError("Expected a successful native packaging job")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        staging = Path(tmp) / "verified"
        staging.mkdir()
        subprocess.run(["gh", "run", "download", str(args.run), "-n", "preview-" + args.platform,
                        "-D", tmp], cwd=ROOT, check=True)
        archive = Path(tmp) / "packages.tar"
        subprocess.run(["openssl", "cms", "-decrypt", "-binary", "-inform", "DER",
                        "-in", Path(tmp) / "preview.cms", "-recip", args.keys / "recipient.pem",
                        "-inkey", args.keys / "key.pem", "-out", archive], check=True)
        recover(archive, staging, names)
        (staging / "BUILD.txt").write_text(
            f"Preview only\nSource {info['headSha']}\nTests {info['url']}\n", encoding="utf-8")
        staging.rename(dest)
    print("Verified", dest)


if __name__ == "__main__":
    main()
