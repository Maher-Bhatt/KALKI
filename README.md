<div align="center">

<a href="https://www.getkalki.xyz">
  <img src="marketing/assets/kalki_hero_live.svg" alt="KALKI v2.5.0 — Voice Assistant, Windows Notch & Live Screen Copilot" width="100%" />
</a>

<br /><br />

<a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ"><img src="https://img.shields.io/badge/Microsoft%20Store-Listing%20Live%20(2.5.0.0%20MSIX)-22c55e?style=for-the-badge&logo=microsoft&logoColor=white&labelColor=090a0d" alt="Microsoft Store" /></a>
<a href="https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0"><img src="https://img.shields.io/badge/Release-v2.5.0%20Latest-f97316?style=for-the-badge&logo=github&logoColor=white&labelColor=090a0d" alt="GitHub Release v2.5.0" /></a>
<a href="https://www.getkalki.xyz"><img src="https://img.shields.io/badge/Website-getkalki.xyz-f59e42?style=for-the-badge&logo=vercel&logoColor=white&labelColor=090a0d" alt="getkalki.xyz" /></a>
<img src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20(x64)-38bdf8?style=for-the-badge&logo=windows&logoColor=white&labelColor=090a0d" alt="Windows 10 / 11 x64" />
<a href="docs/dev/ARCHITECTURE.md"><img src="https://img.shields.io/badge/Stack-Electron%2045%20%2B%20FastAPI-a855f7?style=for-the-badge&labelColor=090a0d" alt="Electron 45 + FastAPI" /></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/License-Proprietary%20EULA-64748b?style=for-the-badge&labelColor=090a0d" alt="License" /></a>

<br /><br />

<h1>Talk to your PC. It actually does it.</h1>
<p>
  <strong>A fast, voice-first AI assistant, Dynamic Island Windows Notch, interactive desktop pet companion, and real-time screen-seeing Live Copilot built specifically for Windows 10 &amp; 11.</strong>
</p>
<p>
  <a href="https://apps.microsoft.com/detail/9P6HJPQZBGFQ"><strong>Microsoft Store (Recommended)</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="https://www.getkalki.xyz/download/windows"><strong>Direct Installer (.exe)</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0"><strong>Releases Repo</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="https://www.getkalki.xyz/marketplace"><strong>Theme Workshop</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="CHANGES.md"><strong>Changelog</strong></a>
  &nbsp;&bull;&nbsp;
  <a href="docs/HANDBOOK.md"><strong>Handbook</strong></a>
</p>

<br />

<img src="marketing/assets/kalki_v25_bento.svg" alt="KALKI v2.5.0 Signature Pillars" width="100%" />

</div>

<br />

