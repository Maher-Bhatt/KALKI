# KALKI Master Roadmap & Task-by-Task Execution Plan

Current local work is tracked in the [2.5.1 stability report](upgrade/2.5.1-STABILITY.md). The release milestones below are historical.

**Last Updated:** 2026-12-18 (`v2.4.6` Released · `v2.5.0` Staged on `main` @ `b6c8fe3`)  
**Companion Authorities:** [`HANDBOOK.md`](HANDBOOK.md) · [`ROADMAP.md`](ROADMAP.md) · [`CHANGES.md`](../CHANGES.md) · [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md) · [`upgrade/FEATURE_MATRIX.md`](upgrade/FEATURE_MATRIX.md)  
**Product Guardrail:** Execute cleanly in order; never add fabricated proof, hardcoded API secrets, or unverified claims; run Python, Desktop, and Web suites after edits and keep docs synchronized.

---

## Completed Baseline (`M1 – v2.4.6` & `v2.5.0` Candidate Waves)

### Core Architecture, Localization & Security (`M1 – v2.4.5`)
- **Electron + FastAPI Sidecar (`app/api_app.py`, `desktop/src/main/sidecar.ts`):** Ephemeral loopback port `0` + per-launch cryptographic nonce + `X-KALKI-Token`, WebSocket `/ws/events` & `/ws/voice`, SQLite FTS5 (`search_fts.py`), `1,000/1,000` English/Hinglish command phrasing harness (`test_command_harness_1000.py`), `KSEC-01` & `S3` taint/exfiltration guards, zero `shell=True`, zero broad silent `except ...: pass`, and `app/server.py` shrunk from `9,871` → **`1,777` lines** via modular extractions (`chat_engine.py`, `local_commands.py`, `lifecycle.py`, `memory_hooks.py`, `tts_service.py`, `pc_hardware.py`, `tool_dispatch.py`, `llm_providers.py`, `http_legacy.py`).
- **Desktop Workspaces & Marketplace (`v2.4.2 – v2.4.5`):** Separate `Home` & `Chat`, automatic `SCREEN_TIME_ENABLED = True` hourly Analytics, **15 free built-in palettes**, **71 live animated shader themes**, **12 scenes**, **Bolt + 5 plan pets + 26 collectible companions**, **2 outfits**, **5 bundles**, `Themes` Studio tab, Razorpay subscriptions & one-time Marketplace checkout + Clerk/Neon entitlements + PDF receipts, **3-day Ultra trial**, **Founders Circle (first 100 paid)**, and unified **7-locale storefronts** (`EN`, `HI`, `ES`, `DE`, `FR`, `JA`, `NL`).

### `v2.4.6` Hotfix Release (Published `2026-12-16` · `hotfix/2.4.6` @ `6df9f12` & `main` @ `5950c39`, `b6c8fe3`)
- [x] **Launch Sign-In Gate:** Awaits `initAccount()` and cold-start `kalki://` deep links at `boot()`, keeping `main`, `notch`, and `pet` locked behind `AuthWindow` until `phase === 'signedIn'` (`index.ts`, `accountLifecycle.ts`, `account.ts`).
- [x] **Neural HD & Cloud TTS Fallback:** Forced `localOnly = false` on `kalki:voice:speak` (`ipcHandlers.ts`), added frozen `certifi` CA paths for `edge_tts`/`aiohttp`, wired `cloud_ai.speak_bytes` online fallback ahead of Windows SAPI (`tts_service.py`), and set `edge` (`en-US-AndrewNeural`) headless default (`kalki_setup_wizard.py`).
- [x] **Free-Account Hosted English Voice (`getkalki.xyz`):** Unlocked `/api/desktop/ai/tts` (`hostedSpeech.ts`) for Free accounts, raised Free daily cloud cost limit (`$0.0075 -> $0.05/day` in `web/lib/billing/core.ts`), updated all 7 locales + `PlanPage.tsx`, and deployed live to `getkalki.xyz`.
- [x] **GitHub Release & Store MSIX:** Published `KALKI v2.4.6` (`Latest`) with `.exe`, `.msi`, `.msix`, `latest.yml`, and `SHA256SUMS.txt`; generated and validated Partner Center `KALKI.msix` (`2.4.6.0`, `16/16` checks passed).

### `v2.5.0` Feature Waves Merged to `main` (Waves 1–6)
- [x] **Wave 1 · `ControlGuard` Safety (`app/control_guard.py`, `desktop/src/main/guideOverlay.ts`):** Fullscreen/window drift checks before automated actions, physical mouse/hotkey takeover auto-pause, `suppressGuideTargetClick`, overlap hiding, and Approvals/Resume UI.
- [x] **Waves 2–4 · Email, Preferences & Campaigns (`web/lib/email*`, `/admin/email`, `/unsubscribe`):** Resend transactional payment PDF receipts & billing lifecycle emails (Neon dedupe), 1-click RFC 8058 unsubscribe prefs, bounce/complaint webhook, separate Review vs. Marketing campaigns, automated release announcement workflow, and 3-day in-app desktop review prompt.
- [x] **Wave 5 · Native Screen Intelligence & Vision Grounding (`app/uia_map.py`, `ocr_native.py`, `quick_actions.py`, `a339bfe`):** COM UIA tree mapping, WinRT multi-locale OCR, `Show Numbers` (`1–48`), UIA/OCR grounding snap, coordinate grid, overlay exclusion, `Auto-Run` default, and zero-LLM local follow-ups.
- [x] **Wave 6 · KALKI Live Copilot (`app/live_session.py`, `web/app/api/desktop/ai/live-token/route.ts`):** Hosted Gemini 3.8 Live voice+vision copilot via single-use Pro/Ultra ephemeral tokens with barge-in cancellation, context-window compression, and session resumption.

