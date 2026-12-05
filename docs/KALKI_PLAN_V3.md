# KALKI plan v3 (2026-12-05)

The plan from here to a paid launch. It replaces the plan sections of `KALKI_V2_PLAN.md` and
`CLAUDE_CODE_MASTER_PROMPT.md` where they disagree. Every feature listed here has to work on a
real PC, not just in a demo. If a feature can't be made reliable, it gets cut.

Status key: **Done** (shipped on `feat/pro-phase-1`), **Next** (the order we build in),
**Owner** (needs your decision or your accounts).

---

## 0. Done in this round

- **Bolt drag after a pull-out.** The drag now ends on the real mouse button, even when the global
  hook misses the release (`desktop/src/main/petDragLogic.ts`).
- **The "welcome back" roast is off by default.** It's an opt-in during setup and in Settings →
  Personality ("Welcome back line").
- **Fullscreen.** The notch and Bolt step aside while any app is fullscreen: Netflix, a game, slides.
  They come back when fullscreen ends. Setting: Settings → Companion → "Hide in fullscreen".
- **App scenes.** Switching to a known app plays a short, original intro in the notch, then it
  steps aside. Scenes so far: cinema (Netflix, Prime Video, Hotstar, VLC...), code (VS Code,
  Antigravity, Cursor...), terminal, chat (WhatsApp, Discord, Slack...), music, design, games,
  office and AI apps. Netflix in a browser tab is recognised too. The scenes are our own artwork
  in the app's colour. We can't use Netflix's (or anyone's) logo animation: that's their
  trademark, and copying it would put the store listing at risk.
- **Music.** The notch equalizer now hits on the real beat of the song (live tempo from `beat.py`),
  and the artwork glow pulses with it.
- **Apple Music kept opening.** On "auto" KALKI chose Apple Music just because it was installed.
  Every "play" then opened it, failed to press play, and fell back anyway. Auto now uses KALKI's own
  player (or Spotify if connected). Apple Music is used only when chosen, and not for 30 minutes
  after it fails to start.
- **Screen Time.** Real app names ("Microsoft Edge", not "msedge"). Store apps resolve to the real
  app instead of "ApplicationFrameHost". New categories: AI assistants (Claude, ChatGPT, KALKI),
  plus Antigravity under Coding and WhatsApp under Communication. Past "Other" time is re-sorted.
- **Notch panel.** Quick Toggles shows volume and brightness levels. The panel height now matches
  the tile grid, so the Clipboard tile isn't cut off.
- **Plans in code.** Daily limits per plan (`web/lib/plans.ts`). The plan is read from the account
  on the server, so the app can't promote itself. Every limit can be tuned with env vars, no deploy.

---

## 1. Plans and pricing (Owner: confirm the numbers)

All local features stay free forever: notch, Bolt, music control, screen time, undo, timers,
offline voice commands, clipboard, file shelf. The cloud is the part that costs money, so that's
what the plans limit.

| | **Free** | **Pro** | **Bring your own key** |
|---|---|---|---|
| Price (proposal) | ₹0 | ₹299/month or ₹2,499/year (about $4.99 / $39 abroad) | ₹0 |
| Cloud AI messages a day | 60 | 1,000 (fair use) | Unlimited, on your key |
| Voice turns a day (cloud STT/TTS) | 40 | 600 | Unlimited, on your key |
| Voices | Free neural voices | Premium voices (ElevenLabs / OpenAI) | Whatever key you add |
| Screen understanding (vision) | Counts as messages | Yes | Yes |
| Chat and memory sync across PCs | Chats only | Chats and memories | Chats only |
| Research mode, longer replies | Limited | Yes | Yes |
| Early features | No | Yes | No |

Env vars (on Vercel): `KALKI_FREE_DAILY_MESSAGES`, `KALKI_FREE_DAILY_VOICE`,
`KALKI_FREE_DAILY_TOKENS`, and the same with `KALKI_PRO_`. Defaults are in the table.

**Owner decisions:** the price, whether to add a yearly-only discount, and whether students get Pro
for less.

## 2. Free AI without the user's own key (works today, needs your keys on Vercel)

The account site already rotates across several free provider keys and skips a key while it's
rate-limited (`web/lib/cloudAi.ts`). To give every user free AI with no setup:

1. Create free API keys. More keys means more free capacity, but stay within each provider's terms:
   - Groq: console.groq.com
   - Google AI Studio (Gemini): aistudio.google.com
   - Cerebras: cloud.cerebras.ai
   - OpenRouter, free models: openrouter.ai
2. In Vercel → `kalki-account` → Settings → Environment Variables, add them comma-separated:
   - `GROQ_API_KEYS=key1,key2`
   - `GEMINI_API_KEYS=...`
   - `CEREBRAS_API_KEYS=...`
   - `OPENROUTER_API_KEYS=...`

   Never commit them.
3. Redeploy. The desktop app uses KALKI Cloud automatically when the user has no key of their own.
4. Watch usage in the admin page. Raise or lower the free limits with the env vars above.

Free provider tiers change often, so check each provider's current limits before relying on them.
When paid users arrive, add one paid key as the last fallback so Pro never hits a wall.

## 3. Payments (Next, then Owner for live keys)

