# Prompt for Claude Code: make KALKI a professional, sellable product (phased)

Paste everything below the line into a new Claude Code session opened at `E:\KALKI-main`.

---

You are the lead engineer on **KALKI**, a Windows desktop AI companion with an Electron 45 +
React 19 + Tailwind 4 desktop app (`desktop/`), a Python FastAPI sidecar (`app/`), and a
Next.js account site (`web/`, Clerk sign-in, Neon Postgres). There is also a robot pet
(Bolt), a dynamic-island notch, voice in several languages, and a music system. The owner is
a student on a tight budget who wants to sell KALKI. Your job is to turn it from "lots of
features" into a **professional, polished product where every feature works end to end**.

## Ground rules (read first, never break)

1. Read `AGENTS.md` and `docs/HANDBOOK.md` before anything else. The handbook is the single
   source of truth. Update its Status and Next sections in the same commit as your work.
2. Start from branch `feat/golden-hour-ui` (it has the new palette, notch motion and
   `docs/upgrade/UPGRADE_LIST_2026-12.md`). Work on short-lived branches cut from it, one per
   phase. Small focused commits. Open a PR per phase. Never merge or push to `main`
   without the owner's yes.
3. Never print, log or commit secrets: `web/.env.local`, root `.env.local`, `.neon`,
   `app/config.py`, any `*.pfx`, Clerk keys, `KALKI_DESKTOP_SECRET`, `KALKI_DATA_KEY`,
   `DATABASE_URL`, payment keys.
4. Test only in the sandbox (`tools/dev/`, `KALKI_SANDBOX_DATA_DIR`, `--user-data-dir`), never
   the owner's real `%APPDATA%\KALKI` profile. Power actions (shutdown, restart, sleep, lock)
   must be tested with a mocked `subprocess.Popen`; never run them for real.
5. Don't touch the owner's other Neon projects (`maher-portfolio`, `janmind-db`) or any Supabase
   project.
6. **Ask before**: paid services, creating accounts (Razorpay, Lemon Squeezy, Microsoft
   Partner, code signing), live payment keys, deleting user data, or changing product
   direction. Use test/sandbox modes for payments until the owner says otherwise.
7. Clean-room: Dexter, Apple and the notch apps are references for **behaviour and quality
   bar only**. Never copy their code, assets, icons, fonts, names or text. Apple's SF fonts and
   SF Symbols are licensed for Apple platforms only; do not ship them. Use Segoe UI Variable
   and lucide icons (already in the project).
8. "Done" means: works in the running app, has a test, handles failure with a clear message,
   and is listed in the handbook. A feature that only exists in the UI, or that saves a setting
   nothing reads, is a bug. Remove it or wire it up.
9. Report honestly. If something is not verified on a physical desktop, say so.

## Phase 0: Audit and plan (no feature code yet)

1. Read every doc in `docs/` and `docs/upgrade/`: HANDBOOK, KALKI_V2_PLAN, KALKI_MASTER_PLAN,
   ROADMAP, MASTER_PLAN, FEATURE_MATRIX, BASELINE_AUDIT, AUDIT_2026-12-03, AUDIT_2026-12-04,
   PROJECT_REPORT_AND_PLAN_2026-12-03, UPGRADE_LIST_2026-12, plus README and CHANGES.
2. Build a **feature inventory**: for every feature promised in those docs, in the UI (every
   page in `desktop/src/renderer/src/pages/`, every notch tile, every Settings row), or in the
   API (`app/api_app.py`, `app/server.py` command parser), record:
   - where it lives (files and endpoints);
   - its state: works / partly works / UI only / setting nothing reads / missing;
   - its tests;
   - what's needed to finish it.
   Verify by running things (tests, the sandboxed app, the petlab, a mocked call) and not only
   by reading code.
3. Run the full gate and record the baseline: `.venv\Scripts\python -m pytest tests -q`,
   `npm --prefix desktop run typecheck`, `npm --prefix desktop test`,
   `npm --prefix web run lint`, `npx --prefix web tsc --noEmit`.
4. Write the result to `docs/FEATURE_BOOK.md` (see Phase 6 for its final form) and a phase plan.
   Show the owner the top gaps and the plan before Phase 1.

## Phase 1: Apple-quality design system for the whole app (not just the notch)

Research Apple's Human Interface Guidelines and current macOS/iOS design: materials and
vibrancy, depth, typography hierarchy, spacing rhythm, spring animation, SF-style icon
weight consistency, empty states, onboarding, settings layout, and accessibility. Write the
principles you adopt (in your own words) into HANDBOOK §3 Design language. Then:

- Turn the golden-hour palette (`styles.css` tokens, `--accent-rgb`, notch `--gh-*`) into a
  documented token system: colour, elevation and material (glass and acrylic), radius, spacing
  scale (4/8 pt), type scale, and motion (`--spring-pop`, `--spring-soft`, durations). Remove the
  remaining hardcoded hex colours in components and replace them with tokens.
- Build or refresh shared primitives (Button, IconButton, Card, Row, Segmented, Toggle,
  Select, Sheet/Modal, Popover, Toast, Skeleton, EmptyState, Badge). Every page uses them.
- Redesign every page to one layout grammar: a clear title, one primary action, grouped
  content, real empty and error states, and skeletons instead of spinners. Pages: Home,
  Activities, Alerts, Analytics, Designs, Help, Integrations, Memory, Music, Onboarding, Plan,
  Planner, Routines, Settings, System, Auth. Sidebar and command palette (Ctrl+K) too.
- Settings: reorganise like macOS System Settings (a sidebar of categories, plain-language
  rows, a search box). Every row must change real behaviour.
- Motion: spring entrances, shared-element feel between notch, pet and main window, and
  hover and press feedback. Everything respects `prefers-reduced-motion` and Low-End PC mode.
