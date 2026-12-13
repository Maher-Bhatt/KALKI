# KALKI v2 — Plan to a sellable, Dexter-class desktop assistant

Status: proposal, 2026-11-30. Supersedes the order of work in `KALKI_PRODUCTION_UPGRADE_PLAN.md`
(Antigravity draft); keeps its goals.

## 0. Ground rules (why this protects a product you want to sell)

Dexter (Dexter Forge Inc.) is a commercial product. We study **what it does** — window
behaviour, interaction patterns, settings shape, timing — and build KALKI's own version.
We do **not** ship anything taken from it: no code, sprites, sounds, fonts it licenses, copy
text, names ("Dex", "Toxic/Cutie/NPC"), colours or layout clones. The `rea` project's own
DISCLAIMER says the same ("copying proprietary software or reproducing its protected code and
assets" is out of bounds). Two practical consequences:

- Nobody working on KALKI copies from the extracted `dexter_asar` folder. Design notes describe
  behaviour in our own words; implementation is written fresh.
- Before launch, a lawyer reads Dexter's EULA/ToS against how the reference study was done.
  Reverse-engineering clauses vary by country; a seller needs this answered, not assumed.

## 1. What we learned (static bundle + watching the running app)

| Area | What Dexter does | What it means for KALKI |
|---|---|---|
| Stack | Electron + React + Vite, i18n (7 langs), utility-process WebSocket worker, ONNX wake word/VAD in the renderer, koffi Win32 FFI, uiohook push-to-talk | Same class of stack is right for KALKI's UI shell; Python stays the brain |
| Backend | Hosted server (Railway) + Clerk accounts + OpenAI realtime STT + Inworld TTS; app is a thin client | Their backend exists mainly to sell a subscription with **no API keys for the user**. KALKI needs an optional cloud for the same reason (see §5) |
| Home | Near-empty voice screen: a dot-matrix visualiser in the centre, one hint line ("hold <key> to talk"), status chips for connected services across the top, "Switch to chat mode" toggle | Voice-first home. KALKI's version: Filament orb + live phase text + real connection chips |
| Answers | Chat mode is plain and calm: user lines right-aligned with a mic glyph when spoken, assistant text left with no bubble, a replay-audio control under each reply, single composer with the talk hint inside it | KALKI's answers are the biggest visible gap. Copy the *restraint*, not the look |
| Navigation | Left rail with grouped sections and BETA tags, account menu bottom-left (plan, settings, help, logout) | Matches KALKI's nav-rail plan |
| Settings | Tabs (General / assistant / Alerts / Plan & billing / Help); hairline-ruled rows; hotkey capture; wake word toggle; notch: Always / Reveal at top edge / Off + which display | Rundown-sheet settings, as planned |
| Personality | One "Behavior" sheet: reply length (Short/Normal/Detailed), personality (3 presets), humour level (0–2 slider), "speak up on its own" toggle, free-text behaviour notes (≤800 chars). Chosen during onboarding too, applies on every surface | KALKI already has Savage mode (`ROAST_MODE`) and `PERSONALITY_SPICE`; generalise into the same *shape* with KALKI's own personas (§3) |
| Companion | Pixel pet inside the window and on the desktop; notch at the top edge | KALKI's six own pixel characters + Filament orb |
| Onboarding | Mic + notification permission, personality pick, talk-button capture ("hold a key or mouse button"), a "try me" step, finale count of features ready | Our 7-step onboarding gets a live "try me" step |

Electron fuses are **not** locked in Dexter. KALKI will lock them (§6) — a real security edge.

## 2. Biggest change to the Antigravity plan: run backend and UI in parallel

The draft made the whole UI wait for a FastAPI rewrite of `server.py`. It doesn't have to:
the Electron app talks to the same HTTP API on the same port either way. So:

- **Track A — backend** (Phase 0 as already planned: FTS5 migration, FastAPI sidecar with the
  legacy bridge, thread-safe streaming, `/ws/events`, `/ws/voice`, OpenAPI).
- **Track B — Electron UI** starts now against today's `server.py`, switches to WebSockets when
  Track A lands. The UI is the gap users see; it should not wait three weeks behind plumbing.

Each track gets its own branch and session; they meet at the API contract (`app/ui/api/endpoints.js`
paths, then `openapi.json`).

## 3. Personalities (ship first, on the current app — v1.6)

Visible in days, no Electron needed, and the backend piece carries straight into v2.

- New settings (in `settings_schema.py`, validated):
  `PERSONA` = `savage` | `buddy` | `calm` (default `buddy`),
  `HUMOR_LEVEL` 0–2, `REPLY_LENGTH` short|normal|detailed, `PROACTIVE` bool,
  `BEHAVIOR_NOTES` ≤ 800 chars.
- KALKI's three personas (original names and voices):
  - **Savage** — today's `ROAST_MODE`: blunt, profane when it fits, roasts back, still useful;
    keeps the existing no-slur rule.
  - **Buddy** — warm, encouraging, celebrates wins, Hinglish-friendly.
  - **Calm** — low-key, brief, dry humour, never pushy.
- `_tone_block()` becomes `persona.prompt_block(settings)`; the same block feeds chat, voice,
  Telegram and briefing so every surface sounds the same. `ROAST_MODE=True` migrates to
  `PERSONA="savage"`.
- Voice: each persona maps to a default TTS voice/rate (user can override).
- UI: Settings → "KALKI" sheet with the five controls; onboarding gets a persona-pick step.
- Tests: prompt block per persona, migration of old config, notes length/sanitising
  (notes are user text injected into the system prompt — strip role markers, cap length).

## 4. Revised phases

| Phase | Track | Outcome | Gate |
|---|---|---|---|
| 0 | A | FastAPI sidecar + FTS5 + WS (plan already agreed) | full pytest green, listener works unchanged |
| P | A | Personas (§3) on v1.5 UI → release v1.6 | tests + manual voice check of all three |
| 1 | B | `desktop/` Electron shell: sidecar supervisor, tray, single instance, `#boot` splash, Acrylic, koffi bridge, uiohook PTT (key + Mouse4/5) | cold start < 1.2 s to first paint, 100/125/150 % DPI |
| 2 | B | Home (voice orb + chips), Ask/answers, Today, Notes, Settings rundown, onboarding, Security | keyboard-only pass, WCAG AA both themes, Playwright E2E |
| 3 | B | Notch, companion window (6 characters + orb), screen pointer | no focus stealing over fullscreen games, multi-monitor |
| 4 | A+B | SFX engine (procedural, original), AudioWorklet + Silero VAD + own "Hey KALKI" model | < 150 ms barge-in, wake-word false-trigger suite |
| 5 | A+B | Routines/automations, Code Studio, Skills reviewer, integrations | feature tests |
| 6 | release | electron-builder NSIS, signed, auto-update, locked fuses, lean sidecar | §6 checklist |
| 7 | cloud | Optional KALKI Cloud (§5) | billing + licence end-to-end in test mode |

## 5. Selling it: what a paid product needs that KALKI lacks today

1. **Code signing.** Unsigned installers hit SmartScreen walls. Use Azure Trusted Signing
   (cheap, works with electron-builder) or an OV certificate. Required before any sale.
2. **Licensing + accounts.** Local-first stays the default (no account needed for free tier).
   Paid tier unlocks via a signed licence token checked offline, refreshed online.
3. **Hosted AI (the reason to run a server).** Most buyers will not paste Groq/OpenAI keys.
   A small KALKI Cloud service: account sign-in, plan/billing webhooks, a metered AI proxy
   (chat + STT + TTS) with per-user quotas, short-lived realtime tokens, update feed, crash
   reports. Bring-your-own-key and Ollama stay available and never touch our server.
   Suggested stack: FastAPI on Fly.io or Railway, Postgres (Neon/Supabase), Clerk or Supabase
   Auth, Razorpay (India) + Stripe or Lemon Squeezy (merchant of record handles global VAT),
   Cloudflare R2 for update files, Sentry for crashes.
4. **Privacy & terms.** `PRIVACY.md`/`TERMS.md` exist — they need a rewrite for cloud features,
   data retention, and the hosted proxy. Screen/vision and voice must be opt-in and visible.
5. **Support surface.** In-app "Help & diagnostics" that bundles redacted logs (runtime_log
   already redacts secrets).

## 6. Release hardening checklist

- Electron: `contextIsolation`, `sandbox`, no `nodeIntegration`, strict CSP, typed preload only.
- Fuses in `afterPack`: RunAsNode off, NODE_OPTIONS off, `--inspect` off, ASAR integrity on,
  only-load-from-ASAR on, cookie encryption on. Verify with `@electron/fuses read` and the
  `rea` release-exposure checklist.
- No `.map` files shipped; sidecar built `--onedir` without pywebview/customtkinter/pygame.
- Sidecar listens on 127.0.0.1 only, Host + Origin checks, per-launch token, WS origin allow-list.
- Data migration from `%APPDATA%\KALKI` with backup first (db.py already does this).

## 7. Immediate next steps

1. Baseline: `.venv`, full pytest run (in progress).
2. Personas (§3) on the current app — smallest, most visible win.
3. Phase 0 backend and Phase 1 Electron shell in parallel sessions.
