# KALKI v2.0 — Installation & Developer Guide

Official setup guide for **KALKI v2.0** (current release: **v2.0.0-beta.11**), pairing an **Electron 45 + React 19** Windows workstation with a **local Python / FastAPI sidecar** on loopback (`127.0.0.1`).

---

## 1. System Requirements

| Component | Minimum | Recommended |
|---|---|---|
| **Operating System** | Windows 10 (64-bit, 22H2+) | Windows 11 (64-bit) |
| **CPU** | Dual-core x64 processor | Quad-core Ryzen / Intel Core i5+ |
| **RAM** | 8 GB | 16 GB+ (for local Ollama / ComfyUI workflows) |
| **Disk Space** | 1.0 GB free | 2.5 GB+ NVMe SSD |
| **Audio** | Input microphone + speakers/headset | Directional USB mic / gaming headset |
| **Developer Tools** | Python 3.11+ (x64), Node.js 20+ | Python 3.13 + Visual C++ x64 Redistributable |

---

## 2. Installing from a Release (End Users)

Download the latest Windows installer directly from [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) or install via the [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ):

| Artifact | Purpose |
|---|---|
| `KALKI-2.0.0-beta.11-win-x64.exe` | Standard Windows NSIS installer with `electron-updater` delta updates |
| `KALKI-2.0.0-beta.11-win-x64.msi` | Windows MSI enterprise / per-machine installer |
| `SHA256SUMS.txt` | Cryptographic verification checksums |

### First-Run Setup
1. Launch **KALKI** after installation.
2. Optionally sign in through your browser at [getkalki.xyz](https://www.getkalki.xyz) (`kalki://` deep-link handoff) to enable end-to-end encrypted thread/memory sync and **KALKI Cloud AI** fallback quotas, or continue with local keys/Ollama.
3. Choose your preferred companion name, persona preset (`Buddy`, `Savage`, `Calm`), and hold-to-talk key (`Mouse 5`, `F9`, or custom).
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

Electron automatically starts the local FastAPI sidecar (`app/server.py`), writes its isolated user data under `%APPDATA%\KALKI\`, and connects over `127.0.0.1` with a per-session bearer token (`X-KALKI-Token`).

> **Isolated Testing Profile:** Never test against your personal `%APPDATA%\KALKI` profile. Set `KALKI_SANDBOX_DATA_DIR`, `KALKI_PORT`, and `KALKI_TEST=1` (or pass `--user-data-dir` to Electron) for clean sandbox runs.

### Step 3: Package Production Windows Installers

```powershell
# 1. Build lean PyInstaller sidecar (desktop/build/sidecar/)
.\.venv\Scripts\python.exe tools\build_sidecar.py

# 2. Typecheck & build Electron EXE/MSI installers (desktop/dist/)
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win
```

### Optional: Local Web Portal (`web/`)

The account and cloud-sync site runs on Next.js 16 + Clerk + Neon Postgres inside `web/`:

```powershell
npm --prefix web install
npm --prefix web run dev
```

---

## 4. Core Capabilities & Configuration

- **AI Providers:** Use **KALKI Cloud Online** (zero local keys required) or configure your own **Groq**, **Google Gemini**, **OpenAI**, **Anthropic Claude**, **LM Studio** (`http://localhost:1234/v1`), **Ollama**, or **ComfyUI** (`http://127.0.0.1:8188`) endpoints under **Settings → AI & Keys**. API keys are sealed locally with Windows DPAPI + AES-256-GCM.
- **Voice & Mouse 5 Push-to-Talk:** Supports `Mouse 5`, `Mouse 4`, `Middle Mouse`, and keyboard shortcuts via `uiohook-napi` plus a Win32 `GetAsyncKeyState` (`koffi`) fallback poll (`25 ms`), with native-rate `AudioContext` downsampling to `16 kHz` WAV and Edge Neural HD + Electronic DSP speech synthesis.
- **12-Tile Dynamic Island Notch:** Reads active Windows media playback via bundled `winrt-Windows.*` sessions (`Apple Music`, `Spotify`, `YouTube`, video/cinema quiet mode), Focus timer, calendar Next Up, PC telemetry, tasks, clipboard, and custom modes without reading browser history.
- **Desktop Cat Companion (`K+` / Riff 3D):** Transparent overlay companion with 2D/3D Cat (`Mascot.tsx` / `kalki_cat.glb` / `Riff3D.tsx`), Notch docking, beat sync, and opt-in Rage Lock safety confirmation (`Escape` aborts cleanly before workstation lock).
- **Hardware, Radios & Security:** WMI + `dxva2.dll` DDC/CI display brightness control, WinRT Bluetooth radio toggle, Windows Defender exit-code security check-up, and DPAPI credential vault.

---

## 5. Verification Commands

```powershell
# Full Python suite
.\.venv\Scripts\python.exe -m pytest --tb=short

# Desktop checks
npm --prefix desktop run typecheck
npm --prefix desktop test

# Web portal checks
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint

# Static lint
.\.venv\Scripts\python.exe -m ruff check app tests
```

---

## 6. Troubleshooting

- **Mouse 5 not triggering over an Admin window:** Windows UIPI blocks standard hooks across elevated windows; **Settings → Voice → Live Mic & Hook Diagnostics** reports elevation status, and KALKI automatically runs the Win32 `GetAsyncKeyState` fallback poll for standard desktop windows. Run KALKI with matching elevation if talking while an administrator console has focus.
- **Media Notch stays blank:** Verify **Settings → Notch → Media Sensor** shows WinRT available and play audio from a WinRT-registered player (Apple Music, Spotify, Edge/Chrome).
- **Missing audio / silent replies:** Check Windows Volume Mixer (`KALKI` app volume) and test microphone capture using **Live Mic & Hook Diagnostics**.
