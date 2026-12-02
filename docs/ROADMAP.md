# KALKI v2 Roadmap — from today to a product people pay for

Written 2026-11-30. Order matters: each milestone builds on the one before. Keep costs at or
near zero until people pay (the owner is a student). Details of what exists today are in
`docs/HANDBOOK.md`; this file is the plan ahead. Agents: when a milestone is done, mark it
here and update the handbook's Status/Next in the same commit.

Legend — **Owner:** things only Maher can do (accounts, payments, legal, signing in).
**Done when:** the check that proves it.

---

## M1 · Harden accounts and chat sync (done 2026-11-30)
- [x] Shared-PC privacy: the chat list shows only the signed-in account's chats (use the sync
  owner map; unowned legacy chats go to the first account that claims them, with a notice).
- [x] Sync performance: a lightweight local "ids + updatedAt" list (or `changedSince`) in the
  Python service; fetch full threads only when changed.
- [x] Edit-and-resend: `/api/threads/save` gets a "replace messages" mode so truncation syncs;
  pytest for it.
- [x] Sign-out on this PC clears the local chat list view and pauses sync cleanly.
- [x] **Owner:** finish the pet setup, sign out, sign in again (profile restore test).
- **Done when:** two-profile sandbox test passes for create, edit-and-resend, delete and a
  second account on the same PC (verified); profile restore confirmed; all checks green.

## M2 · Put accounts online (done 2026-11-30)
- [x] Deploy `web/` to **Vercel** (free) — live at `https://www.getkalki.xyz` (`getkalki.xyz` redirects 308 → `www.getkalki.xyz`).
- [x] Clerk **production** instance on `getkalki.xyz`; own OAuth apps for Google and GitHub (free tier allows up to 3 social providers; Discord/Microsoft left off in `AuthWindow.tsx` for now).
- [x] Set all env vars on Vercel (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `KALKI_DESKTOP_SECRET`, `KALKI_DATA_KEY`, `DATABASE_URL`). `KALKI_DATA_KEY` and `KALKI_DESKTOP_SECRET` backed up by owner.
- [x] `ACCOUNT_URL` for packaged builds points at `https://www.getkalki.xyz`.
- [x] Basic protection on `/api/desktop/*`: fixed-window rate limits per user/IP backed by Neon (`web/lib/rateLimit.ts`), request size limits already exist.
- [x] **Owner:** created the Vercel project, bought `getkalki.xyz`, registered Google + GitHub OAuth apps, switched Clerk to Production, verified live Google sign-in.
- [x] **Done when:** desktop app signed in against `https://www.getkalki.xyz`, restored profile, and synced chats to Neon.

## M3 · Hosted AI — "no API keys needed" (done 2026-11-30)
- [x] Account-site endpoint `/api/desktop/ai/chat` (streaming) that calls a cheap provider
  (Groq free/low-cost tier first; Gemini Flash as fallback). Server holds the provider keys
  (supports comma-separated `GROQ_API_KEYS`/`GROQ_API_KEY` and `GEMINI_API_KEYS`/`GEMINI_API_KEY`).
- [x] Per-user daily quotas in Neon (`kalki_daily_usage`: messages, voice turns, tokens),
  enforced server-side; clear "limit reached" message in the app.
- [x] Python service: a new provider "KALKI Cloud" (`app/cloud_ai.py`) used automatically when
  the user has no own key; own keys and Ollama keep working and never touch our server.
- [x] Same for speech: hosted Whisper (`/api/desktop/ai/transcribe`) and TTS fallback
  (`/api/desktop/ai/tts`), metered.
- [x] **Owner:** saved `GROQ_API_KEY` / `GEMINI_API_KEY` in Vercel env vars and merged to `main`.
- [x] **Done when:** verified live against `https://www.getkalki.xyz` with zero local keys
  (streamed chat, hosted Whisper STT, and daily quota stop at 30 messages / 20 voice turns).

## M4 · Backend modernisation (done 2026-12-01)
- [x] FastAPI sidecar replacing `server.py`'s `http.server` (`app/api_app.py`), same
  Host/Origin/token security contract, in-memory legacy bridge (`dispatch_legacy_http`) for
  unported routes, and single-OS-thread streaming (`run_chat_turn` keeps `tool_policy` taint
  state and `_tool_cards` on one thread).
- [x] `/ws/events` replaces the 1.5 s `/api/status` polling across desktop windows (`sidecar.ts`
  WebSocket client → `kalki:event` IPC → `store.ts`); `/ws/voice` streams voice turns end to end
  in `voiceEngine.ts` with mid-turn `stop` cancellation.
- [x] SQLite FTS5 search (`db.py` migration 6 + `app/search_fts.py`) across chats (`threads_fts`,
  `thread_messages_fts`) and notes (`notes_fts`), plus RAM-only decrypted search for `memories`
  (never indexed in plaintext).
- [x] **Done when:** full pytest green (`616 passed`), desktop builds and runs without 1.5 s
  polling (`npm --prefix desktop run typecheck` + `build`), live Electron CDP `/ws/events` & FTS5
  `/api/search/all` verified against the sandboxed FastAPI sidecar.