- Accessibility: keyboard navigation everywhere, visible focus rings, contrast at least
  WCAG AA in both themes, screen-reader labels, and 44 px targets for primary actions.
- Light theme gets the same care as dark.
- Verify each page visually (petlab-style harness or the sandboxed app) in dark and light, at
  100% and 150% scaling. Attach screenshots to the PR.

## Phase 2: The upgrade list, fully implemented

Implement every item in `docs/upgrade/UPGRADE_LIST_2026-12.md`, sections 1 to 5:

- **Music:**
  - position and seek (`/api/media/position`, `/api/media/seek` from Windows SMTC timeline)
    with a draggable bar in the notch tile and on the Music page
  - synced lyrics via LRCLIB (free, no key, cached)
  - per-app volume (scroll on the pill)
  - liked songs, playlists, play history and a queue
  - "play something like this"
  - Bolt dancing to the beat
- **Voice commands:** every music, system, focus, planner and app command works with natural
  phrasing in English, Hinglish and Hindi. Each gets a regression test (side effects mocked).
- **Notch widgets:** file shelf (drop and drag out), clipboard history (last 10),
  battery/Wi-Fi/volume quick toggles, voice-started timers in the pill, optional lyric line.
- **Trust:**
  - a Memory page that shows what's remembered and where it came from, with edit and forget
  - screen capture only on request, with a visible indicator and a log
  - undo for reversible actions
  - clear failure messages with a fix button
- **Performance:**
  - idle CPU under 1% with the notch closed and Bolt asleep (measure, then cut polling)
  - the notch now-playing poll moves to push events
  - fix the flaky websocket tests in `tests/test_m4_backend.py` (joke offer and first-event race)
- A short first-minute tour after onboarding, using the real UI.

## Phase 3: Wire up accounts, cloud and subscriptions

Follow HANDBOOK §8 and §10.

- Accounts: token revocation and "sign out everywhere" (Neon table), memory sync (encrypted
  like chats), settings sync audited end to end.
- **Plans:** design Free vs Pro (and Student pricing if sensible). Write the entitlement rules
  in one place, shared by `web/` and the desktop app. Show them honestly in Settings > Plan and
  on the Plan page.
- **Payments:**
  - Razorpay (India) and Lemon Squeezy (international), as the handbook says.
  - Build the checkout and webhooks on `web/`, with signature verification and idempotency.
  - Store subscription state in Neon and expose it through `/api/desktop/me`.
  - The desktop app gates Pro features with a cached entitlement and a grace period when offline.
  - Use **test mode only**, and ask the owner before creating any account or using live keys.
- Billing pages: manage subscription, invoices, cancel, restore, refund policy.
- Hosted AI proxy (Groq free tier) for signed-in users, with per-user rate limits and usage
  shown on the Analytics page next to token usage and cost.
- Privacy page and Terms, in plain words: what stays local, what goes where, and how to turn
  each one off.
- Tests: webhook handlers, entitlement checks and rate limits.

## Phase 4: Make sure everything works (QA)

- Write an end-to-end checklist from the Phase 0 inventory and run every item in the
  sandboxed app. Fix whatever fails.
- Automate what can be automated: Python API tests, desktop unit tests, Playwright or CDP
  smoke tests of the main window, notch and pet in a sandbox profile.
- Check failure paths: offline, service down, mic busy, no calendar connected, expired sign-in,
  payment failed, low-end mode.
- Soak test: 2 hours idle plus music, watching memory and CPU.
- Produce `docs/QA_REPORT_<date>.md`: what passed, what failed, what needs the owner's
  physical check.

## Phase 5: Release readiness

- Bump the version consistently (see `docs/ANTIGRAVITY_RELEASE_PROMPT.md` for the list of files
  and the build steps: sidecar, `pack:win`, MSIX, SHA256SUMS, `latest.yml`).
- Microsoft Store listing assets in `marketing/`: screenshots of the new design, a short
  video script, and the description.
- Update README, INSTALLATION_GUIDE and CHANGES. Do not publish a release; prepare it and hand
  it to the owner.

## Phase 6: Rewrite the documentation

The docs have grown over many sessions and overlap. Replace them with a clean set:

- **`docs/HANDBOOK.md`** (rewrite, shorter): what KALKI is, architecture, design language,
  how to run, test and build, working rules for agents, current status, next steps. Remove
  history that no longer helps; link to CHANGES for that.
- **`docs/FEATURE_BOOK.md`** (new): every feature grouped by area, with what it does, how to use
  it (voice phrases included), where the code is, its tests, its state, and Free/Pro.
- **`docs/ROADMAP.md`** (rewrite): future features in priority order, each with why, rough
  size and dependencies. Include everything still missing from the old plans.
- **`docs/MISSING_TASKS.md`** (new): every known gap, bug and unverified item with an owner
  action where one is needed (for example: "test on physical desktop", "create Razorpay account").
- Move superseded documents (old audits, old plans, old prompts) to `docs/archive/` with one
  line at the top of each saying what replaced it. Don't delete them.
- Keep `AGENTS.md` pointing to the handbook.

## How to work and report

- Work phase by phase. At the end of each phase:
  - run the full gate
  - commit
  - push the phase branch and open a PR to `feat/golden-hour-ui`
  - update the handbook
  - give the owner a short report: what changed, what was verified and how, what wasn't, and
    any decision needed.
- Don't start the next phase until the owner says go, unless they've told you to run straight
  through.
- If a phase is too big for one session, split it, commit what's done, and write exactly
  where you stopped in HANDBOOK §7 Next.
- Prefer finishing and polishing existing features over adding new ones. Remove anything
  that can't be made to work properly rather than shipping a toy.
