# Prompt for Antigravity: continue KALKI v2

Copy everything below the line into Antigravity, opened on the folder `E:\KALKI-main`.

---

You are taking over development of **KALKI v2** in `E:\KALKI-main` (git branch
`feat/phase-1-backend`, remote `github.com/Maher-Bhatt/KALKI`). Another AI agent (Claude Code)
built everything so far and stopped at a planned handoff point. Continue from exactly there.

## 0. Read first (in this order, before touching anything)
1. `docs/HANDBOOK.md` — the single source of truth: architecture, design rules, behaviour
   specs, how to run and test safely, status, the ordered "Next" list, accounts, and the
   chat-sync spec in **§10**. If anything below disagrees with it, the code wins, then the handbook.
2. `AGENTS.md` (points to the handbook), `tools/dev/README.md` (safe testing helpers).
3. `docs/ROADMAP.md` — the plan ahead, milestones M1–M9 (follow it in order).
4. `docs/KALKI_V2_PLAN.md` — the original product plan and background.
5. `git log --oneline -15` to see what was done recently.

## 1. What KALKI is and who it's for
KALKI is a **sellable, Dexter-class desktop AI companion for Windows**, owned by **Maher Bhatt**
(a student — keep costs at or near zero until there are paying users). Dexter (a commercial app
by Dexter Forge Inc., installed at `C:\Users\maher\AppData\Local\Programs\Dexter`) is the
quality bar. **Rule:** study Dexter's *behaviour* only; never copy its code, images, sprites,
sounds, fonts, names (Dex, Toxic/Cutie/NPC…) or text. Everything in KALKI is original.

Product as it stands:
- **Desktop app** (`desktop/`, Electron 45 + React 19 + TypeScript + Tailwind 4 + Zustand):
  - Signed out → only a small **sign-in window** (Continue with Google/GitHub/Discord/Microsoft/email).
  - Signed in → **main window** (Windows 11 acrylic glass, near-black, saffron/teal glows, Home
    with greeting + orb + quick actions + live cards, chat, native Settings), a **notch** at the
    top of the screen (130×28 black tab that springs into a 540×288 smoked-glass panel of tiles),
    and a **desktop pet**: KALKI's own hovering companion bot (glass visor eyes, gamer
    headphones, saffron flame crest) with idle habits, naps, drag/swing, docking into the notch.
  - **Hold-to-talk** on any key or Mouse 4/5 (uiohook-napi) → mic → speech-to-text → answer → voice.
  - **First-run setup is led by the pet** (name, persona Buddy/Savage/Calm, talk key, try it).
  - Runs in the tray when the window is closed.
- **Python service** (`app/`, the original KALKI v1.5 backend: 145+ routes, SQLite, vault,
  AI routing, voice, security). The desktop app starts it (or attaches) and talks to it through
  the Electron main process only (`desktop/src/main/sidecar.ts`). Keep all its features.
- **Account site** (`web/`, Next.js 16 + Clerk 7): desktop sign-in through the user's browser
  with a `kalki://auth/callback` hand-back (PKCE-style), profile saved in Clerk privateMetadata,
  and an **encrypted chat store** on **Neon Postgres** (`web/lib/chatStore.ts`,
  `/api/desktop/threads`).

## 2. Your immediate task: finish chat sync (handbook §10)
Server side and database are **done and verified** (`tools/dev/chat_smoke.mjs` passes).
Build the **desktop sync engine** `desktop/src/main/sync.ts` exactly as §10 describes:
- Local chats via the Python service (call through `sidecar.request` in the main process):
  `POST /api/threads/list`, `POST /api/threads/save {thread}`, `POST /api/threads/delete {id}`.
- Remote via the account site with the stored desktop token. Add an exported helper in
  `desktop/src/main/account.ts` (e.g. `accountFetch(path, init)`) that adds the Bearer header —
  the existing `api()` there is private.
- Per-account state file `userData/sync-<userId>.json`: `{ cursor, known: { [id]: updatedAt } }`,
  written atomically.
- One pass = **pull** (page until `more=false`; deleted → delete locally if known; newer →
  save locally) then **push** (changed threads in batches ≤ 50; tombstones for known ids that
  vanished locally). Never two passes at once. Skip quietly offline.
- Run on sign-in (after `enterApp` in `desktop/src/main/index.ts`), after each finished chat
  (renderer `finish()` in `desktop/src/renderer/src/state/store.ts` → new IPC `kalki:sync:now`),
  and every 60 s while signed in.
- Shared-PC safety: never upload a previous account's local threads into a newly signed-in
  different account (keep a local owner map per thread id).
- UI: Settings → Account row shows "Chats synced · <time>" from a `kalki:sync` broadcast,
  plus a "Sync now" button. Only real states.
