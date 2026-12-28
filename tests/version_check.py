"""Fails if release version strings drift apart (`app/version.py` & `desktop/package.json` are truth)."""
import json
import pathlib
import re
import sys
from xml.etree import ElementTree

R = pathlib.Path(__file__).resolve().parent.parent
vtxt = (R / "app/version.py").read_text(encoding="utf-8")
app_ver = re.search(r'APP_VERSION\s*=\s*"([^"]+)"', vtxt).group(1)
pre_match = re.search(r'PRERELEASE\s*=\s*"([^"]*)"', vtxt)
pre = pre_match.group(1) if pre_match else ""
display_ver = f"{app_ver}-{pre}" if pre else app_ver
pre_num = (re.search(r"(\d+)$", pre).group(1) if pre and re.search(r"(\d+)$", pre) else "0")

pkg_ver = json.loads((R / "desktop/package.json").read_text(encoding="utf-8"))["version"]
lock = json.loads((R / "desktop/package-lock.json").read_text(encoding="utf-8"))
manifest = ElementTree.parse(R / "microsoft_store/AppxManifest.xml")
identity = manifest.find("{http://schemas.microsoft.com/appx/manifest/foundation/windows10}Identity")

checks = {
    "desktop/package.json": (pkg_ver == display_ver),
    "desktop/package-lock.json": lock.get("version") == display_ver and lock["packages"][""].get("version") == display_ver,
    "AppxManifest.xml": identity is not None and identity.get("Version") == f"{app_ver}.{pre_num}",
    "file_version_info.txt": bool(
        re.search(rf"'FileVersion', '{re.escape(display_ver)}'", (R / "app/build_tools/file_version_info.txt").read_text(encoding="utf-8"))
    ),
}
# Prerelease builds can leave the public website on the stable download.
if not pre:
    site = (R / "web/lib/site.ts").read_text(encoding="utf-8")
    site_version = re.search(r'^\s*version:\s*"([^"]+)"', site, re.MULTILINE)
    checks["web/lib/site.ts"] = site_version is not None and site_version.group(1) == display_ver

iss_path = R / "app/build_tools/installer.iss"
if iss_path.exists():
    checks["installer.iss"] = bool(
        re.search(rf'MyAppVersion "{re.escape(display_ver)}"', iss_path.read_text(encoding="utf-8"))
    )
bad = [k for k, ok in checks.items() if not ok]
print(f"version.py = {display_ver} (MSIX {app_ver}.{pre_num})")
if bad:
    print("MISMATCH:", ", ".join(bad))
    sys.exit(1)
print("all release files match")
