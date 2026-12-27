"""Build native test packages and launch a fresh profile from each package."""
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import tempfile
import time

DESKTOP = Path(__file__).resolve().parents[1] / "desktop"
OUT = DESKTOP / "dist" / "preview"
MAC = sys.platform == "darwin"


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def launch(exe):
    with tempfile.TemporaryDirectory() as home:
        log = Path(home) / "startup.log"
        env = dict(os.environ, HOME=home, KALKI_PREVIEW_DIAGNOSTICS="1", XDG_DATA_HOME=home + "/data", XDG_CONFIG_HOME=home + "/config")
        with log.open("w") as output:
            proc = subprocess.Popen([str(exe), "--user-data-dir=" + home + "/desktop"],
                                    env=env, stdout=output, stderr=subprocess.STDOUT)
        try:
            until = time.monotonic() + 70
            while time.monotonic() < until and proc.poll() is None:
                text = log.read_text(errors="replace")
                if "[kalki] service ready on port" in text and "[kalki] sign-in loaded" in text:
                    time.sleep(2)
                    if proc.poll() is None:
                        print("PASS: sign-in loaded and local engine authenticated.", flush=True)
                        return
                time.sleep(0.5)
            print("Engine profile created:", any(Path(home).rglob("api_token.txt")))
            print(log.read_text(errors="replace")[-3500:])
            raise RuntimeError("Packaged application did not finish startup")
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


def main():
    if sys.platform not in ("linux", "darwin"):
        raise SystemExit("A native macOS or Linux runner is required.")
    version = json.loads((DESKTOP / "package.json").read_text())["version"]
    arch = "arm64" if platform.machine() in ("arm64", "aarch64") else "x64"
    run("npm", "run", "build", cwd=DESKTOP)
    flags = ["--mac", "--dir"] if MAC else ["--linux", "AppImage", "deb"]
    run("npx", "--no-install", "electron-builder", "--config", "electron-builder.preview.cjs",
        *flags, "--publish", "never", cwd=DESKTOP)
    if MAC:
        app = next(OUT.glob("mac*/KALKI.app"))
        run("codesign", "--force", "--deep", "--sign", "-", str(app))
        run("codesign", "--verify", "--deep", "--strict", str(app))
        target = OUT / f"KALKI-{version}-preview-mac-{arch}.dmg"
        with tempfile.TemporaryDirectory() as staging:
            run("ditto", str(app), staging + "/KALKI.app")
            os.symlink("/Applications", staging + "/Applications")
            run("hdiutil", "create", "-ov", "-volname", "KALKI Preview", "-srcfolder", staging,
                "-format", "UDZO", str(target))
        run("hdiutil", "verify", str(target))
        with tempfile.TemporaryDirectory() as mount:
            run("hdiutil", "attach", "-readonly", "-nobrowse", "-mountpoint", mount, str(target))
            try:
                launch(Path(mount) / "KALKI.app/Contents/MacOS/KALKI")
            finally:
                run("hdiutil", "detach", mount)
    else:
        deb = next(OUT.glob("*.deb"))
        image = next(OUT.glob("*.AppImage"))
        with tempfile.TemporaryDirectory() as folder:
            run("dpkg-deb", "--extract", str(deb), folder)
            launch(next(Path(folder).glob("opt/*/kalki")))
            run(str(image), "--appimage-extract", cwd=folder, stdout=subprocess.DEVNULL)
            launch(Path(folder) / "squashfs-root" / "AppRun")


if __name__ == "__main__":
    main()
