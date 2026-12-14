<div align="center">

<a href="https://github.com/Maher-Bhatt/KALKI">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI — Voice Assistant for Windows" width="100%" />
</a>

<br />
<br />

[![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-v2.4.1%20Signed%20(2.4.3%20MSIX%20Ready)-22c55e?style=for-the-badge&labelColor=090a0d)](https://apps.microsoft.com/detail/9P6HJPQZBGFQ)
[![Desktop](https://img.shields.io/badge/GitHub%20Release-v2.4.3-f97316?style=for-the-badge&labelColor=090a0d)](https://github.com/Maher-Bhatt/KALKI/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0ea5e9?style=for-the-badge&labelColor=090a0d)](https://www.getkalki.xyz/download)
[![Stack](https://img.shields.io/badge/Electron%2045%20%2B%20FastAPI-111318?style=for-the-badge&labelColor=090a0d&color=fb923c)](docs/dev/ARCHITECTURE.md)
[![Python](https://img.shields.io/badge/Python-3.11%2B-38bdf8?style=for-the-badge&labelColor=090a0d)](app/requirements.txt)
[![License](https://img.shields.io/badge/License-Source--Available%20EULA-64748b?style=for-the-badge&labelColor=090a0d)](LICENSE)

<h3>Voice-first PC control for Windows — built for English, Hindi, and Hinglish speakers.</h3>
<p>
  <strong>Hold any key. Say what you want. Done.</strong><br />
  Volume, apps, music, timers, and power commands run offline on your PC. Deeper questions go to fast cloud AI with zero API-key setup, paired with a compact top-screen <strong>Windows Notch</strong>.
</p>

<p>
  <a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ">Microsoft Store (Recommended)</a>
  &nbsp;&middot;&nbsp;
  <a href="https://www.getkalki.xyz">Website &amp; Account</a>
  &nbsp;&middot;&nbsp;
  <a href="INSTALLATION_GUIDE.md">Install Guide</a>
  &nbsp;&middot;&nbsp;
  <a href="CHANGES.md">Changelog</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/PLAN_90_DAY_EXECUTION.md">90-Day Plan</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/HANDBOOK.md">Handbook</a>
  &nbsp;&middot;&nbsp;
  <a href="SECURITY.md">Security</a>
</p>

</div>

---

> [!IMPORTANT]
> **Project Status (`v2.4.3` — 14 Dec 2026):** KALKI is **source-available** under a proprietary EULA ([`LICENSE`](LICENSE)). Offline PC commands run locally without third-party API keys, while Cloud AI & synced Marketplace purchases connect to [`getkalki.xyz`](https://www.getkalki.xyz). See [`docs/KALKI-Release-Check.md`](docs/KALKI-Release-Check.md) and [`docs/PLAN_90_DAY_EXECUTION.md`](docs/PLAN_90_DAY_EXECUTION.md) for current candidate checks and release gates.

---

## Core Capabilities

- **Hold-to-Talk Offline PC Control:** Bind any key or mouse button (`Mouse 5`, `F9`, `Right Alt`, etc.). Control Windows volume, brightness, apps, media playback (Spotify / YouTube / Apple Music), voice timers, Focus DND, and cancellable shutdown/restart commands offline in **English, Hindi, and Hinglish**.
- **Top-Screen Windows Notch:** Compact smoked-glass panel keeping active music (with lyrics & per-app volume), timers, Focus status, clipboard history, and drag-and-drop files one glance away, with automatic fullscreen hiding and theme-reactive shaders.
- **Optional Cloud AI & Expressive Speech (No API Keys Required):** Deeper questions and writing route through `getkalki.xyz` across **7 UI languages** (`EN`, `HI`, `ES`, `DE`, `FR`, `JA`, `NL`) with Neural HD / Piper / SAPI voices, emotion prosody controls, and uncapped Savage mode replies.
- **Wallpaper-Engine Live Theme Workshop & Desktop Companions:** Includes **15 free built-in palettes**, **71 live animated shader themes** (`14` free starter packs across `24` presets), **12 illustrated scenes**, **Bolt + 5 plan pets + 26 collectible companions**, **2 outfits**, and **5 bundles** synced with [`getkalki.xyz/marketplace`](https://www.getkalki.xyz/marketplace).
- **Analytics, Shield & Defensive Cyber Toolkit:** Automatic Screen Time with hourly activity heatmap and category trends, Defender Quick Scan & live threat sweeps, and domain/TLS/port auditing (`SECURITY_LABS_ENABLED` + verified targets).

---

## Install & Distribution Channels

| Channel | Package | Signing & SmartScreen | Where to Get It |
|---|---|---|---|
| **Microsoft Store (Recommended)** | Store-managed MSIX (`2.4.1.0` live; `2.4.3.0` MSIX staged) | **Signed by Microsoft Store** (no SmartScreen warning, automatic Store updates) | [Microsoft Store (`9P6HJPQZBGFQ`)](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) |
| **GitHub Releases (Direct)** | `KALKI-2.4.3-win-x64.exe` / `.msi` / `.msix` | **Currently unsigned** — Windows SmartScreen will warn until OV code-signing is funded | [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |

> [!NOTE]
> Every GitHub release includes `SHA256SUMS.txt`. Unless you specifically need the standalone `.exe`/`.msi`, install from the **Microsoft Store** for a signed, verified install.

---

## Architecture Overview

See [`docs/dev/ARCHITECTURE.md`](docs/dev/ARCHITECTURE.md) and [`docs/HANDBOOK.md`](docs/HANDBOOK.md) for the full technical map.

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── src/main/           # Sandboxed windows, hotkeys (uiohook/koffi), sidecar supervisor, updater
│   ├── src/preload/        # Context-isolated IPC bridge (senderFrame-validated)
│   └── src/renderer/       # Main UI, Notch overlay, Pet overlay, voiceEngine
├── app/                    # Local Python 3.11+ / FastAPI loopback service (127.0.0.1)
│   ├── api_app.py          # FastAPI ASGI app + /ws/events + /ws/voice + legacy bridge
│   ├── server.py           # Legacy HTTP handler & core orchestration (scheduled for modular extraction)
│   ├── commands_*.py       # Offline Windows PC voice command handlers (English/Hindi/Hinglish)
│   ├── tool_policy.py      # Risk classification (READ / REVERSIBLE / CONSEQUENTIAL) & taint tracking
│   └── vault.py / db.py    # Windows DPAPI secret storage + SQLite FTS5 local persistence
├── web/                    # Next.js 16 + Clerk + Neon Postgres + Razorpay billing (getkalki.xyz)
├── microsoft_store/        # AppxManifest.xml & Store MSIX packaging scripts
├── tests/                  # Python pytest suite, Node desktop & web unit tests
├── tools/                  # PyInstaller --onedir sidecar builder & dev helpers
└── docs/                   # Consolidated engineering, execution, and growth documentation
```

---

## Quick Start (Development on Windows)

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Python 3.11+** (tested on Python 3.13)
- **Node.js 20+** and **npm**
- **Windows 10/11 SDK** (`makeappx.exe`, `signtool.exe` — only for `.msix` packaging)

### 1. Set up the Python sidecar & run desktop dev

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r app\requirements.txt -c app\requirements.lock.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt

npm --prefix desktop install
npm --prefix desktop run dev
```

### 2. Run checks & tests

```powershell
# Python unit, integration & security suite (Windows)
.\.venv\Scripts\python.exe -m pytest --tb=short
.\.venv\Scripts\python.exe -m ruff check app tests

# Desktop TypeScript, unit tests & build
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix desktop run build

# Web TypeScript, ESLint & unit tests
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint
npm --prefix web test
```

### 3. Build Sidecar, EXE, MSI & MSIX

```powershell
.\.venv\Scripts\python.exe tests\version_check.py
node tools/sync-workshop.mjs --check
.\.venv\Scripts\python.exe tools\build_sidecar.py
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win
powershell -ExecutionPolicy Bypass -File microsoft_store\build_msix.ps1 -SkipBuild
```

---

## Documentation Index

| Document | Purpose |
|---|---|
| [`docs/KALKI-Release-Check.md`](docs/KALKI-Release-Check.md) | `v2.4.2` release candidate review, counts & rollout gates |
| [`docs/KALKI_PREMIUM_AUDIT_2026-12-14.md`](docs/KALKI_PREMIUM_AUDIT_2026-12-14.md) | Product & design audit + remediation verification |
| [`docs/PLAN_90_DAY_EXECUTION.md`](docs/PLAN_90_DAY_EXECUTION.md) | Active 90-day turnaround plan (14 Dec 2026 – 14 Mar 2027) |
| [`docs/PHASE_1_2_ENGINEERING_SPEC.md`](docs/PHASE_1_2_ENGINEERING_SPEC.md) | File-by-file technical specs for Phase 1 & Phase 2 fixes |
| [`docs/GROWTH_AND_POSITIONING_PLAYBOOK.md`](docs/GROWTH_AND_POSITIONING_PLAYBOOK.md) | Positioning, Hinglish beta, ASO, SEO & 30-day content sprint |
| [`docs/HANDBOOK.md`](docs/HANDBOOK.md) | Architecture, UI/UX rules, dev workflow & live status |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | High-level milestone history & upcoming phase gates |
| [`docs/dev/ARCHITECTURE.md`](docs/dev/ARCHITECTURE.md) | System diagram, data flows & `server.py` extraction plan |
| [`docs/SUPPORT_AND_OPERATIONS.md`](docs/SUPPORT_AND_OPERATIONS.md) | Release checklist, Defender/SmartScreen, billing & incident ops |
| [`docs/upgrade/FEATURE_MATRIX.md`](docs/upgrade/FEATURE_MATRIX.md) | Current verified feature status & scope decisions |
| [`INSTALLATION_GUIDE.md`](INSTALLATION_GUIDE.md) | End-user & developer installation instructions |
| [`CHANGES.md`](CHANGES.md) | Dated release changelog |
| [`SECURITY.md`](SECURITY.md) & [`CONTRIBUTING.md`](CONTRIBUTING.md) | Security disclosure & contribution guidelines |
| [`PRIVACY.md`](PRIVACY.md) · [`TERMS.md`](TERMS.md) · [`LICENSE`](LICENSE) | Legal notices & proprietary EULA |
