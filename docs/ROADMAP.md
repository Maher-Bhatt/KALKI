# KALKI Roadmap — Current State & Next Version Plan

**Updated:** 18 Dec 2026 (`v2.4.6` live on GitHub / Partner Center · `v2.5.0` Release Candidate on `main` @ `b6c8fe3`)
**Task-by-Task Master Plan:** [`MASTER_ROADMAP.md`](MASTER_ROADMAP.md) (Waves 1–7 + Next Version `v2.5.0` GA & `v2.5.1+`)
**90-Day Execution Log:** [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md) · **Engineering Specs:** [`PHASE_1_2_ENGINEERING_SPEC.md`](PHASE_1_2_ENGINEERING_SPEC.md) · **Growth:** [`GROWTH_AND_POSITIONING_PLAYBOOK.md`](GROWTH_AND_POSITIONING_PLAYBOOK.md)

---

## Shipped Foundations (`M1 – v2.4.6`, Nov – 16 Dec 2026)

- [x] **M1 · Account isolation & chat sync:** Shared-PC chat owner isolation (`sync-owners.json`), delta sync (`summary`/`since`/`ids`), `replaceMessages` edit-and-resend, clean sign-out.
- [x] **M2–M3 · Cloud portal & Hosted AI (`getkalki.xyz`):** Next.js 16 + Clerk Production + Neon Postgres + Vercel rate limiting + `/api/desktop/ai/{chat,transcribe,tts,vision,live-token,usage}` with UTC quota & micro-USD cost tracking.
- [x] **M4 · Backend modularization (`app/`):** FastAPI + Uvicorn ASGI sidecar (`app/api_app.py`) on ephemeral port + per-launch nonce, `/ws/events`, `/ws/voice`, SQLite FTS5 (`app/search_fts.py`), and `app/server.py` shrunk from `9,871` → **`1,777` lines**.
- [x] **M5–M6 · Desktop App, Notch, Companions & Themes (`v2.0` → `v2.4.5`):** 12-tile Dynamic Notch, Music Studio + WinRT SMTC + LRCLIB lyrics, Focus DND, Planner, Memory, Routines, automatic Screen Time Analytics, Defender Shield, **15 free built-in palettes**, **71 live shader themes**, **12 scenes**, **Bolt + 5 plan pets + 26 collectible companions**, and 7-locale storefronts (`EN`, `HI`, `ES`, `DE`, `FR`, `JA`, `NL`).
- [x] **M7 · Billing, Marketplace & Store Releases (`v2.4.0` → `v2.4.6`):** Razorpay INR/USD subscriptions + Marketplace orders + PDF receipts + HMAC webhooks, 3-day Ultra trial + Founders Circle (first 100 paid), GitHub Actions Windows CI (`ci.yml` passing), and **`v2.4.6` Hotfix** (mandatory launch Sign-In Gate, restored Edge Neural HD TTS + frozen `certifi` SSL + `cloud_ai.speak_bytes` fallback before Windows SAPI, Free-plan Hosted English voice unlocked on `getkalki.xyz` with `$0.05/day` cap).

---

## Staged on `main` (`v2.5.0` Release Candidate)

- [x] **Wave 1 · `ControlGuard` Safety & Takeover (`control_guard.py`, `guideOverlay.ts`):** Pre-click fullscreen/window drift validation, physical mouse/hotkey takeover auto-pause, click suppression, and Resume UI.
- [x] **Waves 2–4 · Full Resend Email & Billing Receipts (`web/lib/email*`, `/admin/email`):** Automated payment receipt PDFs & lifecycle mails, 1-click HMAC RFC 8058 unsubscribe prefs, bounce webhook, separate Review vs. Marketing campaigns, automated release announcement workflow, and 3-day in-app review milestone.
- [x] **Wave 5 · Native Windows Screen Intelligence (`uia_map.py`, `ocr_native.py`, `quick_actions.py`, `a339bfe`):** In-process COM UI Automation tree mapping, WinRT multi-locale OCR, `Show Numbers` (`1–48`), UIA/OCR grounding snap, coordinate grid, overlay self-exclusion, `Auto-Run` default, and zero-LLM local follow-ups.
- [x] **Wave 6 · KALKI Live Copilot (`live_session.py`, `/api/desktop/ai/live-token`):** Opt-in hosted Gemini 3.8 Live voice+vision sessions with single-use Pro/Ultra ephemeral tokens, barge-in cancellation, and session resumption.
- [x] **v2.5.0 Parity & Hardening (`5950c39`, `b6c8fe3`):** Mandatory Sign-In Launch Gate, Neural HD + Cloud TTS fallback, Free-account Hosted English voice + 7-locale copy sync, dedicated `Themes` Studio tab, stripped non-Windows prebuilds, and locked Electron security fuses.

---

## What We're Updating Next (`v2.5.0` GA & `v2.5.1+`)

| Target | Focus | Concrete Exit Gate |
|---|---|---|
| **v2.5.0 GA Release** *(Immediate)* | Final `v2.5.0` EXE / MSI / Store MSIX build (`2.5.0.0`) + Physical Windows QA | Rebuild & smoke-test `v2.5.0` installers (`5950c39` + `b6c8fe3`), verify Live Copilot / Vision Grounding (Apple Music, Discord, Calculator) / Free Hosted Voice / Resend inbox delivery on clean Windows 11, promote GitHub Release `v2.5.0` out of Draft, and upload `2.5.0.0` MSIX to Partner Center |
| **v2.5.0 Proof & SEO** *(Immediate)* | Authentic Store proof, social links & indexing | Fill `STORE_RATING`, `STORE_RATING_COUNT`, verified testimonials, and social URLs (`web/lib/trustData.ts`, `site.ts`); verify Google Search Console sitemap & IndexNow |
| **v2.5.1+ Reliability & Scale** *(Next Release)* | Router cleanup, code signing & campus Hinglish beta | Extract remaining `1,777`-line `server.py` `legacy_bridge` routes into `app/routes_*.py`; evaluate OV Authenticode cert (`~$219/yr`) vs Store-only; run 50-tester Hinglish beta (`≥ 95%` live mic accuracy, `D7 ≥ 20%`); run Pro pricing test & post-90-day evaluation |