## M5 · Finish the desktop app (done 2026-12-01)
- [x] Port core screens into the new app: Planner (Today briefing, tasks, reminders, calendar,
  Notes with tags/search/export), Memory, Integrations (native Email, Spotify, GitHub, Google Calendar),
  Routines (create & delete), Music (queue `next`/`prev`, playlist URL & screenshot import),
  System & Security (Workbench telemetry/processes + antivirus scanner + approvals), tabbed Settings
  (General, AI & Keys vault editor + model/TTS routes + backups/reset, Companion modes, Alerts, Account).
- [x] Notch: coalesced notifications (bursts within 6 s), inline approvals (approve/deny without
  leaving your app), customizable tile deck, screen-share hiding (`setContentProtection`), focus
  and music controls + resting live music pill.
- [x] Command palette (`Ctrl+K` / `/api/search/all`), Back/Forward keyboard navigation, and Light/Dark themes.
- [x] Voice, Sync & Screen intelligence: RMS-normalized compressed TTS + sentence-streamed playback,
  local speech-band gate, encrypted Neon memory sync, conversational voice onboarding, multi-action
  agent orchestration (`music` + `companion` + `focus` + `screen`).
- [x] Zero remaining `openClassic` links across the desktop UI.

## M6 · Pet and notch polish (core implemented — awaiting owner multi-day soak)
- [x] Sound governor (quiet hours schedule, per-minute alert/SFX rate cap, Windows
  `SHQueryUserNotificationState` fullscreen/call DND detection).
- [x] Low-latency voice turnaround (compound greeting fast-path, binary `/api/voice/speak_raw`, warm mic standby, streamed tool calls).
- [x] Interactive Screen Guide & multi-monitor pointer overlay (`?win=pointer`, `[ymin, xmin, ymax, xmax]` UI grounding, `uiohook` click-to-advance) plus expanded pet reactions (`dash`/`point`/`inspect`/`nod`).
- [ ] Full multi-monitor soak, physical `LockWorkStation()` screen-lock unlock verification, and fullscreen-game safety check on physical hardware (multi-DPI 125%/150% layout check, Cinema Quiet guard, and Playwright Notch/Glitch captures passed headless).
- **Done when:** a week of daily use with no focus stealing, no stuck overlays, no drift.

## M7 · Packaging and updates (`v2.0.0-beta.9` pre-release; commercial signing deferred to M9)
- [x] `electron-builder` NSIS `.exe` + `.msi` Windows x64 installers; lean PyInstaller `--onedir`
  multi-EXE Python sidecar (`KALKI_Server.exe` + `KALKI_Listener.exe`) bundled with per-user
  `%APPDATA%\KALKI` runtime isolation.
- [x] Installer registers `kalki://`, desktop/start-menu shortcuts, clean uninstall.
- [x] Electron fuses locked (`RunAsNode` off, `NODE_OPTIONS` off, inspect off, ASAR integrity on,
  only-load-from-ASAR on, cookie encryption on); `SOURCE_MAPS=0` verified inside `app.asar`.
- [x] Auto-update via GitHub Releases (`electron-updater` with `allowPrerelease` + sidebar/Settings UI
  and `v2.0.0-beta.9` pre-release), KALKI v2.0 Obsidian & Ember Ecosystem, and Beta 9 upgrades
  (symbol-only `32×32` squircle icon across Desktop/Web/Marketing/Store, glTF 2.0 3D Sentinel & 8-pose
  animation atlas, opt-in Companion Rage Lock with privacy-first canvas glitch & `LockWorkStation()`,
  confidence-scored 12-tile Notch & Cinema Quiet, offline hybrid RRF memory + encrypted
  `simple_memories` migration, `Electronic DSP` studio voice chain, synced thread continuity,
  Closed-Beta disclosures, and Redacted Diagnostics preview).
- [x] Crash reporting (opt-in redacted local reports in `%APPDATA%\KALKI\desktop\crashes` +
  `KALKI_SENTRY_DSN` Sentry envelope transport when opted in, default off).
- [ ] Code signing: Azure Trusted Signing (~$10/month) **only once selling**; until then accept
  SmartScreen warnings for beta testers.
- **Done when:** a fresh Windows PC installs `v2.0.0-beta.1`, signs in, syncs, and pulls subsequent
  beta updates cleanly.

## M8 · Plans and payments
- Free vs Pro (e.g. Pro: higher AI quota, chat/memory sync across PCs, premium voices, more
  pet characters). Decide prices with the owner.
- Razorpay (India) and Lemon Squeezy (international, handles tax) checkout pages on the
  account site; webhooks write the plan to Neon + Clerk metadata; entitlements enforced
  server-side.
- Settings → Plan & billing in the app; pricing page on the site.
- **Owner:** create Razorpay and Lemon Squeezy accounts (KYC), approve prices.
- **Done when:** a test payment upgrades an account and raises its quota; cancel downgrades it.

## M9 · Launch
- Landing page with download, screenshots, privacy and terms rewritten for cloud sync and
  hosted AI (plain language), support/feedback form.
- Legal: a lawyer reviews Dexter's EULA against how it was studied (behaviour only).
- Closed beta (10–30 users), opt-in analytics, fix what they hit, then public launch.
- **Done when:** beta users stay a week and pay.

## Later
- Optional end-to-end encryption for chats with a user passphrase.
- macOS build. A phone companion app.
- Skills/plugins marketplace, more pet characters, themes.
