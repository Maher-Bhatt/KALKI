"""Verify the file inventory, checksums and SBOMs of a downloaded Windows bundle."""

import argparse
from base64 import b64decode
from hashlib import file_digest
import json
from pathlib import Path
import re

CHECKSUM_LINE = re.compile(r"([0-9a-f]{64})  ([A-Za-z0-9][A-Za-z0-9._-]*)")
MANIFEST = "SHA256SUMS.txt"
SBOMS = ("SBOM-python.cdx.json", "SBOM-desktop.cdx.json")


ROOT = Path(__file__).resolve().parents[1]


def _package_name(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name.lower())


def verify_python_inventory(components: list, lock: Path) -> None:
    expected = set()
    for line in lock.read_text(encoding="utf-8").splitlines():
        requirement = line.partition("#")[0].partition(";")[0].strip()
        if not requirement:
            continue
        name, separator, version = requirement.partition("==")
        if not separator or not name or not version:
            raise ValueError(f"Expected an exact Python dependency pin: {requirement}")
        expected.add((_package_name(name.strip()), version.strip()))

    actual = set()
    for item in components:
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) for k in ("name", "version")):
            raise ValueError("Malformed Python SBOM component.")
        actual.add((_package_name(item["name"]), item["version"]))
    if actual != expected:
        raise ValueError(f"Python SBOM differs from lock. Missing {sorted(expected - actual)}, extra {sorted(actual - expected)}.")


def verify_desktop_inventory(document: dict, lock: Path, version: str) -> None:
    packages = json.loads(lock.read_text(encoding="utf-8"))["packages"]
    metadata = document.get("metadata")
    root = metadata.get("component") if isinstance(metadata, dict) else None
    if not isinstance(root, dict) or root.get("version") != version or packages[""]["version"] != version:
        raise ValueError("Desktop SBOM or lock has an unexpected application version.")

    expected = {}
    for path, package in packages.items():
        if not path:
            continue
        name = package.get("name", path.rsplit("node_modules/", 1)[-1])
        key = (name, package["version"])
        # npm collapses repeated installations of the same package and version.
        expected.setdefault(key, None)
        if integrity := package.get("integrity"):
            algorithm, _, value = integrity.partition("-")
            if algorithm != "sha512":
                raise ValueError(f"Unsupported lock integrity for {name}.")
            digest = b64decode(value, validate=True)
            if len(digest) != 64 or expected[key] not in (None, digest.hex()):
                raise ValueError(f"Invalid or conflicting lock integrity for {name}.")
            expected[key] = digest.hex()

    seen = set()
    for item in document["components"]:
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) for k in ("name", "version")):
            raise ValueError("Malformed desktop SBOM component.")
        key = (item["name"], item["version"])
        if key in seen or key not in expected:
            raise ValueError(f"Duplicate or unexpected desktop component: {key}.")
        seen.add(key)
        if expected[key] is not None:
            hashes = item.get("hashes")
            if not isinstance(hashes, list) or [
                h.get("content") for h in hashes if isinstance(h, dict) and h.get("alg") == "SHA-512"
            ] != [expected[key]]:
                raise ValueError(f"Desktop SBOM integrity mismatch for {key}.")
    if missing := expected.keys() - seen:
        raise ValueError(f"Missing desktop components: {sorted(missing)}.")


def verify(directory: Path, version: str, channel: str) -> None:
    base = f"KALKI-{version}-win-x64"
    required = {f"{base}.{suffix}" for suffix in ("exe", "msi", "exe.blockmap")}
    required.update({f"{base}-unsigned.msix", f"{channel}.yml", *SBOMS})

    checksums = {}
    for line in (directory / MANIFEST).read_text(encoding="ascii").splitlines():
        match = CHECKSUM_LINE.fullmatch(line)
        if match is None:
            raise ValueError("Invalid SHA-256 manifest entry.")
        digest, filename = match.groups()
        if filename in checksums:
            raise ValueError(f"Duplicate checksum for {filename}.")
        checksums[filename] = digest

    files = set()
    for path in directory.iterdir():
        if not path.is_file() or path.is_symlink():
            raise ValueError(f"Unexpected release bundle entry: {path.name}.")
        if path.name != MANIFEST:
            files.add(path.name)

    if missing := required - files:
        raise ValueError(f"Missing required files: {', '.join(sorted(missing))}.")
    # The staging workflow may also include latest.yml for a prerelease.
    if extra := files - required - {"latest.yml"}:
        raise ValueError(f"Unexpected release files: {', '.join(sorted(extra))}.")
    if files != checksums.keys():
        raise ValueError("The downloaded bundle and checksum manifest list different files.")

    for filename, expected in checksums.items():
        if (directory / filename).stat().st_size == 0:
            raise ValueError(f"Empty release file: {filename}.")
        with (directory / filename).open("rb") as source:
            if file_digest(source, "sha256").hexdigest() != expected:
                raise ValueError(f"SHA-256 mismatch for {filename}.")

    for filename in SBOMS:
        document = json.loads((directory / filename).read_text(encoding="utf-8-sig"))
        if (
            not isinstance(document, dict)
            or document.get("bomFormat") != "CycloneDX"
            or not isinstance(document.get("components"), list)
            or not document["components"]
        ):
            raise ValueError(f"{filename} is missing its CycloneDX component inventory.")

        if filename == "SBOM-python.cdx.json":
            verify_python_inventory(document["components"], ROOT / "app" / "requirements.lock.txt")
        else:
            verify_desktop_inventory(document, ROOT / "desktop" / "package-lock.json", version)

    print(f"Verified {len(files)} release files, including both SBOMs.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--channel", required=True)
    args = parser.parse_args()
    try:
        verify(args.directory, args.version, args.channel)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Release bundle verification failed: {exc}\n")


if __name__ == "__main__":
    main()
