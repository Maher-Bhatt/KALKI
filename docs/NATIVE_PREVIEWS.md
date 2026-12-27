# KALKI desktop previews

These Linux and macOS packages are test builds of the 2.5.0 desktop code. The published Windows installers are separate. Keep testing accounts and test data separate from your live profile.

## Choose one package

| Computer | Folder under dist/KALKI-2.5.0 | What to open |
| --- | --- | --- |
| Mac with an Apple chip | macOS/Apple-Silicon-arm64 | DMG |
| Mac with an Intel processor | macOS/Intel-x64 | DMG |
| Ubuntu or Debian on Intel or AMD 64-bit | Linux/x64 | DEB for a normal install |
| Other x86-64 Linux desktops | Linux/x64 | AppImage for a portable test |
| Windows 64-bit | Windows/Published-x64 | Existing released EXE or MSI |
| Windows Store package | Windows/Store | Separate local MSIX |

Each preview folder includes BUILD.txt with its source commit and test run. Verify the files first. Open Terminal in the folder and run **shasum -a 256 -c SHA256SUMS.txt** on macOS or **sha256sum -c SHA256SUMS.txt** on Linux. Stop if any file fails.

### Mac

Use About This Mac to check the chip. Open the matching disk image and drag KALKI to Applications. Eject the image and launch KALKI. The app is ad hoc signed for local testing. It has no Developer ID signature or Apple notarization. Gatekeeper may block downloaded copies. Keep system protection enabled. Record the exact warning for the next signed build. A successful test on the build machine does not prove that a downloaded copy passes Gatekeeper.

### Linux

Use one format at a time. On a Debian-based desktop with apt, open the downloaded folder and run:

    sudo apt install ./KALKI-2.5.0-preview-linux-amd64.deb
    kalki

Remove the installed package with **sudo apt remove kalki-desktop**. For a portable run, give the AppImage execute permission after copying it from Windows:

    chmod +x KALKI-2.5.0-preview-linux-x86_64.AppImage
    ./KALKI-2.5.0-preview-linux-x86_64.AppImage

If FUSE is unavailable, try the AppImage runtime's **--appimage-extract-and-run** option. Use a regular desktop user. Keep Chromium's sandbox enabled. Ubuntu 22.04 x64 is the build baseline. Other distributions and Wayland require separate checks.

## What to test next

1. Start with a fresh OS user. Check sign-in, browser handoff back to KALKI, onboarding, a language change and a relaunch. Try a second test account and check that its name and preferences stay separate.
2. Send a chat, create a note and a reminder, then quit from the tray and reopen. Check that data persists and the service exits on quit.
3. Try the microphone button, speech playback, mute, and cancel. Test permission denial and recovery. Global shortcuts depend on macOS Accessibility or Linux X11. On Wayland use the on-screen microphone.
4. Drag the pet, expand the notch, enter full screen, connect a second display, then suspend and resume. Check keyboard focus and scaling.
5. Test screen sharing and Copilot on disposable documents. Windows-specific automation, foreground detection, audio routing, registry controls and system integrations still need platform-specific validation or replacements. Do not rely on these previews for unattended tasks.
6. Check offline startup, reconnection, manual replacement with the next build and uninstall. These previews do not consume Windows updates.

Record OS version, chip, desktop session, package, last successful step and exact error. Remove account details, tokens, and private content from logs and screenshots.

## Rebuild and collect

The Native desktop previews workflow uses native hosts for Python 3.13, Node 24 and Electron. It checks the frozen server and listener, builds the application, launches it with fresh profiles, and expects both sign-in and authenticated local service readiness. The Mac job verifies the ad hoc signature and disk image, then launches from a read-only mount. Linux checks both extracted packages under Xvfb and the installed Debian package. This is a startup test. It does not cover real credentials, hardware or a complete desktop session.

The workflow encrypts the output for the public certificate in KALKI_PREVIEW_RECIPIENT. Keep the matching private key offline from GitHub. Collect each successful job within two days with an authenticated GitHub CLI, OpenSSL and Python 3.13. From the project root, supply the run number and the external folder containing recipient.pem and key.pem:

    python tools/collect_preview.py RUN_NUMBER linux-x64 KEY_DIRECTORY
    python tools/collect_preview.py RUN_NUMBER mac-arm64 KEY_DIRECTORY
    python tools/collect_preview.py RUN_NUMBER mac-x64 KEY_DIRECTORY

The collector checks the job result, exact package names and SHA-256 checksums. It refuses to overwrite existing preview folders. Keep the original package folder if you need a rollback. Never commit keys, personal settings or generated installers.

## Before public release

Provide a Developer ID signature and notarization for macOS, establish a signed Linux release channel and test the installed builds on actual devices. Confirm login links, data storage and platform permissions, including denial cases. Keep the Windows download and update channel separate.

References: [PyInstaller platform builds](https://pyinstaller.org/en/stable/), [Electron signing](https://www.electronjs.org/docs/latest/tutorial/code-signing), [electron-builder targets](https://www.electron.build/docs/targets/), [GitHub hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
