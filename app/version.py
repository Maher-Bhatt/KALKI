"""KALKI release version shared by runtime and tooling."""

APP_VERSION = "2.0.0"
PRERELEASE = "beta.10"
DISPLAY_VERSION = f"{APP_VERSION}-{PRERELEASE}" if PRERELEASE else APP_VERSION
VERSION = f"v{DISPLAY_VERSION}"