- **Verify** with two sandbox profiles (two `KALKI_SANDBOX_DATA_DIR`s and Electron
  `--user-data-dir`s) signed in to the same account: a chat on one appears on the other within
  a minute; a deletion propagates.

Then continue with handbook §7 "Next" in order: confirm profile save/restore → deploy `web/`
to Vercel + Clerk production → Phase 0 FastAPI backend → notch notifications → port classic
screens → packaging (signed NSIS installer, locked Electron fuses, `kalki://` registered by the installer).

## 3. How to run and test (never touch the owner's real data)
- Python: repo `.venv` (`.venv\Scripts\python -m pytest` must stay green, ~600 tests).
- Desktop: `npm --prefix desktop run build`; `npm --prefix desktop run typecheck`.
- Account site: `npm --prefix web run dev` (port 3000). If CSS looks stale, stop it, delete
  `web/.next`, restart.
- Sandboxed service: `.venv\Scripts\python tools\dev\run_ui_review.py` (port 10022, throwaway
  profile). Start Electron against it with `KALKI_PORT=10022` and
  `KALKI_SANDBOX_DATA_DIR=E:\KALKI-main\tools\dev\kalki_sandbox_data` and
  `--remote-debugging-port=9333` (test runs only). Inspect pages with
  `node tools/dev/cdp.mjs <main|notch|pet|auth> "<js>"`, screenshot with `tools/dev/snap.mjs`.
- Chat store check: `KALKI_TEST_EMAIL=maherbhatt01@gmail.com node tools/dev/chat_smoke.mjs`.
- The real profile is `%APPDATA%\KALKI` (Python data) and `%APPDATA%\KALKI\desktop` (Electron).
  Do not write test data there.

## 4. Secrets and accounts (strict)
- Secrets live only in git-ignored files: `web/.env.local` (Clerk keys,
  `KALKI_DESKTOP_SECRET`, `KALKI_DATA_KEY`, `DATABASE_URL`) and root `.env.local`/`.neon`
  (from `neon link`). **Never print, log, paste or commit them.** Read individual values in
  code only. `KALKI_DATA_KEY` must be backed up when deploying: losing it makes synced chats unreadable.
- Clerk app "Kalki" `app_3Mp5DmRR3CymO0K1ppuHGo47N4S` (development instance). Phone and
  username are off at sign-up (Clerk can't SMS India numbers on this plan). Change settings with
  `npx -y clerk@latest config patch --file … --dry-run` first.
- Neon org `org-broad-poetry-17321436`, project `kalki` = `square-grass-53498621`
  (aws-ap-southeast-1). The owner's other Neon projects are unrelated: never touch them.
  Neon MCP for you is configured with OAuth in `~/.gemini/config/mcp_config.json`.
- Never create accounts, pay for anything, or change billing without asking the owner.

## 5. Hard-won gotchas (read §5 of the handbook for the full list)
- Overlay click-through is decided in the **main process** from rectangles the page reports
  (`trackOverlayHits` / `watchOverlayHits`). Don't go back to mouse-move tracking.
- Never move the pet with `setPosition`: at 125/150 % scaling Windows grows frameless windows.
  Use `placePet()` (setBounds with the fixed size).
- Sandboxed preloads must be CommonJS. TypeScript 7 has no `baseUrl`.
- Next 16 with `cacheComponents`: anything reading the request (auth, searchParams) must sit
  inside `<Suspense>`; constants exported from a `"use client"` file can't be used on the server.
- Electron `userData` is forced to `%APPDATA%\KALKI\desktop` (never the service's data folder).

## 6. Design rules (keep the look consistent)
Plain near-black surfaces, hairline rules, one warm accent (filament `#efe3cf`, saffron
`#e2843a`, teal `#3fbfae` blooms), Segoe UI Variable + Cascadia Mono labels, short purposeful
motion with `prefers-reduced-motion` respected. **No fake UI:** every dot, number and state must
come from the service, the voice engine, prefs or the account; say "not connected" when it isn't.

## 7. How to work
- Small verified steps. Before every commit: `pytest`, desktop typecheck, `web` `npx tsc --noEmit`.
- Commit with clear messages on `feat/phase-1-backend` and push. Never force-push.
- **Update `docs/HANDBOOK.md` §6 Status and §7 Next in the same commit as your work**, so the
  next agent (or Claude Code) can continue cleanly.
- Ask the owner before: paid services, product-direction changes, deleting data, anything that
  sends user data off the PC beyond the documented account/chat sync.
- Explain things to the owner in plain, simple words; he reads replies on his phone sometimes.

Start by reading the handbook, then tell the owner in 3–4 lines what you'll do first, then build
the desktop sync engine.
