"""Verify electron-updater metadata against the Windows installers it references."""

import argparse
from base64 import b64encode
from hashlib import file_digest
from pathlib import Path

import yaml


class MetadataLoader(yaml.SafeLoader):
    """Reject duplicate fields instead of letting different YAML readers disagree."""

    def construct_mapping(self, node, deep=False):
        result = super().construct_mapping(node, deep=deep)
        if len(result) != len(node.value):
            raise ValueError("Duplicate updater metadata field")
        return result


def verify(directory: Path, version: str, channel: str, staging_percentage: int) -> None:
    installer_name = f"KALKI-{version}-win-x64.exe"
    allowed_files = {installer_name, f"KALKI-{version}-win-x64.msi"}
    hashes: dict[str, str] = {}
    for name in dict.fromkeys((f"{channel}.yml", "latest.yml")):
        metadata_file = directory / name
        if name == "latest.yml" and channel != "latest" and not metadata_file.exists():
            continue
        metadata = yaml.load(metadata_file.read_text(encoding="utf-8"), Loader=MetadataLoader)
        if not isinstance(metadata, dict) or metadata.get("version") != version:
            raise ValueError(f"{name} has an unexpected version")
        if type(metadata.get("stagingPercentage")) is not int or metadata["stagingPercentage"] != staging_percentage:
            raise ValueError(f"{name} has an unexpected staging percentage")

        files = metadata.get("files")
        if not isinstance(files, list) or not files:
            raise ValueError(f"{name} has no updater files")
        seen = set()
        for item in files:
            filename = item.get("url") if isinstance(item, dict) else None
            if not isinstance(filename, str) or filename not in allowed_files or filename in seen:
                raise ValueError(f"{name} contains an unexpected or duplicate installer reference")
            seen.add(filename)
            installer = directory / filename
            if filename not in hashes:
                with installer.open("rb") as source:
                    hashes[filename] = b64encode(file_digest(source, "sha512").digest()).decode("ascii")
            if (item.get("sha512") != hashes[filename] or type(item.get("size")) is not int
                    or item["size"] != installer.stat().st_size):
                raise ValueError(f"{name} hash or size does not match {filename}")

        if (
            installer_name not in seen
            or metadata.get("path") != installer_name
            or metadata.get("sha512") != hashes[installer_name]
        ):
            raise ValueError(f"{name} has an invalid primary installer")
        print(f"{name}: verified installer hashes and {staging_percentage}% staging")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--staging-percentage", required=True, type=int, choices=range(1, 101), metavar="1-100")
    args = parser.parse_args()
    try:
        verify(args.directory, args.version, args.channel, args.staging_percentage)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        parser.exit(1, f"Updater metadata verification failed: {exc}\n")


if __name__ == "__main__":
    main()