1. **Razorpay (India) and Lemon Squeezy (everywhere else).** Test mode only until you approve going live.
2. **Checkout.** The Plan page in the app opens `getkalki.xyz/upgrade` in the browser (never inside
   Electron). That page creates the checkout for the signed-in account.
3. **Webhooks.** A webhook route (`/api/billing/razorpay`, `/api/billing/lemonsqueezy`) verifies
   the signature and sets `privateMetadata.kalki.plan = "pro"` with the renewal date. Cancelled or
   failed renewals go back to free at period end.
4. **In the app.** The Plan page shows the plan, today's usage and the renewal date, with Manage and
   Cancel links.
5. **Tests.** Webhook signature checks, upgrade, renewal, cancel, refund, and a replayed or forged
   webhook.

**Owner:** create the Razorpay and Lemon Squeezy accounts (KYC needs you), and give me test keys only.

## 4. Notch and animation (Next)

The bar is "premium", which means quiet and precise, not flashy:

- One motion language: spring in, glide out, nothing that loops forever unless it carries information.
- No generic gradients or glows for decoration. Colour comes from the app or the album art.
- Every animation respects reduced motion and low-end mode.

Work list:
1. **Scenes, part 2.**
   - Per-app intros for the top 30 apps people use (from Screen Time).
   - A "now watching" state for cinema that shrinks to a thin, dim line after the intro.
   - A coding state that shows the active project name (from the window title, kept on the PC).
2. **Music.**
   - Album-art-driven palette across the whole notch.
   - Smoother track-change morph, a lyric line that fades word by word.
   - A tap-and-hold scrub gesture.
3. **Bolt.**
   - Reacts to the active scene: watches the movie with you (sits still, dims), types along in code, dances to music.
4. **Polish pass.**
   - Pixel-level review of every pill state at 100%, 125% and 150% DPI, side by side with reference screenshots.

## 5. PC control that actually works (Next)

An audit of every command KALKI says it can do. Each one gets a real test on this PC (sandboxed,
side effects only where safe) and a regression test with the side effect faked:

- Volume, mute, per-app volume, brightness (laptop and DDC/CI), Bluetooth, Wi-Fi status.
- Open and close apps (Store apps included), files and folders, settings pages.
- Media: play, pause, next, seek, in Spotify, Apple Music, YouTube and the built-in player.
- Power: lock, sleep, restart, shutdown, always with a confirmation and a cancel window.
- Screenshots and screen reading, with the capture log.

Anything that fails gets fixed, or is removed from the AI's tool list so it never promises what it
can't do.

## 6. Clean the codebase to agency standard (Next)

617 tracked files today. The biggest files are `app/server.py` (9,600 lines), `Settings.tsx` (2,450),
`main/index.ts` (1,770) and `NotchWindow.tsx` (1,740).

1. **Remove what isn't used.**
   - Local leftovers: `Output/`, `build/`, `dist/`, `linux/`, `mac/`, `audit-*.txt`, `riff-build.log`.
   - Dead modules: anything no import reaches, checked with `vulture` for Python and `knip` for TypeScript.
   - Old assets.
   - Duplicate docs.
2. **Split the giants without changing behaviour.**
   - `server.py` → `commands/` (already started), `audio.py`, `system_control.py`, `tools_exec.py`.
   - `Settings.tsx` → one file per tab.
   - `NotchWindow.tsx` → `tiles/`, `pill/`, `hooks/`.
   - `main/index.ts` → `windows.ts`, `overlay.ts`, `pet.ts`, `ipc.ts`.
3. **One style.**
   - Ruff and mypy on Python, ESLint and strict TypeScript on the app.
   - Shared UI primitives instead of copied class strings.
4. **Tests stay green at every step.** Each split is its own commit: full pytest, desktop tests,
   typecheck and a sandbox run.

## 7. getkalki.xyz for marketing and SEO (Next, Owner for DNS)

Yes, the domain should do far more than sign-in. Layout:

- `getkalki.xyz` (and `www`): the marketing site. Home, features, pricing, download, changelog,
  privacy, terms, and a blog.
- `account.getkalki.xyz` (or `getkalki.xyz/account`): sign-in and billing, as today.

SEO work:
1. Fast static pages on the existing Next.js app: no layout shift, under 1 second LCP, real `next/image`.
2. A title, description and Open Graph image for every page. Sitemap, robots.txt, canonical URLs.
   Structured data for `SoftwareApplication`.
3. Search Console and Bing Webmaster Tools. Bing matters for Windows users and Copilot.
4. Content people search for: "AI assistant for Windows", "Dynamic Island for Windows",
   "voice control Windows Hindi", "desktop pet Windows". One honest page each, with a demo video.
5. A download page with the signed installer, the Microsoft Store badge and checksums.
6. Analytics that respect privacy: Vercel Analytics or Plausible, no cookie banner needed.

**Owner:** confirm the subdomain move (it changes the sign-in URL the app uses, so it ships with an
app update), connect Search Console, and approve the copy.

## 8. Order of work

1. Payments in test mode (section 3) and the upgrade page.
2. PC control audit (section 5).
3. Codebase cleanup (section 6). It goes before the big UI work, so the UI lands on clean files.
4. Notch and Bolt scenes, part 2, and the music polish (section 4).
5. Marketing site and SEO (section 7).
6. Beta with 20 to 50 users, then live payments after your yes, then launch.

Each step ends with tests green, a sandbox check, this file and the HANDBOOK updated, and a PR.
