<div align="center">

<a href="https://github.com/Maher-Bhatt/KALKI">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI v2.0 — Local-First AI Desktop Companion" width="100%" />
</a>

<br />
<br />

[![Desktop](https://img.shields.io/badge/Desktop-v2.4.0-f97316?style=for-the-badge&labelColor=090a0d)](https://github.com/Maher-Bhatt/KALKI/releases)
[![MSIX](https://img.shields.io/badge/MSIX-2.4.0.0-22c55e?style=for-the-badge&labelColor=090a0d)](https://apps.microsoft.com/detail/9P6HJPQZBGFQ)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0ea5e9?style=for-the-badge&labelColor=090a0d)](marketing/download.html)
[![Stack](https://img.shields.io/badge/Electron%2045%20%2B%20FastAPI-111318?style=for-the-badge&labelColor=090a0d&color=fb923c)](docs/HANDBOOK.md)
[![Python](https://img.shields.io/badge/Python-3.11%2B-38bdf8?style=for-the-badge&labelColor=090a0d)](app/requirements.txt)
[![License](https://img.shields.io/badge/License-KALKI%20EULA-22c55e?style=for-the-badge&labelColor=090a0d)](LICENSE)

<h3>Your local-first AI desktop companion &amp; command center for Windows.</h3>
<p>
  <strong>Bolt</strong> (44-pose 2D robot companion), a compact beat-synced <strong>Dynamic Island Notch</strong> with app scenes,<br />
  natural English/Hinglish/Hindi voice control, Windows power &amp; Focus automation, and Free / Pro / Ultra cloud sync.
</p>

<p>
  <a href="https://github.com/Maher-Bhatt/KALKI/releases">Releases</a>
  &nbsp;&middot;&nbsp;
  <a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ">Microsoft Store</a>
  &nbsp;&middot;&nbsp;
  <a href="https://www.getkalki.xyz">Account &amp; Plans</a>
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

## What's in KALKI `v2.4.0`

- **Music by app:** Say "play X on YouTube, Spotify or Apple Music" and KALKI uses that app instead of its own player.
- **A full app tour:** KALKI and your pet walk new users through every page, out loud; replay it from Settings.
- **Better updates:** Release notes, a download bar, one notification when an update is ready, and a "what's new" card after it installs.
- **Plan reminders:** A heads-up 3 days and 1 day before a plan ends, on the day, and if a payment fails (never for a plan that renews).
- **Website scanner:** "scan <domain>" checks 41 sensitive files, cookies, HSTS and CSP quality, CORS, outdated libraries and more, and gives an A+ to F grade with what to fix first.
- **Deep scan and attack-surface brief:** The same graded reports, library versions read from loaded scripts, public source maps, SPF and DMARC weaknesses.
- **Link safety check:** Catches fake brand names, follows short links, flags brand-new domains and login forms that send your password elsewhere.
- **Savage mode:** Swears when you escalate (no slurs, threats or self-harm). Replies vary more and stop repeating the same openings.
- **One English:** The language list has one English (plus Hindi, Spanish, French, German, Japanese).
- **Notch and pet:** They recover on their own if they stop taking clicks, after sleep or a display change; a pet can no longer freeze mid-drag. The notch takes clicks ahead of an overlapping pet and works with the companion off.
- **Headsets:** Hold-to-talk releases the mic as soon as you stop, and replies release the speaker when they end.
- **Store sign-in:** The browser now hands the sign-in back to the Microsoft Store version.
- **Routines:** Starting one that is already on says so instead of opening its apps again; say "restart <routine>" to run it anyway.
- **Notch and animations:** Buttons work while the notch is still opening; smoother springs and no heavy blur.

### Earlier in `v2.3`

- **Pet Outfits (`desktop/src/shared/pets.ts`, `Bolt.tsx`, `PetRoster.tsx`):** Every pet can wear a hoodie (7 colours), goggles, a watch and sneakers, drawn on the shared rig and set per pet in **Settings → Companion**, on every plan.
- **Pop Out Fix (`desktop/src/main/petDragLogic.ts`):** Pulling a pet out of the notch no longer snaps it straight back in.
- **Redrawn Scenes & Theme Picker (`SceneBackdrop.tsx`, `Settings.tsx`):** Northern Lights, Deep Space and Sakura Dusk redrawn in detail, a shared cinematic finish (bloom, vignette, grain) on every scene, and live preview cards for scenes and palettes.
- **Scene-Matched Notch (`NotchWindow.tsx`, `notch.css`):** With a scene on, the notch shows it behind frosted tiles.
- **Invoices & PDF Receipts (`web/app/account/invoices/`, `web/lib/billing/{pdf,receipt,receiptStore}.ts`):** Numbered receipts (`KAL-YYYY-00001`, stored in Neon) for every payment, downloadable as PDFs by customers and admins. Receipts, not GST tax invoices.
- **Admin Graphs (`web/app/admin/Charts.tsx`):** Signups, voice use, payments, plan mix, activity and bug-report charts with hover values and table views.
- **Microsoft Store & New Website:** Store link on getkalki.xyz and a redesigned site with motion.

### Earlier in `v2.2.0`

- **Multiple Animal Companions (`desktop/src/shared/pets.ts`, `Bolt.tsx`, `PetRoster.tsx`):** Choose between **Bolt** (Free), **Cat** & **Dog** (Pro — 3 pets), and **Fox**, **Bunny** & **Panda** (Ultra — all 6 pets), drawn procedurally on the shared rig with CSS tail wags and server-enforced plan entitlements.
- **System Theme, Pro/Ultra Dark Palettes & Illustrated Scenes (`desktop/src/shared/theme.ts`, `SceneBackdrop.tsx`):** Follows Windows Light/Dark live (**System**), unlocks Graphite/Midnight/Forest (Pro) and True Black OLED/Aurora (Ultra) dark palettes, and renders frosted-glass SVG desktop scenes (**Campfire Night**, **Neon Drive**, **Northern Lights**, **Deep Space**, **Sakura Dusk**).
- **Searchable Settings, Planner Quick Capture & Motion Tokens (`Settings.tsx`, `PlannerPage.tsx`, `motion.ts`):** Category rail and instant cross-setting search in **Settings**, unified quick-capture bar on **Planner Today**, cohesive `--dur-*`/`--ease-*` motion tokens with `prefers-reduced-motion` support, smarter fullscreen detection, and clean removal of legacy v1 browser UI.
- **Account Billing Dashboard, Emails & Admin (`web/app/account/`, `web/app/admin/`, `web/lib/email.ts`):** Full `getkalki.xyz` marketing & account portal with Razorpay invoice history, printable receipts, 2-step cancel flow, 24-hour refund policy, idempotent billing ledger locks, optional Resend transactional receipt emails, and an `/admin` business metrics dashboard.
- **Compact Dynamic Island Notch, Multilingual Voice & Music Studio:** Idle CPU down to `~0.85%`, App Scenes, Hide-in-Fullscreen, Clipboard History (10 items), File Shelf, Inline Quick Toggles, Voice Timers, live beat-synced dancing, LRCLIB synced lyrics, SMTC seek + per-app volume scroll, Liked Songs, voice playlists, `app/locale_voices.py` native speech per language, and real Windows `app/power.py` controls + Undo + Screen Capture Log.

---

## Core Workspace Capabilities

| Surface | Capabilities |
| :--- | :--- |
| **Home, Chat & Plans** | Golden-hour workstation with Focus timer, Today Smart Digest, CPU/RAM/GPU telemetry, Markdown chat, file/vision attachments, inline approval cards, and daily cloud usage meters (`PlanPage`). |
| **Bolt 2D Robot Companion** | Click-through transparent overlay robot with 44 procedural poses (`dance`, `head-bob`, `air-guitar`, `sleep`, `wave`, `celebrate`), beat-synced motion, Notch docking/pull-out drag, idle corner naps, and opt-in rage-lock guards. |
| **Dynamic Island Notch & Widgets** | Compact multi-row smoked-glass deck with App Scenes, Hide-in-Fullscreen, album-art accent tinting, live beat equalizer, synced lyrics, seek bar, per-app volume scroll, 10-item clipboard history, file shelf, inline quick toggles, voice timers, and Focus DND ring. |
| **Voice & Native Regional Speech** | Hold-to-talk capture (`Mouse 5`, `Mouse 4`, `Middle Mouse`, `F9`, or custom hotkey with `koffi` Win32 fallback polling) across 9 languages (`en-IN`/`US`/`GB`, `hi-Latn`, `hi-IN`, `es`, `fr`, `de`, `ja`, `nl`), per-language free native Edge Neural voices, opt-in ElevenLabs/OpenAI/Piper synthesis, Electronic DSP, and Badass Pro Max Savage mode. |
| **Music Studio & Taste Engine** | Shorts-free YouTube resolution, liked songs, voice playlists, play queue, history recall (`"what was that song?"`), similar tracks, Apple Music / Spotify / built-in routing without opening unwanted background players, and bundled offline tracks with HTTP `206` range streaming. |
| **Planner, Activity, Screen Time & Memory** | Tasks, repeating reminders, FTS5 notes search, Meeting Recorder action-item extraction, Screen Time with resolved Microsoft Store app names, Screen Capture Log, Action Undo history, and editable Memories with source tags. |
| **Security & 7-Tab Settings** | Windows Defender Quick Scan verdicts & Exit-2 threat verification, Quarantine Vault restore safety, Threat Shields, Wi-Fi audit, Site/SSL Watchdog, DPAPI + AES-256-GCM Secret Vault, IMAP/OAuth VIP email alerts, accessibility focus rings, and `.zip` profile backups. |

---

## Companion & Local Defense

<p align="center">
  <img src="marketing/assets/kalki_pet_live.svg" alt="Bolt — KALKI 2D Robot Companion" width="49%" />
  &nbsp;
  <img src="marketing/assets/kalki_radar_live.svg" alt="KALKI Local Security &amp; Defender Telemetry" width="49%" />
</p>

---

## Plans & Cloud Quotas

Every local feature on your Windows PC is **free forever** (Notch, Bolt, music controls, timers, screen time, undo, offline voice commands, clipboard history, and file shelf). Paid plans on [getkalki.xyz/upgrade](https://www.getkalki.xyz/upgrade) unlock higher daily cloud AI/voice quotas, premium voices, cross-PC memory sync, and priority models (INR in India, USD elsewhere):

| Plan | India (INR) | International (USD) | Cloud AI / Day | Voice Turns / Day | Highlights |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Free** | `₹0` | `$0` | `40` | `20` | All local features + Chat sync + Free neural voices |
| **Pro** | `₹299/mo` · `₹2,999/yr` | `$6.99/mo` · `$69.99/yr` | `400` | `200` | Screen understanding, Research mode, Chat & Memory sync, Premium voices |
| **Ultra** | `₹799/mo` · `₹7,999/yr` | `$24.99/mo` · `$249.99/yr` | `1,500` | `800` | Flagship models first, everything in Pro, early feature access |

---

## Install & Distribution Channels

| Package | Audience | Update Channel | Where to Get It |
| :--- | :--- | :--- | :--- |
| **`KALKI-2.4.0-win-x64.exe`** | Standard Windows 10/11 x64 users | Automatic delta updates (`electron-updater` via `latest.yml`) | [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |
| **`KALKI-2.4.0-win-x64.msi`** | Per-machine / enterprise deployment | GitHub Releases | [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |
| **`KALKI-2.4.0-win-x64.msix`** (`2.4.0.0`) | Microsoft Store & Windows App Installer | Microsoft Store (`store_build.txt` disables GitHub auto-updater) | [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) / [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) |

> [!NOTE]
> Every release ships with `SHA256SUMS.txt` on [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases). Direct GitHub installers are not yet EV code-signed (Azure Trusted Signing is planned after Store rollout); verify checksums before choosing **More info → Run anyway** on Windows SmartScreen.

---

## Architecture

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── src/main/           # Windows, hotkeys, Focus DND, appScene, fullscreen, clipHistory, fileShelf, overlayHitTest, updater
│   ├── src/preload/        # Context-isolated IPC bridge (`kalki` API)
│   ├── src/renderer/       # Golden-Hour UI, Bolt 2D Robot, Compact Notch, Music Studio, Plan & Settings
│   └── petlab/             # Local Vite harness (`petlab`: Bolt poses, Notch & Main window previews)
├── app/                    # Local Python / FastAPI loopback service (127.0.0.1)
│   ├── api_app.py          # FastAPI + Uvicorn ASGI app & `/ws/events`, `/ws/voice` WebSocket hubs
│   ├── server.py           # Core orchestrator, TTS routing, tool dispatch & legacy HTTP fallback
│   ├── power.py            # Windows shutdown/restart/sleep/lock countdowns + abort (`shutdown /a`)
│   ├── beat.py / lyrics.py / music_lists.py # Real-time beat pulse, LRCLIB synced lyrics, likes/playlists/history
│   ├── timers.py / undo.py / screen_log.py  # Voice timers, undo stack, screen capture audit log
│   ├── locale_voices.py / speech_providers.py / piper_speech.py # Regional Edge, ElevenLabs/OpenAI & offline Piper TTS
│   ├── approvals.py        # Natural English/Hinglish/Hindi approval & cancellation gate
│   ├── antivirus.py        # Honest Defender Quick Scan verdicts + Quarantine restore checks
│   ├── media_mod.py / hardware_detect.py # WinRT GSMTC + radios + COM/WMI + DDC/CI brightness
│   └── vault.py            # Windows DPAPI secret sealing & AES-256-GCM storage
├── web/                    # Next.js 16 + Clerk + Neon Postgres + Razorpay subscriptions, E2EE sync & legal pages
├── marketing/              # Static showcase site (Overview, Companion, Security, Docs, Downloads)
├── microsoft_store/        # Partner Center `AppxManifest.xml` (`2.0.0.0`), Store assets & MSIX scripts
├── tests/                  # Automated Python pytest suite, Node desktop & billing tests (`version_check.py`)
├── tools/                  # PyInstaller `--onedir` sidecar builder & sandbox dev helpers
└── docs/                   # Single-source-of-truth `HANDBOOK.md`, `KALKI_PLAN_V3.md` & `ROADMAP.md`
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

*(Preview Bolt, the Notch, and Main views interactively with `npm --prefix desktop run petlab`.)*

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

# Web portal TypeScript, ESLint & Razorpay billing unit tests
.\web\node_modules\.bin\tsc.cmd -p web\tsconfig.json --noEmit
npm --prefix web run lint
npm --prefix web test
```

---

## Privacy & Security Architecture

- **Local-First Storage:** Chats, memories, tasks, clipboard history, screen capture logs, and music taste stay locally in `%APPDATA%\KALKI\` (`SQLite`). Optional KALKI Account sign-in ([getkalki.xyz](https://www.getkalki.xyz)) adds end-to-end encrypted cross-device thread/memory sync and metered Cloud AI quotas.
- **OS-Backed Key Protection:** API keys and secrets are sealed with **Windows DPAPI** and **AES-256-GCM** (`app/vault.py`) before touching disk.
- **Server-Verified Billing:** Subscription plans live in Clerk server metadata (`kalkiBilling`) and are updated only after Razorpay checkout/webhook HMAC signature verification—desktop clients cannot self-promote plans.
- **Explicit Confirmation & Undo:** Destructive actions and Windows power transitions wait for explicit approval with active cancellation (`"cancel the shutdown"`) and undo tracking.
- **Process Isolation:** Renderers run sandboxed with `contextIsolation: true`, `nodeIntegration: false`, strict CSP, and talk exclusively to the loopback FastAPI sidecar (`127.0.0.1`) using an ephemeral per-session token.

---

## Documentation & Legal

- [Installation & Troubleshooting Guide](INSTALLATION_GUIDE.md)
- [Release Changelog (`CHANGES.md`)](CHANGES.md)
- [Architecture Handbook (`docs/HANDBOOK.md`)](docs/HANDBOOK.md)
- [Product Plan (`docs/KALKI_PLAN_V3.md`)](docs/KALKI_PLAN_V3.md) · [Roadmap (`docs/ROADMAP.md`)](docs/ROADMAP.md)
- [Privacy Policy](PRIVACY.md) · [Terms of Service](TERMS.md) · [EULA License](LICENSE)
