# Install KALKI

[Choose your platform](https://www.getkalki.xyz/download) · [Verify a download](https://github.com/Maher-Bhatt/kalki-releases/blob/main/INSTALL.md) · [Troubleshooting](#troubleshooting) · [Development](#development-on-windows)

## Windows

Use Windows 10 22H2 or Windows 11 on x64. Allow extra disk space for the installer and extracted files. A microphone is required for voice input. On PCs with 8 GB of RAM or less, check Low-End PC Mode in Settings.

| Channel | How to install |
| --- | --- |
| [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) | Choose **Install**, then open KALKI from Start. The Store signs and updates the package separately. |
| [Standalone EXE](https://www.getkalki.xyz/download#windows) | Choose the EXE for a personal PC. Check its SHA-256 value and follow the setup wizard. |
| [MSI](https://www.getkalki.xyz/download#windows) | Choose MSI for a managed installation. Verify this file against the MSI entry. |

The standalone Windows installers are unsigned. In PowerShell, open the folder containing your file and run the matching command.

```powershell
Get-FileHash .\KALKI-2.5.1-win-x64.exe -Algorithm SHA256
Get-FileHash .\KALKI-2.5.1-win-x64.msi -Algorithm SHA256
```

Compare all 64 characters to [SHA256SUMS.txt for 2.5.1](https://github.com/Maher-Bhatt/kalki-releases/releases/download/v2.5.1/SHA256SUMS.txt). If they differ, stop and download the file again. If Windows blocks installation, use the Store. The unsigned MSIX is for [Partner Center](microsoft_store/docs/README.md).

## Mac and Linux

[Mac](https://www.getkalki.xyz/download/macos) has separate Apple Silicon and Intel disk images. [Linux](https://www.getkalki.xyz/download/linux) has an x86-64 DEB and AppImage. Both platforms are public betas with manual updates. Review [verification steps and platform limitations](docs/NATIVE_PREVIEWS.md) before opening the package.

## First session

1. Launch KALKI and sign in through the browser. Allow the browser to open the KALKI link. A new account receives a three-day Ultra trial.
2. Choose your name, language, theme and voice. Set a talk key and choose a microphone. Allow microphone access when prompted.
3. Hold the talk key, say “Open Calculator” and release. Try a timer and look for the countdown in the notch.
4. Reopen **What’s New** from Help Centre for the feature tour. To use Live Copilot on Pro or Ultra, [review screen sharing and session controls](https://www.getkalki.xyz/live-copilot).

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Sign-in returns to the wrong account | Check the account in the browser before allowing the handoff. Sign out and repeat with the intended profile. |
| Microphone is silent | In Windows microphone privacy settings, enable microphone access and allow desktop apps. Check **Settings → Voice**, select the default input and retry. On Wayland, use the on-screen microphone. |
| Talk key is missed | Try another shortcut in Voice settings and test in a regular window. Elevated applications can block hotkeys. |
| Voice sounds different | Check your connection, output device, volume and selected voice engine. Neural HD uses an online service. A local voice may take over when it is unavailable. |
| Notch stays hidden | Leave fullscreen, check notch settings and move the pointer to the top edge. For missing media, start playback in a supported player. |

[Contact support](https://www.getkalki.xyz/support) with the platform, version, installer type and steps to reproduce. Omit private documents, access tokens and callback URLs.

## Development on Windows

With repository access, open PowerShell at the checkout root. Use Python 3.13 x64, Node.js 24 and npm. Use a separate test profile. Keep personal API keys out of builds.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r app/requirements.txt -c app/requirements.lock.txt -r requirements-dev.txt
if (!(Test-Path app/config.py)) { Copy-Item app/config.example.py app/config.py }
npm --prefix desktop ci
npm --prefix desktop run dev
```

Electron starts the local FastAPI service. See [desktop development](desktop/README.md), [isolated test helpers](tools/dev/README.md) and [website setup](web/README.md). Optional Piper voices for source runs use `app/requirements-piper.txt` and a matching ONNX model and JSON configuration. Piper is excluded from the standard bundle.

### Run checks

```powershell
.\.venv\Scripts\python.exe tests/version_check.py
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m pytest --tb=short
node tools/sync-workshop.mjs --check
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix desktop audit --include=dev --audit-level=moderate
```

### Build Windows packages

Install the Windows SDK for MSIX. Use a clean checkout and the environment above. Run each command only after the previous step passes.

```powershell
.\.venv\Scripts\python.exe -m pip install pyinstaller==6.22.3 PyYAML
.\.venv\Scripts\python.exe tools/build_sidecar.py
npm --prefix desktop run pack:win
powershell -File microsoft_store/build_msix.ps1 -SkipBuild
```

The EXE, MSI, blockmap and updater metadata land in `desktop/dist/<version>/`. The Store pipeline uses that same unpacked app and writes `microsoft_store/output/KALKI.msix`. See [release checks](docs/SUPPORT_AND_OPERATIONS.md) before distribution.
