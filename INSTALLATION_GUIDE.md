# KALKI v2.0 — Installation & Developer Guide

Official setup guide for **KALKI v2.4.3**, pairing an **Electron 45 + React 19** Windows workstation with a **local Python / FastAPI sidecar** on loopback (`127.0.0.1`).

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

Alternatively, standalone installers are published on [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases):

| Artifact | Purpose |
|---|---|
| Microsoft Store (`9P6HJPQZBGFQ`) | **Recommended:** Signed MSIX (`2.4.1.0` live in Store; `2.4.3.0` MSIX package staged in release), automatic Store updates |
| `KALKI-2.4.3-win-x64.exe` | Standard Windows NSIS installer with `electron-updater` auto-updates (**currently unsigned** — verify checksums if SmartScreen prompts) |
| `KALKI-2.4.3-win-x64.msi` | Windows MSI per-user/enterprise installer (**currently unsigned**) |
| `KALKI-2.4.3-win-x64.msix` | Unsigned reference MSIX (`2.4.3.0`) for Store / SDK validation alongside `SHA256SUMS.txt` |
| `SHA256SUMS.txt` | Cryptographic verification checksums |

### First-Run Setup
1. Launch **KALKI** after installation.
2. Sign in through your browser at [getkalki.xyz](https://www.getkalki.xyz) (`kalki://` deep-link handoff) to activate your Free cloud AI quota and cross-device chat sync—or upgrade anytime on [getkalki.xyz/upgrade](https://www.getkalki.xyz/upgrade). *(Phase 2 of [`docs/PLAN_90_DAY_EXECUTION.md`](docs/PLAN_90_DAY_EXECUTION.md) removes the sign-in requirement for offline PC commands.)*
3. Choose your preferred name, language (`en-IN`/`US`/`GB`, Hinglish, Hindi, Spanish, French, German, Japanese, Dutch), persona, voice, and hold-to-talk key (`Mouse 5`, `F9`, `Right Alt`, or custom).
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

Electron automatically starts the local FastAPI sidecar (`app/api_app.py`), writes its isolated user data under `%APPDATA%\KALKI\`, and connects over `127.0.0.1` with a per-session bearer token (`X-KALKI-Token`).

> **Isolated Testing Profile:** Never test against your personal `%APPDATA%\KALKI` profile. Set `KALKI_SANDBOX_DATA_DIR`, `KALKI_PORT`, and `KALKI_TEST=1` (or pass `--user-data-dir` to Electron) for clean sandbox runs.

### Step 3: Build Sidecar, EXE, MSI & MSIX Installers

```powershell
# 1. Build lean PyInstaller sidecar (desktop/build/sidecar/)
.\.venv\Scripts\python.exe tools\build_sidecar.py

# 2. Typecheck & build Electron EXE/MSI installers (desktop/dist/)
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win

# 3. Package & validate Windows Store MSIX (microsoft_store/output/KALKI.msix)
powershell -ExecutionPolicy Bypass -File microsoft_store\build_msix.ps1 -SkipBuild
```

### Optional: Local Web Portal (`web/`)

The account, E2EE sync, and Razorpay billing site runs on Next.js 16 + Clerk + Neon Postgres inside `web/`:

```powershell
npm --prefix web install
npm --prefix web run dev
```

### Optional: Local Offline Piper Neural TTS (`app/requirements-piper.txt`)

KALKI supports zero-key, 100% local offline speech via optional Piper voices (`app/piper_speech.py`). Because `piper-tts` is GPL-3.0 and voice packs carry per-model licenses, neither is bundled by default:

```powershell
.\.venv\Scripts\python.exe -m pip install -r app\requirements-piper.txt
```

Place matching `<lang>_<REGION>-<voice>.onnx` and `.onnx.json` files inside `app/models/piper/` (or configure **Settings → Voice → Offline Piper voices**).

---

## 4. Core Capabilities & Configuration

- **Cloud Plans & AI Access:** **KALKI Cloud** provides built-in Free (`40` messages / `20` voice turns/day), Pro (`400` / `200`), and Ultra (`1,500` / `800`) quotas with server-verified Razorpay subscriptions on [getkalki.xyz/upgrade](https://www.getkalki.xyz/upgrade), alongside optional local Ollama/LM Studio/ComfyUI support.
- **Voice & Natural Commands:** Supports `Mouse 5`, `Mouse 4`, `Middle Mouse`, and keyboard shortcuts via `uiohook-napi` plus a Win32 `GetAsyncKeyState` (`koffi`) fallback poll (`25 ms`), per-language native Neural HD voices (`app/locale_voices.py`), natural music/volume/timer commands in English, Hinglish, and Hindi, plus opt-in ElevenLabs/OpenAI/Piper synthesis.
- **Compact Dynamic Island Notch & App Scenes:** Idles at `~0.85%` CPU, hides automatically in fullscreen games/video (`Hide in fullscreen`), renders custom color-matched scenes for active apps, shows album-art glow + beat-synced equalizer + LRCLIB synced lyrics + seek bar + per-app volume scroll, and includes a 10-item Clipboard History, File Shelf, Inline Quick Toggles, Voice Timers, and Focus DND.
- **Bolt 2D Robot Companion (`Bolt.tsx`):** 44 procedural SVG poses, live beat-synced dancing, pull-out undock drag persistence, idle corner naps, and opt-in Rage Lock safety confirmation (`Escape` aborts before workstation lock).
- **Windows Power, Undo & Security:** Real `System32\shutdown.exe` / lock / sleep controls (`app/power.py`) with natural yes/no confirmation and `"cancel the shutdown"` abort, action undo stack (`app/undo.py`), queryable Screen Capture Log (`app/screen_log.py`), resolved Windows Store app names in Screen Time, Defender Quick Scan & quarantine verification, and DPAPI secret storage.

---

## 5. Verification Commands

```powershell
# Version consistency across Electron, Python, Inno Setup & MSIX
.\.venv\Scripts\python.exe tests\version_check.py

# Full Python suite & lint
.\.venv\Scripts\python.exe -m pytest --tb=short
.\.venv\Scripts\python.exe -m ruff check app tests

# Desktop checks
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix desktop run build

# Web portal checks (TypeScript, ESLint & Razorpay billing tests)
npx --prefix web next typegen
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint
npm --prefix web test
```

---

## 6. Troubleshooting

- **Mouse 5 not triggering over an Admin window:** Windows UIPI blocks standard hooks across elevated windows; **Settings → Voice → Live Mic & Hook Diagnostics** reports elevation status, and KALKI automatically runs the Win32 `GetAsyncKeyState` fallback poll for standard desktop windows. Run KALKI with matching elevation if talking while an administrator console has focus.
- **Media Notch stays blank:** Verify **Settings → Notch → Media Sensor** shows WinRT available and play audio from a WinRT-registered player (Spotify, built-in Music Studio, Edge/Chrome, or Apple Music when explicitly chosen).
- **Missing audio / silent replies:** Check Windows Volume Mixer (`KALKI` app volume), verify language-specific voice selection under **Settings → Voice**, and test microphone capture using **Live Mic & Hook Diagnostics**.
