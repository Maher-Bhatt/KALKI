<div align="center">

<a href="https://github.com/Maher-Bhatt/KALKI">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI — Voice Assistant for Windows" width="100%" />
</a>

<br />
<br />

[![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-v2.4.6%20MSIX%20Submitted-22c55e?style=for-the-badge&labelColor=090a0d)](https://apps.microsoft.com/detail/9P6HJPQZBGFQ)
[![GitHub Release](https://img.shields.io/badge/Releases-v2.4.6%20Latest-f97316?style=for-the-badge&labelColor=090a0d)](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.4.6)
[![Next Release](https://img.shields.io/badge/main-v2.5.0%20Release%20Candidate-fb923c?style=for-the-badge&labelColor=090a0d)](CHANGES.md#250-upcoming-release--main)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0ea5e9?style=for-the-badge&labelColor=090a0d)](https://www.getkalki.xyz/download)
[![Stack](https://img.shields.io/badge/Electron%2045%20%2B%20FastAPI-111318?style=for-the-badge&labelColor=090a0d&color=fb923c)](docs/dev/ARCHITECTURE.md)
[![License](https://img.shields.io/badge/License-Proprietary%20EULA-64748b?style=for-the-badge&labelColor=090a0d)](LICENSE)

<h3>Voice-first PC control &amp; live screen copilot for Windows — built for English, Hindi, and Hinglish speakers.</h3>
<p>
  <strong>Hold any key. Say what you want. Done.</strong><br />
  Volume, apps, music, timers, and power commands run offline on your PC. Deeper questions, hosted English Neural voice, native UIA/OCR screen understanding, and Live Copilot route cleanly through <code>getkalki.xyz</code> with zero API-key setup, paired with a compact top-screen <strong>Windows Notch</strong>.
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
  <a href="docs/MASTER_ROADMAP.md">Master Roadmap</a>
  &nbsp;&middot;&nbsp;
  <a href="docs/HANDBOOK.md">Handbook</a>
  &nbsp;&middot;&nbsp;
  <a href="SECURITY.md">Security</a>
</p>

</div>

---

> [!IMPORTANT]
> **Project Status (24 Dec 2026):** Latest published release is **`v2.4.6`** ([Releases](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.4.6) · direct download via [`getkalki.xyz/download`](https://www.getkalki.xyz/download) · Microsoft Store `2.4.6.0` MSIX update submitted). The private `main` branch holds the **`v2.5.0`** release candidate (rebuilt `.exe`/`.msi`/`KALKI.msix` pending hardware QA, switching auto-updates to `getkalki.xyz/updates`). KALKI is **proprietary** under its EULA ([`LICENSE`](LICENSE)).

---

## Core Capabilities

- **Hold-to-Talk Offline PC Control:** Bind any key or mouse button (`Mouse 5`, `F9`, `Right Alt`, etc.). Control Windows volume, brightness, apps, media playback (Spotify / YouTube / Apple Music), voice timers, Focus DND, and cancellable shutdown/restart commands offline in **English, Hindi, and Hinglish**.
- **Top-Screen Windows Notch:** Compact smoked-glass panel keeping active music (with lyrics & per-app volume), timers, Focus status, clipboard history, and drag-and-drop files one glance away, with automatic fullscreen hiding and theme-reactive shaders.
- **Zero-Key Cloud AI & Expressive Neural Voice (Free, Pro, Ultra):** Sign in at launch with Google, Microsoft, GitHub, or Email (`kalki://` handoff; **3-day Ultra trial** on new accounts, plus **Founders Circle** 1-on-1 call for the first 100 paid subscribers). Deeper questions and **Hosted English Voice (`canopylabs/orpheus-v1-english`)** work on **Free, Pro, and Ultra** plans alongside Edge Neural HD (`edge-tts`) and Piper / Windows SAPI fallbacks across **7 UI languages** (`EN`, `HI`, `ES`, `DE`, `FR`, `JA`, `NL`).
- **Native Windows Screen Intelligence & Live Copilot (`v2.5.0` on `main`):** Pro and Ultra unlock **Screen Vision** (in-process COM UI Automation tree mapping, WinRT multi-locale OCR, `Show Numbers` anchor badges `1–48`, coordinate grid snapping, overlay self-exclusion, and `ControlGuard` drift/takeover protection) and opt-in **KALKI Live Copilot** powered by **Gemini 3.8 Live** ephemeral single-use tokens.
- **Wallpaper-Engine Live Theme Workshop & Desktop Companions:** Includes **15 free built-in palettes**, **71 live animated shader themes** (`14` free starter packs across `24` presets), **12 illustrated scenes**, **Bolt + 5 plan pets + 26 collectible companions**, **2 outfits**, and **5 bundles** synced with [`getkalki.xyz/marketplace`](https://www.getkalki.xyz/marketplace).
- **Analytics, Shield & Defensive Cyber Toolkit:** Automatic Screen Time with hourly activity heatmap and category trends, Defender Quick Scan & live threat sweeps, and domain/TLS/port auditing (`SECURITY_LABS_ENABLED` + verified targets).

---

## Install & Distribution Channels

| Channel | Package | Signing & Install Notes | Where to Get It |
|---|---|---|---|
| **Microsoft Store (Recommended)** | Store-managed MSIX (`2.4.6.0` submitted) | **Signed by Microsoft Store** (no SmartScreen warning, automatic Store updates) | [Microsoft Store (`9P6HJPQZBGFQ`)](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) |
| **Website & Releases (Direct PC Install)** | `KALKI-2.4.6-win-x64.exe` / `.msi` | **Currently unsigned** — install `.exe`/`.msi` directly from [`getkalki.xyz/download/windows`](https://www.getkalki.xyz/download/windows) with in-app updates via `getkalki.xyz/updates` (`SHA256SUMS.txt` included) | [Direct `.exe`](https://www.getkalki.xyz/download/windows) · [`kalki-releases` (`v2.4.6`)](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.4.6) |
| **Store Reference MSIX** | `KALKI-2.4.6-win-x64.msix` (`2.4.6.0`) | Intentionally **unsigned** for Partner Center upload (Windows blocks unsigned `.msix` double-click installs unless sideload-signed with `microsoft_store/scripts/sign.ps1`) | [`kalki-releases` (`v2.4.6`)](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.4.6) |

> [!NOTE]
> Use the **Microsoft Store** or `KALKI-2.4.6-win-x64.exe` when installing on a Windows 10/11 PC. Do not double-click the raw unsigned `.msix` file directly outside Partner Center or a dev-signed sideload.

---

## What's Updating Next (`v2.5.0` GA & Beyond)

See [`CHANGES.md`](CHANGES.md#250-upcoming-release--main) and [`docs/MASTER_ROADMAP.md`](docs/MASTER_ROADMAP.md#next-version--v250-ga--v251-roadmap) for full task tracking:

1. **Publish `v2.5.0` Windows Installers & Store Update (`2.5.0.0`):** Rebuild `KALKI-2.5.0-win-x64.exe` / `.msi` / `KALKI.msix` from `main` (incorporating the launch sign-in gate, Neural HD voice + cloud fallback, Free-tier Hosted English voice copy, Live Copilot, and UIA/OCR grounding snap), run clean Windows 11 physical hardware soak, and promote GitHub Release `v2.5.0` out of Draft.
2. **Production Proof & Resend Release Mail Verification:** Verify `RELEASE_MAIL_ENABLED` announcement flow on opted-in accounts, populate Microsoft Store ratings, real testimonials, and official social links on `getkalki.xyz`, and verify Search Console / IndexNow indexing.
3. **`v2.5.1+` Architecture & Scale:** Finish retiring the remaining `1,777`-line `app/server.py` `legacy_bridge` into `app/routes_*.py` FastAPI routers, evaluate OV Authenticode code-signing for direct `.exe`/`.msi` installers, run the Hinglish campus beta (`50+` WAU, `≥ 95%` live mic command accuracy), and test Pro pricing / international checkout improvements.

---

## Architecture Overview

See [`docs/dev/ARCHITECTURE.md`](docs/dev/ARCHITECTURE.md) and [`docs/HANDBOOK.md`](docs/HANDBOOK.md) for the full technical map.

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── src/main/           # Sandboxed windows, auth launch gate, hotkeys (uiohook/koffi), sidecar, guideOverlay, updater
│   ├── src/preload/        # Context-isolated IPC bridge (senderFrame-validated)
│   └── src/renderer/       # Main UI, Notch overlay, Pet overlay, PointerOverlay, voiceEngine
├── app/                    # Local Python 3.11+ / FastAPI loopback service (127.0.0.1)
│   ├── api_app.py          # FastAPI ASGI app + /ws/events + /ws/voice + modular routers
│   ├── server.py           # Core compatibility bridge (1,777 lines, retiring into routes_*.py)
│   ├── live_session.py     # KALKI Live Copilot client (Gemini 3.8 Live ephemeral sessions)
│   ├── uia_map.py / ocr_native.py / control_guard.py  # Native Win UIA, WinRT OCR, safe click/takeover guard
│   ├── tts_service.py / cloud_ai.py                   # Edge Neural HD, Hosted Orpheus TTS fallback, Piper, SAPI
│   ├── commands_*.py       # Offline Windows PC voice command handlers (English/Hindi/Hinglish)
│   ├── tool_policy.py      # Risk classification (READ / REVERSIBLE / CONSEQUENTIAL) & taint tracking
│   └── vault.py / db.py    # Windows DPAPI secret storage + SQLite FTS5 local persistence
├── web/                    # Next.js 16 + Clerk + Neon Postgres + Razorpay + Resend (getkalki.xyz)
├── microsoft_store/        # AppxManifest.xml & Store MSIX packaging/signing/validation scripts
├── tests/                  # Python pytest suite, Node desktop & web unit tests
├── tools/                  # PyInstaller --onedir sidecar builder, workshop sync & dev helpers
└── docs/                   # Consolidated engineering, execution, audit, and growth documentation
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

# Web TypeScript, ESLint, Next build & unit tests
npx --prefix web next typegen
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint
npm --prefix web test
npm --prefix web run build
```

### 3. Build Sidecar, EXE, MSI & MSIX

```powershell
.\.venv\Scripts\python.exe tests\version_check.py
node tools/sync-workshop.mjs --check
.\.venv\Scripts\python.exe tools\build_sidecar.py
.\.venv\Scripts\python.exe tools\build_sidecar.py --check
npm --prefix desktop run typecheck
npm --prefix desktop run pack:win
powershell -ExecutionPolicy Bypass -File microsoft_store\build_msix.ps1 -SkipBuild
```

---

## Documentation Index

| Document | Purpose |
|---|---|
| [`CHANGES.md`](CHANGES.md) | Dated release history (`v2.4.6` Live + `v2.5.0` Upcoming) |
| [`INSTALLATION_GUIDE.md`](INSTALLATION_GUIDE.md) | End-user & developer installation instructions (EXE, MSI, MSIX) |
| [`docs/MASTER_ROADMAP.md`](docs/MASTER_ROADMAP.md) | Task-by-task execution waves (`v2.4.x` -> `v2.5.0` GA & `v2.5.1+`) |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | High-level milestone history & next-version gates |
| [`docs/HANDBOOK.md`](docs/HANDBOOK.md) | Architecture, UI/UX rules, dev workflow & live status |
| [`docs/dev/ARCHITECTURE.md`](docs/dev/ARCHITECTURE.md) | System topology, security invariants & `server.py` router retirement plan |
| [`docs/upgrade/FEATURE_MATRIX.md`](docs/upgrade/FEATURE_MATRIX.md) | Current verified feature status & scope decisions |
| [`docs/PLAN_90_DAY_EXECUTION.md`](docs/PLAN_90_DAY_EXECUTION.md) | 90-day execution log & operational checklist |
| [`docs/GROWTH_AND_POSITIONING_PLAYBOOK.md`](docs/GROWTH_AND_POSITIONING_PLAYBOOK.md) | Positioning, Hinglish beta, ASO, SEO & 30-day content sprint |
| [`docs/SUPPORT_AND_OPERATIONS.md`](docs/SUPPORT_AND_OPERATIONS.md) | Release checklist, Defender/SmartScreen, billing & incident ops |
| [`docs/KALKI-Release-Check.md`](docs/KALKI-Release-Check.md) | Release review, workshop counts & rollout verification |
| [`SECURITY.md`](SECURITY.md) & [`CONTRIBUTING.md`](CONTRIBUTING.md) | Security disclosure & contribution guidelines |
| [`PRIVACY.md`](PRIVACY.md) · [`TERMS.md`](TERMS.md) · [`LICENSE`](LICENSE) | Privacy notice, Terms of Use & proprietary EULA |
