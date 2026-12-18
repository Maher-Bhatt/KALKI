# KALKI — Installation & Developer Guide

Official setup guide for **KALKI** (`v2.4.6` live release · `v2.5.0` release candidate on `main`), pairing an **Electron 45 + React 19** Windows workstation with a **local Python / FastAPI sidecar** on loopback (`127.0.0.1`).

---

## 1. System Requirements

| Component | Minimum | Recommended |
|---|---|---|
| **Operating System** | Windows 10 (64-bit, 22H2+) | Windows 11 (64-bit) |
| **CPU** | Dual-core x64 processor | Quad-core Ryzen / Intel Core i5+ |
| **RAM** | 8 GB | 16 GB+ (for local Ollama / ComfyUI / Piper workflows) |
| **Disk Space** | 1.0 GB free | 2.5 GB+ NVMe SSD |
| **Audio** | Input microphone + speakers/headset | Directional USB mic / gaming headset |
| **Developer Tools** | Python 3.11+ (x64), Node.js 20+ | Python 3.13 + Windows 10/11 SDK (for MSIX builds) |

---

## 2. Installing from a Release (End Users)

**Recommended:** Install directly from the [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) (Store-signed, automatic Store updates, no Windows SmartScreen warning).

Alternatively, standalone installers are published on [GitHub Releases (`v2.4.6` Latest)](https://github.com/Maher-Bhatt/KALKI/releases/tag/v2.4.6):

| Artifact | Purpose |
|---|---|
| Microsoft Store (`9P6HJPQZBGFQ`) | **Recommended:** Store-signed MSIX (`2.4.6.0` submitted for Partner Center ingestion), automatic Store updates |
| `KALKI-2.4.6-win-x64.exe` | Standard Windows NSIS installer with `electron-updater` auto-updates — use this for direct PC testing (**currently unsigned**, verify checksums if SmartScreen prompts) |
| `KALKI-2.4.6-win-x64.msi` | Windows MSI per-user installer (**currently unsigned**) |
| `KALKI-2.4.6-win-x64.msix` (`KALKI.msix`) | Intentionally **unsigned** Partner Center package (`2.4.6.0`). Windows refuses double-click install on unsigned `.msix` files unless dev-signed with `microsoft_store\scripts\sign.ps1` |
| `SHA256SUMS.txt` | Cryptographic verification checksums |

### First-Run Setup
1. Launch **KALKI** after installation.
2. **Sign in at launch** via Google, Microsoft, GitHub, or Email at [getkalki.xyz](https://www.getkalki.xyz) (`kalki://` deep-link handoff). New accounts receive an automatic **3-day Ultra trial**, and the first **100 paid subscribers** unlock a **Founders Circle** 1-on-1 onboarding call.
3. Complete Bolt's guided setup: your name, preferred language (`en-IN`/`US`/`GB`, Hinglish, Hindi, Spanish, French, German, Japanese, Dutch), persona, voice (`edge` Neural HD by default), and hold-to-talk key (`Mouse 5`, `F9`, `Right Alt`, or custom).
4. Verify your microphone in **Settings → Voice → Live Mic & Hook Diagnostics**.

---

## 3. Running from Source (Developers)

### Step 1: Clone & Set Up Python Backend

```powershell
git clone https://github.com/Maher-Bhatt/KALKI.git
cd KALKI
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r app\requirements.txt -c app\requirements.lock.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

### Step 2: Launch Electron Desktop App

```powershell
npm --prefix desktop install
npm --prefix desktop run dev
```

Electron automatically starts the local FastAPI sidecar (`app/api_app.py`) on an ephemeral loopback port (`127.0.0.1`) with a per-launch nonce and bearer token (`X-KALKI-Token`), writing isolated desktop state under `%APPDATA%\KALKI\desktop\`.

> **Isolated Testing Profile:** Never test against your personal `%APPDATA%\KALKI` profile. Set `KALKI_SANDBOX_DATA_DIR`, `KALKI_PORT`, and `KALKI_TEST=1` (or pass `--user-data-dir` to Electron) for clean sandbox runs.

### Step 3: Build Sidecar, EXE, MSI & MSIX Installers

```powershell
# 1. Verify version alignment & build PyInstaller sidecar (desktop/build/sidecar/)
.\.venv\Scripts\python.exe tests\version_check.py
.\.venv\Scripts\python.exe tools\build_sidecar.py

# 2. Typecheck & build Electron EXE/MSI installers (desktop/dist/<version>/)
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win

# 3. Package & validate Partner Center Store MSIX (microsoft_store/output/KALKI.msix)
#    Pass -SkipBuild because Step 1 already built the sidecar with the repo .venv
powershell -ExecutionPolicy Bypass -File microsoft_store\build_msix.ps1 -SkipBuild

# Optional (local sideload test of MSIX only): dev-sign with a local test certificate
powershell -ExecutionPolicy Bypass -File microsoft_store\scripts\sign.ps1
```

### Optional: Local Web Portal (`web/`)

The account, E2EE sync, email receipt, marketplace, and Razorpay billing portal runs on Next.js 16 + Clerk + Neon Postgres + Resend inside `web/`:

```powershell
npm --prefix web install
npm --prefix web run dev
```

### Optional: Local Offline Piper Neural TTS (`app/requirements-piper.txt`)

KALKI defaults to **Edge Neural HD (`edge-tts`)** with online **`cloud_ai.speak_bytes` (Groq Orpheus)** + local offline Windows SAPI failover. For 100% offline local neural speech, you can optionally install Piper (`app/piper_speech.py`, GPL-3.0, not bundled by default):

```powershell
.\.venv\Scripts\python.exe -m pip install -r app\requirements-piper.txt
```

Place matching `<lang>_<REGION>-<voice>.onnx` and `.onnx.json` files inside `app/models/piper/` (or configure **Settings → Voice → Offline Piper voices**).

---

## 4. Core Capabilities & Configuration

- **Cloud Plans & Quotas:** **Free** (`30` AI messages / `15` hosted + neural voice turns / `$0.05` daily budget cap), **Pro** (`₹299/mo` or `$6.99/mo`; `250` msgs / `100` voice turns / `600K` tokens / Vision & Live Copilot), and **Ultra** (`₹799/mo` or `$24.99/mo`; `800` msgs / `350` voice turns / `2M` tokens / all 6 pets & 12 scenes) via [getkalki.xyz/upgrade](https://www.getkalki.xyz/upgrade), alongside optional local Ollama / LM Studio / ComfyUI support.
- **Voice & Natural Commands:** Supports `Mouse 5`, `Mouse 4`, `Middle Mouse`, and keyboard shortcuts via `uiohook-napi` plus a Win32 `GetAsyncKeyState` (`koffi`) fallback poll (`25 ms`), per-language Neural HD voices (`app/locale_voices.py`), natural music/volume/timer commands in English, Hinglish, and Hindi, plus Free/Pro/Ultra hosted English voice (`canopylabs/orpheus-v1-english`).
- **Native Screen Intelligence & Live Copilot (`v2.5.0` on `main`):** COM Windows UI Automation (`uia_map.py`), WinRT OCR (`ocr_native.py`), `Show Numbers` badges (`1–48`), UIA/OCR grounding snap, `ControlGuard` safe takeover pause (`control_guard.py`), and Gemini 3.8 Live Copilot (`live_session.py`).
- **Dynamic Island Notch, Themes & Companions:** Compact top-screen Notch (`12` tiles, SMTC album tint, LRCLIB synced lyrics, clipboard history, file shelf, fullscreen auto-hide), **15 free built-in palettes**, **71 live shader themes**, **12 scenes**, and **Bolt + 5 plan pets + 26 collectible companions**.
- **Windows Power, Analytics, Undo & Security:** Real `System32\shutdown.exe` / lock / sleep controls (`app/power.py`), automatic hourly Screen Time (`SCREEN_TIME_ENABLED = True`), action undo stack (`app/undo.py`), Defender sweeps, and DPAPI secret storage.

---

## 5. Verification Commands

```powershell
# Version & catalog consistency
.\.venv\Scripts\python.exe tests\version_check.py
node tools/sync-workshop.mjs --check

# Full Python suite & lint
.\.venv\Scripts\python.exe -m pytest --tb=short
.\.venv\Scripts\python.exe -m ruff check app tests

# Desktop checks
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix desktop run build

# Web portal checks (TypeScript, ESLint, Next build & unit tests)
npm --prefix web test
npm --prefix web run lint
npx --prefix web next typegen
npm --prefix web run build
```

---

## 6. Troubleshooting

- **Windows won't open `KALKI.msix` directly ("app package cannot be installed" / dead file):** Only the Microsoft Store–signed download from Partner Center installs by double-clicking `.msix`. For local testing, run `KALKI-2.4.6-win-x64.exe` (or run `microsoft_store\scripts\sign.ps1` first to dev-sign `KALKI.msix` for local sideloading).
- **Mouse 5 not triggering over an Admin window:** Windows UIPI blocks standard hooks across elevated windows; **Settings → Voice → Live Mic & Hook Diagnostics** reports elevation status, and KALKI automatically runs the Win32 `GetAsyncKeyState` fallback poll for standard desktop windows. Run KALKI with matching elevation if talking while an administrator console has focus.
- **Media Notch stays blank:** Verify **Settings → Notch → Media Sensor** shows WinRT available and play audio from a WinRT-registered player (Spotify, built-in Music Studio, Edge/Chrome, or Apple Music when explicitly chosen).
- **Robotic voice or missing audio:** Ensure you are signed in, confirm **Settings → Voice → TTS Engine** is set to **Neural HD (`edge`)** (not forced `sapi`), check Windows Volume Mixer (`KALKI` app volume), and test microphone capture using **Live Mic & Hook Diagnostics**.
