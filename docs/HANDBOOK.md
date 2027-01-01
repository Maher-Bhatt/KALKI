# KALKI Handbook — read this first

The single source of truth for anyone (human or AI agent) working on KALKI v2. Keep it
current: **every agent that finishes a piece of work updates "Status" and "Next" below in the
same commit.** If something here contradicts the code, the code wins — fix this file.

Last updated: 2026-12-14 (`v2.4.2` — Live Theme Workshop (`71` live themes, `15` free palettes, `26` collectible pets), Voices/Emotions/Savage, Shield & Cyber Toolkit, Analytics, and Admin hardening prepared for `main` merge & GitHub Release) · active branch `audit/optimize-and-harden`

> **Active Execution Authority:** Architecture and UI rules live here. For the full task-by-task Waves 1–6 plan, follow [`MASTER_ROADMAP.md`](MASTER_ROADMAP.md) alongside [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md) and [`PHASE_1_2_ENGINEERING_SPEC.md`](PHASE_1_2_ENGINEERING_SPEC.md). Earlier dated plans/prompts are archived in `docs/archive/`.

---

## 1. What we're building

KALKI is turning from a Python desktop assistant (v1.5) into a **sellable, Dexter-class
desktop companion** (v2): a calm main window, a **notch** at the top of the screen, a
**desktop pet** that lives on screen, **hold-to-talk** from anywhere, and later accounts,
billing and a hosted AI service so users never need their own API keys.

Owner: Maher Bhatt. Product decisions are his; ask before changing direction.

### The reference app, and the rule about it
Dexter (Dexter Forge Inc., installed at `C:\Users\maher\AppData\Local\Programs\Dexter`) is the
quality bar. We **study its behaviour** (window flags, interaction patterns, timings, settings
shape) and **write everything ourselves**. Never copy its code, images, sprites, sounds,
fonts, names (Dex, Toxic/Cutie/NPC…) or copy text, and don't make KALKI look like a clone. This
protects a product we intend to sell. Before launch a lawyer reviews Dexter's EULA against
how the study was done.

---

## 2. Architecture

```
desktop/  (Electron 45 + React 19 + TS + Tailwind 4 + Zustand)      app/  (Python, local service)
 ├─ main process: windows, tray, hotkey, prefs, sidecar  ──HTTP──▶  server.py on 127.0.0.1:PORT
 │    every API call goes through here (token never in pages)       + listener.py (wake word)
 ├─ ?win=main   main window (Home, Settings)                        SQLite store (db.py), DPAPI vault
 ├─ ?win=notch  notch overlay + the voice engine                    tool_policy / approvals
 └─ ?win=pet    pet overlay + pet-led setup                         personas, voice_turn, research…
```

- **Python stays the brain.** FastAPI + Uvicorn ASGI service (`app/api_app.py`) delegating to `app/server.py` (with `KALKI_LEGACY_HTTP=1` stdlib fallback), WebSocket pub/sub hub (`app/events.py`), SQLite persistence, DPAPI vault, tool policy/approvals, WinRT media & radio controls, WMI/DDC-CI brightness, personas, voice_turn, and research.
- **Electron is the body.** One renderer bundle, three windows chosen by `?win=`.
  `index.html` (main, with boot splash) and `overlay.html` (notch/pet, transparent).
- **Sidecar supervisor** (`desktop/src/main/sidecar.ts`) attaches to a running KALKI on the
  configured port or starts `server.py` + `listener.py` with the repo `.venv`, and stops only
  what it started. Token: `%APPDATA%\KALKI\data\api_token.txt` (or `KALKI_SANDBOX_DATA_DIR`).
