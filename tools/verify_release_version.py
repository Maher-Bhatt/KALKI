"""Reject release drafts at or below the latest stable release."""

import argparse
import re


def release_number(version: str, *, prerelease: bool) -> tuple[int, int, int]:
    component = r"(0|[1-9][0-9]*)"
    suffix = r"(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?" if prerelease else ""
    match = re.fullmatch(rf"v?{component}\.{component}\.{component}{suffix}(?:\+[0-9A-Za-z.-]+)?", version)
    if match is None:
        raise ValueError(f"Unrecognized release version: {version!r}.")
    major, minor, patch = match.groups()
    return int(major), int(minor), int(patch)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate")
    parser.add_argument("published")
    args = parser.parse_args()
    try:
        if release_number(args.candidate, prerelease=True) <= release_number(args.published, prerelease=False):
            raise ValueError(f"Candidate {args.candidate} must be newer than published {args.published}.")
    except ValueError as exc:
        parser.exit(1, f"Release version check failed: {exc}\n")
    print(f"Candidate {args.candidate} is newer than published {args.published}.")


if __name__ == "__main__":
    main()