> [!IMPORTANT]
> **Distribution Status (`v2.5.0` — 26 Dec 2026):** **`v2.5.0`** installers (`KALKI-2.5.0-win-x64.exe`, `.msi`, `KALKI-2.5.0-win-x64.msix`, `latest.yml`, and `SHA256SUMS.txt`) are published on [`Maher-Bhatt/kalki-releases`](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0) and served via [`getkalki.xyz/download`](https://www.getkalki.xyz/download). Microsoft Store listing [`9P6HJPQZBGFQ`](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) is live (`2.5.0.0` MSIX Store package updated). Source code remains proprietary under [`LICENSE`](LICENSE).

---

## What's New & Signature Capabilities in `v2.5.0`

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎙️ Zero-Key Voice Control &amp; Neural Speech</h3>
      <ul>
        <li><strong>Hold-to-Talk Hotkey:</strong> Bind any keyboard key or mouse side button (<code>Mouse 5</code>, <code>F9</code>, <code>Right Alt</code>) via hardware-level hooks.</li>
        <li><strong>Offline PC Control:</strong> Adjust volume/brightness, launch apps, set timers, toggle Focus DND, control Spotify/YouTube/Apple Music, or trigger cancellable shutdowns offline.</li>
        <li><strong>8 Spoken Contexts, 7 UI Locales:</strong> Native English, Hindi, Hinglish, Spanish, French, German, Japanese, and Dutch translations bundled locally.</li>
        <li><strong>Expressive Neural HD Voice:</strong> Hosted English voice on Free, Pro &amp; Ultra alongside Edge Neural HD and local Windows SAPI/Piper fallbacks.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🧠 Live Copilot &amp; Screen Intelligence</h3>
      <ul>
        <li><strong>Opt-In Gemini Live Copilot (Pro / Ultra):</strong> Natural continuous voice conversations with instant barge-in cancellation, keyboard shortcut (<kbd>F8</kbd>), and real-time sync into Chat threads.</li>
        <li><strong>Zero-Lag Native BitBlt Capture:</strong> Dedicated Python Win32 GDI <code>BitBlt</code> stream with <code>32&times;18</code> frame-diff gating and human-input backoff so cursor &amp; gaming performance stay smooth.</li>
        <li><strong>UIA + OCR + Show Numbers (1–48):</strong> In-process Windows UI Automation tree mapping, <code>get_screen_context</code>, coordinate grid snap, and overlay capture exclusion.</li>
        <li><strong>ControlGuard Safety:</strong> Window-drift checks, manual mouse pause takeover, visual step trail overlay, and Notch/Home click approvals.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🪟 Dynamic Island Windows Notch &amp; Glitch UX</h3>
      <ul>
        <li><strong>Deterministic Notch FSM:</strong> Smooth hover-dwell top bar with DPI-safe multi-monitor clamping and automatic fullscreen game/video hiding.</li>
        <li><strong>Live Media &amp; Timers Pill:</strong> Track progress, synced lyrics, beat visualizer, and per-app audio scroll without leaving fullscreen work.</li>
        <li><strong>Productivity Deck:</strong> Quick system toggles, 10-slot clipboard history, drag-and-drop File Shelf, and unified <strong>Clear All</strong> alert sync.</li>
        <li><strong>Glacier Glass Onboarding:</strong> Glassmorphic setup walkthrough with automatic <strong>3-day Ultra Welcome Pass</strong> on new sign-ups and First-100 Founders tracking.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🎨 Wallpaper-Engine Themes, Pets &amp; Analytics</h3>
      <ul>
        <li><strong>71 Live Animated Shader Themes:</strong> Synced directly with <a href="https://www.getkalki.xyz/marketplace">getkalki.xyz/marketplace</a> — all 71 themes unlocked <strong>free on Ultra</strong>.</li>
        <li><strong>15 Free Palettes + 12 Illustrated Scenes:</strong> Light, dark, and auto System palettes plus interactive Glacier Glass / Campfire / Neon setups.</li>
        <li><strong>Desktop Companion Roster:</strong> Bolt (Free), Cat &amp; Dog (Pro), Fox, Bunny &amp; Panda (Ultra), outfits, plus 26 collectible companions.</li>
        <li><strong>Analytics, Shield &amp; Cyber Toolkit:</strong> Automatic app screen-time heatmaps, Windows Defender quick sweeps, and local DNS/TLS domain inspection.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Install & Distribution Channels

<div align="center">

| Channel | Package | Verification &amp; Updates | Download |
| :--- | :--- | :--- | :--- |
| **Microsoft Store** *(Recommended)* | Store-Signed MSIX (`2.5.0.0`) | Signed by Microsoft Store &middot; Automatic Store updates &middot; Zero SmartScreen warnings | [**Open Microsoft Store &rarr;**](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) |
| **Direct Windows Installer** | `KALKI-2.5.0-win-x64.exe` | NSIS Setup + built-in auto-updates via `getkalki.xyz/updates` (`SHA256SUMS.txt` verified; unsigned) | [**Download `.exe` &rarr;**](https://www.getkalki.xyz/download/windows) |
| **Enterprise MSI / GitHub** | `KALKI-2.5.0-win-x64.msi` | Clean MSI installer + `.blockmap` + `latest.yml` + `SHA256SUMS.txt` | [**GitHub Release `v2.5.0` &rarr;**](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0) |
| **Raw Store Package** | `KALKI-2.5.0-win-x64.msix` | Unsigned Partner Center payload (use Microsoft Store or sideload-sign via `sign.ps1`) | [**Release Assets &rarr;**](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0) |

</div>

---

## Plans & Limits (`getkalki.xyz`)

> Every new account starts with a **3-day Ultra trial** included on sign-in, and offline Windows controls work across all plans.

<div align="center">

| Tier | India (INR) | Global (USD) | Daily Cloud AI &amp; Voice | Exclusive Unlocks |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | **&#8377;0** | **$0** | `30` AI messages &middot; `15` voice turns | Offline PC commands, Windows Notch, **Bolt**, 15 palettes, Campfire Night, **Hosted English Voice** |
| **Pro** | **&#8377;299/mo** &middot; &#8377;2,999/yr | **$6.99/mo** &middot; $69.99/yr | `250` AI messages &middot; `100` voice turns &middot; `600k` tokens | **Screen Vision + Live Copilot**, **Cat &amp; Dog** pets, **5 live scenes**, full cross-device sync |
| **Ultra** | **&#8377;799/mo** &middot; &#8377;7,999/yr | **$24.99/mo** &middot; $249.99/yr | `800` AI messages &middot; `350` voice turns &middot; `2M` tokens | **All 71 Marketplace live themes FREE**, all **6 plan pets**, all **12 scenes**, **35% off** pets/bundles |

</div>

---

<details>
<summary><strong>Architecture &amp; Repository Layout</strong> (Electron 45 &middot; React 19 &middot; FastAPI &middot; Next.js 16)</summary>

```text
KALKI/
├── desktop/                # Electron 45 + React 19 + Vite 8 + Tailwind CSS 4 + Zustand
│   ├── src/main/           # Sandboxed windows, auth launch gate, hotkeys (uiohook/koffi), sidecar, overlayControllers
│   ├── src/preload/        # Context-isolated IPC bridge (senderFrame-validated)
│   └── src/renderer/       # Main UI, NotchWindow, PetWindow, PointerOverlay, liveEngine, 8 locale bundles
├── app/                    # Local Python 3.13 / FastAPI loopback service (127.0.0.1)
│   ├── api_app.py          # FastAPI ASGI app + /ws/events + /ws/voice + modular routers
│   ├── live_session.py     # KALKI Live Copilot client (Gemini Live + real-time Chat persistence)
│   ├── screen_stream.py    # Zero-lag Win32 GDI BitBlt streamer + 32x18 diff gating + human-input backoff
│   ├── uia_map.py / ocr_native.py / control_guard.py  # Native Win UIA, WinRT OCR, safe click/takeover guard
│   ├── tts_service.py / cloud_ai.py                   # Edge Neural HD, Hosted Orpheus TTS fallback, Piper, SAPI
│   ├── commands_*.py       # Offline Windows PC voice command handlers (English/Hindi/Hinglish)
│   ├── tool_policy.py      # Risk classification (READ / REVERSIBLE / CONSEQUENTIAL) & taint tracking
│   └── vault.py / db.py    # Windows DPAPI secret storage + SQLite FTS5 local persistence
├── web/                    # Next.js 16 + Clerk + Neon Postgres + Razorpay + Resend (www.getkalki.xyz)
├── microsoft_store/        # AppxManifest.xml (2.5.0.0) & Store MSIX build/sign/validation scripts
├── tests/                  # Python pytest suite, Node desktop & web unit tests
├── tools/                  # PyInstaller --onedir sidecar builder, workshop sync & dev helpers
└── docs/                   # Engineering specs, architecture, roadmaps & handbooks
```

</details>

<details>
<summary><strong>Quick Start &amp; Local Development on Windows 10/11</strong></summary>

### Prerequisites
- **Windows 10 (22H2+) or Windows 11 (64-bit)**
- **Python 3.11+** (tested on Python 3.13) &amp; **Node.js 20+**
- **Windows 10/11 SDK** (`makeappx.exe`, `signtool.exe` — only for `.msix` Store builds)

```powershell
# 1. Python sidecar environment
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r app\requirements.txt -c app\requirements.lock.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt

# 2. Desktop UI + Electron dev run
npm --prefix desktop install
npm --prefix desktop run dev

# 3. Verification suites
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m pytest --tb=short
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix web test
```

</details>

<details>
<summary><strong>Release Checksums Verification (SHA-256)</strong></summary>

Verify any direct download against `SHA256SUMS.txt` published alongside each [`kalki-releases`](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0) release:

```powershell
Get-FileHash .\KALKI-2.5.0-win-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

</details>

---

<div align="center">
  <sub>Built by <a href="https://www.getkalki.xyz/about">Maher Hardik Bhatt</a> &middot; <a href="SECURITY.md">Security</a> &middot; <a href="PRIVACY.md">Privacy</a> &middot; <a href="TERMS.md">Terms</a> &middot; <a href="INSTALLATION_GUIDE.md">Install Guide</a></sub>
</div>