- **Security model (don't weaken):** sandboxed renderers, `contextIsolation`, no
  `nodeIntegration`, strict CSP, IPC accepts only `/api/...` paths and GET/POST, no popups or
  navigation, http(s) links open in the user's browser. Overlays are click-through except
  elements marked `data-hit`.

### Key files
| Area | File |
|---|---|
| App lifecycle, windows, tray, IPC, dock/carry | `desktop/src/main/index.ts` |
| Service attach/launch, token, streaming | `desktop/src/main/sidecar.ts` |
| Desktop prefs (talk key, pet, notch, login start) | `desktop/src/main/prefs.ts` → `%APPDATA%\kalki-desktop\desktop.json` |
| Global key/mouse hook (uiohook-napi) | `desktop/src/main/hotkey.ts` |
| Page bridge (typed) | `desktop/src/preload/index.ts`, `desktop/src/renderer/src/lib/bridge.ts` |
| Voice engine (record → transcribe → chat → speak) | `desktop/src/renderer/src/audio/voiceEngine.ts` |
| Procedural sounds | `desktop/src/renderer/src/audio/sfx.ts` |
| Pet art + animations | `desktop/src/renderer/src/pet/Bolt.tsx`, `Mascot.tsx`, `pet.css` |
| Pet behaviour, drag, dock, poke | `desktop/src/renderer/src/pet/PetWindow.tsx` |
| Pet-led first run | `desktop/src/renderer/src/pet/Onboarding.tsx` |
| Notch | `desktop/src/renderer/src/notch/NotchWindow.tsx`, `desktop/src/main/overlayHitTest.ts` |
| Main window shell / Home / Settings | `components/Shell.tsx`, `pages/Home.tsx`, `pages/Settings.tsx` |
| Personas (Buddy/Savage/Calm) | `app/persona.py`, `app/ui/lib/persona.js` |
| Account (desktop): browser sign-in, kalki://, encrypted token | `desktop/src/main/account.ts` |
| Sign-in window (signed out) | `desktop/src/renderer/src/pages/AuthWindow.tsx` |
| Account site (Next.js + Clerk) | `web/` — `lib/desktopAuth.ts`, `lib/profile.ts`, `lib/chatStore.ts`, `app/desktop/*`, `app/api/desktop/*` |
| Dev/test helpers | `tools/dev/` (sandboxed service runner, CDP eval and screenshot) |

---

## 3. Design language

- **Surfaces ("golden hour"):** warm charcoal (`#0c0a09` / `#12100d` / `#1a1613`), hairlines `#2a2420`, champagne type (`#f8efe2`), low-sun gold accent (`#f0a24f`, `--accent-rgb`), sage ok, soft gold warn, coral danger, dusk lavender for "thinking". Light theme is warm porcelain with a deeper gold. The accent is a user pref (`prefs.accent`, Settings > Appearance, `lib/theme.ts`); never hardcode the old ember `#f97316`. Notch palette tokens live at the top of `notch/notch.css` (`--gh-*`); music tints from the album art (`--art`).
- **Type:** Segoe UI Variable (UI), Cascadia Mono / JetBrains Mono for metrics and section labels.
- **Layout grammar:** settings and lists are hairline-ruled rows (label + hint left, control right). Notch tiles are 12 compact cards in a 4-row dynamic smoked-glass panel (`NotchWindow.tsx`).
- **Motion:** spring curves (`--spring-pop`, `--spring-soft`, notch `--spring-open/close` as CSS `linear()`): open with a small overshoot, close with none, blur-morph between states. Preview the notch states at `npm --prefix desktop run petlab` → `/notch.html`. Purposeful and short; everything respects `prefers-reduced-motion` and pauses when docked/hidden/locked/Cinema Quiet.
- **Companion (Bolt):** an original flat 2D robot with bold outlines (`pet/Bolt.tsx`): cream shell, orange accents, a face screen whose eyes change shape per mood, springy antenna, 44 animated poses with props. `Mascot.tsx` holds only the shared `Pose` list and the holographic `FuturisticCompanion`. Preview every pose with `npm --prefix desktop run petlab`. Never reuse another product's character.
- **Glass:** main window uses Windows 11 acrylic (`backgroundMaterial`); transparent overlays (`NotchWindow`, `PetWindow`) use smoked-glass gradients and lit borders.
- **Sound:** synthesised procedurally in `sfx.ts`, capped under sound governor controls, never copied audio files.
- **Honesty rule:** no fake UI. Every dot, number, hardware capability, and protection state comes directly from the service, voice engine, or OS APIs.

---

## 4. Behaviour specs (what "done" looks like)

**Pet**
- Idle habits every 7–15 s, weighted, with cooldowns: look left/right, clean glasses (≥4 min
  apart), stretch (≥3 min), wander 80–220 px (≥90 s).
- Naps after 120 s of no keyboard/mouse (`powerMonitor`), wakes on activity.
- Click → talk toggle. 5 clicks in 3 s → annoyed + walks off. Right-click → menu.
- Drag: held by the head, swings with horizontal speed (±40°), thud on landing.
- Drop with the cursor ≤48 px from the top and ≤160 px from centre → docks in the notch.
- Docked: sleeps in the collapsed notch; in the open notch a "Wake up" chip. Pressing it
  starts a carry (main process follows the cursor until the left button is released);
  releasing back over the notch re-docks.
- Voice states: ears up while listening, dots while thinking, mouth follows real audio level.

**Notch**
- Collapsed dynamic tab at top-center (widens cleanly when Bolt peeks inside or while speaking/playing media). Expands into a `600 px`+ smoked-glass command panel with dynamic `openHeight`.
- Opens on hover; closes 380 ms after the cursor leaves (main process watches the cursor).
- **12 customizable tiles** (AI Chat, Talk, Music with source-aware WinRT detection for Apple Music / Spotify / YouTube / Cinema, Focus 25:00, Next Up, This PC, Screen, Clipboard, Notifications, Tasks, Modes, Shortcuts) + Chat drawer tab.
- Modes: Always / Only on hover / Off, plus `CINEMA_QUIET_ENABLED` calm behavior on video playback.

**Voice**
- Hold the talk key (`Mouse 5`, `Mouse 4`, `Middle Mouse`, `F9`, or custom key via `uiohook-napi` + `koffi` Win32 `GetAsyncKeyState` `25ms` fallback poll and UIPI diagnostics).
- Native-rate `AudioContext` -> `16 kHz` mono PCM (`pcmUtils.ts`) -> `/api/voice/transcribe` (Groq/OpenAI Whisper or hosted `kalki-cloud` or free Google STT) -> `/api/chat` (`source: voice-mode`, `clientSpeech: true`) -> `/api/voice/speak` (`edge-tts` / Electronic DSP) -> played with live level. Pressing again interrupts (`interrupt()`).

**First run (pet-led)** hello → name → persona → talk key (captured live) → try it → done.
No API keys asked. Replay from Settings → "Meet the pet again".

---

## 5. How to run and test

```powershell
# Python side (once)
python -m venv .venv; .venv\Scripts\pip install -r app/requirements.txt -c app/requirements.lock.txt -r requirements-dev.txt
.venv\Scripts\python -m pytest            # must stay green (~600 tests)

# Desktop
cd desktop; npm install; npm run build; npx electron .
npm run typecheck                         # both tsconfigs
```

**Never test against the owner's real profile.** Run an isolated service on another port
with `KALKI_SANDBOX_DATA_DIR` set (server.py supports it), then start Electron with
`KALKI_PORT=<port>` and the same `KALKI_SANDBOX_DATA_DIR`. A reusable runner lived in the
session scratchpad (`run_ui_review.py`); recreate it from this description if missing:
set APPDATA/HOME to a temp dir, `KALKI_TEST=1`, `KALKI_SANDBOX_DATA_DIR`, import `server`,
stub `server.speak`, serve `server.Handler` on the port without calling `main()`.

Debugging pages: launch Electron with `--remote-debugging-port=9333` (test runs only) and
evaluate in a page through CDP (`http://127.0.0.1:9333/json`).

Gotchas learned the hard way:
- Sandboxed preloads must be **CommonJS** (`out/preload/index.js`).
- TypeScript 7 removed `baseUrl`; paths must be `./`-relative.
- A click-through overlay doesn't get `mouseleave` when the cursor jumps out; the main
  process polls the cursor instead. Don't restart a pending close timer on every poll.
- During a drag, lock the overlay hit (`lockOverlayHit`) or the window turns click-through
  and loses the mouse-up.
- Focused windows can cover non-focusable topmost ones on Windows; overlays use the
  `screen-saver` level and are raised on main-window focus.
- **Overlay click-through is decided in the main process**: pages report their `data-hit`
  rectangles, main checks the real cursor 25×/s. Mouse-move tracking alone left invisible
  areas catching clicks ("clicking elsewhere jumps to KALKI").
- **Never move the pet with `setPosition`**: at 125/150 % scaling Windows slowly grows
  frameless windows. Use `placePet()` (setBounds with the fixed size).
- Electron's userData is forced to `%APPDATA%\KALKI\desktop`; by default it would write
  caches into the Python service's data folder `%APPDATA%\KALKI`.

---

## 6. Status (keep this current)

- **1 January 2027, P2-02 acknowledgements and rate limits.** Only an explicit recorded=true response can mark a desktop milestone complete. Consent is rechecked after decoding. A 429 pauses desktop reports across the shared minute bucket without queuing or replaying user actions.

- **1 January 2027, P1-08 and P1-09 hosted speech.** Reject silent signed or unsigned PCM before playback. Check the sample rate, bit depth and channel count after every segment so no more requests are made once joining fails. Retain the estimated cost of successful provider responses, including unusable audio.

- **1 January 2027, P1-02 and P1-03 routing.** Clearing or invalidating the manifest URL discards cached and in-flight entries so restoring the same URL reloads it. Chat and vision reevaluate provider cooldowns between models. A credential fingerprint replaces the shared eight-character suffix to keep rotated keys independent.

- **31 December, P1-10 built website checks.** CI now builds the site and runs both the release version check and `python tools/dev/check_public_web.py --build web`. The offline check reads the generated download and FAQ pages for Store priority, the SmartScreen warning and licensing. The heading, latest release card and installer filename must all match the public site version.

- **31 December, P1-06 dependency audit.** Updated js-yaml to 4.3.3 for both web and desktop, refreshed web minimatch and moved the desktop builder glob override to 15.0.20. Both local npm audits reported zero findings. Web lint and production build, desktop typecheck and build, 96 web tests, 88 desktop tests and 77 focused Python tests passed.

- **31 December, P1-08 local speech.** Piper checks PCM before caching and tries the next matching voice after silent audio. Windows SAPI rejects silent or incomplete frames and retries with a fresh voice on the next request. The release speech check now also rejects digital silence.

- **31 December, P1-07 downloaded Windows artifacts.** The verifier checks each NSIS v2 blockmap chunk against the EXE and rejects gaps or leftover bytes. After download the workflow also rechecks release and optional latest metadata against installer hashes, sizes and the configured rollout. Duplicate YAML fields fail verification.

- **30 December, P2-04 search and notifications.** Command search now filters all six Labs routes using the shell list, including Alerts. With Labs off the bell shows full recent messages, approvals and inline read and dismiss actions without redirecting to Settings. With Labs on it retains the full feed link.

- **30 December, P2-03 full setup and voice settings.** Both screens now offer Right Alt and Mouse 5 when Windows can poll keys but cannot capture them. Both allow cancellation when capture works. Full setup keeps the previous selection on save failure and only recommends the on-screen control when global shortcuts are unavailable.

- **30 December, Desktop packaging dependencies.** Windows audit failed on tar 8.0.5 and also flagged minimatch 11.0.11. Updated the desktop lock to 8.2.3 and 11.0.31 respectively. The release file patterns included compiled files and excluded source maps. Async and explicit synchronous archive APIs round-tripped the built main script, renderer HTML and manifest byte for byte.

- **30 December, P2-01 and P2-03 input recovery.** Setup distinguishes native key capture from Win32 polling. With polling alone, users can choose Right Alt or Mouse 5 directly. With neither available the typed-command path stays visible across preference updates. Starting a new capture or stopping the hook cancels the old timer. Chromium verified preset changes, no-hook messaging, cancellation without a settings write and signed-out skip with simulated IPC. Desktop typecheck, build, 88 desktop tests, 96 web tests, Ruff and 61 focused Python tests passed.

- **30 December, P2-02 activation.** Only packaged, opted-in desktops send usage counts. The admin overview compares combined Store and installer clicks, launches and first successful local commands over 30 days. Ratios are anonymous event comparisons. A zero denominator or inverted totals produce a dash. Server rendering with sample counts verified all three rates and that a funnel outage hides both activation and retention. Web build, 96 web tests, desktop typecheck, 87 desktop tests, Ruff and 61 focused Python tests passed.

- **29 December, P2-01 session handoff.** The desktop serializes sidecar session updates, including sign-out while a previous update is pending. A waiting turn checks the account that completed sign-in and requires the sidecar to confirm configuration. Simulated rapid account changes and a delayed response did not resume a turn for a different account. The local API returned the expected configured state across two set/clear cycles. Desktop build, typecheck, quick setup smoke, 87 desktop tests, 94 web tests, Ruff and 61 focused Python tests passed.

- **29 December, P2-01 and P2-02.** Cancelling a voice turn prevents an HTTP retry after socket failure and aborts an in-flight fallback. Delayed socket frames are ignored. Failed volume changes and rejected volume levels carry a failure flag through chat, streaming and voice. Opted-in clients count a failed turn without recording first-command success or sending the reply. A local API run with simulated audio controls verified failure then success. Desktop transport and telemetry fixtures, built onboarding smoke, 86 desktop tests, 94 web tests, 61 focused Python tests, Ruff, desktop typecheck and build passed.

- **29 December, P1-08 local speech.** A damaged or empty Piper pack now falls through to other installed voices in the same language and then the existing OS fallback. Replacing the model or JSON invalidates cached audio and the loaded voice. Piper 1.4.1 and ONNX Runtime reproduced invalid metadata and corrupt model errors. Fixture voices verified the retry order and both cache invalidations. The isolated source sidecar passed authentication, guest routing and a WAV check using a Linux Flite fixture. Ruff, 61 focused Python tests, desktop typecheck, 85 desktop tests and 94 web tests passed.

- **28 December, P2-01 and P2-03.** The real guest router previously rejected “volume thirty” even though the mocked command test passed. It now accepts spoken English levels and digits from 0 through 100, rejects ambiguous or negative input and distinguishes a failed volume change from an invalid number. All 202 signed-out turns reached the simulated volume control without calling cloud chat. Added a regression test through the real router. The built setup screen passed simulated microphone permissions and sound settings actions, including the failure notice. The Windows bridge now waits for the OS result. Local checks passed for 54 focused Python tests, 29 volume regressions, 85 desktop tests, 94 web tests, Ruff, desktop typecheck and build.

- **28 December, P1-07 and P1-10.** Stable version checks now compare the website version with the desktop release. The current 2.4.2 candidate passed and an isolated mismatch failed. The public checker recognizes first-party Windows downloads and GitHub releases and checks the Store product ID. The built pages passed. Local verification included 35 focused Python tests, Ruff, desktop typecheck, 85 desktop tests and 94 web tests.

- **28 December, P2-02 consent persistence.** A failed preferences write leaves the previous in-memory settings intact. Saving an opt-out cancels pending anonymous reports. Late responses cannot set reporting marks or clear a newer request after consent is enabled again. A temporary profile test forced a disk write failure and simulated delayed responses for launch and crash events. All 85 desktop tests passed.

- **28 December, P2-02 and P2-03.** Quick setup offers optional anonymous usage counts before the first command. New profiles default to off. A failed preference write shows an error. The voice and question steps show engine startup status and offer a retry after failure. A pending question stays in the field until the engine is ready and the user submits it. Skip remains available.
- After `npm --prefix desktop run build`, run `node tools/dev/onboarding_smoke.mjs` with `playwright-core` available and `CHROMIUM_PATH` set to the Chromium executable. The built renderer passed opt-in, opt-out, failed save, key capture, voice meter, offline skip, failed restart and question recovery with simulated IPC. Desktop typecheck, Ruff, 84 desktop tests, 94 web tests and 30 focused Python tests passed.

- **27 December, P1-09 usage accounting.** Chat retains valid usage across malformed counters and estimates a completed response when no valid total arrives. Vision records reported usage on an empty answer before fallback. Local PostgreSQL with mocked providers and the real vision route recorded 150 tokens and 274 micro-USD after a successful fallback. A second request with two empty results returned 502, refunded the message and retained cumulative spend of 492 micro-USD for 350 tokens. Web tests passed (94), along with desktop tests (84), both typechecks, Ruff and 30 focused Python tests.

- **27 December, P1-02.** The offline provider check validates the optional manifest URL with the runtime parser without making a request or printing its value. Invalid path segments in model IDs trigger the existing fallback. Mocked tests covered malformed chat and transcription routes.
- **27 December, P1-03.** Cerebras and OpenRouter require a primary credential paired with a single valid model ID. Configuration checks report incomplete pairs. The chat router skips malformed model settings and preserves explicitly selected OpenRouter variants. Verified with mocked requests, 92 web tests, 84 desktop tests, both typechecks, Ruff and 30 focused Python tests.

- **26 December, P1-06 CI isolation.** The bundle tests load the verifier by file path so importing the app’s tools module first no longer breaks collection. The media fallback test supplies a fixed YouTube search result and checks the exact URL passed to the mocked opener. It requires no live lookup.
- **26 December, P1-07 desktop SBOM.** The downloaded bundle check now compares the application version and all npm name/version pairs with the desktop lock. It checks each available SHA-512 integrity value. The regenerated inventory matched 441 distinct pairs, including 435 with integrity values and six bundled dependencies without them. A fixture bundle passed with both generated inventories. Resealing the manifest did not hide missing, duplicate, stale or altered components.


- **24 December, P1-07 release checks.** The downloaded bundle verifier rejects extra files and empty payloads even with matching checksums. It compares Python CycloneDX package names and versions with the Windows lock, including platform-marked entries. Both generated inventories and fixture installers passed. All 144 Python pins matched. Regression tests cover stale versions, additional executables, empty installers and optional prerelease metadata.

- **24 December, P1-06 PDF ingestion.** The [Windows audit](https://github.com/Maher-Bhatt/KALKI/actions/runs/51254017613) flagged pypdf 7.0.0 (CVE-2026-150312). All platform requirements now require at least 7.2.0 and the Windows lock pins it. A real 7.2.0 reader extracted two numbered pages and returned a controlled error for invalid input.
- **24 December, P1-01/P1-02 routing.** Hosted transcription now applies the same retired Groq model check as chat and vision. A mixed-case retired STT ID caused the cold worker to use the bundled configuration in the mocked manifest test.

- **23 December, desktop dependency audit (P1-06):** Windows CI flagged the transitive `plist` advisory. The lockfile now resolves `plist@5.0.1`. A clean npm install, audit, desktop typecheck and build passed locally. A CommonJS fixture verified plist encode/decode compatibility. [Advisory](https://github.com/advisories/GHSA-rwwr-mcmf-whxp)

- **23 December, frozen image dependencies (P1-06/P1-07):** Excluded the unused Pillow ImageMath wrapper and native extension from both frozen binaries. The rebuilt Linux bundle retained `PIL.Image`, omitted ImageMath, and passed the packaged sidecar smoke. The branch audits the full Python lock with the temporary Pillow exception in the upstream CI commit. [Advisory](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9)

- **22 December, provider preflight (P1-03):** `npm --prefix web run check:providers` checks the intended Groq and Gemini primary credentials, optional failover credentials and explicit models with no network requests. Fixtures verified that the command accepts valid settings and reports legacy pools without exposing values.

- **22 December, stream accounting (P1-09):** SSE framing now preserves provider replies and usage when the transport splits a CRLF delimiter across chunks. The mock Groq stream delivered both the answer and its usage charge in that case.

- **22 December, package smoke (P1-07/P1-08):** The SAPI retry passed Windows packaging and downloaded-artifact verification. A later run timed out while collecting the host hardware inventory before reaching the WAV test. The smoke now checks HTTP authentication against the protected voice catalog, with hardware inventory available through `--check-hardware`. [Successful retry](https://github.com/Maher-Bhatt/KALKI/actions/runs/50730129663) · [Hardware timeout](https://github.com/Maher-Bhatt/KALKI/actions/runs/50731103323)

- **22 December, hosted model manifest (P1-01/P1-02):** The validator rejects retired Groq chat and vision routes. Local fixtures confirmed that rejected manifests use the built-in routes. The deployed manifest still needs verification with the operator's staging endpoint.

- **21 December, Phase 3 reliability:** All 700 English and 300 Hindi/Hinglish fixtures passed stricter checks. Media and mute assertions require a dispatched action. Close-app checks require only the intended process to be marked closed. The timer and focus cases verify the resulting state, and an unknown command category fails the harness.

- **21 December, Windows preflight (P1-07/P2-01):** The sandbox signing helper accepts `-Offline` and the branch packaging check requires networking to be disabled in that generated profile. The version check now reads the actual MSIX Identity and both desktop lockfile version fields. Local fixtures rejected a stale lock entry and an incorrect Identity even when the expected version appeared in a comment.

- **21 December, release version and download label (P1-07/P1-10):** GitHub currently advertises stable v2.4.6 and the audit branch builds v2.4.2. The tag workflow checks the candidate version against the latest stable release before building. Local checks rejected v2.4.2 and matching versions, and accepted newer patch and prerelease candidates. The built download page labels the GitHub release page accurately and gives the EXE name in the install steps. [Published release](https://github.com/Maher-Bhatt/KALKI/releases/tag/v2.4.6)

- **21 December, fallback accounting (P1-09):** When a chat provider reports token usage and returns an empty stream, the usage ledger receives that cost before fallback. The stream fixture verified billing for both the empty response and the provider that answered.

- **21 December, Store-first deployment check (P1-10):** The public checker now includes the download action order, SmartScreen note and FAQ license wording. The built candidate passed. The public site showed the Store action before the GitHub option and had the source-available FAQ wording. Its download page lacked the SmartScreen note.

- **21 December, signed-out speech (P2-01):** The JSON fallback and raw audio route receive the same local-only policy from Electron. Local tests exercised the JSON endpoint and showed it uses the on-device path. Romanized Hinglish now selects the English Windows recognizer family, while Hindi and English retain their own locale preferences.

- **21 December, Windows packaging and speech (P1-07/P1-08):** Run `50583804440` passed the packaged local WAV probe and downloaded-bundle checks. Run `50584659380` passed CI and failed the packaged speech request with an empty error. The SAPI worker now reports initialization and synthesis errors separately and restarts after a failed initialization. Local regressions exercised a retry and a synthesis timeout. [Successful package](https://github.com/Maher-Bhatt/KALKI/actions/runs/50583804440) · [Failed package](https://github.com/Maher-Bhatt/KALKI/actions/runs/50584659380)

- **21 December, desktop dependency audit (P1-06):** Windows desktop CI now enforces the high-severity npm audit threshold. The current desktop lockfile returned zero reported vulnerabilities.

- **20 December, direct desktop AI (P1-01):** Groq chat and voice selection now uses GPT-OSS 20B and 120B, filters retired catalog entries and maps saved legacy choices at request time. The notification and meeting defaults use the current IDs. Fixtures verified the outgoing Groq request and its tool continuation. [Groq deprecations](https://console.groq.com/docs/deprecations)

- **20 December, direct desktop vision (P1-01):** Screen Guide uses Gemini 3.5 Flash-Lite and falls back to Qwen 3.8 27B. A fixture verified the image and JSON payload, including fallback when the first provider returns empty content. [Groq vision docs](https://console.groq.com/docs/vision)

- **20 December, hosted release (P1-07):** The initial hosted run passed the packaged sidecar WebSocket smoke, Windows installer assembly and checksum verification after downloading the bundle. The draft job was skipped. [Hosted run](https://github.com/Maher-Bhatt/KALKI/actions/runs/50582887050)

- **20 December, homepage startup (W3-06):** The home route displays immediately, and the privacy and palette links skip automatic prefetching. Chromium verified the built mobile page before hydration, including the above-the-fold Store action and both link destinations. The production build records both prefetch settings and retains the download page transition.

- **20 December, packaged speech (P1-08):** The release spec explicitly excludes the optional Piper engine from both frozen applications. A Linux build with Piper installed retained the local speech adapter and contained neither the engine nor any Piper voice models. The upstream engine and individual voice training chains have separate licensing terms. [Piper licensing](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md)

- **20 December, frozen sidecar smoke (P1-07/P1-08):** The smoke now isolates both runtime settings and service data. A frozen Linux build ignored a deliberately broken external config, opened both WebSockets and returned valid local speech audio through an FFmpeg/Flite fixture. The Windows release workflow requires a valid local WAV from its frozen sidecar.

- **20 December, release evidence (P1-07/W4-03/W4-04):** The artifact gate checks the downloaded file inventory, SHA-256 manifest and both CycloneDX SBOMs before a tag can create a draft. A fixture passed, and the gate rejected a changed installer, missing blockmap, unlisted file and empty SBOM. The installed NSIS updater accepted the 2.4.1 → 2.4.2 fixture for the eligible profile at 20%, held back the last cohort and accepted it at 100%. It refused an update to the same version.

- **20 December, full regression run:** Linux Python passed 1,199 tests with 23 Windows-only or opt-in skips. Desktop typechecking and 84 tests passed. Web passed 87 tests and the production build.

- **20 December, Python verification (P1-06):** Test profiles override XDG paths as well as Windows paths. The mocked Windows command checks explicitly select the Windows branch and verify shutdown approval, media keys, package config and workstation lock from the Linux runner. The existing profile guard verified a temporary data directory.

- **20 December, system diagnostics:** The text and voice status commands retain measured CPU, memory and disk readings when the operating system cannot read its battery sensor. The targeted tests passed on Linux, including an explicit missing-sensor fixture.

- **20 December, live site (W3-01/W3-06):** The public route and indexing checks passed. The hero and Store action fit all three reduced-motion viewports. Mobile Lighthouse returned 57 performance and 97 accessibility, with 2.4 seconds LCP and 5.24 seconds total blocking time. It flagged invalid definition-list markup in a deployed example section that is absent from this branch.

- **20 December, sidecar authentication (P1-04/P2-06):** The live source-sidecar smoke verified that protected HTTP routes reject session cookies and query tokens. Both desktop WebSockets rejected missing and invalid tokens, then exchanged their startup message and a ping with the legitimate token. The Windows packaging workflow runs the same check against the frozen executable.

- **20 December, artifact-only release preparation (P1-07/W4-03):** The branch workflow downloads the uploaded Windows bundle in a separate job and checks its SHA-256 manifest. Local verification accepted an intact fixture and rejected a changed installer. Hosted execution of the new job is pending.

- **19 December, model manifest preflight (P1-02):** Run `npm --prefix web run check:model-manifest` with the staging `KALKI_MODEL_CONFIG_URL`. It uses the same HTTPS fetch and validator as the server, reports validation failures directly, and prints the accepted routes. A TLS fixture served a changed model without a rebuild and rejected invalid, redirected, and oversized manifests. The deployed manifest URL and hosted refresh still require staging access.

- **19 December, hosted speech (P1-08/P1-09):** Hosted Orpheus now checks that all PCM segments share the same format before joining them. Tests covered a long unbroken request, a later upstream failure, and incompatible sample rates. Local PostgreSQL retained estimated spend for a partial result, refunded the failed voice turn, and rejected the next request at the configured cost ceiling. Live Groq responses and invoice reconciliation still require an approved provider project.

- **19 December, Sandbox preparation (P1-07):** GitHub Actions verified the SignTool-signed copy, read-only mapping, certificate cleanup and unchanged unsigned package. It also validated the unsigned MSIX, packaged sidecar and staged updater metadata. Installing, launching and updating the app in Windows Sandbox still need a Windows Sandbox host. [Hosted audit run](https://github.com/Maher-Bhatt/KALKI/actions/runs/50449138153)

- **19 December, packaged smoke retry:** Audit run `50447821765` built the Windows installers and timed out in the sidecar smoke before signing. The retry checks signing before smoke, allows more time for cold startup and signed-out chat, and identifies the timed-out API route. The source sidecar, delayed HTTP fixture and hosted packaged smoke passed with the new bounds.

- **19 December, public website and indexing (W3-01/W3-05):** `python tools/dev/check_public_web.py` verified 12 public pages, three index files and two signed-out admin notices on the live site. Both admin pages sent private, no-store, noindex and nofollow headers. The sitemap includes all documented landing URLs and reciprocal hreflang links for the seven locales. Fixtures rejected missing auth notices, missing privacy headers and an admin entry in the sitemap. Authenticated Clerk and Vercel logs, Search Console and IndexNow submission results remain open.

- **19 December, Store listing preparation (P1-10/W6-04):** The draft matches the Free quota defaults and distinguishes offline PC controls from streaming. The 238-character short description and 20-item feature list passed the draft limits check. The five screenshots and 30-second trailer still need real Windows captures and Partner Center verification. [Store listing draft](../marketing/store/LISTING.md)

- **19 December, promo audio (P1-08/P2-09):** The promo generator takes seven local narration WAVs, and the reel generator uses an optional local vocal input. The actual FFmpeg mixer and vocal filter passed with temporary fixtures. Windows recording, browser rendering and media review remain open.

- **18 December, Windows artifact build and staged update checks:** All three hosted CI jobs passed on `b2c2d21`. Changes to packaging inputs on the audit branch now trigger an artifact-only build. The packaging job checks the staged updater YAML against the actual NSIS installer, including version, SHA-512, size, and rollout percentage. The local gate accepted a matching bundle and rejected a modified installer, the wrong version or rollout, and an unexpected file reference.

- **18 December, release build retry (P1-06/P1-07):** On the first hosted audit run PyInstaller succeeded, then node-gyp 12 failed before rebuilding the native hotkey module because its header downloader uses the older tar API. The scoped node-gyp 13.2.0 override retains tar 8. Tests of the actual downloader extracted a checksum-verified archive and rejected a bad checksum. Desktop lockfile audit reported zero vulnerabilities after updating the affected semver dependencies, and the CycloneDX SBOM generated locally.

- **18 December, hosted Windows artifacts verified:** On `d56dbec`, the hosted build packaged v2.4.2 EXE, MSI and unsigned MSIX. The frozen sidecar passed ephemeral port, launch proof, API authentication and signed-out routing checks. MSIX unpack validation succeeded, and `latest.yml` matched the installer hashes and 20% staging. The workflow uploaded the Windows bundle and skipped the draft job. Repository CI also passed on `62c9161`. [Artifact run](https://github.com/Maher-Bhatt/KALKI/actions/runs/50232193291)

- **18 December, local speech (P1-08):** Devanagari uses Hindi synthesis even when the input preference is Hinglish. The Windows SAPI worker refreshes its selection when the voice preference changes, and direct Groq Orpheus sends non-English locales to local synthesis. Thirteen focused Python checks passed, including a simulated Windows voice change. Physical Windows playback and packaged Piper voice distribution still need verification. Piper upstream separates engine licensing from voice model rights, so the optional runtime and voice files require separate clearance. [Piper licensing](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md)

- **18 December, analytics privacy (P2-02):** Website funnel and opt-in desktop endpoints now rate-limit using daily keyed hashes. The database removes the two legacy analytics scopes' raw IP buckets. An isolated PostgreSQL test verified cleanup, separate scope counters and HTTP 429. Production deployment and verification of the beta funnel remain open.

- **18 December, public homepage (P2-08/W3-06):** The live voice-first heading and Store action were visible at 1440×900, 1920×906 and 390×844 without horizontal overflow. The download page links to the Store first, with the GitHub fallback resolving to the current published release page. The Store destination returned HTTP 403 from the audit host. Mobile Lighthouse measured performance 60 and accessibility 100, with 3.7 s LCP and 750 ms blocking time. The branch retains static hero artwork and defers marketplace prefetches and Notch preview images. Chromium verified the built layout and exercised the actual preview component.

- **17 December, hosted speech and Gemini:** Both Orpheus clients cap upstream requests at 200 characters. Hosted speech tracks estimated cost for successful provider responses even when a later chunk fails. Dedicated tests cover lossless long-word splitting, valid WAV output and partial spend. Gemini tool continuations carry the provider signature through the desktop and group parallel results. Tests cover an entire mocked two-step turn and the desktop relay.

- **17 December, Windows Sandbox preparation:** Run `microsoft_store/scripts/sign_for_sandbox.ps1 -MsixPath <unsigned-msix>` to create a signed copy and a Sandbox configuration under `microsoft_store/output/`. The mapped folder contains only the copy, its public certificate, and the configuration. The Sandbox resolves the launch ID from the installed manifest. Certificate creation, signing, install and launch still require a Windows host with SignTool and Windows Sandbox.

- **17 December, proof media preparation (P2-09):** The [capture guide](../tools/marketing/README.md#windows-command-proof) gives the real Windows capture steps and a repeatable check for the four clips and five Store screenshots. A clean Windows profile, microphone, and packaged build are still needed to record and review the proof.

- **17 December, GitHub checkpoint:** Remote commit `974faac` carries the Windows packaging workflow and reusable web typecheck. The full local checkpoint `457d410` remains ahead. Automatic review blocked the Store submission notes, handbook and desktop chat engine from being uploaded. The approved packaging and CI changes were synchronized separately, and CI started on the verified remote revision.

- **15 December reconciliation:** Integrated the four upstream commits through `db0bacd` with the local checkpoint. The marketplace, all 15 free palettes, admin outage reporting, and current homepage artwork are retained. The branch also carries the plan’s cloud caps, Store-first voice positioning, signed-out setup, opt-in retention, and Windows artifact-only preparation. The upstream execution plan is retained byte-for-byte.

- **W3-06 / P1-10 follow-up (2026-12-14):** The homepage opens directly without an intro overlay. The existing reel requests video only when the visitor plays it, and touch and reduced-motion visitors use the static hero background. FAQ and support links retain underlines, and localized pages describe offline PC commands explicitly. Web typechecking, lint, 71 tests and the 72-route build passed. The built reel component requested the video only after Play in Chromium.

- **Phase 3 measurement prep (2026-12-14):** Opt-in desktop events support UTC Day 1, 7 and 30 return counts and one weekly active signal per local profile. The admin aggregates eligible cohorts and the last complete week. The endpoint still accepts only fixed event codes and stores daily aggregate counts. A local dispatch fixture verified opt-in, payload shape and deduplication. The idle benchmark tool measured elapsed time, CPU and working set from a disposable process. The desktop suite passed 79 tests and the web suite passed 71.

- **P1-07 / P2-06 / P2-07 / P2-08 (2026-12-14):** Windows release preparation now has an artifact-only manual path with packaged-sidecar smoke, unsigned MSIX validation, checksums and 20% updater staging by default. Workflow structure and version alignment passed locally. The source sidecar smoke passed with port 8888 already occupied, confirming a different port, the launch proof, protected API and signed-out local/cloud routing. Two isolated web modules using local PostgreSQL accepted exactly one desktop code redemption and persisted only the digest. The built homepage now leads with Windows voice commands and the Store, compares offline and cloud use, and shows Free and Pro on public pricing. Web typechecking, lint, 70 tests and all 72 build routes passed.

- **P2-04 / P2-05 (2026-12-14):** New profiles start with Labs, the desktop pet and app scenes off. Explicitly saved preferences are retained. The main navigation shows six core destinations, and Calendar and Spotify remain reachable from core screens. Onboarding offers Buddy and Calm by card and voice. Existing opt-in persona settings are retained. Desktop build, typechecking, 78 tests, and targeted defensive runtime tests passed.

- **P1-10 / P2-03 (2026-12-14):** The built download page uses the Microsoft Store as its primary action. The direct installer carries a SmartScreen note, setup reflects offline use without login, and the FAQ describes the proprietary source-available terms. First run now opens three steps: choose the hold-to-talk key, try “volume thirty” with a live meter, then ask a question or enter the app. Full setup remains available from the first step. Chromium exercised the built renderer with desktop IPC fixtures for key capture, voice status, chat handoff and skipping.

- **P1-06 / P1-09 (2026-12-14):** GitHub CI at `897c818` passed both Windows jobs and failed the web TypeScript step. A clean checkout reproduced missing Next.js route types; `npm --prefix web run typecheck` now generates them before running TypeScript. Cloud defaults now match the Phase 1 engineering spec, including the Free 20-message, 10-voice-turn and 5,000 micro-USD daily limits. Free overrides can lower these limits. Local PostgreSQL exercised the legacy ledger migration, simultaneous requests, budget cutoff, midnight UTC rollover and refund. The budget is a soft threshold checked against recorded usage.

- 14 Dec 2026 release review. All 15 built-in palettes are free. 71 live packs and 26 store companions use shared desktop and web artwork. Bolt is preserved. Run node tools/sync-workshop.mjs --check after design edits. Solid contrast tests cover 86 palettes. The web production build uses system font fallbacks. The [release checklist](KALKI-Release-Check.md) supersedes earlier counts and build notes. Piper remains the default with Windows fallback.


- **`v2.4.2` Deep Upgrade — Voice Restoration, Savage Uncapped Speech, Hardware Reliability, Analytics Auto-Tracking, Home/Chat Split, Defensive Cyber UI & 15 Tiered Themes (2026-12-14, `audit/optimize-and-harden`):**
  - **Voice, Emotions & Savage Mode (zero word cap):** Restored `edge-tts` Neural HD (`TTS_PROVIDER="edge"`, default) + `hybrid` + `piper` + `sapi` + `groq` + `elevenlabs` + `openai`, added `TTS_EMOTIONS` toggle and full SAPI SSML/rate/pitch/anger prosody in [app/tts_service.py](app/tts_service.py), unlocked all `7` voices & `langVoices` across all plans/languages in [desktop/src/renderer/src/components/settings/VoiceTab.tsx](desktop/src/renderer/src/components/settings/VoiceTab.tsx) & [settingsData.ts](desktop/src/renderer/src/components/settings/settingsData.ts), removed spoken word/sentence straitjackets in [app/voice_turn.py](app/voice_turn.py) / [app/server.py](app/server.py) / [app/chat_engine.py](app/chat_engine.py), raised `maxOutputTokens` (`4096`) in [app/llm_providers.py](app/llm_providers.py) / [app/cloud_ai.py](app/cloud_ai.py) / [web/app/api/desktop/ai/chat/route.ts](web/app/api/desktop/ai/chat/route.ts), and replaced `1500`-char / `30s` TTS cutoffs with chunked WAV/MP3 concatenation and dynamic playback watchdogs.
  - **Hardware Access Reliability:** Added deterministic COM `CoInitialize`/`CoUninitialize` lifecycle guards & writable frozen `comtypes.client.gen_dir` in [app/pc_hardware.py](app/pc_hardware.py), [app/browser_url.py](app/browser_url.py), and [app/tts_service.py](app/tts_service.py); fixed `_run_coro` WinRT executor timeout leak in [app/media_mod.py](app/media_mod.py); hardened `/api/system/telemetry`, [app/power.py](app/power.py), and [app/tool_dispatch.py](app/tool_dispatch.py) (`process_kill` elevated `AccessDenied` diagnostics); exposed `/api/system/capabilities` diagnostics; added explicit `pywin32` hidden imports in [tools/build_sidecar.py](tools/build_sidecar.py).
  - **Home / Chat Split & Defensive Cyber UI:** Separated `Home` and `Chat` in [Shell.tsx](desktop/src/renderer/src/components/Shell.tsx), [Home.tsx](desktop/src/renderer/src/pages/Home.tsx), and [Conversation.tsx](desktop/src/renderer/src/components/Conversation.tsx); expanded [CyberToolkitPanel.tsx](desktop/src/renderer/src/components/system/CyberToolkitPanel.tsx) & [PrivacyLabsTabs.tsx](desktop/src/renderer/src/components/settings/PrivacyLabsTabs.tsx) with Domain Audit & Ports (`/api/cyber/surface`, `/api/cyber/portscan`, `/api/cyber/subdomains`), CVE lookup (`/api/cyber/cve`), and inline `SECURITY_LABS_ENABLED` / `VERIFIED_SCAN_DOMAINS` while keeping `/api/cyber/revshell` disabled (`403`).
  - **Analytics Auto-Tracking & Upgrade:** Enabled `SCREEN_TIME_ENABLED = True` by default across [config*.py](app/config.example.py), [settings_schema.py](app/settings_schema.py), [routes_settings.py](app/routes_settings.py), and [core/productivity.py](app/core/productivity.py); fixed empty-title/elevated window capture, added `hourly`, `idle_seconds`, and `context_switches` tracking, wired `period` filters through `/api/screentime` and [analytics_mod.py](app/analytics_mod.py), and upgraded [AnalyticsPage.tsx](desktop/src/renderer/src/pages/AnalyticsPage.tsx) with 10-category SVG stacked daily trends, 24h peak heatmap, focus share, exclude/clear, and CSV/JSON export.
  - **15 Tiered Themes (Free/Pro/Ultra) + Web Sync + Future Marketplace Plan:** Replaced flat palettes with 15 curated dark & light multi-token themes (`5` Free / `5` Pro / `5` Ultra) across [desktop/src/shared/theme.ts](desktop/src/shared/theme.ts), [web/lib/themes.ts](web/lib/themes.ts), [GeneralTab.tsx](desktop/src/renderer/src/components/settings/GeneralTab.tsx), `/themes`, `/api/themes`, `/api/themes/[id]/download`, and `kalki://install-theme` ([desktop/src/main/themes.ts](desktop/src/main/themes.ts)); documented the future Themes & Pets Marketplace blueprint in [docs/MARKETPLACE_THEMES_PETS_PLAN.md](docs/MARKETPLACE_THEMES_PETS_PLAN.md).
  - **Rebuilt Same Version `v2.4.2` & Verified:** Passed `ruff`, `tests/version_check.py` (`2.4.2` / `2.4.2.0`), full `pytest -q`, Desktop `typecheck` + `78/78` tests, Web `tsc` + `lint` + `71/71` tests + `next build` (`74/74` routes), rebuilt `KALKI-2.4.2-win-x64.exe` (`SHA256: 3B3778BA...1EFE408`) & `KALKI-2.4.2-win-x64.msi` (`SHA256: 3BC15315...F525C47370A46`), and passed frozen `KALKI_Server.exe` sandbox smoke tests.

- **`v2.4.2` release bump & Windows installer build verified locally (2026-12-13, `audit/optimize-and-harden`):**
  - Bumped release version across [app/version.py](app/version.py), [app/api_app.py](app/api_app.py) (`version=kalki_version.DISPLAY_VERSION`), [app/config.example.py](app/config.example.py), [app/build_tools/file_version_info.txt](app/build_tools/file_version_info.txt), [microsoft_store/AppxManifest.xml](microsoft_store/AppxManifest.xml), [desktop/package.json](desktop/package.json), [desktop/package-lock.json](desktop/package-lock.json), and [desktop/src/renderer/src/components/Shell.tsx](desktop/src/renderer/src/components/Shell.tsx) (`tests/version_check.py`: `2.4.2` / MSIX `2.4.2.0`).
  - Added `"version"` and `"events"` to `HIDDEN_IMPORTS` in [tools/build_sidecar.py](tools/build_sidecar.py), built the PyInstaller sidecar (`KALKI_Server.exe` + `KALKI_Listener.exe`), and packaged `desktop/dist/2.4.2/KALKI-2.4.2-win-x64.exe` & `KALKI-2.4.2-win-x64.msi` via `electron-builder` 26.18.0 (`afterPack` Electron fuses + ASAR integrity locked).
  - Verified frozen `KALKI_Server.exe` sandbox startup (`/api/health` `200`, `KSEC-01` `401` unauthenticated / `200` on `/api/system/capabilities` with `X-KALKI-Token`), full `pytest -q` (`0` failures, `1` opt-in skip), `ruff`, and Desktop `typecheck` + `78/78` tests.

- **Supply chain (`W4-02`), CycloneDX SBOM, PyInstaller sidecar & Hinglish NLU polish (2026-12-13, `audit/optimize-and-harden`):**
  - Resolved Dependabot `dependabot/19` (`GHSA-c6wh-w8c3-cv3g`, `glob@7.2.3`) in [desktop/package.json](desktop/package.json) & `desktop/package-lock.json` via `app-builder-lib` overrides (`@electron/asar@^4.3.4` → `glob@14.0.9`, `rimraf@^6.1.4` → `rimraf@6.1.5`): `desktop` and `web` `npm audit` both report `0` vulnerabilities, `@electron/asar` packed `41` entries cleanly, and `npm --prefix desktop sbom --sbom-format=cyclonedx --package-lock-only` now exits `0` (fixed transitive `ESBOMPROBLEMS` before `.github/workflows/release.yml` runs).
  - Updated [tools/build_sidecar.py](tools/build_sidecar.py) `HIDDEN_IMPORTS` with `safe_json`, `secure_store`, `link_intel`, `deepscan`, `shodan_mod`, and all `12` `core.*` modules so PyInstaller cold packaging resolves every dynamic import.
  - Expanded [app/command_normalize.py](app/command_normalize.py) & [tests/test_voice_commands_regression.py](tests/test_voice_commands_regression.py) (`W6-02` ASR tolerance: `badao`, `avaz`, `volum`, `roshani`, `kohl`, spoken Hindi level numbers `das..sau`, Devanagari/Hinglish shortcuts).
  - Swept `12` built `web/` routes × `3` viewports (`1440x900`, `1920x906`, `390x844`) + `prefers-reduced-motion: reduce` via headless Edge Playwright (`200` status, zero horizontal overflow, zero page errors, security headers & `/sitemap.xml`/`/llms.txt`/`/robots.txt` verified).
  - Final post-edit checks passed: `ruff check app tests tools/build_sidecar.py`, `tests/version_check.py` (`2.4.1`/`2.4.1.0`), full `pytest -q` (`0` failures, `1` opt-in skip), Desktop `npm audit` (`0`) + `npm sbom` + `typecheck` + `78/78` + `electron-vite build`, Web `tsc` + `0`-warning `eslint` + `npm audit` (`0`) + `57 + 12` tests.

- **Wave 1 backend modularization, exception hygiene & security hardening complete (2026-12-13, `audit/optimize-and-harden`):**
  - Completed `W1-03` & `W1-04`: extracted `app/local_commands.py` (`1,078`), `app/memory_hooks.py` (`431`), and `app/lifecycle.py` (`855`) with `_srv(...)` monkeypatch routing + PyInstaller `HIDDEN_IMPORTS` in `tools/build_sidecar.py`, slimming `app/server.py` from `4,284` → **`2,039`** lines (`< 2,500`).
  - Completed `W1-05` & `W1-06`: reduced broad silent `except ...: pass` across `app/` from `129` → **`0`** across core (`server`, `listener`, `pc_hardware`, `orchestrator`, `tts_service`) and secondary modules with specific exceptions and structured diagnostics.
  - Completed `W1-07` & `W1-08`: added fail-closed `cybertools.authorize_scan_target` (`SECURITY_LABS_ENABLED`, `VERIFIED_SCAN_DOMAINS`, DNS TXT proof, loopback-only default, blocking link-local/metadata `169.254.169.254`/multicast IPs) across `webscan`, `deepscan`, `shodan_mod`, `cybertools`, `/api/cyber/*`, and voice routes; hardened host execution in `app/{coder,http_legacy,workflows,local_commands}.py` with single-use payload-bound HMAC `execToken`, removed PowerShell `-ExecutionPolicy Bypass`, added `/api/system/exec` `403` tombstone, and added explicit UI/API warnings (`PrivacyLabsTabs.tsx`).
  - Verified cleanly across every tier: `ruff check app tests` (`All checks passed!`), `tests/version_check.py` (`2.4.1`/`2.4.1.0`), full `pytest -q` (`0` failures, `1` opt-in skip), Desktop `typecheck` + `78/78` tests + `electron-vite build`, and Web `tsc` + `0`-warning `eslint` + `57 + 12` tests + `72/72`-route `next build`.

- **Wave 2 modularization & Wave 1/2 audit upgrades (2026-12-13, `audit/optimize-and-harden`):**
  - Completed `W2-02`..`W2-07`: `SystemPage.tsx` (`569`), `Settings.tsx` (`433`), `main/index.ts` (`337`), `NotchWindow.tsx` (`560`), `PlannerPage.tsx` (`688`), `OnboardingPage.tsx` (`442`), `MusicPage.tsx` (`514`), `SceneBackdrop.tsx` (`48`), and eliminated Node `MODULE_TYPELESS_PACKAGE_JSON` warnings via `desktop/{src,tests}/package.json` (`type: module`) while preserving CJS `out/main/index.js` for `electron-builder`.
  - Added Wave 1/2 audit upgrades: React 19 `lazy` + `Suspense` + `startTransition` route/overlay splitting (`main-*.js` reduced from `1,996.81 kB` → `418.35 kB`), strict `URL` origin + resolved `file://` `OWN_RENDERER_FILES` allowlist in `windowFactory.ts`, `overlay.dispose()` interval teardown on exit, and exception hygiene in `app/{tool_dispatch,llm_providers,http_legacy}.py`.

- **P1-08 hosted voice and SAPI (2026-12-13):** Hosted Orpheus checks the account tier and English locale/script before consuming voice quota. Windows SAPI keeps the output in memory without reopening the default audio device, and the real Windows WAV test passed. Local Piper produced valid English and Hindi WAVs with the optional runtime and existing voices. Packaged Piper licensing, the default engine switch, and Hindi/Hinglish listening checks remain open.

- **P1-06 / P1-07 CI and draft releases (2026-12-13):** Added reusable Ubuntu web and Windows Python/desktop checks plus a CI-gated Windows installer workflow. Local workflow parsing, version checks, desktop SBOM, staging metadata, and checksum checks passed. GitHub-hosted jobs and the first draft installer remain unverified.

- **P1-04 / P1-05 local security (2026-12-13):** FastAPI and legacy HTTP no longer issue or accept API token cookies, and protected HTTP routes require the token header. Existing Electron WebSocket handshakes still work. Outbound reads after taint now require approval unless the URL was explicitly supplied by the user, and tainted URL reads drop queries and fragments and refuse redirects. Focused sidecar and policy checks passed.

- **P1-02 / P1-03 hosted model config and credentials (2026-12-13):** Added the optional HTTPS model manifest for chat, vision, and transcription. The server keeps the last valid config during refresh failures and uses bundled defaults on cold start. Hosted providers use one key each with an optional secondary after an HTTP `5xx`. Local checks passed. Live Vercel configuration, paid org keys, and spend caps remain open.

- **P1-01 hosted model routing (2026-12-13, `audit/optimize-and-harden`):** Hosted Groq chat uses GPT-OSS 20B for short tool-free turns and 120B for tool or long-context turns. Hosted vision prefers Gemini 3.5 Flash-Lite and can fall back to Groq Qwen 3.8 27B and OpenAI. Five mock-based routing checks passed. Production inference, spend, and end-to-end vision remain unverified.

- **Day 0 preflight (2026-12-13, `audit/optimize-and-harden`):** Release version alignment, four isolated Python command suites, and all 73 desktop tests passed. Provider docs confirmed outdated defaults in Groq, Cerebras, and Gemini. The engineering spec now names the documented Gemini replacement. See the [preflight evidence](PLAN_90_DAY_EXECUTION.md#preflight-evidence-13-dec-2026) for pending production and Windows checks.

- **Full 6-language home parity & translated chrome (2026-12-08, `main`):**
  - **Full visual & interactive parity (`web/app/LocalizedLanding.tsx`, `web/lib/i18n/{types,chrome,hi,es,de,fr,ja,nl}.ts`, `web/lib/i18n-landing.ts`):** Upgraded `/hi`, `/es`, `/de`, `/fr`, `/ja`, and `/nl` from summary pages to full 13-band parity with `/` (`Embers`, `DesktopStage`, `Marquee`, `Reel` showreel, `Fact` counters, `NewCard` 2.4.1 grid, `VoiceDemo`, interactive `NotchDemo`, 7-moment `DayTimeline`, 6 `SceneCard`s, `Crew` pets stage, 6 `Everyday` cards, `GeoHomePricingGrid`, 5 FAQs, and Campfire `CtaBand`).
  - **Typography & localized component props (`web/app/globals.css`, `web/app/HomeArt.tsx`, `web/app/SiteArt.tsx`, `web/app/NotchDemo.tsx`, `web/app/fx/Reel.tsx`, `web/app/StoreButton.tsx`, `web/app/HomePricingCards.tsx`, `web/app/LocalizedChrome.tsx`, `web/app/layout.tsx`):** Added word-level `Split` animation and bold non-clipped `.kl-display` rules for Hindi/Japanese (`[lang="hi"]`/`[lang="ja"]`), localized all interactive visual demos, and translated header nav + footer chrome via `LocalizedChrome` under `<Suspense>`.
  - **Tests:** Expanded `web/tests/locale.test.ts` to assert full section & chrome parity across all 6 languages (`51/51` web tests, `tsc --noEmit`, `eslint` 0 errors, `next build` clean).

- **Automatic visitor language routing & header switcher (2026-12-08, `main`):**
  - **Geo + `Accept-Language` auto-routing (`web/lib/localeDetect.ts`, `web/proxy.ts`):** Visitors hitting `/` automatically open in their matching localized landing page (`/hi`, `/es`, `/de`, `/fr`, `/ja`, `/nl`) using browser `Accept-Language` quality weights first and Vercel IP country (`x-vercel-ip-country` / dev `KALKI_DEV_COUNTRY`) second, with multilingual-country handling (`IN`, `CH`, `BE`, `LU`, `CA`). Search/AI crawlers, router prefetches, Clerk auth handshakes, and subpages are never redirected, and redirect responses carry `Cache-Control: private, no-store` + `Vary: Accept-Language, Cookie, x-vercel-ip-country`.
  - **Persistent language choice & switcher (`web/app/LanguageSwitcher.tsx`, `web/app/layout.tsx`, `web/app/LocalizedLanding.tsx`):** Added a compact header language dropdown (`<LanguageSwitcher />`, wrapped in `<Suspense>` for `cacheComponents: true`) and cookie-persisting `<LanguageLink>` across the header, footer, and localized landing pills (`kalki_lang` cookie + `?lang=` query support) so switching back to English (`/`) or any language is remembered.
  - **Tests:** Added `web/tests/locale.test.ts` (4 suites, 50/50 total web tests passing, `tsc --noEmit`, `eslint` 0 errors, `next build` clean).

- **International SEO, multilingual landing & Microsoft Store `2.4.1` sync (2026-12-08, `main`):**
  - **Global SEO & AI search discovery (`web/public/llms.txt`, `web/lib/seo.ts`, `web/app/layout.tsx`, `web/app/sitemap.ts`):** Added `/llms.txt`, switched default OpenGraph locale to `en_US` with `en_GB`/`en_IN` alternates, enriched `SoftwareApplication` JSON-LD with `inLanguage` (9 supported speech regions) and full USD+INR monthly/yearly `Offer`s, and added `/ai-voice-assistant` (`web/app/ai-voice-assistant/page.tsx`) targeting global Windows voice/multilingual queries.
  - **Geo-aware Home pricing & Microsoft Store `2.4.1` elevation (`web/app/HomePricingCards.tsx`, `web/app/{page,download/page,faq/page,changelog/page,features/page,pricing/page,upgrade/page}.tsx`):** Defaults static/international SSR pricing to USD while streaming INR for `IN` visitors (`x-vercel-ip-country`), promoted signed Microsoft Store `v2.4.1` (`9P6HJPQZBGFQ`) across Download/FAQ/Changelog, and aligned `/upgrade` with `Hero`.
  - **SERP snippet & favicon polish (`web/public/favicon-{48x48,96x96,192x192}.png`, `web/public/{favicon.ico,icon.png,apple-icon.png}`, `web/lib/site.ts`, `web/app/layout.tsx`):** Replaced hashed Next.js file-convention favicons with stable un-hashed `48×48` / `96×96` / `192×192` / `512×512` public icon URLs for Google Faviconbot, added trailing slash on `WebSite.url`, and tightened all page `<meta name="description">` values to `<= 155` chars to prevent `... Read more` search truncation.
  - **Tests:** Expanded `web/tests/seo.test.ts` (testing `public/llms.txt`, `en_US` OG locale, `inLanguage`, and USD offers).

- **Search landing pages, IndexNow, 2.4.1 interactive proofs, funnel telemetry & visual parity (2026-12-07, `main`):**
  - **Search landing pages (`web/app/{windows-notch,hindi-voice-assistant,desktop-pets}/page.tsx`, `web/lib/site.ts`, `web/app/sitemap.ts`):** Added dedicated SEO landing pages with `FAQPage` + `BreadcrumbList` JSON-LD, registered in `PUBLIC_PAGES` (`sitemap.ts` priority `0.85`), and cross-linked from Home and Footer.
  - **Search verification & IndexNow (`web/app/layout.tsx`, `web/lib/indexnow.ts`, `web/app/indexnow-key.txt/route.ts`, `web/app/api/admin/indexnow/route.ts`, `web/app/admin/IndexNowButton.tsx`):** Added env-driven `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `NEXT_PUBLIC_BING_SITE_VERIFICATION` verification metadata plus `KALKI_INDEXNOW_KEY` serving `/indexnow-key.txt` and an admin-only `"Ping IndexNow"` submission flow.
  - **Interactive 2.4.1 proofs & visual parity (`web/app/FeatureProofDemo.tsx`, `web/app/(legal)/LegalPage.tsx`, `web/app/account/{AccountNav,SignInPrompt,page}.tsx`):** Added interactive Shield LinkGuard, Music-by-app, and 2.4.1 startup/receipt tabs in `/features#shield`, and unified Legal & Account pages with the `2.4` `kl-display` / `.kl-panel` / `sun` styling.
  - **Cookie-free conversion funnel (`web/lib/{funnelCore,funnel}.ts`, `web/app/api/funnel/route.ts`, `web/app/FunnelBeacon.tsx`, `web/lib/adminMetrics.ts`, `web/app/admin/Overview.tsx`):** Added privacy-safe aggregate daily counters in Neon (`kalki_funnel_daily`, zero cookies/IPs) for `landing_view`, `download_click`, `store_click`, `pricing_view`, and `upgrade_start`, surfaced on `/admin` Overview.
  - **Tests:** Added `web/tests/funnel.test.ts`.

- **Site SEO upgrade (2026-12-07, `main`):**
  - **OpenGraph banner & metadata (`web/app/opengraph-image.tsx`, `web/lib/seo.ts`, `web/app/JsonLd.tsx`):** Added a static 1200×630 branded OpenGraph/Twitter image (`ImageResponse`), centralized `pageMetadata()` across all 17 public pages (unique canonical URLs, per-page `openGraph`/`twitter` tags, expanded high-intent Windows/voice/notch/Store keywords), added `lastModified` to `web/app/sitemap.ts`, and enriched `layout.tsx` JSON-LD with `WebSite`, full INR/USD monthly+yearly `Offer`s from `PRICES`, `featureList`, `installUrl`, `screenshot`, `FAQPage` (on `/` and `/faq`), and `BreadcrumbList` (all public subpages).
  - **Tests:** Added `web/tests/seo.test.ts`.

- **Admin overview visual & timezone fix (2026-12-07, `main`):**
  - **Sparklines, line chart & endpoint dot (`web/app/globals.css`, `web/app/admin/fx.tsx`, `web/app/admin/Charts.tsx`):** Fixed `.kl-draw` stroke truncation caused by `pathLength={1}` + CSS `stroke-dasharray: 1` inside stretched `non-scaling-stroke` SVGs by switching `.kl-draw` to a left-to-right `clip-path` wipe on an isolated stroke `<svg>`; moved the Sparkline live endpoint dot out of the `preserveAspectRatio="none"` SVG into a CSS circle (`rounded-full`) so it stays round instead of stretching into an oval.
  - **IST updated timestamp (`web/app/admin/Overview.tsx`):** Formatted `Updated` timestamp explicitly in `Asia/Kolkata` (`IST`) instead of Vercel server UTC.
  - **Tests:** Added `web/tests/adminOverview.test.ts`.

- **2.4.1 release (2026-12-06, `main`):**
  - **Engine startup & first-install resilience (`app/core/telemetry.py`, `app/server.py`, `desktop/src/main/sidecar.ts`):** Lazy-loaded `sentry_sdk`/`posthog` in `telemetry.py` (`~8s` saved); registered `sys.modules.setdefault("server", sys.modules[__name__])` in `server.py` `__main__` so `api_app` stops re-importing `server.py`, created FastAPI `web_app` before background watchers, deferred optional services via `_optional = threading.Timer(4.0, _start_optional_services)` (cancelled in `finally:`); and extended `Sidecar` in `sidecar.ts` with `SLOW_START_MAX_MS = 4 * 60_000` while the child process runs plus `watchForLateStart()` recovery.
  - **Onboarding & alerts portal (`OnboardingPage.tsx`, `NotificationsPopover.tsx`):** `OnboardingPage` queues `/api/settings/save` calls in `queuedSettings` when status `0` and flushes once the engine is ready (`2s` retry / `ready` transition). `NotificationsPopover` portals its dialog to `document.body` (`z-[80]`) so sidebar backdrop-filter clipping no longer cuts it off.
  - **Pixel billing & PDF receipts (`web/lib/billing/{pixelFont,receipt,receiptStore}.ts`, `web/app/{pixelBilling.ts,ReceiptDocument.tsx,account/invoices/page.tsx,account/receipts/[id]/{page,PrintButton}.tsx,account/billing/{PixelPlanCard,CancelSubscription,page}.tsx,admin/payments/[id]/page.tsx}`):** Redesigned receipt PDFs (`pixelSquares` for `KALKI`, tier badge, `RECEIPT`, total paid, pixel `Logo`, 24-block bar, stepped `#f97316` card over `#09090b`, searchable key facts, non-GST note) and web receipt/invoice/billing pages to match `PixelPlanCard`. `adminReceiptParty` resolves real plan tier + subscriber name/email from subscription notes/plan IDs + Clerk.
  - **Verified:** Web tests `33/33`, `tsc --noEmit`, `eslint` (`0` errors), `next build`; Desktop `73/73` + typecheck; Python `pytest` + `ruff` + `version_check.py`; visual PNG preview of pixel receipt SVG inspected.
- **Site 2.4 motion redesign (2026-12-06, branch `feat/site-2.4-motion`, merged to main and deployed after the 2.4.0 release):**
  - **Motion system** (`web/app/globals.css` "2.4 motion system"): Anton display type (`.kl-display`), a once-per-session intro (`app/fx/Intro.tsx`, sessionStorage `kl-intro`, skippable), letter-rise headlines (`HomeArt.Split`; gradient words rise whole via `.kl-split-word` because `background-clip:text` skips animated inline-block children), a scroll progress bar, cursor glow, film grain, marquees, count-ups, an ember/orbit canvas (`app/fx/Embers.tsx`), and a real showreel (`app/fx/Reel.tsx`, `public/reel/`). Everything stops for reduced motion.
  - **Reveals fixed:** the old scroll-scrubbed reveal left cards near the page bottom stuck blurred. `[data-reveal]` now plays once from an IntersectionObserver in `MotionRoot` (started after load, so no hydration mismatch); content is visible without JS.
  - **Home page** (`app/page.tsx`): full-height hero, showreel, real counts (12 scenes, 6 pets, 13 palettes, 12 notch tiles), "New in 2.4" (music by app, link check, pet tour, updates), "A day with KALKI" timeline, dancing crew (`public/art/dance/*.webp`). Stale "New in 2.2" labels removed from features and pricing; features lists the 2.4 items.
  - **Admin "mission control":** live header and clock, sliding tab pill, KPI tiles with count-up and sparklines, a free-to-paid ring, chart draw-in. Chart colours now come from the brand (`app/admin/series.ts`: Pro gold, Ultra violet, sage, coral, warm grey). This also fixes a live bug: `SERIES` lived in a `"use client"` module, so server pages got no colours (the plan share bar was invisible). `/admin/preview` draws the overview with sample data in development only (404 in production).
- **2.4.0 release (2026-12-06, main):**
  - **Sign-in hand-back:** `microsoft_store/AppxManifest.xml` declares `kalki://` (`uap3:Protocol`, `Parameters="%1"`); before this, Store installs could sign in on the site but the browser had no app to return to. `registerProtocol` skips the useless runtime registration under `process.windowsStore`. The pending sign-in (state + verifier) is kept DPAPI-encrypted in `signin-pending.bin`, so a restart between "Sign in" and the hand-back still finishes. A cold start from the link restores the saved account first, then redeems the code.
  - **Routine guard:** `workflows.run_mode` won't run a routine twice at once (`alreadyRunning`) or again while it's on (`alreadyOn`: it ran last and one of its apps is open, or with no apps, within 15 min); `force=True` reruns (voice: "restart …" / "… again"; API: `force`; Routines page: a second Run within 10 s). `open_app` skips apps already running. Tests: `tests/test_routine_guard.py`.
  - **Notch:** `trackOverlayHits` reports a growing shape at its target size (`data-hit-anchor`), so edge buttons work mid-animation; the notch only folds when the main process also says the cursor left (`cursorInsideRef`). Animations: no blur on the open panel or tab content, softer `--spring-open` / `--spring-pop`, `contain: layout style` on the shell.
  - Deep scan and the attack-surface brief are graded like the website scanner (`deepscan.py`, `cybertools.render_attack_surface`). Builds go to `desktop/dist/<version>/`.
  - Verified: Python suite, desktop 73/73 + typecheck, web 31/31 + tsc. Not verified by hand: Store sign-in on an installed MSIX, notch feel in the installed build.

- **v2.4 fixes (2026-12-06, branch `feat/v2.4-fixes` off main `e79102d`, merged to main):**
  - **Music by app:** "play X on YouTube / Spotify / Apple Music" goes to that app (`commands_media.play_target`, `_play_on`); YouTube opens the video (or says it opened a search), Spotify uses the API when connected, else the Spotify app's search. The `play_music` tool takes an `app`. Tests: `tests/test_music_targets.py`.
  - **Voice:** Savage mode swears when the user escalates (`_SAVAGE_ESCALATE`; slurs, threats and self-harm stay off). `_variety_block` names the last few reply openers so replies stop sounding the same. Language list: one English, plus Hindi, Spanish, French, German, Japanese (Hinglish folds into English).
  - **Cloud AI key pools:** `web/lib/cloudAi.ts` `providerKeys()` reads `GROQ_API_KEYS` / `GEMINI_API_KEYS` (comma-separated) and `GROQ_API_KEY_1..20` / `GEMINI_API_KEY_1..20`; rotation and cooldown already existed.
  - **Plan reminders:** `desktop/src/main/planReminder{,Logic}.ts`: 3 days, 1 day, the day of and just after the end of a non-renewing plan, a failing payment once a day; never for a renewing plan. Checked 20 s after start and every 3 h; each reminder shows once (`plan-reminders.json`).
  - **Pixel billing:** `web/app/account/billing/PixelPlanCard.tsx` (Silkscreen, stepped corners, real logo, 24-block days-left meter, every billing fact).
  - **Link safety check:** `app/link_intel.py` (lookalike brands, redirects followed, domain age via RDAP, login forms posting elsewhere, optional Google Safe Browsing) merged into `webscan.check_link_safety`; `LinkReportView` in `SystemPage.tsx`.
  - **Website scanner ("scan <domain>"):** `webscan.scan()` now checks 41 sensitive files with file-specific signatures and a soft-404 / redirect guard, per-cookie flags, HSTS and CSP quality, CORS origin reflection, HTTP->HTTPS redirect, outdated JS libraries, third-party scripts without SRI, security.txt; scores 0-100 with a grade; the report leads with what to fix first, grouped by area. A firewall challenge (Vercel, Cloudflare, Imperva, Sucuri, Akamai) is reported, not graded. Tests: `tests/test_webscan_scan.py`.
  - **Payments:** audit found the routes sound (HMAC with constant-time compare, plan read from Razorpay, price by country, rate limits, per-user lock, event dedupe). Added `web/lib/sameOrigin.ts`: billing and admin plan routes refuse browser requests from another site.
  - **App tour:** `lib/appTour.ts` + `components/AppTour.tsx`: twelve stops, each opens its page, KALKI says the line, the notch shows it (`kalki:tour:caption`), the pet poses. Offered once after the notch tour (`appTourDone`), replayable from Settings.
  - **Updates:** `main/updaterLogic.ts` (notes to text, plain-word errors, version compare, what's new). The updater keeps release notes, shows a download bar in Settings, sends one notification per ready version, and shows "You're on KALKI x.y" with the notes once after the restart.
  - **Overlays:** the hit test re-applies each overlay's click-through every 2 s and on wake, unlock and display changes, so a notch or pet that stopped taking clicks recovers without a restart; a drag the main process can't track releases the pet.
  - Verified: Python suite, desktop 73/73 + typecheck, web 31/31 + eslint on changed files; scanner run live (passive) against getkalki.xyz. Not verified: the app tour, update notification, overlay self-heal and pixel billing page in a running build.

- **Admin: give a plan (2026-12-05, `feat/admin-grant-plan`):** `/admin/users` has a "Give plan" button per row (`app/admin/users/GiftPlan.tsx`): Pro or Ultra for 1, 3, 6 or 12 months, or remove a gift. `POST`/`DELETE /api/admin/users/[id]/plan` (admin only) writes a `provider: "manual"`, `status: "cancelled"` billing record (`lib/billing/grant.ts`, tested in `tests/grant.test.ts`): no charge, no renewal, no grace, back to Free at the end; giving the same plan again extends it. Active Razorpay plans are never replaced or removed. Gifts show as "Gift" in admin (not counted as paying or MRR), on `/account/billing` and in the desktop Plan page (next app release).

- **v2.3.1:** Native cursor presence and resize-tracked hit rectangles drive notch hover and closing, including when the companion is disabled. The notch takes pointer input ahead of an overlapping companion while active pet drags keep mouse capture. The scene and hidden face are inert. Hold-to-talk releases the mic immediately and speech playback closes its output at the end of a reply or on stop. Desktop and sidecar versions are 2.3.1, with MSIX identity 2.3.1.0.

- **KALKI 2.3 launch media:** [Campaign pack](../marketing/launch-2.3/README.md) includes Instagram Story, Reel and carousel assets, Microsoft Store listing art and trailer, and a LinkedIn launch image and demo. The cinematic Reel and Store trailer cut voice, notch, Planner, five appearances and animated pet poses to an original 115 BPM score. Instagram also has a silent export for in-app audio. Captures use the v2.3 desktop renderer in its local preview with sample data.

- **v2.3.0 (2026-12-05, branch `feat/v2.3-pets-billing`, merged to main and released):** includes the `feat/v2.2-site` redesign.
  - **Pet outfits:** `PetOutfit {hoodie, goggles, watch, kicks}` in `shared/pets.ts` (`HOODIE_COLORS`, `defaultOutfit`, `outfitOf`, `cleanOutfit`); drawn in `Bolt.tsx` through `OutfitCtx` (`Hoodie`, `Sleeve`, `Watch`, `Sneaker`, `Goggles`). `outfit` undefined = species default, null = bare. Picker: `OutfitPicker` in `PetRoster.tsx`. Preview: petlab `?outfits`.
  - **Pop out fix:** releasing a pulled pet inside the dock zone re-docked it at once. `trackCursorPetDrag(..., fromNotch)` tracks `leftDock`; pure `dropAction()` in `petDragLogic.ts` decides dock / popOut / stay (tested).
  - **Scenes:** Aurora, Space and Sakura redrawn; a shared `Finish` layer (bloom, vignette, grain) in `SceneArt`. Theme picker cards (`kl-scene-card`, `kl-pal-card`). The notch renders `SceneArt` behind frosted tiles when `:root[data-scene]` is set (`useRootScene`), not in low-end mode.
  - **Receipts:** `web/lib/billing/pdf.ts` (one-page PDF, built-in Helvetica, WinAnsi), `receipt.ts` (layout, `KAL-YYYY-00001` numbers), `receiptStore.ts` (Neon `kalki_receipts`, BIGSERIAL; fallback from the invoice id without a DB). Routes `/api/account/receipts/[id]/pdf` (ownership checked through the subscription) and `/api/admin/receipts/[id]/pdf`. Page `/account/invoices`. Receipts, not GST tax invoices (no GSTIN).
  - **Admin graphs:** `web/app/admin/Charts.tsx` (`LineChart`, `ShareBar`, `RankBars`) with new series in `lib/adminMetrics.ts`.
  - **Store:** `SITE.storeUrl` defaults to https://apps.microsoft.com/detail/9P6HJPQZBGFQ (`NEXT_PUBLIC_KALKI_STORE_URL` overrides); `StoreButton` on home and download.
  - Verified: Python suite, desktop 61/61 + typecheck, web 22/22 + tsc, `next build --webpack`; outfits, scenes, picker, notch and receipt layout checked visually.

- **getkalki.xyz redesign (2026-12-05, branch `feat/v2.2-site` off `feat/v2.2-voice`, committed locally, NOT pushed or deployed):** Home, pricing, download, features and support redesigned in the app's golden-hour palette (`--color-sun` etc. in `web/app/globals.css`; Clerk and Razorpay accents moved from the old ember to gold).
  - **Motion:** tokens copied from `docs/design/ANIMATION_SYSTEM_V2_1.md` into `globals.css`. Hero entrances are CSS (`kl-rise`); scroll entrances are CSS scroll-driven animations (`data-reveal`, `animation-timeline: view()`, `translate`/`scale` so hover lifts still work); no script touches page content, so there are no hydration mismatches and nothing stays hidden if JS fails. `app/MotionRoot.tsx` only sets `data-scrolled` (glass header) and the card spotlight. Reduced motion: every loop stops, entrances are off, `<picture>` serves `-still.svg` scenes. Verified in headless Edge with emulated reduced motion: 0 running animations, 0 hidden elements on all five pages.
  - **Art:** scenes (animated SVG) and pets (PNG) are exported from the app's own `SceneArt` and `Bolt` (`marketing/website-2.2/`). Hero: a desktop with cross-fading live scenes (Campfire, Pookie Pink, Midnight Rain, Neon Drive), the notch cycling music/listening/timer, Bolt floating. `app/NotchDemo.tsx` recolours an open notch by palette/scene. Scene cards play only on hover.
  - **Data:** `lib/site.ts` has `SCENES`, `PETS`, `PLAN_LOOKS`, `PLAN_PRICE`; `tests/site.test.ts` checks them against `desktop/src/shared/{theme,pets,entitlement}.ts`, `PlanPage.tsx` and `PRICES`. `PLAN_COPY` (checkout cards) now lists pets, palettes and scenes like the app's Plan page. `/pricing` opens on monthly (₹299 / ₹799; `/upgrade` keeps yearly); `UpgradeClient` takes `extras` and `defaultPeriod`. Changelog has a 2.2 entry; `SITE.version` is 2.2.
  - Verified: web `tsc`, `npm test` (17), eslint on changed files, every redesigned page at 1440 px and 375 px in the browser (no horizontal overflow, mobile menu, hover-to-play scenes, notch demo). Not verified: `next build` and a real deploy; the Download button points at GitHub's latest release, which is still 2.1 until 2.2 is published.

- **v2.2.0 (2026-12-05, branch `feat/v2.2-voice`, committed locally, NOT pushed or released):** Builds on an Antigravity pass (reviewed; its retry loops and weak scene art were replaced).
  - **Voice speed (`app/server.py`):** Edge TTS measured at 2 to 7 s on a voice's first call and ~1 s warm; Antigravity's nested retries could take 40+ s, past the app's 15 s request timeout, so replies showed but weren't spoken. Now one 9 s budget per sentence (`_EDGE_TOTAL_BUDGET`), a hedged second request after 1.8 s (`_edge_hedged`), no nested retries. Multilingual Pro voices use the same speaker's English model for English text (`_FAST_TWINS`: Ava 5 s -> ~1 s). `warm_tts_voice()` loads the voice on Edge while speech is transcribed and at startup (`api_app.py`).
  - **Provider routing:** a 401/403/404 (rejected key or unknown model) now skips that provider for 6 h or until its key changes (`_PROVIDER_DEAD`, `mark_provider_failed(name, err)`); the owner's logs showed every turn first failing on Gemini (401) and Groq (404) before reaching KALKI Cloud. Memory extraction respects provider health.
  - **Sidecar playback:** a lost output device (headset switch) reopens on the default device instead of falling back to Windows SAPI.
  - **Antigravity's voice changes kept:** shorter voice prompt and trimmed voice tools, thread-scoped context, empty-reply guards, the `<audio>` Blob fallback, the cloud model order with tools.
  - **Crash fix:** `uiohook-napi` loads lazily (`hotkey.ts` `loadHook`, key codes in `uiohookKeys.ts`); Windows Smart App Control blocking the unsigned `.node` file no longer crashes startup (seen on a friend's PC); the Win32 key poll stays as fallback; `getHookDiagnostics().uiohookBlocked` says why. Code signing remains the real fix.
  - **Themes:** 13 palettes and 12 scenes. Free: Ember night, Graphite, Rose Quartz and the Campfire scene. Pro: + Midnight, Forest, Arctic Slate, Warm Espresso, Velvet Plum and Pookie Pink, Neon Drive, Midnight Rain, Amber Horizon. Ultra: everything. The seven newer scenes were redrawn (`SceneBackdrop.tsx`); falling particles start mid-flight (negative delays); animated SVG parts are wrapped so CSS transforms don't override their position. The notch follows palette, accent and scene (`notch.css` tokens) and always shows the playing song; videos only peek.
  - **Subscription details:** Plan page shows months paid, total paid, start date, current period, next billing, subscription id and payment history (`web/lib/billing/*`, `/api/desktop/ai/usage`).
  - Tests: `tests/test_voice_speed.py`; theme tests updated. Python suite, desktop 55/55, web 12/12, all typechecks pass. Version 2.2.0 everywhere (MSIX `2.2.0.0`).

- **v2.1 release work (2026-12-05, branch `feat/v2.1-themes`, merged to `main`):** Version is now **2.1.0** everywhere (`desktop/package.json`, `app/version.py`, the sidecar API, the Windows file version, `AppxManifest.xml` `2.1.0.0`, the sidebar badge); the Help page says "What's new in KALKI 2.1", and no user-facing beta wording is left.
  - **Pets are animals.** `desktop/src/shared/pets.ts`: Bolt (Free), Cat and Dog (Pro), Fox, Bunny and Panda (Ultra); Free keeps 1 pet, Pro 3, Ultra 6 (`FEATURES.pets`). All animals are drawn on Bolt's rig in `pet/Bolt.tsx` (`species` prop, `SpeciesCtx`), so every pose works for every pet; tails wag in CSS (`.pet-tail`). Prefs `pets` / `activePet` (v2.0 profiles migrate from `petName`); `kalki:prefs:set` applies `applyPetsPatch` with the server plan, a lapsed plan puts extra pets away and keeps their animal. Settings > Companion has the roster (`components/PetRoster.tsx`); the pet and notch windows draw the active pet (`lib/pets.ts` `useActivePet`).
  - **Scenes (premium themes).** `shared/theme.ts` `SCENES`: Campfire Night and Neon Drive (Pro); Northern Lights, Deep Space and Sakura Dusk (Ultra). `components/SceneBackdrop.tsx` draws them in SVG behind the whole main window (`Shell.tsx`); surfaces turn to tinted frosted glass, each scene sets its accent, and text keeps a glass sheet and shadow for readability (end of `styles.css`). Gated in main like palettes; `applyTheme` sets `data-scene` only in the main window. Settings > Theme & Motion has preview cards.
  - **Settings** has a left category rail and a search box that finds any setting across all categories (`SearchCtx`, `Row`, `Searchable` in `pages/Settings.tsx`). **Planner Today** has one quick-capture bar for tasks, notes and reminders, and the digest lists unset sources as one row of chips.
  - **Motion:** tokens `--dur-*` / `--ease-*` in `styles.css` and `renderer/src/lib/motion.ts`; guide in `docs/design/ANIMATION_SYSTEM_V2_1.md`; reduced motion collapses durations and stops loops.
  - **Email:** `web/lib/email.ts` (Resend over HTTPS). The Razorpay webhook sends a payment receipt on `subscription.charged` and a confirmation on `subscription.cancelled`, after the billing record is saved (`after()`), with idempotency keys. Off until the owner sets `RESEND_API_KEY` and `EMAIL_FROM` (optional `EMAIL_REPLY_TO`) on Vercel. Receipts, not GST invoices.
  - **Admin** (`/admin`): business overview with charts, users by segment with search and CSV, payments with each receipt (`web/lib/adminMetrics.ts`). Needs `KALKI_ADMIN_EMAILS` on Vercel.
  - **Also in this branch:** 24-hour refund rule on the site; the v1 browser UI is removed (the sidecar's `/` is a small service page); the notch media pill shrinks back after 2 s; fullscreen detection ignores overlays such as NVIDIA's and the desktop (`main/fullscreen.ts`).
  - **Marketing:** `marketing/version-2.1/` has the Instagram story, X and LinkedIn images (rendered from the app's own art) and captions.
  - Verified: desktop tests (53) and typecheck, web typecheck and `next build`, Python suite; pets, Settings search, Planner capture and all five scenes checked on screen in the sandbox (scenes simulated, because the sandbox account is Free). Not verified: a real OS click on the notch (automation can't click Electron windows), scenes with a real paid account, and a real email send (no Resend key).

- **v2.1 P2: themes (2026-12-05, branch `feat/v2.1-themes`):** Appearance is Dark, Light or **System** (follows Windows and switches live). New **dark palettes**: Pro gets Graphite, Midnight and Forest; Ultra also gets True black (OLED) and Aurora. Accents stay free for everyone, as in v2.0. The options are defined once in `desktop/src/shared/theme.ts` (`PALETTES`, `paletteAllowed`, `effectivePalette`, `resolveMode`). The main process refuses a palette the signed-in plan doesn't include (`kalki:prefs:set` in `main/index.ts`, plan from `accountState()`). The renderer shows the default surfaces when the plan no longer includes the saved palette; the choice is kept, so it comes back on upgrade. `applyTheme()` in `renderer/src/lib/theme.ts` is now the only code that sets `data-theme` / `data-palette`. Palette tokens are at the end of `styles.css`. Settings > Theme & Motion has the System option and a palette picker with Pro/Ultra badges. Onboarding has a new **Appearance** step (About you, 5 of 5) with Dark / Light / System, spoken in all seven languages. Also: sandboxed runs (`KALKI_SANDBOX_DATA_DIR` set) no longer register `kalki://`; a dev run had taken it from the installed app, and restarting the installed KALKI takes it back. The website's canonical host is now `https://www.getkalki.xyz` (the apex redirects there, so canonicals and the sitemap pointed at a redirect). Verified: desktop typecheck and tests (43, new `tests/theme.test.ts`). Not yet checked: the look in the running app, because the sandbox copy can't start while the installed KALKI holds the single-instance lock.

- **v2.1 website, account and billing hardening (2026-12-05, branch `release/v2.1`):** getkalki.xyz is now a full site: home, features, pricing (canonical; `/upgrade` kept for the app and set to noindex), download, docs, FAQ, support, about, changelog, plus subscription-terms, acceptable-use and cookie policies. It has a shared `lib/site.ts` (nav, footer, sitemap list) and `app/SiteUI.tsx` (open layouts, not cards). **Account** (`web/app/account/*`, `lib/account.ts`): plan, status, next billing date, two-step cancel dialog, payment history from Razorpay invoices, and printable receipts. Receipts are opened only for the account's own subscription and are not tax invoices (no GSTIN). Profile, security, sessions and deletion come from Clerk's `UserProfile`. **Billing:** `lib/billing/ledger.ts` (KSEC-08) gives Razorpay events id-level idempotency and a per-account lease around webhook, verify and cancel, verified on Neon with throwaway ids. Plan copy lists only enforced benefits; "GST included" was removed. **SEO:** JSON-LD Organization and SoftwareApplication, sitemap, robots, per-page canonicals. **Security headers** are in `next.config.ts`. The support email fallback is the owner's address. Razorpay live is on (international cards are waiting for the owner to submit). Verified: `next build` (52 routes), tsc, lint, web tests (11), all 26 internal links 200, mobile layout. Docs: `docs/upgrade/{IMPLEMENTATION_PLAN,SUBSCRIPTION_ARCHITECTURE,SECURITY_REMEDIATION,SEO_STRATEGY}_V2_1.md`, `GITHUB_SECURITY_AND_REPOSITORY_STRATEGY.md`. Not yet checked: a real live payment through history and receipts.

- **v2.1 P0: one entitlement model, Shield link false positives, audit fixes (2026-12-05, branch `release/v2.1`):** **Ultra showed as Free:** the server returned `plan: "ultra"`, but the sidebar did `plan === 'pro' ? 'pro' : 'free'`, the renderer type only knew free/pro, the Python voice gate treated anything but "pro" as Free, and the plan was only read at startup. Now `desktop/src/shared/entitlement.ts` (used by main and renderer) is the one model: `normalizePlan`, `hasPlan(plan, min)` (Ultra includes Pro), `nextPlan`, `resolvePlan`. `renderer/src/lib/plan.ts` (`usePlanSync` in Shell, `usePlan` everywhere) reads the account plan and `/api/plan/status` (which now says `planSource: cloud|local`). The account refreshes when the window comes to the front (`refreshAccount`, throttled to 30 s), and a changed plan is pushed to the sidecar's `ACCOUNT_PLAN`. The Plan page and getkalki.xyz/upgrade show "Included" instead of "Get Pro" for a higher plan. **Shield:** `webscan.check_link_safety` scored site-owner hardening notes (missing CSP/HSTS, a short-lived certificate "expiring soon", cookie flags) as visitor risk, so instagram.com was "caution" and microsoft.com "unsafe". Those are now INFO notes. Risk comes only from visitor signals (http, punycode, raw IP, expired, untrusted or weak TLS), with no allowlist. A check that can't reach the site is `unknown`, not a threat. `_norm_url` handles `HTTPS://` in upper case. The desktop link panel compared against risk values the server never sends. **Audit:** KSEC-02 (only verified emails match the admin allowlist), KSEC-04 (quarantine resolve requires an explicit restore/delete), KSEC-05 (the recovery page no longer prints the crash log as HTML), KSEC-09 (the URL heuristic says "No flags" and states its coverage). Razorpay live: Subscriptions and the 4 live plans are on, the live webhook is enabled (10 events), the settlement bank account is ACTIVE on T+2, and international cards are requested but waiting on the owner's purpose code ([guide](upgrade/RAZORPAY_LIVE_ACTIVATION_GUIDE.md)). Verified: full pytest, desktop tests (incl. `tests/entitlement.test.ts`), `tests/test_link_safety_v21.py`, web tests (11), desktop and web typecheck. Not yet checked: the sidebar in the running app with a real Ultra account.

- **Security audit (2026-12-05):** [Report](upgrade/SECURITY_AUDIT_2026-12-05.md) records four high-priority issues covering local sidecar credentials, email-based admin authorization, unsigned local installer artifacts, and quarantine authorization. It also records dependency checks, isolated test results, and the evidence needed to assess any suspected breach.

- **Three plans, Razorpay, compact notch, real power control (2026-12-05, branch `feat/pro-phase-1`):** Plans are Free / Pro (₹299) / Ultra (₹799), with daily cloud limits 40/400/1,500 messages and 20/200/800 voice turns (`web/lib/billing/core.ts`, env-tunable). The "add your own AI key" option is gone from Settings, Help, the website and the limit messages; the fix-it for a hit limit opens the Plan page. **Payments:** Razorpay subscriptions in test mode (`web/app/api/billing/*`, `web/app/upgrade/`). The plan is stored in Clerk `privateMetadata.kalkiBilling`, written only after a verified checkout or a signed webhook. Fixed on the way: `planOf` always answered "free" (it read the plan through `cleanProfile`, which drops it), and every profile save would have reset it. The desktop Plan page shows the real plan, today's usage and the renewal date from the account. International payments are waiting on the owner's choice of provider. **Notch:** the open panel had gaps and spare height. Tiles are now packed with no holes and stretched to fill each row, and the panel is only as tall as its rows (`notch/deckLayout.ts`, tests in `desktop/tests/deckLayout.test.ts`). **Power:** shutdown, restart, sleep and lock go through `app/power.py` (the real `System32\shutdown.exe`, Windows' answer checked, sleep that doesn't block, 20 s cancellable shutdown), and Hinglish/Hindi power phrases work. **Cleanup:** about 3.2 GB of untracked v1.5 build leftovers went to the Recycle Bin. Also: the "no AI" reply now points to signing in, not adding a key, and "Plan my day" names apps properly ("Microsoft Edge", not "msedge.exe"). Verified: full pytest, `npm --prefix web test` (10), web tsc and lint, desktop tests (34) and typecheck, the compact notch screenshotted in the sandboxed app. Not yet checked: a real Razorpay test payment (needs the owner's test keys), a real shutdown (never run on this PC).

- **Plan v3, fullscreen, app scenes, Apple Music, Screen Time names, plan limits (2026-12-05, branch `feat/pro-phase-1`):** New plan to launch: `docs/KALKI_PLAN_V3.md` (pricing, free AI with several provider keys, Razorpay + Lemon Squeezy, notch scenes, PC-control audit, codebase cleanup, getkalki.xyz marketing and SEO, order of work). **Fullscreen:** the notch and Bolt step aside while another app is fullscreen (Netflix, games, slides) and come back after; `desktop/src/main/fullscreen.ts` reads `SHQueryUserNotificationState` once a second, `prefs.hideInFullscreen` (default on, Settings > Companion). **App scenes:** switching to a known app plays a 2.8 s original intro in the closed notch (cinema, code, terminal, chat, music, design, game, office, AI), tinted with the app's colour, never its logo; Store apps and streaming sites in a browser tab are recognised by title. Pure lookup in `desktop/src/main/appScene.ts` (tests in `desktop/tests/appScene.test.ts`), foreground window via koffi in `foreground.ts`, artwork in `notch/AppScenes.tsx`; an app's intro doesn't replay within 3 minutes, and a scene that arrives while the pill is busy is dropped. `prefs.appScenes` (default on). **Music:** the notch EQ and artwork glow pulse on the live beat from `beat.py`. **Apple Music kept opening without playing:** "auto" picked Apple Music just because it was installed; auto now uses Spotify when connected, otherwise KALKI's own YouTube player, and Apple Music (only when chosen) is skipped for 30 minutes after it fails to start. **Welcome-back roast:** off by default (`WELCOME_BACK_GREETING`), opt-in in onboarding and Settings > Personality. **Screen Time:** friendly app names, Store apps resolved out of ApplicationFrameHost, AI assistants category, old "Other" time re-sorted (`core/productivity.py`). **Notch panel:** volume and brightness meters in Quick Toggles; deck height matches the tile grid. **Plans:** `web/lib/plans.ts` reads the plan from Clerk private metadata on the server and gives per-plan daily limits (env `KALKI_FREE_*` / `KALKI_PRO_*`); every desktop AI route uses it. Verified: full pytest (1152, 0 failed), desktop tests (30), typecheck, web tsc, and in the sandboxed app the panel, foreground detection and the terminal scene. Not yet checked: fullscreen hide with real fullscreen video, the Netflix scene, the beat-synced EQ with a real song.

- **Pro phase 2, Bolt drag fix, voice commands in three languages, websocket flakes (2026-12-05, branch `feat/pro-phase-1`):** Bolt could get stuck after being pulled out of the notch: the cursor-following drag only ended when the uiohook mouse hook reported the release, so with the win32 polling fallback (no hook), a missed release, or a quick tap released before the drag started, his follow-the-cursor loop never stopped and fought every later drag. `trackCursorPetDrag` now also polls the real primary button (`hotkey.isPrimaryButtonDown`, honours swapped buttons) and ends on whichever comes first (`desktop/src/main/petDragLogic.ts`: release, 250 ms tap grace, 60 s cap), runs one drag at a time, and withdraws its hook callback (`onceLeftMouseUp` returns a canceller). The voice diag now reports overlay hit state (`overlays`, `petDocked`). Voice commands: `app/command_normalize.py` rewrites Hinglish and Hindi commands to the English command they mean before routing ("awaaz 40 kar do", "आवाज़ बंद करो", "brightness badhao", "focus mode chalu karo", "note karo ...", "chup ho jao", "kitne baje hain", "aaj ka plan batao", "wapas karo"), and "<thing> bajao / kholo / band karo" is tried as play / open / close only when nothing handled the words (so music-library phrases keep their handler); Hindi app names are mapped ("नोटपैड" -> notepad). Fixed on the way: "focus mode chalu karo" and "stop focus mode" asked to run the fuzzy "focus mode" workflow; "note karo X" saved "karo X"; brightness had no local command (now "brightness 60", "brightness up", "lower the brightness", with Undo). `tests/test_voice_commands_regression.py` sends 134 phrasings through `server.handle_local` with every side effect faked (volume, brightness, media, Spotify, launcher, processes, undo relaunch, speech) and checks conversation still reaches the AI. `tests/test_m4_backend.py` websocket tests now wait for the frame type they expect (other tests' background events used to land first). Verified: full pytest three times in a row (1148 passed, 1 skipped), desktop tests (24), typecheck, and in the sandboxed app a pull-out with no button held now ends the drag in under a second. Not yet checked: dragging Bolt by hand after a pull-out on the physical desktop.
- **Pro phase 2, music library and queue (2026-12-05, branch `feat/pro-phase-1`):** `app/music_lists.py` handles, in English, Hinglish and Hindi and before the general "play <anything>" rule: "play my liked songs" / "meri pasand ke gaane chalao" / "पसंदीदा गाने चलाओ"; "like this" / "ye gaana pasand hai"; "add this to my study playlist" / "ise study playlist mein daalo" / "इसे स्टडी प्लेलिस्ट में डालो" (creates the playlist if it doesn't exist; a song heard in Spotify or Apple Music gets a playable YouTube copy); "play my <name> playlist" (fuzzy title match, otherwise the normal search); "what was that song from earlier?" / "pehle wala gaana kaun sa tha" / "पहले कौन सा गाना था" (from play history in any player, with how long ago); and "what's next in the queue" / "agla kaun sa gaana hai". Liked songs are the tracks whose latest thumbs is up in `music_history`. `orchestrator.play_list` plays any list as the queue (songs only known by title are looked up: the first now, the rest in the background), with `jump_in_queue` and `remove_from_queue`. New routes: `GET /api/music/library` (liked, recent, queue) and `POST /api/music/queue` (`play_liked`, `play_recent`, `jump`, `remove`). The Music page has a "Your library" panel (Liked / Recently played, Play all, play from any row); clicking a queue song now jumps within the queue and upcoming songs can be removed. Verified: 32 new tests in `tests/test_music_lists.py` (playback and lookups faked), full pytest, desktop tests, typecheck, the library panel with real likes in the sandboxed app. Not yet checked: playing liked songs and queue jumps with audio on the physical desktop.
- **Pro phase 2, third batch (2026-12-04, branch `feat/pro-phase-1`):** **Bolt dances to the beat** (`app/beat.py`): while music (not video) plays, the sidecar reads the speaker peak meter (pycaw `IAudioMeterInformation`) 50 times a second, finds onsets and the tempo (70-180 bpm, robust to missed beats), and pushes a `beat` event (`bpm`, `beatAt`) every 2 s; Bolt's dance, head-bob and air-guitar lock to it (feet down on each beat) and fall back to their own tempo when it goes stale. Only one loudness number is read at a time; nothing is recorded. Cost: about 1.25% of one core while music plays, nothing otherwise (`BEAT_SYNC_ENABLED`). **Undo** (`app/undo.py` on top of Activity): volume and mute, brightness, Bluetooth, closed apps (reopened from their exe) and settings changes can be undone; quick repeats of one kind merge so Undo returns to where you started; the notch shows an Undo chip for 15 s, the Activity page has Undo, and "undo that" / "wapas karo" / "पहले जैसा करो" undoes the latest change by voice. Secrets are never part of a settings undo, and putting settings back still asks before weakening safety. **Fix-it buttons** (`desktop/src/renderer/src/lib/fixits.ts`, `components/FixButton.tsx`): a failed reply in the chat or the notch gets one button that goes to the fix (add an AI key, connect calendar/Spotify/email, turn the skill on, microphone/Bluetooth/display/sound Windows settings via an allowlisted `kalki:openWindowsSettings`, or try again). **Screen capture log** (`app/screen_log.py`): every capture goes through `vision.take_screenshot`, is written to Activity (kind `screen`: why, the window in front, and that the picture wasn't kept), and signals the notch ("Screen captured · why"), even in cinema quiet; the Activity page filters to "Screen captures" or "Changes you can undo". All capture paths were checked to be user-initiated. **First-minute tour**: right after onboarding, once (`tourDone` pref), 15 s in the real windows: a caption in the notch pill, the notch opens to show the tiles, Bolt waves, then the talk key. Settings > "Show me around again" replays it. Verified: typecheck, 20 desktop tests (new `fixits`), full pytest (new `test_beat.py`, `test_undo.py`, `test_screen_log.py`), the tour run and screenshotted in the sandboxed app, the speaker meter read on this PC. Not yet checked on the physical desktop: Bolt in time with a real song (nothing was playing), pressing Undo on a real volume/brightness/Bluetooth change, reopening a closed app.
- **Pro phase 2, second batch (2026-12-04, branch `feat/pro-phase-1`):** Idle CPU: with no music, notch closed and main window hidden, KALKI went from 37% to 13.6% of one core (0.85% of a 16-core PC). The causes were CSS animations repainting the transparent overlays at the monitor refresh rate (165 Hz): Bolt's float/LED/Zzz now run in its own paced JS loop (8 fps asleep, 20 fps calm, 32 fps moving), and animations in the hidden notch panel are paused. Overlay hit-testing skips work when nothing moved, and the renderer reports rects every 500 ms when quiet (75 ms while busy). Now-playing is pushed: the sidecar watcher sends `music` events (including when you scrub in the player), and the notch/pet polls fell to 30 s/60 s safety nets; album art is cached per track. Notch widgets: **clipboard history** (last 10 copied texts, in memory only, never saved; skips copies password managers mark private; `clipboardHistory` pref in Settings; click one to copy it again); **file shelf** (drag files onto the notch to park them, drag them out into any app, double-click to show in Explorer; paths only, in memory, cleared on sign-out; the main process drags out only paths on the shelf; the tile appears by itself while files are dragged in or parked); **quick toggles** tile (mute, brightness down/up, Bluetooth, battery or Wi-Fi name, using the existing token-protected `/api/system/*` endpoints). Verified: typecheck, 18 desktop tests (new `clipLogic`, `shelfLogic`), full pytest, idle CPU measured in the sandbox, shelf and toggles tiles rendered in the sandboxed app. Not yet tested on the physical desktop: a real file drop and drag-out, and pressing the toggles (they change the real PC, so they were left alone).
- **Pro phase 2, first batch (2026-12-04, branch `feat/pro-phase-1`):** Voice timers (`app/timers.py`): "set a timer for 5 minutes for pasta", "5 minute ka timer lagao", "5 मिनट का टाइमर लगाओ", "how much time is left", "stop the timer". They fire to the second on their own threads, ring through the reminder alert path (even in Focus, since you set them), live in memory only, and appear in the status payload (`timers`) so the notch shows a countdown pill (or the countdown in the music subtitle while music plays). "Play something like this" (English, Hinglish, Hindi) plays more from the current artist. Scroll on the notch music tile changes only the playing app's volume (`POST /api/media/app_volume`, pycaw session matched from the media app id). The Memory page shows where each memory came from (a chat, "remember that", KALKI itself, a dictated note, the screen, or added by you); every writer now records `metadata.source`, and older memories say the source wasn't recorded. Verified: typecheck, desktop tests, full pytest (new: `test_timers.py`, `test_memory_sources.py`, more in the music tests), timer pill and volume readout in the notch lab (`?timer=1`). Not yet seen on the physical desktop: timer ring, per-app volume with a real player.

- **Pro phase 1: honest settings, music, security (2026-12-04, branch `feat/pro-phase-1`):** Settings controls that nothing read were wired or removed, and `tests/test_settings_wired.py` fails if a saved key is never read again. Wired: chat model route (`MODEL_CHAT` auto/fast/smart/local), cloud sync on/off (`prefs.cloudSync`), companion name (`prefs.petName`), show lyrics (`prefs.lyrics`). Removed: vision/coding/voice model rows, screensaver, transcript logging. Music: seek bar in the notch (`POST /api/media/seek`, WinRT 100 ns ticks) and synced lyrics from LRCLIB cached in `data/lyrics_cache` (`app/lyrics.py`, `GET /api/media/lyrics`). Natural music and volume commands in English, Hinglish and Hindi (`commands_media.canonical_music` / `volume_step`); a bare "stop" or "go back" is left alone, and "stop the music" no longer cancels a pending approval. Security: every IPC call is refused unless it comes from the top frame of KALKI's own page, and `<webview>` is blocked. App-wide recolour: stock sky/emerald/purple/amber utilities became golden-hour tokens (`sea`, `sage`, `dusk`, `honey`, `sun`). Main-window preview with a stub bridge: `npm --prefix desktop run petlab`, then `/app.html?win=main` (add `&theme=light`). Verified: typecheck, 12 desktop tests, full pytest, LRCLIB live lookup, Home/Analytics/System/Settings in dark and light in the preview. Not yet seen on the physical desktop: seek and lyrics with a real player.

- **Golden-hour look + notch motion (2026-12-04, branch `feat/golden-hour-ui`):** One warm palette across the app and notch (no more per-app green/red/blue in the notch). The notch springs open with slight overshoot, folds back without dipping, blur-morphs between resting states, staggers tiles, glows with the live voice level, and tints the music pill/EQ/disc from the album art (sampled on a canvas, per-app tint fallback). Settings > Appearance now has a working accent picker (`prefs.accent`); the old theme preset / colour tokens / motion intensity / filament glow rows were removed because nothing read them. Notch lab with a stub bridge: `petlab/notch.html`. Verified: typecheck, desktop tests, pytest, notch states and frame-sampled open/close in the lab. Not yet seen on the physical desktop. Research list: `docs/upgrade/UPGRADE_LIST_2026-12.md`.

- **Native voices per language + undock drag fix (2026-12-04):** `app/locale_voices.py` lists free Microsoft neural voices (Edge read-aloud, no key) native to every KALKI language: en-IN, en-GB, Hindi, Hinglish (multilingual voices), Spanish (Spain + Mexico), French, German, Japanese, plus Dutch (nl-NL/nl-BE) ready for when Dutch becomes an app language. Every catalog voice maps to the same-gender native voice, so a German reply is never read in an American accent; Settings > Voice has a "Voice for <language>" picker (remembered per language in `data/locale_voices.json`, API `POST /api/tts/language_voice`). All 28 voices were synthesized live; `en-US-AndrewMultilingualNeural` returns no audio upstream and is excluded. Fixed: the pet couldn't be dragged after being pulled out of the notch (dock cleared its hit rects in main). Offline voices (Piper) remain the previous agent's uncommitted WIP.

- **Bolt robot companion + shutdown fix (2026-12-04):** The 3D cat (`Riff3D`, three.js) is replaced by **Bolt**, an original flat 2D robot (`desktop/src/renderer/src/pet/Bolt.tsx`): SVG rig with eased joint targets, antenna spring, blinks, wandering gaze, face-screen expressions and props for all 44 poses; ~30 fps rAF writing transforms directly, fully stopped while paused. Pet window now polls `/api/media/now_json` so it keeps dancing while music actually plays (the old `mediaMood` was never set), walks to the nearest bottom corner to nap when idle, portals across the screen in calm mode too, and the rage lock can optionally "lock, then sleep" (`rageLockAction`, Settings > Companion). The fake "Companion species" setting was removed. Visual gallery: `npm --prefix desktop run petlab` (port 10060). Spoken approvals now accept natural yes/no (English, Hinglish, Hindi), so "shut down the PC" → "yes" actually shuts down; "cancel the shutdown" runs `shutdown /a`. Verified: typecheck, desktop tests, pytest, petlab screenshots, Bolt rendering in the sandboxed pet window. Not yet verified on a physical desktop: corner-nap walk, music dance with a real player, lock-then-sleep.

- **Notch motion (2026-12-04):** The matte deck now opens with an amber highlight and staged tile entry. Listening, thinking, speaking, errors, music, focus and notices have distinct visual cues. Panel motion anchors to center or right according to the window position. Reduced motion stops the animations and low-end mode trims decorative motion. The built renderer passed a browser smoke check with simulated events.

- **2026-12-04 reliability audit:** Notch capture timing/zoom/recreation fixes; honest partial security scan verdicts; missing-payload quarantine restore failure; regional speech routing and cache provenance fixes; real ElevenLabs/OpenAI adapters plus optional **Piper offline (no API key)**. Hindi/English local WAV synthesis verified. Removed COM/WMI probing from config imports; existing post-startup detection remains. See [audit, evidence and release gates](upgrade/AUDIT_2026-12-04.md). Piper test models are local evaluation assets, not cleared commercial redistribution packs.

- Master plan consolidated (2026-12-03): `docs/upgrade/MASTER_PLAN.md` is the active whole-application improvement backlog. It defines production behavior and acceptance for every retained feature, shared action/data contracts, resource optimization, cross-feature journeys and release gates. Older audits remain historical evidence.

- Project review (2026-12-03): current whole-app assessment, researched improvement priorities, feature acceptance criteria and phased estimates are in `docs/upgrade/PROJECT_REPORT_AND_PLAN_2026-12-03.md`. Latest focused regression run completed with 18 passes, but emitted native access-violation diagnostics during imports; investigate before treating the baseline as reliable. Scheduler validation and memory error feedback now exist in the working tree, superseding those portions of the earlier audit.

- Riff 3D companion (2026-12-03): original Blender model in `assets/companion/riff/riff.blend` and animated `riff.glb`, rebuilt in charcoal/black with matte toon rendering, hoodie, goggles, watch, sneakers and headphones. Desktop, docked Notch and Settings loaded the same GLB through `Riff3D.tsx`. *(Superseded 2026-12-04 by Bolt; cat assets deleted.)* Includes 44 pose clips, facial sleep/anger/blink overlays, laptop/chair props, expanded random habits and metadata-based music/movie reactions. Typecheck/build, 10 desktop tests and asset validation pass; eight browser-rendered poses inspected. Physical Windows interaction/soak remains unverified.

- Whole-application Phase 0 (2026-12-03): documented the beta.9 checkout, feature matrix and work queue in `docs/upgrade/BASELINE_AUDIT.md`. Desktop build, typecheck and six tests passed. Web typecheck/lint passed with two warnings. Python exposed a native Windows media isolation gap and a playlist assertion affected by running Apple Music. Visual, physical and runtime performance evidence remain open.

- Audit baseline (2026-12-03): automated Python suite passed with one skip; desktop typecheck, build and six desktop tests passed; web typecheck and lint passed (two warnings); production npm audits reported zero vulnerabilities. Routine trigger execution and schedule validation defects, silent memory errors, coverage gaps, provisional feature scores and a feature-preserving improvement plan are recorded in `docs/AUDIT_2026-12-03.md`. This was not a full live or physical-hardware verification.

Done and pushed on `feat/phase-1-backend`:
- v2 plan (`docs/KALKI_V2_PLAN.md`), this handbook.
- Personas Buddy / Savage / Calm + humour, reply length, notes (Python + classic UI + tests).
- Electron app: supervisor, tray/background mode, plain near-black UI, Home (voice orb +
  chat), native Settings, notch, pet with habits/drag/dock/carry, hold-to-talk, pet-led setup,
  procedural sounds.

- Round 3 (2026-11-30): new companion bot, compact smoked-glass notch with peeking docked pet,
  acrylic main window with greeting, quick actions and live cards; fixed click-stealing,
  pet window size drift at 150 %, and Electron writing into the service's data folder.

- Round 4 (2026-11-30): accounts. `web/` account site on Clerk, desktop sign-in through the
  browser with a kalki:// hand-back, sign-in-only window when signed out, profile restore vs
  first-run setup per account.

- Round 5 (2026-11-30): desktop chat sync (`desktop/src/main/sync.ts`). Pulls and pushes
  encrypted threads with `/api/desktop/threads` on sign-in, after each finished chat, after
  voice replies, every 60 s, and via "Sync now" in Settings → Account. Uses per-account
  `sync-<userId>.json` state, `sync-owners.json` shared-PC privacy (filtering `/api/threads/list`,
  blocking cross-account saves/deletes/truncations in `index.ts`, and showing a Settings
  notice when first sync claims pre-existing unowned chats), lightweight `summary`/`since`/`ids`
  thread queries, `replaceMessages: true` on pulled saves so edit-and-resend truncations
  propagate, and clean sign-out (pauses sync, aborts active streams, clears renderer chat
  state). Respects `--user-data-dir` when overridden.

- Round 6 (2026-11-30, M2): account site deployed to Vercel (`kalki-account`, custom domain
  `https://www.getkalki.xyz` + `getkalki.xyz`), Clerk Production instance live with own
  Google + GitHub OAuth apps, `ACCOUNT_URL` updated to `https://www.getkalki.xyz` for packaged
  builds, `AuthWindow.tsx` matched to Google + GitHub + Email, and Neon Postgres rate limiting
  added to `/api/desktop/*` (`web/lib/rateLimit.ts`).

- Round 7 (2026-11-30, M3): hosted AI ("no API keys needed"). `web/lib/cloudAi.ts` +
  `web/lib/quota.ts` + `/api/desktop/ai/{chat,transcribe,tts,usage}` (Groq primary +
  comma-separated failover keys → Gemini 2.5 Flash fallback, Neon `kalki_daily_usage` quotas:
  30 messages / 20 voice turns / 60k tokens per UTC day). Python `app/cloud_ai.py` + `server.py`
  + `voice_turn.py` automatically route to `kalki-cloud` only when no local cloud key is set;
  Electron passes the desktop session in memory via `/api/cloud/session` and lights up the
  Home AI status chip honestly.

Verified by hand against a sandboxed service: setup flow, F9 hold-to-talk end to end, notch
open/close, dock, wake, drag out of notch, click-through of the pet's empty area; sign-in
window when signed out, kalki:// hand-off rejecting a stale link, provider shortcut reaching
Google. Full real sign-in with the owner's Google account verified (2026-11-30) on both dev
and Production (`https://www.getkalki.xyz`), including pet setup (`onboarded: true`,
`talkKey: Mouse 5`), profile restore across sign-out/sign-in, and live chat sync to Neon.
Two-profile chat sync verified end to end (2026-11-30): two isolated `KALKI_SANDBOX_DATA_DIR`
+ `--user-data-dir` instances signed in to the same account (automatic 60 s pull,
edit-and-resend truncation sync, deletion propagation, lightweight `summary`/`since`/`ids`
queries, legacy-claim notice in Settings, clean sign-out, shared-PC chat list filtering and
foreign-thread upload/delete block). Live M3 hosted AI verified end to end (2026-11-30)
against `https://www.getkalki.xyz` with zero local keys: streamed chat reply, hosted
Whisper STT, and Neon daily quota enforcement (30 messages / 20 voice turns returning
`QUOTA_EXCEEDED`).

- Round 8 (2026-12-01, M4): Phase 0 backend modernisation. FastAPI + Uvicorn sidecar
  (`app/api_app.py`, `uvicorn.Server` in `app/server.py`, `KALKI_LEGACY_HTTP=1` fallback)
  with Host/Origin/token security parity and in-memory legacy bridge (`dispatch_legacy_http`),
  single-OS-thread streaming with client-disconnect generator cancellation (`/api/chat` and
  `/ws/voice` via `run_chat_turn` so `tool_policy` taint state and `_tool_cards` never hop
  threads), thread-safe WebSocket pub/sub hub (`app/events.py`, `/ws/events` with non-destructive
  status snapshots, idle deduplication, and `focus`/`approvals`/`speaking`/`exchange`/`wake`
  events, plus `/ws/voice` with mid-turn `stop` cancellation), SQLite FTS5 search (`app/db.py`
  migration 6: `notes_fts`, `threads_fts`, `thread_messages_fts` + triggers; `app/search_fts.py`
  `/api/search/all` & `/api/threads/search`; encrypted `memories` searched in RAM only), and
  desktop integration replacing 1.5 s `/api/status` polling (`sidecar.ts` → `kalki:event` →
  `store.ts`), wiring `/ws/voice` streaming into `voiceEngine.ts`, and filtering shared-PC
  threads on `/api/search/all` and `/api/threads/search`. Full `pytest` green (`616 passed`),
  desktop typecheck + build green, web typecheck green, and live Electron CDP + `/ws/events` +
  FTS5 verified against the sandboxed FastAPI sidecar. Not yet verified: multi-monitor,
  125/150 % DPI edge cases, real speech with a live mic, packaged build.

- Round 9 (2026-12-01, Onboarding redesign): Moved onboarding from the pet's cramped speech
  bubble into the main window (`desktop/src/renderer/src/pages/OnboardingPage.tsx` via
  `MainApp` when `!prefs.onboarded`) while keeping the Pet (`?win=pet`) and Notch (`?win=notch`)
  alive and interactive on top. Includes About you (name, language `STT_LANGUAGE`, source, PC
  focus), Meet KALKI tabs (Personality cards, live mic dot-matrix waveform + talk-button capture,
  live Notch mode + `"Look up"` preview + `"Dock & pull me onto your screen"`), and All set
  voice tryout, synced to the floating pet via `pet:cue` and top notch via `notch:preview`.

- Round 10 (2026-12-01, Desktop M5 UX & Feature Expansion): Informed by live REA + CDP
  inspection of Dexter (`C:\Users\maher\AppData\Local\Programs\Dexter`), implemented original
  equivalent capabilities in KALKI's warm near-black + `#efe3cf` design system:
  - Motion & Shell (`styles.css`, `Shell.tsx`, `main.tsx`): quintic ease-out motion tokens
    (`--ease-out-quint`, `klContentIn`, `klPopoverIn`, `klModalRise`, `klWordIn`), subtle grid
    backdrop, collapsible rail, Back/Forward history navigation (`Alt+Left`/`Alt+Right`),
    Notifications bell popover (`NotificationsPopover.tsx` with inline approvals & oversight
    alerts), and `Ctrl+K` unified command/FTS5 search palette (`SearchPalette.tsx` hitting
    `/api/search/all` + thread loading).
  - Native M5 Pages replacing classic links: `PlannerPage.tsx` (`Today` calendar/focus, `Notes`
    with tags/search/edit/undo/Markdown export, `Tasks` checklist, `Reminders` with quick
    presets/repeat/snooze), `MemoryPage.tsx` (CRUD over `/api/memory/*`), `IntegrationsPage.tsx`
    (live service tiles + skills toggles), `RoutinesPage.tsx` (voice-phrase workflows via
    `/api/workflow/list`, `/api/workflow`, `/api/workflow/custom`), `MusicPage.tsx` (system media
    transport + built-in YouTube station player), `SystemPage.tsx` (live telemetry, top
    processes, antivirus quick/process scans, approvals), and tabbed `Settings.tsx` (`General`,
    `Companion`, `Alerts`, `Account`).
  - Home, Companion, Audio & Notch (`Home.tsx`, `Conversation.tsx`, `PetWindow.tsx`,
    `NotchWindow.tsx`, `speech.ts`, `voiceEngine.ts`, `prefs.ts`, `main/index.ts`): fixed quiet
    TTS playback (RMS loudness normalization + `DynamicsCompressorNode`, cached working Edge voice +
    Windows SAPI WAV fallback, `os.getppid()` volume mixer check), audio ducking during voice
    turns, mic/output device selectors & volume gain, conversational voice answers during onboarding
    (`startMicCapture` / `stopMicCaptureAndTranscribe`), Dark & Light theme tokens (`[data-theme="light"]`),
    floating companion modes (`pet | orb | interaction`) + new `dance`/`celebrate`/`work` poses,
    screen-share exclusion (`setContentProtection`), expanded `760x420` notch bounds, customizable
    tile deck, inline approvals, and 6-second coalesced notification bursts.
  - Unified Agent Orchestration & Music (`app/orchestrator.py`, `app/tools.py`, `app/tool_policy.py`,
    `PersistentMusicPlayer.tsx`, `MusicPage.tsx`, `NotchWindow.tsx`): compound multi-intent orchestration
    (LLM tool loop + offline multi-action fallback for requests like `"play upbeat music and dance"`),
    `companion_perform`, `inspect_screen` (foreground window + Vision/OCR + `ALLOW_SCREEN_AWARENESS`
    toggle + live `screen_watch` notch/pet indicator), `manage_focus`, `add_reminder`, persistent
    background player (non-reloading YouTube IFrame volume ducking via `postMessage`), playlist queue
    `next`/`prev`, `"Play all"`, track append, multi-track YouTube/HTML URL + screenshot playlist import,
    and resting-notch live music pill.
  - Native Settings, Backups & Retired Classic Links (`Settings.tsx`, `IntegrationsPage.tsx`,
    `Home.tsx`, `SystemPage.tsx`, `RoutinesPage.tsx`, `routes_settings.py`, `api_vault.py`,
    `app/workflows.py`, `app/server.py`): zero remaining `openClassic` triggers across the desktop UI;
    native `"AI & Keys"` tab + `"Test voice"` check + Settings backup export/import & two-click reset;
    native credential panels for Google Calendar, Email (IMAP), Spotify, and GitHub with `clearKeys`
    vault removal; two-click kill confirmation on `SystemPage`; and custom routine deletion.
  - Full Light & Dark Theme Token Parity & Verification (`styles.css`, `Shell.tsx`, `AuthWindow.tsx`,
    `OnboardingPage.tsx`, `SearchPalette.tsx`, `NotificationsPopover.tsx`, `StatusChips.tsx`,
    `Conversation.tsx`, `Orb.tsx`, `Home.tsx`, `PlannerPage.tsx`, `MemoryPage.tsx`,
    `IntegrationsPage.tsx`, `RoutinesPage.tsx`, `MusicPage.tsx`, `SystemPage.tsx`): semantic surface,
    hairline, focus-ring, card icon tone, and dynamic Light/Dark `Orb` tokens verified live across
    Electron (`win=auth`) and Edge Chromium (`win=main`, all sidebar pages, and `OnboardingPage`),
    alongside expanded unit tests in `tests/test_m4_backend.py` (`624 passed, 1 skipped`).

  - Encrypted Memory Sync (`web/lib/memoryStore.ts`, `web/app/api/desktop/memories/route.ts`,
    `app/semantic_memory.py`, `app/routes_memory.py`, `desktop/src/main/sync.ts`, `MemoryPage.tsx`):
    Neon `kalki_memories` AES-256-GCM encrypted table (`kalkiMemoryKey` per-account key in Clerk
    `privateMetadata`), `/api/memory/sync_{snapshot,apply}`, and automatic bidirectional sync inside
    `runPass()` alongside chat sync.
  - Low-Latency Streamed Voice & Speech Gate (`desktop/src/renderer/src/audio/speech.ts`,
    `voiceEngine.ts`, `app/wake_detect.py`, `app/listener.py`): pipelined sentence-by-sentence TTS
    synthesis & playback (`createSpeechQueue` fetching upcoming sentences while the current one plays)
    with clean `interrupt()` cut-off, plus fast local 16 kHz PCM frame energy gating
    (`wake_detect.is_probable_speech`) to filter clicks/silence before cloud STT.

  - Sound Governor & Quiet Mode (`app/orchestrator.py`, `app/server.py`, `settings_schema.py`,
    `routes_settings.py`, `sfx.ts`, `NotchWindow.tsx`, `Settings.tsx`): Windows
    `SHQueryUserNotificationState` fullscreen/busy/presentation detection, overnight/daytime
    `QUIET_HOURS_*` schedule, rolling per-minute proactive alert/SFX rate caps, `quietActive`
    in `/api/status`, and Settings → Alerts controls (`628 passed, 1 skipped`).

  - Windows Packaging, Sidecar, Crash Reporting & Updater (`tools/build_sidecar.py`,
    `app/runtime_paths.py`, `app/server.py`, `app/orchestrator.py`, `app/workflows.py`,
    `desktop/electron-builder.yml`, `desktop/scripts/afterPack.mjs`, `desktop/src/main/updater.ts`,
    `desktop/src/main/crash.ts`, `desktop/src/main/redact.ts`, `desktop/src/main/prefs.ts`,
    `desktop/src/main/index.ts`, `Shell.tsx`, `Settings.tsx`):
    lean multi-EXE PyInstaller `--onedir` sidecar (`KALKI_Server.exe` + `KALKI_Listener.exe`),
    per-user `%APPDATA%\KALKI` config/data bootstrap (`store_build.txt`), `KALKI_PORT` override,
    locked `@electron/fuses` on `KALKI.exe`, `kalki://` protocol, `electron-updater` GitHub Releases
    with `allowPrerelease` + sidebar/Settings UI (`Check for updates` / `Restart & install`),
    opt-in redacted crash reporter (scrubs paths, tokens, emails; local logs + optional
    `KALKI_SENTRY_DSN` envelope upload), zero `.map` files in `app.asar` (`SOURCE_MAPS=0`), and
    published `v2.0.0-beta.1` early-beta release (`KALKI-2.0.0-beta.1-win-x64.exe`, `.msi`, `latest.yml`).

- Round 11 (2026-12-01, Deep Audit & Upgrade Across Voice, Vision, Screen Guide & UI):
  - **Low-Latency Voice & Streamed Tool Calling (`app/server.py`, `app/commands_chat.py`,
    `app/command_intent.py`, `app/core/model_manager.py`, `app/semantic_memory.py`,
    `app/cloud_ai.py`, `app/voice_turn.py`, `app/api_app.py`, `app/listener.py`,
    `web/lib/cloudAi.ts`, `web/app/api/desktop/ai/chat/route.ts`, `speech.ts`, `voiceEngine.ts`,
    `sidecar.ts`, `desktop/src/main/index.ts`, `preload/index.ts`):**
    compound greeting fast-path (`"Hey, hello, how are you?"` handled locally in <20 ms), 15 s
    TTL internet check cache, zero-network read-only memory lookup in voice mode, slim dynamic
    system prompt (`build_system_prompt`), OpenAI/Groq/Gemini & KALKI Cloud SSE `tool_calls` delta
    streaming inside `ask_ai_stream`, binary `POST /api/voice/speak_raw` + LRU-cached in-memory
    Edge TTS + shared `AudioContext`, lowered sentence-chunk gate (`MIN_STREAM_SENTENCE_CHARS=10`),
    45 s warm microphone standby (`keepMicWarm`), and tuned `listener.py` VAD (`pause_threshold=0.45`).
  - **Live Vision & Interactive Screen Guide Overlay (`app/vision.py`, `app/screen_guide.py`,
    `app/tools.py`, `app/tool_policy.py`, `web/app/api/desktop/ai/vision/route.ts`,
    `desktop/src/main/guideOverlay.ts`, `desktop/src/main/hotkey.ts`, `PointerOverlay.tsx`,
    `pointer.css`, `NotchWindow.tsx`, `PetWindow.tsx`):**
    removed 3 deprecated Groq vision models in favor of Llama 4 Scout/Maverick + Gemini 2.5 Flash
    (`reasoning_effort="none"`) + KALKI Cloud vision fallback; added `guide_on_screen` tool,
    `/api/guide/{start,next,stop,state}`, normalized `[0..1000]` UI bounding-box localization,
    transparent click-through multi-monitor DPI-aware `?win=pointer` overlay with ease-out dash
    flight + target spotlight reticle, global `uiohook` click-in-box auto-advance & `Escape` stop,
    and companion pointer handoff.
  - **UI, Notch & Pet Animation Upgrades + Feature Conversion (`styles.css`, `Shell.tsx`, `Orb.tsx`,
    `Home.tsx`, `NotchWindow.tsx`, `notch.css`, `Mascot.tsx`, `pet.css`, `PetWindow.tsx`,
    `SystemPage.tsx`, `PlannerPage.tsx`, `MusicPage.tsx`, `PersistentMusicPlayer.tsx`,
    `RoutinesPage.tsx`, `IntegrationsPage.tsx`, `Settings.tsx`, `app/webscan.py`,
    `app/routes_calendar.py`, `app/orchestrator.py`, `app/workflows.py`):**
    staggered card reveals, animated sidebar pill, dual-arc `Orb`, live 1 s Focus countdown, Notch
    spring morph & music equalizer & Screen Guide step strip, new `dash`/`point`/`inspect`/`nod`
    pet poses; converted `wifi_security` + passive `webscan` into System → **Network & Link Safety**
    (`/api/security/check_link`, `check_link_safety`), plus inline Google Calendar event creation,
    playlist track removal + volume slider, custom routine volume/focus steps, IMAP email test, and
    warm-mic / pointer toggles in Settings. (`web/` vision/cloud-tools updates need a Vercel deploy
    for `getkalki.xyz` when publishing.)
- Round 12 — Beta.2 Real-Control, Companion & UI Overhaul (2026-12-01, **`v2.0.0-beta.2`**):
  - **Real Windows Software, Hardware & Audible Music Control:** Fixed `app/app_launcher.py` (`StartApps` + `.lnk` cache + `launch()`), Win32 `0xB3` media keys (`app/media_mod.py`), `pycaw` `EndpointVolume` volume + WMI brightness (`GET/POST /api/system/volume`, `/api/system/brightness`, enriched `/api/system/telemetry`), direct `yt_dlp` / SomaFM MP3 HTTP Range audio streaming (`orchestrator.resolve_audio_stream_info`, `GET /api/music/stream`, `kalki-audio://` protocol + YouTube `Referer` fix), and automatic Apple Music → KALKI Music fallback (`commands_media.py`, `server.py`).
  - **Mood-Matched Startup Greetings & Decluttered Header:** Removed `<StatusChips />` and all remaining `openClassic` / "classic KALKI" code & copy; added `POST /api/greeting/startup` & `persona.startup_greeting` (`Buddy` / `Savage` / `Calm` boot & close-reopen banter), mood-aware `smalltalk_command` (`commands_chat.py`), and `Home.tsx` top-bar Mood switcher pill.
  - **High-Craft Companion & Compact Auto-Collapsing Notch:** Redesigned `Mascot.tsx` + `pet.css` (Cyber-Ember Guardian with floating halo, animated visor gaze, voice spectrum mouth, music headphones, hover thruster), fixed drag lock traps (`PetWindow.tsx` window pointer/blur/lostcapture recovery + `MutationObserver` in `trackOverlayHits()` + `hitState.pet.locked` reset), shrunk Notch (`124x24` rest, `156x28` docked, `440x232` deck in `NotchWindow.tsx` / `notch.css`), and added `3500ms` post-reply auto-collapse timer.
  - **Midnight Obsidian / Studio Porcelain Themes & Page Overhauls:** Upgraded `styles.css` tokens, HTML5 `<audio>` + seekbar + equalizer + Vibe Stations (`PersistentMusicPlayer.tsx`, `MusicPage.tsx`), Hardware Command Center with SVG sparklines & sliders (`SystemPage.tsx`), zero-key iCal `.ics` feed sync (`app/gcal.py`, `/api/calendar/ical`) + honest Google OAuth connect (`app/routes_calendar.py`) + timeline (`PlannerPage.tsx`), visual multi-step builder (`RoutinesPage.tsx`, `app/workflows.py`), and practical-first Integrations with collapsible Advanced Developer Keys (`IntegrationsPage.tsx`).
  - **Packaging & Verification (`v2.0.0-beta.2`):** Bundled `yt_dlp`, `wmi`, `pycaw`, `comtypes`, `screen_guide`, `webscan` in `tools/build_sidecar.py`; verified full `pytest` (with `tests/test_beta2_upgrades.py`), `desktop` `typecheck`, `web` `tsc`, `0` source maps in `app.asar`, live binary `KALKI_Server.exe` & `KALKI.exe` sandbox smoke tests, and Playwright 125%/150% DPI Light & Dark checks.

- Round 13 — Beta.3 Full Stabilization, Instant Local Voice, Cyber-Cat Companion & Bento Notch (2026-12-01, **`v2.0.0-beta.3`**):
  - **Voice Latency (<20ms Local TTS), Push-to-Talk Default & Reliable App/Music Execution (`app/server.py`, `app/voice_turn.py`, `app/settings_schema.py`, `app/media_mod.py`, `app/orchestrator.py`, `app/api_app.py`, `voiceEngine.ts`):**
    Replaced 3 s cold `edge_tts` / PowerShell SAPI spawns with a persistent pre-warmed COM STA `SAPI.SpVoice` → `SpMemoryStream` engine (~10–15 ms warm synthesis) defaulting `TTS_PROVIDER = "sapi"` (with `"hybrid"`, `"edge"`, `"groq"`, `"elevenlabs"` selectable in Settings); switched `LISTEN_MODE` default across backend/config to `"push"`; normalized leading articles (`"open the youtube"`) and added non-blocking `system_control(action="open_url")`; added pure-COM Windows UI Automation (`IUIAutomation`) Play clicker for Apple Music; prioritized active `KALKI Music` in shared `_media_now_payload()`, skipped live HLS `.m3u8` streams in favor of progressive audio/SomaFM MP3s, fixed playlist track `id`/`playlistId` parameter handling, and added live `/api/music/search` YouTube track search.
  - **Uncensored Savage Mode, Enhanced Semantic Memory, Session Greetings & Upgraded Routines (`app/persona.py`, `app/commands_chat.py`, `app/semantic_memory.py`, `app/workflows.py`, `app/routes_calendar.py`, `Shell.tsx`, `Home.tsx`):**
    Upgraded Savage persona & greetings for vivid unfiltered banter while keeping hate-slur and prefix test contracts intact; added Gemini + expanded personal heuristic extraction and high-importance anchor retrieval in `semantic_memory`; fixed OAuth ephemeral port binding in `routes_calendar.py`; added `"cgf mode"` alias and enriched all 7 workflow modes (`study`, `gaming`, `shutdown`, `focus`, `morning`, `ctf`, `developer`); moved startup/reopen greeting lifecycle from `Home.tsx` to `Shell.tsx` (preventing tab-switch greeting repeats), removed the duplicate Home Mood pill, and fixed `voiceEngine.ts` caption overwrite (`reply: text`).
  - **Hoodie + Goggles Cyber-Cat Companion, Live Screen Guide Auto-Click & Bento Notch (`Mascot.tsx`, `pet.css`, `PetWindow.tsx`, `app/screen_guide.py`, `NotchWindow.tsx`, `notch.css`, `desktop/src/main/index.ts`, `preload/index.ts`, `bridge.ts`):**
    Crafted an original Kuro-Ember streetwear hoodie + forehead tech-goggles + round wire glasses Cyber-Cat SVG companion with `sit-chair` coffee lounging, left↔right portal `teleport-out`/`teleport-in`, active-window `perch` (clearing right `160 px` window buttons), RMS mouth-synced `speak` (zero floating speech-cloud clutter), and target-window `dash` + `POST /api/guide/click_step` Auto-Click; rebuilt Dynamic Island (`102×16` sleek idle pill, synced `356×30` 3.5 s ribbon, unclipped `584×274` 12-column Bento deck with Talk, Now Playing, Focus presets, Quick Modes, Next Up, This PC, Inbox/Approvals).
  - **Music Studio, Classic Integrations Restoration, Settings & Low-End PC Optimization (`MusicPage.tsx`, `PersistentMusicPlayer.tsx`, `IntegrationsPage.tsx`, `Settings.tsx`, `prefs.ts`, `main.tsx`, `styles.css`):**
    Added live track search + Up Next queue + Windows `navigator.mediaSession` transport; restored clean 6-card Integrations grid with guided zero-key `.ics` Calendar sync, OAuth, Email, Spotify, and GitHub steps; added `lowEndMode` (disables Acrylic backdrop/blurs/heavy shadows and slows overlay hit polling cleanly) + optional `disableGpu` toggle.

- Round 14 — Beta.4 Crash Fix, Apple Music Priority, Pet-Only SFX & Notch Polish (2026-12-01, **`v2.0.0-beta.4`**):
  - **Sidecar Recursive Crash Fix & Service Recovery (`app/server.py`, `desktop/src/main/sidecar.ts`, `desktop/src/main/index.ts`, `Settings.tsx`, `Home.tsx`, `NotchWindow.tsx`):**
    Eliminated infinite Gemini→Groq recursion (`_depth`/`_forced_model`/`is_offline` guards + health checks in `ask_ai_stream` & `ask_ai`, replacing deprecated `llama3-8b-8192` with `llama-3.1-8b-instant`) so API 401/outage errors never cause C stack overflow; added automatic 1-time sidecar restart on unexpected exit, `kalki:sidecar:restart` IPC + Restart buttons, and reactive Settings loading on sidecar recovery.
  - **Restored Routes, Push-to-Talk Sync & Live Apple Music Detection (`app/server.py`, `app/commands_media.py`, `app/media_mod.py`, `app/api_app.py`, `app/app_launcher.py`, `app/screen_guide.py`):**
    Restored `GET /api/threads/{list,search}` & `GET /api/wifi/{overview,nearby}`; accepted both `{ mute }` and `{ muted }` on `/api/system/volume`; synced `LISTEN_MODE: "push"` & paused `KALKI_Listener` unless `wakeWordEnabled` is active; updated WinRT `_async_get_all_info()` to scan active `get_sessions()` and `_media_now_payload()` to prioritize live playing dedicated music players (`Apple Music`, `Spotify`, etc.) over stale built-in state; fixed `"play some music on apple music"` regex routing, honest GSMTC playback confirmation in `uia_play_app()`, Discord Squirrel `Update.exe --processStart Discord.exe`, and `POST /api/guide/auto_run`.
  - **Clean 6-Tile Notch, Drag-Safe Interactive Pet & Strictly Pet-Only SFX (`NotchWindow.tsx`, `notch.css`, `prefs.ts`, `PetWindow.tsx`, `Mascot.tsx`, `pet.css`, `sfx.ts`):**
    Set `DEFAULT_NOTCH_TILES` to 6 unique tiles (`talk`, `music`, `focus`, `modes`, `next`, `pc`, migrating duplicate `mail`/`approvals` configs) in compact `86×14` idle / `156×24` docked / `488×214` Bento pills; added native `pet:startDrag` cursor tracking, Notch dock/pull-out sync, and `POST /api/pet/react` progressive poke→annoyed→angry→rage→`60 s` hide→return banter (`app/persona.py`); restricted `sfx.ts` strictly to direct Pet contact reactions (`poke`, `angry`, `rage`, `purr`), silencing UI ticks, mic chimes, footsteps, whooshes, and snores.
  - **Chat/Voice History Sync, Semantic Memory Search & Dark-Glass Music Studio (`store.ts`, `Shell.tsx`, `routes_memory.py`, `MemoryPage.tsx`, `MusicPage.tsx`):**
    Restored latest thread + `/api/history` on launch, synced live `exchange` voice turns into sidebar/chat threads, wired `POST /api/memory/search` (offline BM25 + substring/tags) in `MemoryPage.tsx`, and refined dark-glass `MusicPage.tsx`.
  - **Packaging & Verification (`v2.0.0-beta.4`):** Full `pytest` suite (`exit 0`, including `tests/test_beta4_upgrades.py` 9/9 passed), `desktop` `typecheck` clean, `0` source maps in `app.asar`, compiled `KALKI_Server.exe` smoke test (`/api/{threads/list,wifi/overview,settings/get,system/telemetry,media/now,media/now_json,memory/search,pet/react,guide/auto_run,chat,voice/speak_raw}` all `200 OK`, no crash on `/api/chat`), and Edge Playwright screenshots verified across Notch/Pet/Music Studio/Memory/System/Settings.

- Round 15 — Closed Beta Scale, Dynamic Music Island, 3x-Input & Groq/Apple-Music Fix, and Bug Rewards (2026-12-01, **`v2.0.0-beta.5`**):
  - **3x Turn Duplication & AI Outage Root-Cause Fixes (`store.ts`, `app/server.py`, `tests/test_beta5_upgrades.py`):**
    Prevented `Main` + `Notch` Electron windows from each generating `uid('m_')` and calling `saveThread()` (`windowKind === 'main'` write-gate + `dedupeMessages()` collapsing duplicate exchanges within `5000 ms`), ending 3x thread bloat and 3x context consumption; replaced hardcoded `llama-3.1-8b-instant` / `gemini-2.0-flash` with live `_chat_groq_models()` / `_pick_groq_model()` capability filtering (skipping `whisper`/`prompt-guard`/`orpheus` models so keys without `llama-3.1-8b-instant` select active chat models like `openai/gpt-oss-20b` / `qwen/qwen3.8-27b`), added `reasoning_effort` model guards in `_stream_openai_with_tools`, and enabled automatic `_tried`-guarded local-key → `kalki-cloud` failover.
  - **Apple Music WinUI 3 Playback & Local Fallback Fix (`app/server.py`, `app/media_mod.py`, `app/commands_media.py`):**
    Removed premature loop exit and automatic local `KALKI Music` hijack on explicit `"play ... on apple music"` commands; extended `_apple_music()` wait window and added Stage-2 WinUI 3 library/radio UIA fallback (`_uia_find_and_play`) for empty Apple Music queues.
  - **Dynamic Music Island Notch (`NotchWindow.tsx`, `notch.css`):**
    Redesigned collapsed playing Music Island (`256×30`, album art badge + track/artist + 5-bar source-colored `.notch-eq-5` spectrum for Apple Music / Spotify / KALKI Music) and compact paused mini-pill (`196×22`) with faster media polling and spring `.notch-shell` transitions.
  - **Multi-Provider Closed-Beta Scaling (`web/lib/cloudAi.ts`, `web/lib/quota.ts`, `web/app/api/desktop/ai/chat/route.ts`, `app/cloud_ai.py`):**
    Added multi-key pools (`GROQ_API_KEYS`, `CEREBRAS_API_KEYS`, `GEMINI_API_KEYS`, `OPENROUTER_API_KEYS`, `OPENAI_API_KEYS`), round-robin key rotation, automatic `429`/`401`/`403`/`402`/`404` cooldown & model/provider cascade across chat/STT/TTS/Vision, expanded closed-beta daily quotas (`60` messages, `40` voice turns, `150_000` tokens), `60/60 s` burst limit, and non-billable `toolContinuation` follow-ups.
  - **Closed Beta Bug Reporting & Rewards (`web/lib/bugReports.ts`, `web/app/api/desktop/bugs/route.ts`, `web/app/api/beta/summary/route.ts`, `web/app/BetaRewardsCard.tsx`, `desktop/src/main/bugs.ts`, `BugReportModal.tsx`, `Home.tsx`):**
    Added `Report bug` (`+pts`) Home button and `<BugReportModal />` supporting `desktopCapturer` 1-click capture, `Ctrl+V` paste, image upload (compressed to <= 3 screenshots), account-linked Postgres persistence (`kalki_beta_accounts`, `kalki_bug_reports`), server-verified points (`+25` base, `+15` detail/steps, `+20` screenshots, `+15` high/critical), tier progression (`Scout` → `Hunter` → `Sentinel` → `Founder Champion`), and web dashboard card (`BetaRewardsCard.tsx`).
  - **Verification (`v2.0.0-beta.5`):** Full `pytest` suite exited `0` (1 opt-in skip in `tests/test_security_checkup.py:170`), `desktop` `typecheck` clean, `web` `tsc --noEmit` & Next.js `next build` clean, `0` source maps in `app.asar`, compiled `KALKI_Server.exe` endpoint smoke check (`200 OK`, no crash), and Edge Playwright captures verified across Music Island Notch (`Playing`/`Paused`/Bento), Home `Report bug` button, and `<BugReportModal />`.

- Round 16 — Neural HD Voice Across All Devices, Emotion Prosody, Pro Voice Catalog & Founder Admin Console (2026-12-01, **`v2.0.0-beta.6`**):
  - **Consistent Humanized Neural Voice + Emotion Inflection (`app/config.py`, `app/config.example.py`, `app/server.py`, `app/settings_schema.py`, `app/routes_settings.py`, `app/api_app.py`, `Settings.tsx`):**
    Fixed fresh-install robotic SAPI regression by restoring `TTS_PROVIDER = "edge"` and switching default voice from failing `en-US-AndrewMultilingualNeural` (`NoAudioReceived`) to live-verified `en-US-AndrewNeural`; added `_migrate_legacy_tts_defaults()` so updaters from `beta.3–beta.5` automatically transition to Neural HD without breaking explicit offline opt-ins; separated `TTS_SAPI_VOICE` (`david`/`zira`) from neural `TTS_VOICE`; updated Groq Orpheus fallback (`canopylabs/orpheus-v1-english` / `troy`); added `analyze_speech_emotion()` prosody modulation (`TTS_EMOTIONS`) adapting pacing & pitch cleanly for excited, savage, warm, calm, curious, and urgent lines; added `VOICE_CATALOG` + `/api/tts/voices` + `ACCOUNT_PLAN` gate keeping 1 unified Free/Beta voice now while listing future Pro voices with lock badges in Settings.
  - **Structured Onboarding Directory & Protected Founder Console (`/admin`) (`OnboardingPage.tsx`, `desktop/src/main/{account.ts,index.ts}`, `web/lib/{profile.ts,userDirectory.ts,adminAuth.ts,adminOverview.ts,bugReports.ts}`, `web/app/admin/{page.tsx,AdminClient.tsx}`, `web/app/api/admin/{overview,bugs/[id]}/route.ts`):**
    Synced onboarding answers (`language`, `foundVia`, `workMode`, `ttsVoice`, `appVersion`, `osInfo`) cleanly from Desktop → `/api/desktop/profile` → Clerk metadata + Neon `kalki_user_profiles`; built a fail-closed Clerk-authenticated Founder Console at `/admin` (`KALKI_ADMIN_EMAILS` / `KALKI_ADMIN_USER_IDS`) displaying Closed Beta KPIs, acquisition/use-case funnels, full onboarding user directory, Beta Points leaderboard, rendered zoomable bug screenshots, diagnostics JSON, and bug status triage (`submitted`/`reviewing`/`fixed`/`wontfix`).
  - **Verification (`v2.0.0-beta.6`):** Full `pytest` suite (`682 passed, 1 skipped` in `tests/test_security_checkup.py:170`, including `tests/test_beta6_upgrades.py` 5/5 & updated `tests/test_beta3_upgrades.py` neural default), `desktop` `typecheck` clean, `web` `tsc --noEmit` & Next.js `next build` clean (including `/admin` & `/api/admin/*`), `0` source maps in `app.asar`, compiled `KALKI_Server.exe` live Edge Neural synthesis (`19,584 B` `audio/mpeg` `X-KALKI-TTS-Provider: edge` from `/api/voice/speak_raw`), and Playwright UI screenshot verified for Settings Voice & AI tab.

- Round 17 — Clean Overlay Shadows, Single Boot Voice, Eclipse UI, Chibi Sentinel Robot & Personalized Greetings (2026-12-02, **`v2.0.0-beta.7`**):
  - **Eliminated Dual Startup Voice Overlap (`app/server.py`, `desktop/src/main/sidecar.ts`, `speech.ts`, `voiceEngine.ts`, `Shell.tsx`):** Passed `KALKI_ELECTRON_HOST=1` from `sidecar.launch()` so Python skips duplicate native boot/day-watch `pygame` speech when Electron hosts voice output; gated `Shell.tsx` `triggerGreeting()` against `!latestPrefs.onboarded` (no overlap during onboarding) and ensured `voiceEngine.ts` `say()` & standalone `speech.ts` `speak()` cancel prior solo audio buffers.
  - **Eliminated Notch Clipped Shadow Halos & Stuck Command Ribbon (`notch.css`, `NotchWindow.tsx`, `index.ts`, `voiceEngine.ts`, `sidecar.ts`, `pet.css`):** Expanded `NOTCH` viewport to `560×264` (`PANEL` `500×218`), tightened `.notch-shell` and `.mascot` shadows to `<= 14 px` with warm-amber hairline rims so zero grey rectangular clipping occurs over light windows, added `scheduleErrorReset` (`3.6 s`), `45 s` WebSocket watchdog in `sidecar.voiceTurn()`, `live = voice.phase !== 'idle' && voice.phase !== 'error'`, and `4.5 s` failsafe auto-collapse on `replyRibbon`.
  - **Obsidian Solar-Eclipse UI & Redesigned Pearl-White Chibi Sentinel Robot (`Orb.tsx`, `Home.tsx`, `Conversation.tsx`, `styles.css`, `Mascot.tsx`, `pet.css`, `PetWindow.tsx`, `index.ts`):** Upgraded `Orb.tsx` to an Obsidian Solar-Eclipse corona orb with dual horizontal amber silk waves (`wide` mode on Home), added circular Focus Play/Pause button & gold-rimmed cards, rebuilt `Mascot.tsx` as an expressive pearl-ceramic Sentinel Bot with glowing warm-amber headphones, top antenna, OLED visor expressions/EQ, `work` miniature laptop typing animation (`HABITS`), and useful `petMenu()` actions (`Open Music`, `Open Planner`, `Dock to Notch`).
  - **Unique Personalized Greetings & Human-Natural Replies (`app/persona.py`, `app/api_app.py`, `app/server.py`, `tests/test_beta7_upgrades.py`):** Added `_RECENT_GREETINGS` (`deque(maxlen=16)`), Mock-safe `_str_attr()` guards, rich weekday/clock/recent-topic generators across `buddy`/`savage`/`calm`, optional fast AI greeting generation (`2.8 s` timeout) inside `POST /api/greeting/startup`, banned robotic AI cliché openers in `SYSTEM_PROMPT_BASE`, and injected `RECENT CONVERSATION TOPICS` into `build_system_prompt()`.
  - **Verification (`v2.0.0-beta.7`):** Full `pytest` suite (`687 passed, 1 skipped` in `tests/test_security_checkup.py:170`, including `tests/test_beta7_upgrades.py` 5/5), `desktop` `typecheck` clean, `web` `tsc --noEmit` clean, `0` source maps in `app.asar`, compiled `KALKI_Server.exe` verified (`KALKI_ELECTRON_HOST=1`, 3 unique `/api/greeting/startup` lines, Edge neural MP3 `26,784 B` from `/api/voice/speak_raw`), and Playwright UI + pure `#FFFFFF` border pixel checks (`b7_notch_white_bg.png` min RGB `255`, `b7_pet_white_bg.png` min RGB `254`, `0` non-white perimeter px) verified across Home, Notch, and Chibi Sentinel Bot (`happy`, `work`, `sleep`).

- Round 18 — Removed Obsolete v1.x GitHub Actions Workflows (`2026-12-02`):
  - **Removed Legacy Failing CI Workflows (`.github/workflows/linux.yml`, `.github/workflows/windows.yml`, `.github/scripts/validate-ui-modules.mjs`):** Disabled both obsolete v1.x workflows (`Linux compatibility and release`, `Windows EXE and MSIX build` — which failed on every push/PR/tag trying to run deprecated v1 `app/ui`, `verification_sandbox.py`, and `microsoft_store/release.ps1` steps) via GitHub CLI and deleted them cleanly from the repo while keeping GitHub Advanced Security and Dependency Graph active.

- Round 19 — Complete KALKI AI Desktop Assistant Ecosystem, Brand Identity Rollout & Dependabot Fix (`2026-12-02`):
  - **Original Pixel-Squircle KALKI Brand Logo Across Repo (`assets/kalki_{logo.png,icon.ico}`, `app/assets/kalki_icon.ico`, `web/app/{favicon.ico,layout.tsx}`, `marketing/`, `BrandMark.tsx`, `Shell.tsx`, `AuthWindow.tsx`, `OnboardingPage.tsx`, `desktop/src/renderer/index.html`):** Replaced every app icon, web favicon/header emblem, installer icon, boot splash, titlebar mark, auth header, and onboarding mark with the crisp `#09090b` squircle + pixel-slanted `K` + `#f97316` 4-pixel sparkle logo.
  - **Backend Action Registry, SQLite Migration 7, Integrations Hub, Designs, Analytics & Scheduler (`app/db.py`, `app/action_registry.py`, `app/integrations_hub.py`, `app/image_gen.py`, `app/analytics_mod.py`, `app/scheduler_mod.py`, `app/routes_ecosystem.py`, `app/oversight.py`, `app/mail.py`, `app/tasks.py`, `app/workflows.py`, `app/tools.py`, `app/tool_policy.py`, `app/persona.py`, `app/server.py`, `app/settings_schema.py`, `tools/build_sidecar.py`):** Added persistent SQLite tables (`action_executions`, `alerts`, `designs`, `integrations_state`, `routine_runs`, `routine_schedules`, `analytics_events`) and extended `tasks` (`due_at`, `priority`, `category`) + `activity`; registered `obs_control`, `discord_action`, `telegram_action`, `twitch_action`, `kick_action`, `generate_image`; added confirmation enforcement on go-live, announcement, moderation, and email sends; fixed `mail.is_configured()` and `oversight.recent_alerts()` empty-SQLite fallback after dismiss; wired scheduler loop and personality presets/preview.
  - **Full Ecosystem Desktop Shell, Chat Action Cards, Voice Mode, 11-Tile Notch & Companion (`Shell.tsx`, `main.tsx`, `SearchPalette.tsx`, `Conversation.tsx`, `Home.tsx`, `NotchWindow.tsx`, `Mascot.tsx`, `PetWindow.tsx`, `prefs.ts`, `preload/index.ts`, `bridge.ts`, `store.ts`, `voiceEngine.ts`, `main/index.ts`):** Added sectioned sidebar navigation (`HOME`, `STREAM -> Stream Panel`, `CREATIVE -> Designs`, `PRODUCTIVITY -> Chat/Activities/Analytics`, `ASSISTANT -> Integrations/Routines/Planner/Music`, plus `Memory`, `Alerts`, `System & Security`, `Help Centre`, `Settings`, `Plan & Billing` footer), message timestamps/copy/retry/replay & 6-state interactive Action Cards w/ inline Approve/Cancel, Voice Mode controls + device selector, all 11 customizable/reorderable Notch tiles + Top Notch/Desktop positioning + Custom Shortcuts, 4 Companion styles (`Animated Pet`, `Orb`, `Futuristic`, `Custom`) w/ corner placement, autonomy (`off`/`calm`/`lively`), and global toggle shortcut (`Alt+Shift+K`), plus 7 new workspace pages (`StreamPage.tsx`, `DesignsPage.tsx`, `ActivitiesPage.tsx`, `AnalyticsPage.tsx`, `AlertsPage.tsx`, `PlanPage.tsx`, `HelpPage.tsx`) and upgraded `IntegrationsPage.tsx`, `RoutinesPage.tsx`, `PlannerPage.tsx`, `MusicPage.tsx`, `Settings.tsx`.
  - **Security & Build Hygiene (`desktop/package.json`, `desktop/package-lock.json`):** Scoped `app-builder-lib` overrides upgrading `minimatch@^11.0.10` & `tar@^8.0.5` resolving Dependabot Alert #1 (`0` npm audit vulnerabilities across both `desktop/` and `web/`).
  - **Verification (`tests/test_ecosystem_upgrades.py` + `tests/test_beta7_upgrades.py`):** Full `pytest` suite (`695 passed, 1 skipped` in `tests/test_security_checkup.py:170`), `desktop` `typecheck` & `vite build` clean, `web` `tsc --noEmit` clean, `npm --prefix desktop audit` & `npm --prefix web audit` (`0 vulnerabilities`), and Playwright Chromium/Edge visual audit across all 16 workspace views + Notch + Futuristic Companion (`0` page/HTTP errors).

- Round 20 — Everyday-User Focus & Full Logo Rollout Across All Surfaces (`2026-12-02`):
  - **Removed Livestreamer Tools, Panels & Copy (`desktop/`, `app/`, `tests/`):** Removed `StreamPage.tsx`, sidebar `Stream` section, `/api/stream/*` routes, `obs_control` / `twitch_action` / `kick_action` tools & schemas, OBS/Twitch/Kick fields from `IntegrationsPage.tsx`, `integrations_hub.py`, `settings_schema.py`, `routes_settings.py`, `tool_policy.py`, `action_registry.py`, and `"going live"`/`"wrap up"`/`"obs_scene"` workflow actions; replaced presets/templates/guides with everyday-user workflows (`morning kickoff`, `deep sprint`, `quick break`, `evening wrap`) and creative design presets (`YouTube Thumbnail`, `Presentation Cover`, `Social Post`, `Wide Banner`, `Desktop Wallpaper`), leaving clean 12-tile Notch customization (`chat`, `talk`, `music`, `focus`, `next`, `pc`, `screen`, `clipboard`, `notifications`, `tasks`, `modes`, `shortcuts`) with uncrowded `Focus` Stop button alignment.
  - **100% Logo Consistency Across Web, Marketing, Store & Desktop (`BrandMark.tsx`, `app/ui/components/brand.js`, `marketing/{index,docs,download,pets,security}.html`, `marketing/assets/{kalki_hero_live.svg,kalki_pet_live.svg}`, `microsoft_store/{generate_assets.py,assets/*.png}`, `web/app/{icon.png,apple-icon.png}`, `marketing/store/logos/*.png`, `tools/marketing/*.py`):** Replaced all remaining triangle-peak SVG marks, legacy marketing hexagon hero art, and purple `#1a1a2e` Store banners with the crisp black pixel-squircle `K + orange sparkle` brand mark and `#000000` Store tiles/splash assets.
  - **Verification (`tests/test_ecosystem_upgrades.py` + `tests/` + `desktop` + `web` + Playwright):** Verified `pytest` (`695 passed, 1 skipped` in `tests/test_security_checkup.py:170`), `desktop` `typecheck` & `vite build`, `web` `tsc --noEmit`, `0` npm audit vulnerabilities across `desktop` & `web`, regenerated all 14 Microsoft Store PNGs + `web` icons, and visually verified updated UI views including the 12-tile Notch (`SHOTS: 16`, `0` page/HTTP errors).

- Round 21 — Obsidian & Ember v2.0 Design System Across Desktop, Web Portal, Marketing & GitHub (`2026-12-02`, **`v2.0.0-beta.8`**):
  - **Desktop Workstation Redesign & Real Telemetry/Attachments (`styles.css`, `notch.css`, `Orb.tsx`, `Mascot.tsx`, `Shell.tsx`, `Conversation.tsx`, `Home.tsx`, `main.tsx`, `store.ts`, `app/server.py`):** Migrated dark surfaces to `#07080a`/`#090a0d`/`#111318` Obsidian + `#f97316` Ember Orange (`#ea580c` Light calibration) and crisp `1 px` hairlines; simplified sidebar navigation into uncluttered primary/system lists + `Get Pro` / `KALKI Pro` footer, `Search KALKI… Ctrl K` header with `KALKI Cloud Online` status pill and `K+` companion toggle; rebuilt Home with left-aligned `[BrandMark] Good evening, {name}.`, Obsidian hero `<Composer />` supporting local text/code attachment prompts and quiet `/api/vision/image` (`quiet: true`), 5 quick actions (`Brief me`, `Plan my day`, `Play music`, `Analyse screen`, `Create routine`), 4-card Bento (`Focus`, `Now Playing`, `Next Event`, `This PC` with `#38bdf8` cyan bars and `osLabel`/`ramTotalGb` telemetry), and `Recent conversations` feed; upgraded `Mascot.tsx` with ember `+` sparkle antenna and chevron `^ ^` visor eyes.
  - **Unified Brand Experience Across Web Account Portal, Marketing Site, Live SVGs & GitHub README (`web/app/{globals.css,layout.tsx,page.tsx,BetaRewardsCard.tsx}`, `marketing/{assets/site.css,index.html,download.html,docs.html,pets.html,security.html}`, `marketing/assets/{kalki_hero_live,kalki_pet_live,kalki_radar_live}.svg`, `README.md`):** Rebuilt marketing site with interactive Workstation preview, 12-tile Notch & Voice showcase, Explorer-friendly Docs, Obsidian/Ember Companion & ShieldCore views, cohesive live SVG GitHub banners, redesigned flagship `README.md`, and pointed `web/` & `marketing/` download links at `/releases`.
  - **Icon `256×256` Layer Fix & `v2.0.0-beta.8` Packaging/Release (`assets/kalki_icon.ico`, `app/assets/kalki_icon.ico`, `marketing/assets/kalki_icon.ico`, `app/build_tools/file_version_info.txt`, `desktop/package{,-lock}.json`):** Regenerated multi-layer `.ico` icons from `512×512` `kalki_logo.png` including `256×256` required by `electron-builder`; rebuilt PyInstaller `--onedir` sidecar (`KALKI_Server.exe` + `KALKI_Listener.exe`) and Windows NSIS `.exe` / `.msi` / `.blockmap` / `latest.yml` (`@electron/fuses` locked, `0` source maps in `app.asar`, live sidecar smoke check `200 OK`).
- **Round 22 (`v2.0.0-beta.9` — Closed Beta Readiness, Dexter-Inspired 3D Sentinel & Rage Lock, Confidence Media Notch, Hybrid Memory & UI Polish):**
  - **Brand Icon Purity & 3D Sentinel Assets (`tools/generate_brand_assets.py`, `tools/generate_companion_3d.py`, `microsoft_store/generate_assets.py`, `assets/`, `desktop/src/renderer/src/components/Companion3DPreview.tsx`):** Regenerated pure symbol-only `32×32`-grid squircle icon across `assets/kalki_logo.png`, 7-frame RGBA `.ico`s (`16..256`), `web/app/{icon,apple-icon}.png`, `marketing/store/logos/`, and all 14 Microsoft Store assets; built glTF 2.0 `assets/companion/kalki_sentinel.glb` and 8-pose `companion_atlas.png`, fixed companion animations (`.mascot-blink`, `clean` habit, `tilt`/`facing` in `Orb.tsx`/`Mascot.tsx`, pause on dock/hide/lock/Cinema Quiet), and added interactive 3D preview in `Settings.tsx`.
  - **Companion Rage Lock & Glitch Escalation (`app/antivirus.py`, `app/server.py`, `app/vision.py`, `app/screen_guide.py`, `app/workflows.py`, `app/api_app.py`, `app/persona.py`, `desktop/src/main/{rageLockLogic,lockController,hotkey,prefs}.ts`, `desktop/src/renderer/src/glitch/GlitchOverlay.tsx`, `PetWindow.tsx`, `Settings.tsx`):** Replaced `rundll32.exe` lock calls with safe `ctypes.windll.user32.LockWorkStation()`; gated `/api/system/lock_workstation` behind explicit `confirmed: true`; built deliberate-tap counter (`5..10`, opt-in consent modal, fixed 3s Escape countdown, global Escape abort, `powerMonitor` lock/unlock verify, 60s cooldown, privacy-first canvas glitch without `desktopCapturer`, capped `<= 0.14` SFX).
  - **12-Tile Notch, Confidence Media & Cinema Quiet (`app/media_mod.py`, `app/orchestrator.py`, `app/routes_settings.py`, `app/settings_schema.py`, `NotchWindow.tsx`, `desktop/src/main/index.ts`):** Added foreground-title hint + `{ source, appId, mediaKind, confidence }` classification (zero browser history/cookie access), `CINEMA_QUIET_ENABLED` guard on high/medium-confidence cinema playback, full unclipped 4-row 12-tile Notch layout, hover-only 6px edge strip, `voice.stop()`, and 1s Focus tick.
  - **Hybrid RRF Memory, LM Studio, Voice DSP & Beta UX (`app/semantic_memory.py`, `app/server.py`, `desktop/src/renderer/src/audio/speech.ts`, `voiceEngine.ts`, `state/store.ts`, `OnboardingPage.tsx`, `HelpPage.tsx`, `Markdown.tsx`, `SystemPage.tsx`, `Settings.tsx`):** Added offline RRF (BM25 + local trigram/jaccard/vector + bounded recency + MMR) and encrypted `simple_memories` migration; completed `lm_studio` (`localhost:1234/v1`) routing; added compressed `Electronic DSP` studio voice chain, synchronized `activeThread` across Main/Voice/Notch, cleared default `OWNER_TITLE="Sir"`, collapsed Advanced Provider Keys, guarded partial `SystemPage` telemetry, added code-block `Copy`, Closed-Beta disclosures, Redacted Diagnostics Preview, and Uninstall guide.
  - **Packaging & Verification Note (`desktop/dist/`):** Built `v2.0.0-beta.9` sidecar (`KALKI_Server.exe` + `KALKI_Listener.exe`) and Windows NSIS `.exe` / `.msi` / `.blockmap` / `latest.yml` (`@electron/fuses` locked, `0` source maps in `app.asar`). Physical Windows workstation lock screen transition (`LockWorkStation()` real session lock) and multi-day physical multi-monitor/fullscreen soak tests remain manual owner verification items on physical hardware.
- **Round 23 — Core M5 Voice, WinRT Media/Radios/Display, Cat Companion & GPT Astra Audit Fixes (`2026-12-03`, `v2.0.0-beta.10`):**
  - **Mouse 5 Voice Capture & Global Hotkey Resilience (`desktop/src/renderer/src/audio/{pcmUtils.ts,voiceEngine.ts,sfx.ts}`, `desktop/src/main/{hotkey.ts,index.ts}`, `desktop/src/preload/index.ts`, `desktop/src/renderer/src/lib/bridge.ts`):** Fixed `interrupt(clearWant=false)` aborting `startMicCapture()` holds, extracted `resampleToTarget`/`wavBytesFromSamples`/`recordingRms` into `pcmUtils.ts`, added native-rate `AudioContext` resampling to `16 kHz`, muted sink keepalive, default-mic fallback, `probeMicrophone()`, `--autoplay-policy=no-user-gesture-required`, expanded media permissions, restored `sfx.ts` cues under the sound governor, added `koffi` Win32 `GetAsyncKeyState` `25ms` fallback poll (`MOUSE_TO_VK[5] = 0x06`, `OpenProcess(..., false, ...)`, ESM `createRequire(import.meta.url)`), UIPI elevation check, `getHookDiagnostics()`, and `voice.diag()`.
  - **WinRT Media Telemetry & Notch Visual Fidelity (`app/{media_mod.py,server.py,requirements.txt,requirements.lock.txt}`, `tools/build_sidecar.py`, `desktop/src/renderer/src/notch/{NotchWindow.tsx,notch.css}`):** Pinned and bundled `winrt-Windows.*` packages (`Media.Control`, `Devices.Radios`, `Foundation`, `Storage.Streams`) into `.venv` and PyInstaller sidecar, replaced the COM/event-loop deadlock in `_run_coro` with a single-worker `ThreadPoolExecutor` running `asyncio.run`, added `_select_best_session()`, `_classify_media_context()`, and `get_sessions_summary()`, prioritized `_EXTERNAL_DEDICATED_SOURCES` cleanly in `_media_now_payload()`, preserved full `music` metadata (`source`, `appId`, `mediaKind`, `confidence`), and added `.notch-stage` with per-source Notch borders/equalizers (`is-apple`/`is-spotify`/`is-youtube`/`is-cinema`) and dynamic `openHeight`.
  - **Hardware / Radios / Display & Desktop Cat Companion (`app/{hardware_detect.py,antivirus.py,persona.py,api_app.py,server.py}`, `tools/generate_companion_3d.py`, `assets/companion/kalki_cat.glb`, `desktop/src/renderer/src/{pet/{Mascot.tsx,PetWindow.tsx},components/Companion3DPreview.tsx,pages/{HelpPage.tsx,Settings.tsx,SystemPage.tsx}}`):** Added worker-thread COM init/uninit, `Win32_Processor`, display metrics, WMI + `dxva2.dll` DDC/CI brightness (`get_brightness()` + `get_brightness_details()`), WinRT Bluetooth radios (`/api/system/bluetooth`), `/api/system/{capabilities,power}`, and `protection_state` (`protected`/`disabled`/`unavailable`); replaced the Sentinel robot artwork, wireframe, persona copy, and removed `kalki_sentinel.glb` in favor of the Midnight-Obsidian & Warm-Amber Desktop Cat (`Mascot` `.mk-cat-coat`, Holo-Cat `FuturisticCompanion`, 16-mesh/4-material `kalki_cat.glb`, and 8-pose `companion_atlas.png`) alongside Three.js `Riff3D`.
  - **GPT Astra Audit (#1–#5) & Cross-App / Web Reliability (`app/{db.py,scheduler_mod.py,workflows.py,routes_ecosystem.py,routes_memory.py,semantic_memory.py}`, `desktop/src/{main/{sync,account}.ts,renderer/src/{state/store.ts,components/*,pages/{RoutinesPage,MemoryPage,IntegrationsPage,ActivitiesPage,PlanPage,OnboardingPage}.tsx}}`, `web/{lib/{chatStore,memoryStore,quota,cloudAi,desktopAuth}.ts,app/api/desktop/ai/*/route.ts}`):** Added DB migration `8` (`last_run_key`, index, `routine_schedule_claims`), strict schedule/prefix validation rejecting `99:99`/`24:00`/`nonsense 09:00` (`400`), atomic SQLite occurrence claims preventing same-minute/DST duplicate runs, wired `manual` (`/api/routines/schedules/run`), `voice`, and `app_open` triggers, surfaced DB persistence errors (`500`, `historyPersisted`/`persistError`), fixed `semantic_memory.update_memory` persistence ordering, per-account `sync-mem-owners.json` isolation, offline `pendingProfilePatch` queue, UI error/Retry banners & delete confirmations, single-use `redeemedCodes` exchange, UTC `recordTokens` upserts, `20s` SSE idle timeout, and `web/` decrypt-failure `503` protection so unreadable ciphertext never returns `deleted: true`.
  - **Verification & `v2.0.0-beta.10` Packaging (`desktop/package{,-lock}.json`, `app/build_tools/file_version_info.txt`, `desktop/dist/`):** Verified `.venv\Scripts\python.exe -m pytest --tb=short` (`717 passed, 1 skipped` in `tests/test_security_checkup.py`), `npm --prefix desktop run typecheck` (exit `0`), `npm --prefix desktop test` (`10 passed, 0 failed`: `6` `rageLockLogic.test.ts` + `4` `voiceAndHotkey.test.ts`), `web` TypeScript `tsc --noEmit` (exit `0`), `npm --prefix web run lint` (`0` errors, `2` pre-existing warnings in `web/app/admin/AdminClient.tsx`), live compiled `KALKI_Server.exe` checks (`/api/media/now_json`, `/api/system/capabilities`, `/api/system/bluetooth`, `/api/routines/schedules`), headless Playwright visual captures, and Windows packaging (`KALKI-2.0.0-beta.10-win-x64.exe`, `.msi`, `.blockmap`, `latest.yml`, `SHA256SUMS.txt`; `0` `.map` files in `app.asar`, `@electron/fuses` locked, `koffi.node` + `uiohook_napi.node` unpacked). Live interactive microphone/Mouse 5 across elevated windows, physical DDC/CI & Bluetooth toggles, real `LockWorkStation()` session lock transitions, and multi-day physical soak remain owner QA verification items.

- **Round 24 — Repository Cleanup & v2.0 Documentation Alignment (`2026-12-03`):**
  - **Removed Obsolete Root & Legacy Clutter (`42` files):** Removed legacy v1.4/v1.5/v2.1 root markdown dumps (`DESIGN_RESEARCH.md`, `KALKI_COMPLETE_SYSTEM_DOCUMENTATION.md`, `KALKI_DESIGN_SYSTEM.md`, `KALKI_FRONTEND_ARCHITECTURE.md`, `KALKI_FRONTEND_CAPABILITY_MAP.md`), checked-in site zip archives (`KALKI_Website_Vercel.zip`, `marketing/KALKI_Website_Vercel.zip`), stale release artifacts (`releases.json`, `release_notes.md`, `showcase.html`), unused mockup/image assets (`design/kalki-v2.html`, `app/assets/kalki-eye-background.png`, `app/assets/pets/*.png`, `marketing/assets/mascot3d.js`), dead v1.4 `linux/` & `mac/` wrappers, and one-off Aug–Oct patch/probe/legacy build scripts under `tools/` & `app/build_tools/{package.json,DEMO_AND_POST.md}`.
  - **Updated Active Docs, Legal Notices, SVGs & Version Sync:** Updated [README.md](README.md), [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md), [TERMS.md](TERMS.md), [PRIVACY.md](PRIVACY.md), [CHANGES.md](CHANGES.md), `marketing/` (`kalki_pet_live.svg` & `kalki_hero_live.svg` Desktop Cat visuals, `index.html`, `CAPTIONS.md`, `LISTING.md`), `app/{version.py,config.example.py,core/updater.py,server.py,cybertools.py,SANDBOX.md,build_tools/{build_installer.py,build_msix.py,installer.iss}}`, `microsoft_store/{AppxManifest.xml,docs/*}`, `tests/{version_check.py,WINDOWS_ACCEPTANCE.md}`, `docs/ANTIGRAVITY_PROMPT.md`, and `.gitignore` (`.serena/`, `*.blend1`) to match `v2.0.0-beta.10`.

- **Round 25 (`v2.0.0-beta.11` — Microphone Capture Fix & Animated Music Notch, `2026-12-03`):**
  - **Unblocked Mouse 5 Microphone Input (`desktop/src/renderer/src/audio/{voiceEngine.ts,pcmUtils.ts}`, `desktop/src/main/index.ts`, `desktop/tests/voiceAndHotkey.test.ts`):** Fixed `startListening()` setting `state.phase = 'listening'` before `startMicCapture()` checked `if (state.phase === 'listening')`, which had prevented the microphone from ever opening on Mouse 5 holds; guarded strictly on hardware capture flags (`capturing || captureOpening`), added `ScriptProcessorNode` automatic fallback if `AudioWorklet` fails, added `peakChunkRms()` (`AVG_RMS_MIN = 0.0025`, `PEAK_RMS_MIN = 0.004`) so brief utterances in long holds or quiet laptop mics transcribe cleanly, strengthened `setPermissionCheckHandler` for worklet/background contexts, and fixed cold-cancel reset behavior.
  - **Upgraded Notch Music Animations (`desktop/src/renderer/src/notch/{NotchWindow.tsx,notch.css}`):** Added spinning vinyl album artwork + center spindle + source-colored glow ring, flowing bottom aurora rim shimmer, 6-bar GPU-composited (`scaleY`) equalizer across Apple Music / Spotify / YouTube themes, track-change slide-in transitions, and expanded Music tile live pulse bar (all respecting `prefers-reduced-motion` and `lowEndMode`).
  - **Packaging (`desktop/dist/`):** Synced version metadata (`2.0.0-beta.11` / MSIX `2.0.0.11`) and rebuilt Windows sidecar + NSIS `.exe` (`KALKI-2.0.0-beta.11-win-x64.exe`), `.msi` (`KALKI-2.0.0-beta.11-win-x64.msi`), `.blockmap`, `latest.yml`, and `SHA256SUMS.txt` with locked Electron fuses and unpacked native hooks.

- **Round 26 — Multilingual Voice & Onboarding, Cross-Language Humor & "Badass Pro Max" Savage Mode (`2026-12-03`, multi-part prep toward next beta):**
  - **Multilingual STT & Wake-Word Pipeline (`app/{voice_turn.py,listener.py,wake_detect.py,cloud_ai.py}`, `desktop/src/renderer/src/audio/voiceEngine.ts`, `web/{lib/cloudAi.ts,app/api/desktop/ai/transcribe/route.ts}`):** Passed active `STT_LANGUAGE` across Desktop, sidecar Whisper/Google STT, background listener (`sttLanguage` live status refresh), and Web Cloud transcribe; added unified `hi-Latn` (Hinglish Roman/mixed-script auto-detection without forcing Whisper monolingual lock) and native prompts for `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP`, and `en-{IN,US,GB}`; added empty-Whisper fallback to Google STT and multilingual wake-word phrases across Devanagari, Katakana, Hinglish, Spanish, French, and German.
  - **Script-Aware & Locale-Routed Neural TTS + Upgraded Electronic DSP (`app/server.py`, `desktop/src/renderer/src/audio/{speech.ts,voiceEngine.ts}`, `desktop/src/renderer/src/pet/PetWindow.tsx`, `web/{lib/cloudAi.ts,app/api/desktop/ai/tts/route.ts}`):** Fixed Free-tier non-English silence & Hindi Devanagari / Japanese `NoAudioReceived` failures via `_select_speech_voice()` and script-aware `_edge_fallbacks_for()` (`en-US-BrianMultilingualNeural`, `es-ES-AlvaroNeural`, `fr-FR-YvesNeural`, `de-DE-ChristophNeural`, `ja-JP-KeitaNeural`, `en-GB-RyanNeural`, `en-IN-NeerjaNeural`, replacing broken `en-IN-PrabhatNeural`); fixed `।`/`॥`/`。`/`！`/`？` sentence chunking across Python and `voiceEngine.ts`; unified `PetWindow` speech through `speech.ts` (eliminating MP3-labeled-as-WAV HTMLAudio bypass); upgraded Electronic DSP (`lowshelf` chest body + harmonic soft-saturation + shimmer EQ + slap delay).
  - **"Badass Pro Max" Savage Mode, Cross-Language Humor Parity & Personalized Tone (`app/{persona.py,commands_chat.py,commands_productivity.py,coder.py,config.py,config.example.py,api_app.py,vision.py,routes_ecosystem.py,server.py}`):** Overhauled `savage` prompt into fearless **Badass Pro Max** with zero corporate fillers, native cultural humor transcreation across every supported language (`HUMOR` `0/1/2` + `language_instruction()`), localized greetings/smalltalk/pet pokes across all supported locales, widened/re-ordered `analyze_speech_emotion()` chest-voice Savage prosody (`-5Hz..-9Hz`, `+8%..+11%` rate, `+8%..+10%` volume) including runtime aggressive streak escalation, dynamic persona-aware LLM temperature (`0.72`–`0.95`), cleaned stale `"Sir"` hardcodings and `ROAST_MODE` precedence drift, fixed `cloud_ai.ask_chat` boot greeting call in `api_app.py` and `vision.py` missing `owner_title()`, and synced `stylePreset`/`behaviorNotes`/`proactive` across `web/lib/profile.ts` & `desktop/src/main/{account,index}.ts`.
  - **Localized Onboarding & Settings UX (`desktop/src/renderer/src/pages/{OnboardingPage.tsx,Settings.tsx}`):** Localized Onboarding headings, spoken prompts, persona previews, buttons, and try-voice phrases across 9 languages (`hi-Latn` added cleanly); fixed longest-match voice language detection, released `win=main` microphone cleanly before `try` stage (`voice.level` meter), prevented async `speak` stage overlap, fixed empty `STYLE_PRESET` preview default in Settings, and localized Settings `Test voice` samples.

- **Round 27 — Multi-Agent Part 2–5 Companion, Media, Focus DND, Security & Settings Overhaul (`2026-12-03`, pre-release prep on `v2.0.0-beta.11+`):**
  - **Shorts-Free YouTube, Music Taste Engine & Expanded Offline Intl + Hindi Library (`app/{yt_resolver,music_library,music_taste,db,commands_media,orchestrator,media_mod,workflows,api_app,routes_ecosystem,server}.py`, `app/assets/music/{catalog.json,intl/*,indian/*}`, `tools/build_sidecar.py`, `desktop/electron-builder.yml`, `desktop/src/{main/{index,sidecar}.ts,renderer/src/{components/PersistentMusicPlayer.tsx,pages/MusicPage.tsx}}`):** Replaced raw HTML/regex scraping with `&sp=EgIQAQ%3D%3D` + `ytInitialData` JSON parsing & `yt_dlp` flat fallback rejecting `/shorts/`, `reelWatchEndpoint`, `<75s` clips, live `.m3u8` mismatches, and non-music spam; unified `"play some music on youtube"` and generic queries through `music_taste` (`music_history` + `music_taste_profile` SQLite Migration `9`) combining starts/skips/completions/likes/dislikes, `semantic_memory`, playlist priors, passive GSMTC playback (`MUSIC_HISTORY_ENABLED`), and locale/time context; bundled 8 offline stereo MP3 starter tracks (`intl/` + `indian/`, `3.33 MB`) with HTTP `206` byte-range streaming and pack manager; upgraded `MusicPage.tsx` & `PersistentMusicPlayer.tsx` with `All | Hindi & Indian | International | Offline Ready` filters, `"For You"` picks, `ThumbsUp`/`ThumbsDown` feedback, and Offline Packs status.
  - **Hindi/Hinglish Unfiltered Savage Mode, Natural Dialogue, Greetings & Neural Voice Prosody (`app/{mood,persona,commands_chat,server,api_app}.py`, `web/lib/cloudAi.ts`, `desktop/src/renderer/src/audio/{voiceEngine,speech}.ts`, `desktop/src/main/sidecar.ts`):** Expanded Hindi/Hinglish oblique stems/phrases/masked tokens + Devanagari token boundaries (`mood.py`) and distinguished code/bug venting from direct personal insults (`is_venting`, `is_abusive_to_assistant`); made `PERSONAS["savage"]` unfiltered Badass Pro Max across all languages while preventing PC lockouts during Savage banter and preventing `ask_ai_stream` retry streak double-counting; added permissive non-hate/non-harm Gemini `safety_settings` (`server.py` + `web/lib/cloudAi.ts`); removed `"Happy to help."` and `", ."` empty `OWNER_TITLE` punctuation via `_owner_addr()`, unblocked Hinglish smalltalk with `OWNER_TITLE`, tightened `"open"`/`"battery"` local hijacks, preserved `_briefing.mark_spoken()` until real briefing playback, persisted recent greetings (`persona.py`), forwarded `/ws/voice` tool frames (`sidecar.ts`), merged `VOICE_STYLE`, used local hybrid semantic recall in voice mode, removed comma-splitting in `voiceEngine.ts`, and tuned `150ms` inter-sentence pauses & gentler dynamics in `speech.ts`.
  - **True Focus Mode (Windows DND + Silence + Pomodoro) & Upgraded Notch Animations (`app/{focus,orchestrator,events,server,tools}.py`, `desktop/src/{main/{index,prefs}.ts,preload/index.ts,renderer/src/{lib/bridge.ts,state/store.ts,notch/{NotchWindow.tsx,notch.css},pages/Home.tsx}}`):** Added Pause/Resume/`+5m` Extend/Pomodoro work-break state, distraction tracking, and deferred-alert buffer to `focus.py` + `manage_focus`; added crash-safe reversible Windows 11 DND registry control (`NOC_GLOBAL_SETTING_TOASTS_ENABLED` backed by `dnd-restore.json`) in `desktop/src/main/index.ts`; enforced Focus silence across `is_quiet_now()` and background loops (`reminder`/`alerts`/`calendar`/`watchdog`); stripped ticking focus seconds from `events._status_signature`; anchored countdowns to `endsAt`; added Focus resting pill + SVG radial ring, `.notch-clip` overflow masking, `flex-1` height fit, dynamic `notchWatch` cursor bounds, GPU `scaleY` `Waveform` with distinct listening/thinking/speaking/error states, deduplicated `<Riff3D>` WebGL context, and full `lowEndMode` animation suppression.
  - **Email Alerts, Surfaced Screen Time, Rich Analytics, Security Hardening, Daily-Life Surfaces & 7-Tab Settings Redesign (`app/{mail,integrations_hub,oversight,antivirus,shield_monitors,analytics_mod,settings_schema,routes_settings,routes_ecosystem,config,config.example,vault,core/meeting_mode}.py`, `desktop/src/renderer/src/{state/store.ts,components/{NotificationsPopover,SearchPalette}.tsx,pages/{AlertsPage,IntegrationsPage,AnalyticsPage,SystemPage,PlannerPage,Settings}.tsx}`):** Fixed IMAP `"ok": True` and OAuth parity in `mail.py` & `integrations_hub.py`, added UID/Message-ID tracking + bulk/marketing filtering + VIP senders + `?hidden=` OS toast syncing + `store.ts` `unreadAlertsCount` separation + `'email'` alert filter + inline alert preview in `NotificationsPopover`; surfaced `core.productivity` Screen Time, Focus history, AI tokens/cost/latency, and Voice telemetry in `AnalyticsPage.tsx`; fixed `/api/clipboard_response` (`GET`+`POST` + clipboard read), quick-scan per-folder budgets + LOLBins/macros + `LinkGuard` `webscan` integration, and exposed Shields, Quarantine Vault, Defender posture, Wi-Fi audit/evil-twin check, Site/SSL Watchdog, DPAPI Vault, and Cyber Toolkit in `SystemPage.tsx`; added Today Digest, Meeting Recorder (`llama-3.3-70b-versatile`), WhatsApp/Media quick tools & `Ctrl+K` quick actions (`PlannerPage.tsx`, `SearchPalette.tsx`); and redesigned `Settings.tsx` cleanly into 7 domain tabs exposing `100+` settings including `DISK_LOW_GB` and full `.zip` backup/restore.

- Round 28 — `v2.0.0-beta.13` Companion Overhaul, Native Per-Language Voices, Power Approvals & Audit Hardening (`2026-12-04`):
  - **Bolt 2D Robot Companion & Undock Drag Fix (`desktop/src/renderer/src/pet/{Bolt,Mascot,PetWindow}.tsx`, `desktop/petlab/`):** Replaced all cat companion assets (`kalki_cat.glb`, `riff.glb`, sprite atlas, generators) and removed `three.js` in favor of original SVG robot **Bolt** (`44` animated poses + `petlab` harness) and fixed dragging Bolt again cleanly after pulling out of the Notch (`43cfa47`, `0203a78`, `239e41b`, `1d19139`).
  - **Native Per-Language Voice Picker, Power Approvals & Telemetry Fixes (`app/{locale_voices,approvals,cloud_ai,persona,server}.py`, `Settings.tsx`, `SystemPage.tsx`, `Shell.tsx`):** Added `app/locale_voices.py` with native free neural voices per language + Settings picker (`cde395d`), natural yes/no & `"cancel the shutdown"` (`shutdown /a`) handling (`3897540`), fixed Wi-Fi status crash, CPU 0% reading, System capabilities & Cloud status accuracy (`43cfa47`), and stabilized `test_ws_voice_turn_streaming_and_stop` (`JOKE_OFFERS_ENABLED=False`).
  - **Audit Hardening, Speech Adapters, Packaging & Docs Sync (`tools/build_sidecar.py`, `microsoft_store/{build_msix.ps1,scripts/package.ps1}`, `desktop/src/main/updater.ts`, `README.md`, `INSTALLATION_GUIDE.md`, `CHANGES.md`, `marketing/`):** Landed Dec 4 reliability fixes (COM/WMI teardown crash removal, DPI/zoom `overlayContains`, immediate Notch IPC hit-testing & golden-hour motion, honest partial Quick Scan & Defender Exit 2 evidence checks, missing-payload quarantine guard, ElevenLabs/OpenAI/Piper speech adapters + sidecar `HIDDEN_IMPORTS`), upgraded `microsoft_store/` MSIX packaging to wrap the real v2 Electron + FastAPI layout (`2.0.0.13` with `store_build.txt` updater guard), updated `marketing/` + `README.md` + `INSTALLATION_GUIDE.md` + `CHANGES.md` to `v2.0.0-beta.13`, and released EXE/MSI/MSIX artifacts.

- **Round 29 — `v2.0.0` Stable Release: Golden-Hour UI, Compact Notch Widgets, Music Studio & Free/Pro/Ultra Razorpay Billing (`2026-12-05`):**
  - **Free / Pro / Ultra Subscriptions & Legal Web Portal (`web/lib/{plans.ts,billing/{core,razorpay}.ts}`, `web/app/{upgrade,api/billing,(legal)}/*`, `desktop/src/renderer/src/pages/PlanPage.tsx`):** Added country-aware INR/USD Razorpay subscriptions, signature-verified webhook/checkout plan persistence in Clerk `privateMetadata.kalkiBilling`, Free/Pro/Ultra daily quotas (`40`/`400`/`1,500` messages; `20`/`200`/`800` voice turns), desktop usage meters in `PlanPage.tsx`, simplified key-free Cloud AI settings (`Settings.tsx`), and legal pages (`privacy`, `terms`, `refunds`, `delivery`, `contact`).
  - **Golden-Hour Palette, Compact Notch, App Scenes & Fullscreen Auto-Hide (`styles.css`, `notch.css`, `NotchWindow.tsx`, `deckLayout.ts`, `appScene.ts`, `foreground.ts`, `fullscreen.ts`, `clipLogic.ts`, `clipHistory.ts`, `shelfLogic.ts`, `fileShelf.ts`, `app/timers.py`, `FixButton.tsx`):** Unified golden-hour design tokens & accent picker, dropped idle Notch CPU to `~0.85%`, packed tiles gap-free, added fullscreen hiding, original color-matched App Scenes, 10-item clipboard history, drag-and-drop file shelf, inline quick toggles, voice timers, recovery `FixButton`, and first-minute onboarding tour.
  - **Beat-Synced Music/Bolt, Real Power Control, Undo & Screen Log (`app/{beat,lyrics,music_lists,command_normalize,power,undo,screen_log}.py`, `petDragLogic.ts`, `core/productivity.py`):** Added live beat dancing, LRCLIB synced lyrics, SMTC seek + per-app volume scroll, liked songs/voice playlists/history recall, Apple Music auto-fallback guard, natural English/Hinglish/Hindi commands, real Windows `System32\shutdown.exe` countdowns + `"cancel the shutdown"` (`power.py`), action undo stack, Screen Capture Log, editable memory sources, resolved Store app names in Screen Time, pull-out drag completion fix (`petDragLogic.ts`), opt-in `"Welcome back"` roast, PyInstaller `HIDDEN_IMPORTS` (`tools/build_sidecar.py`), stable `release` publishing (`desktop/electron-builder.yml`), and rebuilt `v2.0.0` EXE, MSI & `2.0.0.0` MSIX installers.

- **GitHub `v2.1.0` Release & `/admin` RSC Fix (`2026-12-05`):** Tagged `5240b4e` as `v2.1.0` and published `KALKI-2.1.0-win-x64.exe`, `.exe.blockmap`, `.msi`, `.msix` (`2.1.0.0`, Store validation `16/16` passed), `latest.yml`, and updated `SHA256SUMS.txt`; aligned `tests/version_check.py` (making removed `installer.iss` optional), `README.md`, `CHANGES.md`, and `INSTALLATION_GUIDE.md`. Fixed the `getkalki.xyz/admin` Server Component error by replacing function props (`format`/`labelFor`) passed from `web/app/admin/page.tsx` to the `BarChart` Client Component with serializable `valueKind`/`labelKind` options, and guarded `money()` / `isoDay()` against malformed currency or date values (`next build` + `tsc` + `eslint` + `web test` passing).

- **Cycle 1 (2026-12-13, `v2.4.1+` — Core Restored, Trial/Founders, 8-Language Parity, 1,000-Command Gate & Idle Window Optimization):**
  - **Restored Core Companion, Onboarding, Scenes & Personas + Signed-Out Offline Launch:** Restored full localized Bolt onboarding (`OnboardingPage.tsx`), `petVisible: true`, `appScenes: true`, `labsEnabled: true`, `cloudSync: true` defaults (`prefs.ts`), and `Savage` persona in `Settings.tsx` while keeping signed-out offline mode (`P2-01` — no Clerk wall for offline PC voice commands), security fixes (`KSEC-01`, `S3`, `S5` dynamic port+nonce, `S6` Neon auth replay guard), opt-in telemetry (`usageTelemetry.ts`), Piper local TTS (`edge-tts` removed, Hinglish `hi-Latn` routed cleanly in `piper_speech.py` & `server.py`), and graceful cloud-TTS fallback (`_build_tts_bytes`).
  - **3-Day Ultra Trial, First-100 Paid Founders Meet & Mid-Tier Quotas (`web/lib/billing/{core,trial,founders}.ts`, `web/app/{account/FoundersMeetCard,admin/founders/*}.tsx`, `desktop/src/shared/entitlement.ts`, `PlanPage.tsx`):** Automatic one-time 3-day Ultra trial (`kalki_trials`), atomic sequential slots `1..100` for verified paid Razorpay buyers (`kalki_founders_club`) + Founder Meet scheduler & `/admin/founders`, post-purchase celebration state, and sustainable daily caps (`Free: 30 msgs / 15 voice / $0.0075`, `Pro: 250 / 100 / $0.15`, `Ultra: 800 / 350 / $0.45`).
  - **8-Language Backend + UI Parity (`en-IN`, `hi-Latn`, `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP`, `nl-NL`):** Added `nl-NL` and `hi-Latn` parity across `app/persona.py`, `app/server.py`, `OnboardingPage.tsx`, `Settings.tsx`, and all 7 web locales (`web/lib/i18n/{hi,es,de,fr,ja,nl,trust}.ts`).
  - **1,000-Phrasing NLU Gate (`1000/1000`, 100% EN/HI) & Idle Overlay Optimization (`app/{command_intent,command_normalize,commands_desktop,commands_media,commands_productivity,focus,timers,server}.py`, `tests/test_command_harness_1000.py`, `desktop/src/main/{overlayLifecycle.ts,index.ts}`, `desktop/tests/overlayLifecycle.test.ts`):** Fixed `unmute` substring collision before `mute`, `commands_desktop._MUTE` interception, `focus` vs workflow conflict, wake/polite prefix stripping (`_WAKE_LEAD`), Hinglish conversational question routing, expanded natural EN/HI volume/brightness/music/app/timer/focus/date/reminder phrasings; added lazy creation & 5s idle destruction for `notch`/`pet`/`pointer` windows plus `500ms` overlay hit-poll backoff and conditional fullscreen/idle timers.
  - **Cycle 1 Verification:** Python `ruff check app tests` clean & full `pytest` suite (`100%` pass, 1 opt-in live-key skip in `test_security_checkup.py`, `test_command_harness_1000.py` `1000/1000`); Desktop `typecheck` + `npm test` (`78/78`) + `electron-vite build` clean; Web `npm test` (`70/70`) + `tsc` + `lint` (`0` errors) + `next build` (`72` routes) clean.

- **Cycle 2 (2026-12-13, `P4-01` Modularization, Piper Cache & ASO/SEO Sync):**
  - **Modularized `app/server.py` (`9,373 -> 7,911` lines, `< 8,000` gate):** Extracted `app/tts_service.py`, `app/pc_hardware.py`, `app/web_search_mod.py`, and `app/media_apple.py` with dynamic `server` hook lookup (`_srv`) and clean re-exports + added them to `tools/build_sidecar.py` `HIDDEN_IMPORTS`.
  - **Piper Short-Phrase LRU WAV Cache (`app/piper_speech.py`):** Added 32-entry bounded WAV cache (`clear_wav_cache`) for repeated short offline voice prompts (`<= 96` chars) with model-switch invalidation (`tests/test_audit_regressions.py`).
  - **SEO / Store ASO Parity (`web/public/llms.txt`, `web/app/{ai,hindi}-voice-assistant/page.tsx`, `marketing/store/LISTING.md`):** Removed stale `free forever` and `40/20` quota strings, synced `30/250/800` caps + 3-day Ultra trial + Founders Circle, and updated Store ASO title (`KALKI – Voice Assistant for Windows`), support/privacy URLs, and offline feature list.
  - **Cycle 2 Verification:** `ruff` clean, full `pytest` 100% pass (1 opt-in skip), `desktop` `typecheck` & `npm test` (`78/78`) clean, `web` `tsc` + `lint` (`0` errors) + `npm test` (`70/70`) + `next build` (`72` routes) clean.

- **Cycle 4 (2026-12-13, Deep Re-Audit, Security Hardening, Strangler Extractions & Desktop Monolith Split):**
  - **Further Modularized `app/server.py` (`7,911 -> 5,264` lines):** Extracted `app/tool_dispatch.py` (`495` lines), `app/llm_providers.py` (`781` lines), and `app/http_legacy.py` (`1,571` lines) with dynamic `_srv` lookup + re-exports and registered all three in `tools/build_sidecar.py` `HIDDEN_IMPORTS` (updating `tests/test_research_skills_learning.py` route wiring check to inspect `app/http_legacy.py`).
  - **Security & Lint Cleanup:** Removed the final `shell=True` call in `app/workflows.py` using `shlex.split` (`shell=False`), and converted `web/app/admin/AdminClient.tsx` bug-screenshot `<img>` tags to `next/image` `<Image unoptimized />` so `eslint` reports `0` errors and `0` warnings.
  - **Desktop Monolith Reduction:** Extracted `desktop/src/renderer/src/components/settings/{settingsData.ts,SettingsControls.tsx}` from `Settings.tsx` (`2,685 -> 2,275` lines) and `desktop/src/renderer/src/components/system/{systemHelpers.ts,SystemPrimitives.tsx}` from `SystemPage.tsx` (`2,764 -> 2,354` lines).

- **Cycle 5 (2026-12-13, Master Roadmap Waves 1–6 + First Execution Wave `W1-01`/`W1-02`/`W2-01`):**
  - Authored unlimited task-by-task Master Execution Plan in [`MASTER_ROADMAP.md`](MASTER_ROADMAP.md) (`W1-01..W6-06`) and linked [`ROADMAP.md`](ROADMAP.md).
  - **`W1-01`:** Closed unawaited `_async_get_all_info()` coroutines cleanly in `app/media_mod.py` & `tests/test_music_seek_lyrics.py`, eliminating the `RuntimeWarning` in full `pytest`.
  - **`W1-02`:** Extracted `app/chat_engine.py` (`1,012` lines) from `app/server.py` (`5,264 -> 4,284` lines) with dynamic `_srv` hook routing + `"chat_engine"` in `tools/build_sidecar.py` `HIDDEN_IMPORTS`.
  - **`W2-01`:** Extracted `desktop/src/renderer/src/components/system/CyberToolkitPanel.tsx` (`377` lines) from `SystemPage.tsx` (`2,354 -> 1,997` lines).
  - **Verification:** `ruff` clean, `pytest -q` (`1,190` passed, `1` skipped, `0` failed), `tests/version_check.py` match (`2.4.1` / `2.4.1.0`), Desktop `typecheck` + `78/78` + `electron-vite build`, Web `tsc` + `0`-warning `lint` + `57 + 12` tests + `72/72`-route `next build`.

## 7. Next (Post-Sprint Owner & Live Console Gates)

- **1 January 2027, P2-02 verification.** A temporary profile and loopback HTTP server confirmed rejection, one-second Retry-After handling, successful acknowledgement and deduplication. Automated fixtures also cover opt-out during response decoding. Production recording and cohort measurements remain pending.

- **1 January 2027, Speech verification.** A local Flite recording supplied through simulated provider responses joined to 80,880 frames with byte-for-byte PCM equality. A changed sample rate on segment two stopped the third request. A silent first response stopped immediately. Paid provider playback and reconciliation against provider invoices remain unverified.

- **1 January 2027, Provider verification.** Mocked fetch reproduced stale configuration and repeated authentication failures before the fixes. Restoring the URL and rotating to a key with the same suffix now work. Live Groq and Gemini primary credentials and KALKI_MODEL_CONFIG_URL remain absent. Pillow 13.0.0 remains the latest version returned by the index. The public download order, SmartScreen note and FAQ wording checks still fail.

- **31 December, P1-10 live comparison.** Built 2.4.2 HTML passed. The local Next server lacked a Clerk publishable key and timed out with placeholder settings. Live 2.5.1 returned HTTP 200 but listed direct downloads first, lacked the SmartScreen note and described proprietary distribution without the planned source-available EULA wording. Confirm current distribution terms before reconciling the newer site. No deployment or release was made.

- **31 December, P1-06 packaging checks.** All 38 built files survived an Electron ASAR round trip byte for byte. The refreshed SBOM passed against 439 desktop components including 433 SHA-512 values. The 20% updater fixture passed. Recheck Windows CI against the new locks. Provider checks still lack primary Groq and Gemini keys and KALKI_MODEL_CONFIG_URL.

- **31 December, P1-08 speech checks.** The source sidecar passed with Flite via a temporary local adapter and failed as expected on one second of silence. Worker fixtures covered invalid stereo frames and recovery, unsigned 8-bit silence and truncated WAV data. Physical listening and packaged SAPI remain pending. Both hosted npm audits flagged js-yaml 4.3.2 on d8aced1.

- **31 December, P1-07 verification.** Electron builder generated a 14-chunk map from the built desktop main script in a temporary bundle. Both generated SBOMs, updater metadata with pinned PyYAML and the 20% NSIS rollout passed. Tests rejected stale, incomplete and malformed maps even with refreshed manifest hashes. Run the artifact job on Windows to confirm actual installer bytes and a clean Sandbox update. Pillow 13.0.0 remains the newest available on the checked index.

- **30 December, Labs verification.** Run `node tools/dev/labs_smoke.mjs` with the onboarding Chromium environment. Both preference states passed with simulated alerts and approvals, including keyboard acknowledgement, dismissal and routing. The talk key smoke also passed using the shared renderer fixture.

- **30 December, Talk button verification.** Run `node tools/dev/talk_key_smoke.mjs` with the same Chromium environment as the quick setup smoke. The real setup step and VoiceTab passed both presets, cancellation without a write and disabled input in Chromium with simulated callbacks. Windows CI passed the desktop audit on 54a17f4. Physical hook and microphone checks remain open.

- **30 December, Release checks.** Local npm audit found zero advisories after the lock update. Desktop build, typecheck, 88 desktop tests, web tests, focused Python checks and simulated setup passed. Verify the hosted Windows audit on the updated lock.

- **30 December, input gates.** Verify the native Windows hook and Win32 polling separately on a physical PC. Renderer fixtures do not establish microphone behavior or the 60% onboarding completion target.

- **30 December, live gates.** Check packaged opt-in reports in the authenticated dashboard. Groq and Gemini primary keys and the staging manifest URL are unavailable. The public checker still reports Store ordering and SmartScreen copy failures. The package index lists Pillow 13.0.0 as latest.

- **29 December sign-in gate.** Exercise a pending cloud question through a live Clerk callback and a real account change. The local tests use fixture identities and no paid inference.

- **29 December activation gate.** Validate the signed-out volume test with a real Windows audio endpoint, then check aggregate events on a consenting test profile. Cancellation stops client delivery and cannot undo an action already executed by the service.

- **29 December gates.** No licensed Piper voice was available to listen-test. Windows playback and distribution clearance remain open. Groq and Gemini primary keys and the staging manifest URL were absent. The public checker still reports installer ordering and missing SmartScreen copy. The available index lists Pillow 13.0.0 as latest.

- **28 December speech verification.** The isolated sidecar passed startup, authentication, WebSocket and guest routing checks. The speech check returned no installed en_IN Piper voice in the Linux profile. Physical Windows recognition, playback, system volume change and opening Windows Settings remain unverified.

- **28 December release drift.** The [public page](https://www.getkalki.xyz/download) displayed 2.5.0 and linked EXE and MSI before the Store via /download/windows. The SmartScreen note was missing. Reconcile the newer public site with this 2.4.2 audit branch before deployment. Rerun `python tools/dev/check_public_web.py` after deployment.

- **28 December privacy check.** Verify opt-out with a packaged Windows client and the deployed telemetry endpoint. Cancellation cannot retract events the server already received.

- **28 December gates.** Both [routing](https://github.com/Maher-Bhatt/KALKI/actions/runs/52062297394) and [metering](https://github.com/Maher-Bhatt/KALKI/actions/runs/52062514454) passed hosted CI. The public download check still failed Store ordering and SmartScreen copy, while the fresh local web build passed both. Groq and Gemini primary keys remain unavailable. The package index still lists Pillow 13.0.0. Verify physical signed-out speech, real engine restart, time to first command and completion rate on Windows. Browser fixtures cannot establish those outcomes.

- **27 December metering gate.** Compare billed empty responses with provider invoices and the deployed Neon ledger. Local rate calculations do not establish the live Free cost per daily user.

- **27 December gates.** The [26 December Windows CI run](https://github.com/Maher-Bhatt/KALKI/actions/runs/51901954354) passed after fixing collection. Full local Python execution remains restricted by the earlier YouTube request. The current provider check lacks Groq and Gemini keys. Live manifest, cloud error rate, cost ledger, account controls and clean Windows install remain open. Pillow 13.0.0 remains the newest version on the available index.

- **26 December gates.** GitHub advanced through `300fa5a` and `9f803b1` with matching local trees for `7b41006` and `5cfc9e2`. Check Windows CI again on the subsequent commit and verify a real packaged download. The available package index still reports Pillow 13.0.0. The provider preflight still lacks Groq and Gemini primary keys. Clean Windows, account controls and live spending limits remain unverified. Automatic approval review stopped the full local Python run over an attempted YouTube request even after isolating the first media test. The 31 focused Python tests, Ruff, desktop typecheck and 84 desktop and 90 web tests passed.


- **24 December branch checkpoint.** GitHub remained at `d063247` after automatic review declined the branch update over divergent local history. Local `7b41006` and unattached GitHub candidate `c1da24f` share tree `2bdde1b`. Preserve local ancestry when synchronizing both checkpoints. Recheck hosted CI and the downloaded Windows artifact before treating either gate as passed.

- **24 December gates.** Check the new Windows dependency audit and retain the Pillow follow-up below. The local package index still lists 13.0.0 as latest. The provider check found no Groq or Gemini primary key here. Live manifest, provider usage, account controls and physical Windows checks remain open.

- **23 December Python audit gate:** The Actions audit reported CVE-2026-137940 against `Pillow 13.0.0`, the newest stable version listed by PyPI on 23 December. Update the lockfile and remove the scoped CI exception once a fixed distribution is available. ImageMath is absent from the frozen candidate. Use workflow dispatch to rerun branch packaging, then verify installation in Windows Sandbox. [Blocked run](https://github.com/Maher-Bhatt/KALKI/actions/runs/50974128030)

- **22 December provider gates:** Run the provider preflight in the deployment environment. Provider-console access is still required to verify organization keys, enforce spend caps, and reconcile actual charges.

- **22 December Windows gates:** Confirm the revised frozen-sidecar smoke in Actions. Run the hardware inventory, microphone, and speech checks on a physical Windows profile. Windows Sandbox install and updater profile preservation remain open.

- **21 December beta reliability evidence:** The 1,000-phrase routing gate passes with mocked hardware. Measure real microphone recognition and command execution during the Windows campus beta.

- **21 December Windows Sandbox gate:** Run the signed `-Offline` profile for first launch and hold-to-talk. Use the default networking profile for the sign-in and playback checks. Linux verified the template and gate configuration. Windows signing and VM execution require the hosted runner and a Sandbox-capable Windows machine, respectively.

- **21 December version gate:** Reconcile the newer published line with the audit branch before selecting a release version. The working branch remains eligible for artifact builds.

- **21 December deploy and metering gates:** Rerun the public download checklist on the candidate deployment and reconcile fallback charges against real provider usage in the approved project.

- **21 December offline recognition gate:** Verify the installed recognizer and microphone with both English and Hinglish on a clean Windows profile. The fixture verifies locale dispatch and leaves acoustic accuracy open.

- **21 December packaged speech retry:** The next hosted Windows package will rerun the WAV smoke after the SAPI change. The failed run's empty error did not identify whether COM startup or synthesis stalled. The physical Windows and Sandbox speech checks remain open.

- **20 December provider validation:** Check direct desktop chat and Screen Guide in an approved provider project with the intended key permissions. The local fixtures do not establish account access, inference reliability or provider spend.

- **20 December candidate homepage:** Repeat the Lighthouse performance audit on an authenticated staging deployment. The local build had no working Clerk instance, so the static preview verifies layout and initial visibility.

- **20 December speech sign-off:** Verify audio generation on the hosted Windows package and listen-test Windows speech in Hindi/Hinglish on physical hardware. Piper engine and voice redistribution still require clearance.

- **20 December staged update:** Verify the new artifact gate on GitHub and run an installer-to-installer update in Windows Sandbox. Record app startup and preservation of the test profile. The metadata check exercises eligibility only.

- **20 December production performance gate:** Confirm the deployed source revision before applying the definition-list finding. Repeat Lighthouse and validate field Core Web Vitals after the candidate is deployed. Authenticated Vercel and Clerk access remains unavailable.

- **20 December hosted checks:** Verify the expanded frozen-sidecar smoke and downloaded-artifact checksum job on the working branch. The physical Windows Sandbox install, launch and staged update remain open.

- **19 December GitHub gate (P1-06):** The public GitHub branch metadata reported `main` unprotected with no required checks. The audit-branch CI is active. Enforcing checks on `main` remains a repository settings task after the live gates.

- **Cloud provider gates:** Verify the Gemini two-step tool turn with an approved staging project before enabling `KALKI_GEMINI_TOOL_FALLBACK=1`. Reconcile the estimated Orpheus ledger against provider usage and verify the Windows fallback on real devices.

- **15 December validation:** Recheck authenticated staging, Windows installers and microphones, provider credentials and spend controls, and a real Razorpay test transaction when those environments are available. The [release checklist](KALKI-Release-Check.md) records the candidate review.

- **W3-06 production baseline:** The 18 December Lighthouse run returned 60 performance and 100 accessibility. The required performance score is 90. The public HTML on 19 December did not contain the new hero optimization marker. Repeat when the artwork and preview changes reach production, and validate field Core Web Vitals separately.

- **2026-12-14 public checks:** The deployed homepage, download, pricing, upgrade, sitemap, public text index and Store listing responded successfully. The deployed homepage still used its earlier heading. It had no horizontal overflow at 390×844, 1440×900 and 1920×906. `/admin/founders` returned 404 when signed out. Production logs and authenticated flows remain unverified.
- **Phase 3 evidence:** Collect real opted-in cohorts and report participant counts separately from the anonymous metrics. Measure idle CPU and memory on a clean packaged Windows run. Linux process sampling verifies the benchmark tool only. The installed updater library offered 2.4.2 to the eligible 2.4.1 fixture at 20% staging and held back the other fixture. A Windows Sandbox install still has to verify the update and profile preservation.

- **Installer, auth and site gates:** The 18 December audit run verified the packaged sidecar and unsigned MSIX. Test the signed package and N−1 → N staging in Windows Sandbox. Confirm production Neon/code redemption and run the homepage score again after deployment. Proof clips require real Windows recording, and the campus beta and growth work require real testers and measured activation and retention data.

- **P2-04 / P2-05 live check:** Verify the packaged fresh-profile sidebar and opt-in overlays on Windows. The existing external scanner opt-in and ownership guard remain in place, and the old raw host-execution endpoint is disabled.

- **P1-10 / P2-03 live checks:** Verify the deployed download page and installer links. The local Next.js build rendered the public HTML, but `next start` returned 500 without Clerk keys. Measure first-command time and onboarding completion from clean Windows profiles, including physical mic/key capture and the real Clerk callback.

- **2026-12-14 checkpoint:** The remote working ref was readable at `897c818`. An unauthenticated Git push dry run failed because GitHub write credentials were unavailable. Verify the fixed CI job after the branch can be pushed and check the deployed Neon cost ledger with the approved test account. Production provider controls and clean Windows hardware QA require the project accounts and a Windows machine. Piper is already the local default with Windows fallback. Packaged runtime and voice redistribution terms and physical listening still need verification.

- Before rollout, follow the [15 December checklist](KALKI-Release-Check.md). Verify GitHub, connected CI, admin access, payment and refund reconciliation, Windows installer behaviour, notch interaction and GPU performance.
- **Live Cloud/Installer Hardware Sign-Off:** Push/promote verified branch when ready, verify Vercel live env + Stripe/Razorpay production webhooks + single paid AI provider keys (`P1-01..P1-03`), trigger GitHub CI/Release (`P1-06..P1-07`) for a physical Windows 10/11 clean-profile smoke test, and fill Store Partner Center rating / community URLs in `web/`.

*(Cycle 3 completed 2026-12-13: verified CI/release workflow alignment + `tests/version_check.py` `2.4.1`/`2.4.1.0` + `web` `npm audit` `0` vulns; verified live FastAPI ASGI sidecar boot on ephemeral port `0` (`KSEC-01` `401` without `X-KALKI-Token`, `200` on `/api/tts/voices` and `/api/system/capabilities`, signed-out local `/api/chat` `200`, cloud gate `403 CLOUD_SIGN_IN_REQUIRED`); and verified live Next.js `next start` via headless Edge Playwright across 11 routes including `/pricing`, `/ai-voice-assistant`, `/hindi-voice-assistant`, and all 6 translated landing pages at `1440x900` and `1920x906` with zero console/HTTP errors, zero horizontal overflow, above-the-fold CTA, and visible 3-day Ultra trial / Founders Circle messaging.)*

> **Supersedes older per-release QA notes.** Do **not** add unscheduled features. Execute strictly in phase order per [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md) and [`PHASE_1_2_ENGINEERING_SPEC.md`](PHASE_1_2_ENGINEERING_SPEC.md).

### Immediate (Day 0 — Mon 14 Dec 2026)
- **Provider Console Audit:** Verify actual inference, the December 14 limits, and spend controls for the deployed accounts. Test `gemini-3.5-flash-lite` explicitly at its published rates.
- **Clean Windows Smoke Test:** Record signed-out launch, then verify hold-to-talk, local PC commands, online playback, cloud chat, Screen Guide, and Notch click-through with the companion disabled from a clean Windows 11 profile. Resolve these baseline checks before starting Phase 1 edits.
- **Account Lockdown:** Verify 2FA for the five services listed in the execution plan and arrange a FIDO2 key purchase.

### Phase 1 (Weeks 1–2: Supply, Security & Cost Survival)
1. **Cloud AI Supply & Cost (`web/lib/cloudAi.ts`, `web/lib/billing/core.ts`, `web/lib/quota.ts`, `web/lib/chatQuota.ts`):** Verify hosted routing and manifest refresh in Vercel, migrate credentials to single paid keys with spend caps, and preserve Gemini thought signatures before enabling tool fallback. Standardize Free caps to `20 msgs / 10 voice` with a `$0.005/DAU` soft cost cap.
2. **KSEC-01 (`app/server.py`, `app/api_app.py`):** Recheck header authentication and both WebSocket connections in the clean packaged Windows smoke.
3. **Outbound Tool Approval (`app/tool_policy.py`):** Recheck approval cards and clean-turn browsing in the packaged desktop app.
4. **Local TTS Migration (`app/server.py`, `app/piper_speech.py`, `app/locale_voices.py`):** Verify runtime and voice-pack redistribution terms, move the default off `edge-tts`, and listen-test Hindi/Hinglish using Piper or an installed Windows voice. Meter hosted Orpheus cost with P1-09.
5. **CI & Store-First Distribution (`.github/workflows/`, `web/app/download/`):** Run the CI jobs on GitHub, make the checks required on `main`, and smoke-test the first draft installer. Make Microsoft Store the primary CTA and check the source-available copy against `LICENSE`.

### Phase 2–4 Summary
- **Phase 2 (Weeks 3–5):** Offline commands without sign-in, 3-step onboarding, privacy-safe activation/retention telemetry, hide bloat in Labs, remove/gate arbitrary domain scanners & Savage default, dynamic sidecar port + nonce (`sidecar.ts`), persistent Neon replay guard (`desktopAuth.ts`), job-first homepage + 3 real clips.
- **Phase 3 (Weeks 6–9):** 1,000-phrasing Hinglish/English command test harness (`≥95%` pass target), 50-student Discord beta, idle RAM/CPU measurement + lazy overlay windows, staged rollouts (`stagingPercentage: 20`), OV cert vs Store-only decision.
- **Phase 4 (Weeks 10–13):** Store ASO, launch 30-day Reels/Shorts + weekly SEO calendar, 10 Hinglish tech creator outreach, `₹199` Pro pricing + 50% student discount test, Reddit/LinkedIn → Product Hunt launch, start `server.py` strangler extraction, Day-90 Go/No-Go review.

*(Already-landed quota/CPU hardening on `audit/optimize-and-harden` is in commit `9b714cb`.)*

## 8. Accounts (built: Clerk) and KALKI Cloud (next)

**Decision (2026-11-30):** Clerk for sign-in. The owner's Supabase free projects were both in
use, so Supabase was dropped. Neon (free Postgres) is planned for cloud data (chats, plans).
Clerk app: "Kalki" (`app_3Mp5DmRR3CymO0K1ppuHGo47N4S`), development instance only so far.

**How it works**
- `web/` is the KALKI account site (Next.js 16 + `@clerk/nextjs` 7, Tailwind 4,
  `cacheComponents` on: request reads must sit inside `<Suspense>`). Keys live in
  `web/.env.local` (git-ignored): Clerk keys plus `KALKI_DESKTOP_SECRET` (signs desktop codes
  and tokens). Never print or commit them. Run: `npm --prefix web run dev` (port 3000).
- Desktop sign-in never happens inside Electron. `desktop/src/main/account.ts`:
  1. makes a random verifier + `challenge = b64url(sha256(verifier))` and a `state`;
  2. opens `/desktop/sign-in?state&challenge[&provider=oauth_google|github|discord|microsoft]`
     in the user's browser (a provider skips Clerk's chooser);
  3. `/desktop/complete` mints a 2-minute HMAC code bound to user + challenge and opens
     `kalki://auth/callback?code&state`;
  4. Windows hands the link to the running app (`second-instance`); the app checks `state`,
     posts code + verifier to `/api/desktop/token`, gets a 30-day desktop token;
  5. the token is stored encrypted with `safeStorage` (DPAPI) in `%APPDATA%\KALKI\desktopccount.bin`.
- `/api/desktop/me` returns the user plus the KALKI profile kept in Clerk **privateMetadata**
  (`kalki`: onboarded, name, persona, humor, replyLength, talkKey); `/api/desktop/profile`
  saves it (validated in `web/lib/profile.ts`).
- **Gate:** signed-out users can open the desktop app and run offline commands. Cloud
  questions prompt browser sign-in. A returning account (`profile.onboarded`) restores
  its name, personality and talk key. The three-step first run offers a key check,
  an offline command and an optional cloud question. Account settings sync when signed in.
- Offline with a saved sign-in: the app opens with the cached user ("Offline").
- Development registers `kalki://` in HKCU pointing at the repo's Electron.

**Done (M2, 2026-11-30)**
- Production account site live on Vercel (`kalki-account`, `https://www.getkalki.xyz`), Clerk
  Production instance on `getkalki.xyz` with Google + GitHub OAuth apps (3rd free slot open;
  email required, phone/username off).
- Packaged `ACCOUNT_URL` in `desktop/src/main/account.ts` set to `https://www.getkalki.xyz`.
- Neon Postgres rate limiting (`web/lib/rateLimit.ts`) active on `/api/desktop/*` (`token`,
  `me`, `profile`, `threads`).

**Not done yet**
- Token revocation / "sign out everywhere" needs a database table (Neon).
- Memories don't sync yet (chats now sync via Neon + per-user keys, §10).

**KALKI Cloud (later, low cost):** Neon for data, Groq free tier for a hosted AI proxy, GitHub
Releases for installers and updates, Razorpay (India) + Lemon Squeezy (international), Azure
Trusted Signing once selling.

## 9. Working rules for agents

- Read [`HANDBOOK.md`](HANDBOOK.md), [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md), and [`PHASE_1_2_ENGINEERING_SPEC.md`](PHASE_1_2_ENGINEERING_SPEC.md) before changing anything.
- **Strict Feature Freeze:** Do not add new features outside the 90-day plan.
- Small, verified steps; run `pytest` (on Windows), `ruff`, `npm --prefix desktop run typecheck && npm --prefix desktop test`, and `npm --prefix web test` before every commit.
- Commit with clear messages; push to the working branch; never force-push.
- Update §6/§7 in `HANDBOOK.md`, `PLAN_90_DAY_EXECUTION.md`, and `docs/upgrade/FEATURE_MATRIX.md` in the same commit as the work.
- Ask the owner before: new paid services, changing product direction, deleting user data, or introducing new outbound network egress.

## 10. Chat sync (done)

Goal (owner): sign in on any PC and get your chats back. Profile already syncs (§8).

**Done — server (`web/`, type-checks, not yet run against a database):**
- `web/lib/chatStore.ts`: Neon (`@neondatabase/serverless`) table `kalki_threads`
  `(user_id, thread_id, updated_at, deleted, blob, size, seq)`, created on first use.
  Each thread is one AES-256-GCM blob, AAD = `userId:threadId`. Per-account 256-bit chat key,
  created on first use, stored in Clerk privateMetadata `kalkiChatKey`, wrapped with
  `KALKI_DATA_KEY` (already generated into `web/.env.local`; losing it loses synced chats —
  back it up when deploying). Last write wins by thread `updatedAt`; pulls page by server
  `seq` so client clocks can't hide updates. Limits: 50 threads per push, 2 MB per thread.
- `web/app/api/desktop/threads/route.ts`:
  - `GET ?after=<cursor>` → `{ threads: [{id, updatedAt, deleted, thread|null}], cursor, more }`
  - `POST { threads: [{id, updatedAt, deleted?, thread?}] }` → `{ saved, skipped }`
  Both need `Authorization: Bearer <desktop token>` (same as `/api/desktop/me`).
- Honest privacy note for the owner/UI: the database holds only ciphertext, but our server
  can decrypt. Optional end-to-end (user passphrase) can come later.

**Done — database (2026-11-30):**
- Neon org `Maher` (`org-broad-poetry-17321436`), project **`kalki`** (`square-grass-53498621`),
  region `aws-ap-southeast-1` (Singapore; Mumbai is no longer offered). The owner's other
  Neon projects (maher-portfolio, janmind-db) are unrelated: don't touch them.
- `DATABASE_URL` (pooled) is in `web/.env.local`. `neon link` also wrote `.neon` and a root
  `.env.local` (DATABASE_URL, DATABASE_URL_UNPOOLED, NEON_BRANCH*, both git-ignored).
- Verified end to end with `tools/dev/chat_smoke.mjs` (`KALKI_TEST_EMAIL=<email>`, account site
  on :3000): push, decrypted pull, ciphertext-only DB, older write ignored, delete synced,
  no-token 401. The owner's account now has its `kalkiChatKey`.
- Neon tooling: CLI `neon` (global 9.2.0; `npx neon@latest` is 9.10). Signed in via OAuth.
  Neon agent skills updated (user level) and installed for Antigravity
  (`~/.gemini/config/skills/neon`); Neon MCP for Antigravity in
  `~/.gemini/config/mcp_config.json` (OAuth, no API key). Claude Code gets Neon MCP from the
  Neon plugin (authenticate with `/mcp`). Gemini CLI already had a `Neon` MCP server.

**Done — desktop sync engine (`desktop/src/main/sync.ts`):**
- Local chats via `sidecar.request` (`POST /api/threads/list` with `{ summary: true }`,
  `{ ids }`, or `{ since }`, `POST /api/threads/save` with `replaceMessages: true` on pull
  so truncated threads drop deleted turns, `POST /api/threads/delete`); remote via
  `accountFetch` in `desktop/src/main/account.ts`.
- Per-account `userData/sync-<userId>.json` (`{ cursor, known, lastSyncedAt }`) and
  shared-PC `userData/sync-owners.json` (`{ [threadId]: userId }`), written atomically.
  `kalki:request` filters `/api/threads/list` to the signed-in account and blocks
  cross-account saves/deletes/truncations (HTTP 403).
- Pulls pages until `more=false` (remote delete removes locally if known and not older than
  a local edit; newer remote saves locally with `replaceMessages: true`), then checks local
  `summary` and fetches full threads (`{ ids }`) only for changed threads, pushing in
  batches ≤ 50 plus tombstones for known ids deleted locally. Single-flight lock; skips
  quietly when offline.
- Runs on sign-in (`enterApp`), after each finished chat (`store.ts` `finish()` → `kalki:sync:now`)
  and voice reply (`voiceEngine.ts`), every 60 s while signed in, and via Settings → Account
  "Sync now" (hint shows `"Chats synced · <time>"` from `kalki:sync` broadcasts).

**Verified:** two sandbox profiles (two `KALKI_SANDBOX_DATA_DIR`s and two Electron `userData`s
via `--user-data-dir`), same account: chat created on one appeared on the other within 60 s,
edit-and-resend truncation (`replaceMessages: true`) removed old turns on the second profile,
deletion propagated within 60 s, `summary`/`since`/`ids` list modes worked, Settings showed
real sync status and the legacy-claim notice, sign-out paused sync cleanly, and a
foreign-owned local thread was hidden from `/api/threads/list`, blocked from delete (403),
and not uploaded.
