<div align="center">

<a href="https://github.com/Maher-Bhatt/KALKI">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI v2.0 — Local-First AI Desktop Companion" width="100%" />
</a>

<br />
<br />

[![Desktop](https://img.shields.io/badge/Desktop-v2.0.0--beta.13-f97316?style=for-the-badge&labelColor=090a0d)](https://github.com/Maher-Bhatt/KALKI/releases)
[![MSIX](https://img.shields.io/badge/MSIX-2.0.0.13-22c55e?style=for-the-badge&labelColor=090a0d)](https://apps.microsoft.com/detail/9P6HJPQZBGFQ)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0ea5e9?style=for-the-badge&labelColor=090a0d)](marketing/download.html)
[![Stack](https://img.shields.io/badge/Electron%2045%20%2B%20FastAPI-111318?style=for-the-badge&labelColor=090a0d&color=fb923c)](docs/HANDBOOK.md)
[![Python](https://img.shields.io/badge/Python-3.11%2B-38bdf8?style=for-the-badge&labelColor=090a0d)](app/requirements.txt)
[![License](https://img.shields.io/badge/License-KALKI%20EULA-22c55e?style=for-the-badge&labelColor=090a0d)](LICENSE)

<h3>Your local-first AI desktop companion &amp; command center for Windows.</h3>
<p>
  Meet <strong>Bolt</strong> — a 44-pose 2D robot companion paired with a 12-tile Dynamic Island notch,<br />
  native per-language neural voice, Shorts-free Music Studio, Focus DND, and Windows Defender controls.
</p>

<p>
  <a href="https://github.com/Maher-Bhatt/KALKI/releases">Releases</a>
  &nbsp;&middot;&nbsp;
  <a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ">Microsoft Store</a>
  &nbsp;&middot;&nbsp;
  <a href="https://www.getkalki.xyz">Account Portal</a>
  &nbsp;&middot;&nbsp;
  <a href="INSTALLATION_GUIDE.md">Install Guide</a>
  &nbsp;&middot;&nbsp;
  <a href="CHANGES.md">Changelog</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/index.html">Website</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/HANDBOOK.md">Architecture Handbook</a>
</p>

</div>

---

## What's New in `v2.0.0-beta.13`

- **Bolt 2D Robot Companion (`desktop/src/renderer/src/pet/Bolt.tsx`):** Replaces legacy 3D cat assets and Three.js with an original procedural SVG robot supporting **44 animated poses**, Notch docking/undocking with seamless pull-out re-dragging, music-reactive dancing, idle corner naps, and opt-in poke/lock interactions (`npm --prefix desktop run petlab` pose previewer).
- **Native Per-Language Voice & Multi-Engine Speech (`app/locale_voices.py`, `app/speech_providers.py`, `app/piper_speech.py`):** Automatically selects native-accent Neural HD voices for every locale (`hi-IN`, `hi-Latn`, `en-IN/GB/US`, `es`, `fr`, `de`, `ja`, `nl`) plus regional script routing (`zh`, `ar`, `bn`, `gu`, `ta`, `te`, `kn`, `ml`, `ko`, `ru`) and a per-language **Voice for &lt;language&gt;** picker in **Settings → Voice**—alongside opt-in ElevenLabs (`eleven_multilingual_v2`), OpenAI (`gpt-4o-mini-tts`), Groq Orpheus, and optional offline Piper neural WAV synthesis.
- **Natural Power Approvals (`app/approvals.py`):** Confirm shutdown, restart, or sleep naturally (`"yes"`, `"ok"`, `"haan kar do"`, `"हाँ"`) or abort an active timer anytime with `"cancel the shutdown"` (`shutdown /a`).
- **Notch Precision, System Accuracy & Security Hardening (`desktop/src/main/overlayHitTest.ts`, `app/antivirus.py`, `app/hardware_detect.py`):** Added CSS-zoom DPI conversion and zero-lag click-through updates for fast Notch clicks, eliminated Python 3.13 COM/WMI import teardown faults, enforced honest partial/unchecked Quick Scan and Defender Exit-2 threat evidence verdicts, verified quarantine payload integrity on restore, and fixed Wi-Fi/CPU/System/Cloud telemetry reporting.
- **Native Windows Store `.msix` + Installer Packaging (`desktop/dist/`, `microsoft_store/`):** Rebuilt `v2.0.0-beta.13` sidecar (`KALKI_Server.exe` + `KALKI_Listener.exe`), NSIS `.exe` / `.msi` installers with locked Electron security fuses, and Electron-based `2.0.0.13` `.msix` packaging with `store_build.txt` auto-update isolation.

---

## Core Workspace Capabilities

| Surface | Capabilities |
| :--- | :--- |
| **Workstation Home & Chat** | Obsidian-and-ember desktop workstation with localized Focus timer, Today Smart Digest, live CPU/RAM/GPU telemetry, Spotify/Apple/Offline media bar, calendar upcoming items, Markdown chat, file/vision attachments, and inline approval cards. |
| **Bolt 2D Robot Companion** | Click-through transparent overlay robot with 44 procedural poses (`dance`, `head-bob`, `air-guitar`, `sleep`, `wave`, `celebrate`, and more), Notch docking/undocking carry, music beat sync, idle corner napping, and opt-in rage-lock guards. |
| **Dynamic Island Notch & Focus DND** | Top-edge command center with **12 customizable tiles**, live WinRT media animations, resting Focus countdown pill + radial ring, reversible Windows 11 Do Not Disturb (`NOC_GLOBAL_SETTING_TOASTS_ENABLED`), Pomodoro cycles, and coalesced notification bursts. |
| **Multilingual Voice & Savage Mode** | Hold-to-talk capture (`Mouse 5`, `Mouse 4`, `Middle Mouse`, `F9`, or custom hotkey with `koffi` Win32 fallback polling) across 9 languages (`en-IN`/`US`/`GB`, `hi-Latn`, `hi-IN`, `es`, `fr`, `de`, `ja`, `nl`), per-language native voice picker, Electronic DSP chain, and Badass Pro Max Savage mode. |
| **Music Studio & Taste Engine** | Shorts-free YouTube resolution (`&sp=EgIQAQ%3D%3D` + `ytInitialData` filtering out `/shorts/` & short clips), SQLite play/skip/like taste learning (`"For You"`), bundled offline International + Hindi/Indian starter library with HTTP `206` range streaming, and offline pack manager. |
| **Planner, Screen Time & Analytics** | Tasks, repeating reminders, tagged notes with FTS5 search, Today Digest, Meeting Recorder (`llama-3.3-70b-versatile`) action-item extraction, privacy-controlled Screen Time & App Activity, AI token/cost/latency metrics, and voice latency tracking. |
| **Security, Shields & 7-Tab Settings** | Windows Defender posture & Quick Scan verdicts, Quarantine Vault restore protection, Threat Shields, Wi-Fi Nearby & Password Audit, Site/SSL Watchdog, DPAPI + AES-256-GCM Secret Vault, IMAP/OAuth VIP email alerts, and 7-tab Settings with `.zip` backups. |

---

## Companion & Local Defense

<p align="center">
  <img src="marketing/assets/kalki_pet_live.svg" alt="Bolt — KALKI 2D Robot Companion" width="49%" />
  &nbsp;
  <img src="marketing/assets/kalki_radar_live.svg" alt="KALKI Local Security &amp; Defender Telemetry" width="49%" />
</p>

---

## Install & Distribution Channels

| Package | Audience | Update Channel | Where to Get It |
| :--- | :--- | :--- | :--- |
| **`KALKI-2.0.0-beta.13-win-x64.exe`** | Standard Windows 10/11 x64 users | Automatic delta updates (`electron-updater` via `latest.yml`) | [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |
| **`KALKI-2.0.0-beta.13-win-x64.msi`** | Per-machine / enterprise deployment | GitHub Releases | [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |
| **`KALKI-2.0.0-beta.13-win-x64.msix`** (`2.0.0.13`) | Microsoft Store & Store sideloading | Microsoft Store (`store_build.txt` disables GitHub auto-updater) | [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) / [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |

> [!NOTE]
> Every beta release ships with `SHA256SUMS.txt` on [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases). Pre-release installers are not yet EV code-signed (Azure Trusted Signing is scheduled for public commercial launch); verify checksums before clicking **More info → Run anyway** on Windows SmartScreen.

---

## Architecture

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── src/main/           # Window orchestration, hotkey/koffi fallback, Focus DND, overlayHitTest, updater
│   ├── src/preload/        # Context-isolated IPC bridge
│   ├── src/renderer/       # Obsidian + Ember workstation UI, Eclipse Orb, Bolt 2D Robot, Dynamic Island Notch
│   └── petlab/             # Local Vite harness for previewing all 44 Bolt poses (`npm --prefix desktop run petlab`)
├── app/                    # Local Python / FastAPI loopback service (127.0.0.1)
│   ├── api_app.py          # FastAPI + Uvicorn ASGI server & `/ws/events`, `/ws/voice` WebSocket hubs
│   ├── server.py           # Core orchestrator, regional TTS routing, vision, tool dispatch & legacy bridge
│   ├── locale_voices.py    # Free native Edge neural voice catalog + per-language persistence
│   ├── speech_providers.py # Opt-in ElevenLabs (`eleven_multilingual_v2`) & OpenAI (`gpt-4o-mini-tts`) HTTPS clients
│   ├── piper_speech.py     # Optional 100% local offline Piper neural WAV synthesis (no API key)
│   ├── approvals.py        # Natural yes/no/cancel approval state machine for OS power & tool gates
│   ├── antivirus.py        # Windows Defender exit-code & threat-evidence checks + Quarantine Vault
│   ├── media_mod.py        # WinRT GlobalSystemMediaTransportControls + session selector
│   ├── hardware_detect.py  # Safe worker-thread COM/WMI telemetry, DDC/CI brightness & WinRT Bluetooth
│   ├── scheduler_mod.py    # Scheduled, voice, manual & app-open routine triggers
│   ├── listener.py         # Single-instance wake-word background listener
│   └── vault.py            # Windows DPAPI secret storage & AES-256-GCM encryption
├── web/                    # Next.js 16 + Clerk + Neon Postgres account, E2EE sync & hosted AI portal
├── marketing/              # Static showcase site (Overview, Companion, Security, Docs, Downloads)
├── microsoft_store/        # Windows Store identity manifest (`AppxManifest.xml`), Store assets & MSIX scripts
├── tests/                  # Automated Python pytest suite + Node desktop tests (`version_check.py`)
├── tools/                  # PyInstaller `--onedir` sidecar builder & dev/audit harnesses
└── docs/                   # Single-source-of-truth `HANDBOOK.md`, `ROADMAP.md` & upgrade audits
```

---

## Quick Start (Development)

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Python 3.11+** (tested on Python 3.13)
- **Node.js 20+** and **npm**
- **Windows 10/11 SDK** (`makeappx.exe`, `signtool.exe` — required only for `.msix` builds)

### 1. Set up the Python backend

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r app\requirements.txt -c app\requirements.lock.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

### 2. Launch the Electron desktop workspace

```powershell
npm --prefix desktop install
npm --prefix desktop run dev
```

*(Preview Bolt's 44 poses interactively anytime with `npm --prefix desktop run petlab`.)*

---

## Building Sidecar, EXE, MSI & MSIX

```powershell
# 1. Verify version alignment across Python, Electron, Inno Setup & AppxManifest
.\.venv\Scripts\python.exe tests\version_check.py

# 2. Build the PyInstaller --onedir sidecar (desktop/build/sidecar/)
.\.venv\Scripts\python.exe tools\build_sidecar.py

# 3. Typecheck, build & package Windows NSIS .exe + .msi + latest.yml (desktop/dist/)
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win

# 4. Assemble & validate Microsoft Store v2 MSIX (microsoft_store/output/KALKI.msix)
powershell -ExecutionPolicy Bypass -File microsoft_store\build_msix.ps1 -SkipBuild
```

---

## Testing & Quality Checks

```powershell
# Python unit, integration & security suite
.\.venv\Scripts\python.exe -m pytest --tb=short

# Python lint
.\.venv\Scripts\python.exe -m ruff check app tests

# Desktop TypeScript check, Node unit tests & production Vite build
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix desktop run build

# Web portal TypeScript & ESLint check
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint
```

---

## Privacy & Security Architecture

- **Local-First Storage:** Chats, memories, tasks, music taste history, and preferences stay locally in `%APPDATA%\KALKI\` (`SQLite`). Optional KALKI Account sign-in ([getkalki.xyz](https://www.getkalki.xyz)) adds end-to-end encrypted cross-device thread sync and metered Cloud AI failover.
- **OS-Backed Key Protection:** API keys and secrets are sealed with **Windows DPAPI** and **AES-256-GCM** (`app/vault.py`) before touching disk.
- **Explicit Confirmation Gates:** Destructive actions, system power transitions (`shutdown` / `restart` / `sleep`), and external sends wait for natural approval and support immediate cancellation.
- **Process Isolation:** Renderers run sandboxed with `contextIsolation: true`, `nodeIntegration: false`, strict CSP, and communicate with the FastAPI sidecar exclusively over loopback (`127.0.0.1`) with an ephemeral per-session token.

---

## Documentation & Legal

- [Installation & Troubleshooting Guide](INSTALLATION_GUIDE.md)
- [Release Changelog (`CHANGES.md`)](CHANGES.md)
- [Architecture Handbook (`docs/HANDBOOK.md`)](docs/HANDBOOK.md)
- [Product Roadmap (`docs/ROADMAP.md`)](docs/ROADMAP.md)
- [Privacy Policy](PRIVACY.md) · [Terms of Service](TERMS.md) · [EULA License](LICENSE)
