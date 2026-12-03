<div align="center">

<a href="https://github.com/Maher-Bhatt/KALKI">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI v2.0 — Local-First AI Desktop Companion" width="100%" />
</a>

<br />
<br />

[![Desktop](https://img.shields.io/badge/Desktop-v2.0.0--beta.12-f97316?style=for-the-badge&labelColor=090a0d)](https://github.com/Maher-Bhatt/KALKI/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011-0ea5e9?style=for-the-badge&labelColor=090a0d)](marketing/download.html)
[![Stack](https://img.shields.io/badge/Electron%2045%20%2B%20FastAPI-111318?style=for-the-badge&labelColor=090a0d&color=fb923c)](docs/HANDBOOK.md)
[![Python](https://img.shields.io/badge/Python-3.11%2B-38bdf8?style=for-the-badge&labelColor=090a0d)](app/requirements.txt)
[![License](https://img.shields.io/badge/License-KALKI%20EULA-22c55e?style=for-the-badge&labelColor=090a0d)](LICENSE)

<h3>Your local-first AI desktop companion for Windows.</h3>
<p>
  Hold-to-talk neural voice, a 12-tile Dynamic Island notch, a click-through <strong>K+</strong> desktop cat,<br />
  plan-before-act routines, hybrid local memory, and Windows hardware &amp; Defender controls — in one workspace.
</p>

<p>
  <a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ">Microsoft Store</a>
  &nbsp;&middot;&nbsp;
  <a href="https://www.getkalki.xyz">Account Portal</a>
  &nbsp;&middot;&nbsp;
  <a href="INSTALLATION_GUIDE.md">Install Guide</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/index.html">Website</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/download.html">Downloads</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/pets.html">K+ Companion</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/HANDBOOK.md">Architecture Handbook</a>
</p>

</div>

---

## Overview

**KALKI v2.0** pairs an **Electron + React** workstation shell with a **local FastAPI sidecar** on loopback (`127.0.0.1`). Your conversations, routines, clipboard history, and secrets stay encrypted on your own Windows machine by default, with optional end-to-end encrypted account sync when you choose to sign in.

| Surface | What it does |
| :--- | :--- |
| **Workstation Home & Chat** | Obsidian-and-ember workspace with localized Focus timer, Today Smart Digest, CPU/RAM & GPU telemetry, Spotify/Apple/Offline media controls, upcoming calendar events, Markdown chat, file/vision attachments, and stateful action approval cards. |
| **Multilingual Voice & Savage Mode** | Hold-to-talk push-to-talk (`Mouse 5`, `F9`, or custom hotkey with Win32 fallback polling) across `9` locales (`en-IN`/`US`/`GB`, Hinglish `hi-Latn`, `hi-IN`, `es`, `fr`, `de`, `ja`), Edge Neural HD + Electronic DSP voices, natural prosody pacing, and fearless Badass Pro Max Savage Mode. |
| **Dynamic Island Notch & Focus DND** | Top-edge command center with **12 customizable tiles**, live WinRT media animations, resting Focus countdown pill + radial progress ring, reversible Windows 11 Do Not Disturb, Pomodoro cycles, and inline alerts/approvals popover. |
| **Music Studio & Taste Engine** | Shorts-free YouTube music resolution, play/skip/like taste recommendation engine (`"For You"`), curated offline International + Hindi/Indian starter audio tracks with HTTP `206` range streaming, and offline pack controls. |
| **K+ Desktop Cat & 3D Riff** | Click-through transparent Desktop Cat (`Mascot` / `kalki_cat.glb` + Three.js `Riff3D` in `riff.glb`) reacting to voice, typing, music beats, approvals, and opt-in rage-lock guards. |
| **Planner, Screen Time & Analytics** | Tasks, reminders, tagged notes, Today Digest, Meeting Recorder + AI action-item extraction, tracked Screen Time & App Activity, AI token/cost/latency metrics, and voice telemetry. |
| **Security, Shields & 7-Tab Settings** | Real-time Threat Shields, Quarantine Vault, Windows Defender posture, Wi-Fi Nearby/Password Audit, Site/SSL Watchdog, DPAPI Password Vault, Cyber Toolkit, IMAP/OAuth VIP email alerts, and a categorized 7-tab Settings console with `.zip` profile backups. |

---

## Companion & Local Defense

<p align="center">
  <img src="marketing/assets/kalki_pet_live.svg" alt="KALKI K+ Desktop Cat Companion" width="49%" />
  &nbsp;
  <img src="marketing/assets/kalki_radar_live.svg" alt="KALKI Local Security &amp; Defender Telemetry" width="49%" />
</p>

---

## Architecture

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand shell
│   ├── src/main/           # Main process, single-instance lock, Win32 hotkey, Notch/Pet windows, updater
│   ├── src/preload/        # Context-isolated IPC bridge
│   └── src/renderer/       # Obsidian + Ember UI, Eclipse Orb, K+ Cat / Riff3D, Dynamic Island Notch
├── app/                    # Local Python / FastAPI loopback backend (127.0.0.1)
│   ├── api_app.py          # FastAPI + Uvicorn ASGI app & WebSocket pub/sub hub
│   ├── server.py           # Core handlers, tool orchestrator, vision, status & fallback HTTP
│   ├── media_mod.py        # WinRT GlobalSystemMediaTransportControls + session selector
│   ├── hardware_detect.py  # COM hardware detection, DDC/CI brightness, WinRT Bluetooth radios
│   ├── scheduler_mod.py    # Scheduled, voice, manual & app-open routine triggers
│   ├── listener.py         # Single-instance neural wake-word pipeline
│   └── vault.py            # Windows DPAPI secret storage & AES-256-GCM encryption
├── web/                    # Next.js 16 + Clerk + Neon Postgres account, sync & cloud AI portal
├── marketing/              # Static showcase website (Overview, Companion, Security, Docs, Downloads)
├── microsoft_store/        # Store visual assets & MSIX packaging manifest/scripts
├── tests/                  # Automated Python pytest suite + Node desktop tests
├── tools/                  # Sidecar PyInstaller builder, brand/3D asset generators & dev helpers
└── docs/                   # Single-source-of-truth HANDBOOK.md, ROADMAP.md & upgrade plans
```

---

## Quick Start (Development)

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Python 3.11+**
- **Node.js 20+** and **npm**

### 1. Set up the Python backend

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r app\requirements.txt -c app\requirements.lock.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

### 2. Install and launch the Electron desktop workspace

```powershell
npm --prefix desktop install
npm --prefix desktop run dev
```

To build the PyInstaller sidecar and Windows installers (`desktop/dist/`):

```powershell
.\.venv\Scripts\python.exe tools\build_sidecar.py
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win
```

---

## Testing & Quality Checks

```powershell
# Python unit, integration & security suite
.\.venv\Scripts\python.exe -m pytest --tb=short

# Desktop TypeScript check, unit tests & Vite bundle
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix desktop run build

# Web portal TypeScript & ESLint check
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint

# Python lint & static security scan
.\.venv\Scripts\python.exe -m ruff check app tests
```

---

## Privacy & Security

- **Local-First by Default:** Chats, memories, tasks, and preferences stay locally in `%APPDATA%\KALKI\` (`SQLite`). Optional KALKI Account sign-in ([getkalki.xyz](https://www.getkalki.xyz)) provides end-to-end encrypted cross-device sync and daily hosted AI failover quotas.
- **OS-Backed Key Protection:** API keys and tokens are encrypted with **Windows DPAPI** and **AES-256-GCM** before touching disk.
- **Explicit Approval Gate:** Destructive, system-power, or external actions wait for confirmation before executing.
- **Loopback Boundary:** The Electron shell communicates exclusively over local loopback (`127.0.0.1`) with an ephemeral per-session token.

See [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md), [PRIVACY.md](PRIVACY.md), [TERMS.md](TERMS.md), [LICENSE](LICENSE), and [docs/HANDBOOK.md](docs/HANDBOOK.md) for full details.
