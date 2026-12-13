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

## 1. Plans and pricing (Done in code, 2026-12-05)

Owner decision: three plans, no "bring your own key" (the AI key fields are gone from Settings;
the cloud is how everyone gets AI). Local features stay free forever: notch, Bolt, music control,
screen time, undo, timers, offline voice commands, clipboard, file shelf.

| | **Free** | **Pro** | **Ultra** |
|---|---|---|---|
| Price in India (UPI, cards) | ₹0 | ₹299/month or ₹2,999/year | ₹799/month or ₹7,999/year |
| Price elsewhere (cards, USD) | $0 | $6.99/month or $69.99/year | $24.99/month or $249.99/year |
| Cloud AI messages a day | 40 | 400 | 1,500 |
| Voice turns a day (cloud STT/TTS) | 20 | 200 | 800 |
| Tokens a day | 100k | 1M | 4M |
| Voices | Free neural voices | Premium voices | Premium voices |
| Sync | Chats | Chats and memories | Chats and memories |
| Extras | | Screen understanding, research mode | Most capable models first, early features |

Limits and copy live in `web/lib/billing/core.ts`. Each limit can be changed on Vercel without a
deploy: `KALKI_FREE_DAILY_MESSAGES`, `_VOICE`, `_TOKENS`, and the same for `KALKI_PRO_` and `KALKI_ULTRA_`.

## 2. Free AI for everyone (needs your keys on Vercel)

The account site rotates across several free provider keys and skips a key while it's
rate-limited (`web/lib/cloudAi.ts`). Users never see or add a key.

1. Create free API keys: Groq (console.groq.com), Google AI Studio (aistudio.google.com),
   Cerebras (cloud.cerebras.ai), OpenRouter free models (openrouter.ai). Stay within each provider's terms.
2. Vercel → `kalki-account` → Settings → Environment Variables, comma-separated:
   `GROQ_API_KEYS=key1,key2`, `GEMINI_API_KEYS=...`, `CEREBRAS_API_KEYS=...`, `OPENROUTER_API_KEYS=...`.
   Never commit them.
3. Redeploy. Once paid users arrive, add one paid key as the last fallback so Pro and Ultra never hit a wall.

## 3. Payments (Done in code, test mode; Owner for the account)

**India: Razorpay subscriptions** (UPI, cards, netbanking, auto-renew).

- Upgrade page: `getkalki.xyz/upgrade` (`web/app/upgrade/`). The app's Plan page opens it in the
  browser; payment never happens inside Electron.
- `POST /api/billing/razorpay/subscribe` creates the subscription for the signed-in account (the
  account id goes into the subscription notes). `POST /api/billing/razorpay/verify` checks
  Checkout's signature, then reads the subscription from Razorpay itself and unlocks the plan at once.
- `POST /api/billing/razorpay/webhook` checks the signature on the raw body and applies every
  `subscription.*` event. Older or replayed events can't undo newer ones. A failed renewal keeps
  the plan for 3 days of retries, a halted one drops to Free, and a cancelled one lasts to the end of the paid period.
- `POST /api/billing/cancel` cancels at the end of the period. `GET /api/billing/status` feeds the page.
- The plan is stored in Clerk `privateMetadata.kalkiBilling`, apart from the profile the app writes, so
  the app can never set its own plan.
- Live keys (`rzp_live_...`) are refused unless `KALKI_BILLING_LIVE=1`.
- Tests: `npm --prefix web test` (signatures, replay, cancel, halt, grace, forged owner).

**To switch it on (Owner):**
1. Create the Razorpay account (KYC is yours) and stay in Test Mode.
2. Dashboard → Subscriptions → Plans: create Pro monthly ₹299, Pro yearly ₹2,999, Ultra monthly ₹799, Ultra yearly ₹7,999.
3. Dashboard → Webhooks: URL `https://getkalki.xyz/api/billing/razorpay/webhook`, events `subscription.*`, and a secret.
4. Add these on Vercel: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_PRO_MONTHLY`,
   `RAZORPAY_PLAN_PRO_YEARLY`, `RAZORPAY_PLAN_ULTRA_MONTHLY`, `RAZORPAY_PLAN_ULTRA_YEARLY`.
5. Buy each plan with Razorpay's test cards and UPI, then go live after your yes.

**International: Razorpay in US dollars, by card.** Every plan has the same features in every country;
only the price changes. The page picks rupees for visitors in India and dollars elsewhere (Vercel's
`x-vercel-ip-country`), and buyers can switch. Razorpay settles dollar payments to you in rupees.
To open it: ask Razorpay to enable international payments (and international card subscriptions),
then create the four dollar plans and add their ids as `RAZORPAY_PLAN_PRO_MONTHLY_USD`,
`RAZORPAY_PLAN_PRO_YEARLY_USD`, `RAZORPAY_PLAN_ULTRA_MONTHLY_USD`, `RAZORPAY_PLAN_ULTRA_YEARLY_USD`.
A currency's buttons switch on by themselves once all four of its plans are set. Foreign sales tax
is yours to handle with Razorpay; Lemon Squeezy or Paddle would handle it for a higher fee if needed later.

**Not built yet:** switching plan mid-period (today: cancel, then buy the other plan when it ends),
invoices/GST receipts beyond Razorpay's own emails, and refunds (from the Razorpay dashboard).

## 4. Notch and animation (Next)

The bar is "premium", which means quiet and precise, not flashy:

- One motion language: spring in, glide out, nothing that loops forever unless it carries information.
- No generic gradients or glows for decoration. Colour comes from the app or the album art.
- Every animation respects reduced motion and low-end mode.

Done: the open panel packs its tiles with no gaps and is only as tall as its rows
(`notch/deckLayout.ts`). The default deck went from about 300 px to 226 px, and Quick Toggles
shows volume and brightness inside its buttons instead of extra rows.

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

## 5. PC control that actually works (Started)

Done: shutdown, restart, sleep and lock now run through one module (`app/power.py`) from typed
and spoken commands, the AI's tool and workflows. It uses the real `System32\shutdown.exe`, checks
Windows' answer instead of assuming success, sleeps without blocking, and understands Hinglish
and Hindi ("pc band kar do", "laptop ko sula do", "कंप्यूटर बंद करो"). Every one asks first; shutdown
counts down 20 s and "cancel the shutdown" stops it. Tests: `tests/test_power.py`.

Still to audit:

Each one gets a real test on this PC (sandboxed, side effects only where safe) and a regression test with the side effect faked:

- Volume, mute, per-app volume, brightness (laptop and DDC/CI), Bluetooth, Wi-Fi status.
- Open and close apps (Store apps included), files and folders, settings pages.
- Media: play, pause, next, seek, in Spotify, Apple Music, YouTube and the built-in player.
- Screenshots and screen reading, with the capture log.

Anything that fails gets fixed, or is removed from the AI's tool list so it never promises what it
can't do.

## 6. Clean the codebase to agency standard (Next)

617 tracked files today. The biggest files are `app/server.py` (9,600 lines), `Settings.tsx` (2,450),
`main/index.ts` (1,770) and `NotchWindow.tsx` (1,740).

1. **Remove what isn't used.**
   - Done: local leftovers (`Output/`, `build/`, `dist/`, `app/build`, `app/dist`, `linux/`, `mac/`,
     `audit-*.txt`, `riff-build.log`, about 3.2 GB of v1.5 builds) went to the Recycle Bin.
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
