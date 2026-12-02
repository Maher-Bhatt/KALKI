<div align="center">

<a href="https://github.com/Maher-Bhatt/KALKI">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI v2.0 — Local-First AI Desktop Companion" width="100%" />
</a>

<br />
<br />

[![Desktop](https://img.shields.io/badge/Desktop-v2.0.0--beta.7-f97316?style=for-the-badge&labelColor=090a0d)](https://github.com/Maher-Bhatt/KALKI/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011-0ea5e9?style=for-the-badge&labelColor=090a0d)](marketing/download.html)
[![Stack](https://img.shields.io/badge/Electron%2045%20%2B%20FastAPI-111318?style=for-the-badge&labelColor=090a0d&color=fb923c)](docs/HANDBOOK.md)
[![Python](https://img.shields.io/badge/Python-3.11%2B-38bdf8?style=for-the-badge&labelColor=090a0d)](app/requirements.txt)
[![License](https://img.shields.io/badge/License-KALKI%20EULA-22c55e?style=for-the-badge&labelColor=090a0d)](LICENSE)

<h3>Your local-first AI desktop companion for Windows.</h3>
<p>
  Hold-to-talk neural voice, a 12-tile Dynamic Island notch, a click-through <strong>K+</strong> desktop robot,<br />
  plan-before-act automation, local memory, and Windows Defender diagnostics — in one workspace.
</p>

<p>
  <a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ">Microsoft Store</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/index.html">Website</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/download.html">Downloads</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/pets.html">K+ Companion</a>
  &nbsp;&middot;&nbsp;
  <a href="marketing/security.html">Security</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/HANDBOOK.md">Architecture Handbook</a>
</p>

</div>

---

## Overview

**KALKI v2.0** pairs an **Electron + React** workstation shell with a **local FastAPI sidecar** on loopback (`127.0.0.1`). Your conversations, routines, clipboard history, and secrets stay encrypted on your own Windows machine by default, with optional end-to-end encrypted account sync when you choose to sign in.

| Surface | What it does |
| :--- | :--- |
| **Workstation Home & Chat** | Obsidian-and-ember workspace with live focus timer, PC CPU/RAM telemetry, Spotify controller, upcoming calendar event, natural markdown chat, file & vision attachments, and stateful action approval cards (`Pending`, `Running`, `Completed`, `Failed`, `Cancelled`, `Waiting`). |
| **Neural Voice & Eclipse Orb** | Hold-to-talk push-to-talk (`F9` or `Mouse 5`, configurable), single-instance Edge Neural HD TTS playback, live microphone input selection, voice console toggle, and natural speech interruption. |
| **Dynamic Island Notch** | Always-accessible top-screen quick command center with **12 customizable tiles** (AI Chat, Voice, Music, System Performance, Screen Analysis, Clipboard, Notifications, Tasks, Quick Actions, Custom Shortcuts, Focus, Modes). |
| **K+ Desktop Companion** | Click-through transparent overlay robot (plus six interactive companion characters) that reflects live state (`Ready`, `Listening`, `Working`, `Needs approval`, `Music`, `Resting`) and drags cleanly onto any monitor. |
| **Planner, Routines & Memory** | Multi-step automated routines, daily planner, local-first semantic memory (`SQLite`), and an Obsidian-styled Design canvas workspace. |
| **System & Security Check-up** | Real Windows Defender integration judged by actual Defender exit codes, clipboard address-swap warnings, and 12 local diagnostic utilities — protected by Windows DPAPI secret sealing. |

---

## Companion & Local Defense

<p align="center">
  <img src="marketing/assets/kalki_pet_live.svg" alt="KALKI K+ Sentinel Companion" width="49%" />
  &nbsp;
  <img src="marketing/assets/kalki_radar_live.svg" alt="KALKI Local Security &amp; Defender Telemetry" width="49%" />
</p>

---

## Architecture

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand shell
│   └── src/
│       ├── main/           # Main process, single-instance lock, Notch & Pet windows, auto-updater
│       ├── preload/        # Context-isolated IPC bridge
│       └── renderer/       # Obsidian + Ember workstation UI, Eclipse Orb, K+ Mascot, Notch
├── app/                    # Local Python / FastAPI loopback backend (127.0.0.1)
│   ├── server.py           # HTTP + SSE API, tool orchestrator, vision, status telemetry
│   ├── listener.py         # Single-instance neural voice + wake/PTT capture pipeline
│   ├── tts.py              # Microsoft Edge Neural HD synthesis & single-stream queue
│   ├── vault.py            # Windows DPAPI secret storage & AES-256-GCM encryption
│   └── ...                 # Memory store, calendar, Spotify, Windows Defender tools
├── web/                    # Next.js 16 + Clerk + Neon Postgres account & device-sync portal
├── marketing/              # Static showcase website (Overview, Companion, Security, Docs, Downloads)
├── tests/                  # Automated unit, contract, tool-policy & security test suite
└── docs/                   # Single-source-of-truth HANDBOOK.md & ROADMAP.md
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
.\.venv\Scripts\python.exe -m pip install -r app\requirements.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

### 2. Install and launch the Electron desktop workspace

```powershell
npm --prefix desktop install
npm --prefix desktop run dev
```

For a production desktop bundle (`dist/`):

```powershell
npm --prefix desktop run typecheck
npm --prefix desktop run build
```

---

## Testing & Quality Checks

```powershell
# Python unit, integration & security suite
.\.venv\Scripts\python.exe -m pytest -rs --tb=short

# Desktop TypeScript check & Vite bundle
npm --prefix desktop run typecheck
npm --prefix desktop run build

# Python lint & static security scan
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m bandit -r app -ll -q
```

---

## Privacy & Security

- **Local-First by Default:** Chats, memories, tasks, and preferences are stored locally in `%APPDATA%\KALKI\` rather than harvested on third-party servers.
- **OS-Backed Key Protection:** API keys and tokens are encrypted with **Windows DPAPI** and **AES-256-GCM** before touching disk.
- **Explicit Approval Gate:** Destructive or external system actions wait for confirmation in the interactive **ActionCard** or **K+ Companion** before executing.
- **Loopback Boundary:** The Electron shell communicates exclusively over local loopback (`127.0.0.1`) with an ephemeral per-session token.

See [PRIVACY.md](PRIVACY.md), [TERMS.md](TERMS.md), [LICENSE](LICENSE), and [docs/HANDBOOK.md](docs/HANDBOOK.md) for full details.