---

## Remaining Ops, Quality & Next Version (`v2.5.0` GA & `v2.5.1+` Roadmap)

### Next Version (`v2.5.0` GA Release & Live Verification)

| ID | Task | Status | Target Files / Channels | Done When |
|---|---|---|---|---|
| **V25-01** | Rebuild `v2.5.0` Windows installers (`KALKI-2.5.0-win-x64.exe`, `.msi`, `KALKI.msix` `2.5.0.0`) from `main` (`>= b6c8fe3`) so `5950c39` + `b6c8fe3` fixes are inside the `2.5.0` binaries | `Pending` | `tools/build_sidecar.py`, `desktop/`, `microsoft_store/` | Clean `version_check.py` (`2.5.0` / `2.5.0.0`), `validate.ps1` `16/16` pass, green `pytest`/`typecheck`/`desktop test` |
| **V25-02** | Physical clean Windows 11 hardware soak on installed `v2.5.0`: Sign-In Launch Gate, Free-account Hosted English Voice + Edge Neural HD, Live Copilot, Vision Grounding (`Apple Music` playlist, `Discord` server, `Calculator`), and multi-DPI Notch/Pet | `Pending` *(Hardware)* | Windows 10/11 PC (`KALKI_SANDBOX_DATA_DIR`) | Zero crashes; physical mic, vision click+type, Live Copilot, and audio handoff verified |
| **V25-03** | Publish GitHub Release `v2.5.0` (promote out of Draft with SBOMs, `SHA256SUMS.txt`, and `latest.yml`) and submit `2.5.0.0` MSIX update to Microsoft Partner Center | `Pending` | GitHub Releases, Partner Center | `v2.5.0` marked `Latest` on GitHub & submitted to Store |
| **V25-04** | Verify Resend live inbox delivery, 1-click RFC 8058 unsubscribe, PDF receipt attachments, and staging `RELEASE_MAIL_ENABLED` announcement trigger | `Pending` *(Live Ops)* | Vercel env (`RELEASE_MAIL_SECRET`), GitHub vars, `/admin/email` | Opt-in/opt-out & PDF receipt verified on real mailbox |
| **V25-05** | Populate real proof slots on `getkalki.xyz`: Microsoft Store rating (`STORE_RATING`, `STORE_RATING_COUNT`), verified testimonials (max 3), official social URLs (`X`, `Instagram`, `YouTube`, `Discord`), and verify Google Search Console sitemap + IndexNow | `Pending` *(Owner)* | `web/lib/trustData.ts`, `web/lib/site.ts`, Search Console | Live proof data + sitemap indexed cleanly |

### `v2.5.1+` & Growth Backlog (Post-`v2.5.0` GA)

| ID | Task | Status | Target Files / Channels | Done When |
|---|---|---|---|---|
| **V26-01** | Complete final `app/server.py` (`1,777` lines) modular extraction (`routes_media.py`, `routes_status.py`, retire `legacy_bridge` into `app/api_app.py`) | `Pending` | `app/server.py`, `app/api_app.py`, `app/routes_*.py` | `server.py` reduced to thin compatibility launcher with `pytest` green |
| **V26-02** | Validate staged N-1 → N `electron-updater` rollout (`stagingPercentage: 20`) in Windows Sandbox & evaluate OV Authenticode certificate (`~$219/yr`) vs Store-only (`$0`) | `Pending` *(Owner + CI)* | `.github/workflows/release.yml`, `desktop/src/main/updater.ts` | `< 1%` upgrade failure across staged rollout |
| **V26-03** | Record authentic unedited 30s hero demo + 3×10s command clips + updated Store screenshots; publish to `getkalki.xyz` & Microsoft Store | `Pending` *(Media)* | `web/public/reel/`, Partner Center | Live product video & screenshots shipped |
| **V26-04** | Campus Hinglish Beta (`15` → `50+` weekly actives, `≥ 95%` live mic accuracy, `D7 ≥ 20%`), Founders Circle 1-on-1 calls (first 100 paid users), and opt-in local evaluation governance review | `Pending` *(Community)* | Discord, `/admin/bugs`, `/admin/founders` | Beta KPI & retention gates met |
| **V26-05** | Run Pro pricing experiment (`₹199/mo` / `$4.99/mo` + student discount), evaluate Paddle for global tax handling, and complete Day-90 KPI review | `Pending` *(Growth)* | `web/lib/billing/`, marketing channels | Written Day-90 Go/Iterate/Scale decision recorded |
