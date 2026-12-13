# KALKI — Positioning, Beta & Growth Playbook

**Updated:** 13 Dec 2026 · **Budget:** `~$0` · **Team:** 1 developer
**Prerequisite Gate:** **Do NOT start public promotion (Section 4) until Phase 1, Phase 2, and the Phase 3 Reliability Gate (`≥95%` on 1,000 English/Hinglish commands + `D7 ≥ 20%`) are complete.**

---

## 1. Product Positioning & Copy Rules

### Recommended Positioning
> **Voice-first PC control for Windows, built for English, Hindi, and Hinglish speakers.**
> The Windows Notch is the visible companion. Pets and live scenes are optional delight—never the main pitch.

- **Primary Audience:** Indian college students on Windows 10/11 laptops who already speak Hinglish naturally.
- **Secondary Audience:** Windows customisers and keyboard/voice power users (`r/Windows11`, `r/desktops`).
- **Naming Rule:** Always write **KALKI** (no dots) paired with its descriptor: **`KALKI — Voice Assistant for Windows`**. Never compete for the bare keyword `"Kalki"`.

### Messaging Matrix

| Lead With (Prove It) | Support With | Keep Quiet / Remove |
|---|---|---|
| Offline hold-to-talk PC control | Top-screen Windows Notch (music, timer, next task) | Website scanner, Shodan, Vault, Image Studio |
| Hinglish & Hindi command understanding | Optional pets & scenes (off by default) | `"Savage"` swearing persona |
| Published reliability (`≥95%` on 1,000 phrasings) | Low INR price (`₹199` test), zero API keys | `"Open source"` or `"local-first"` (inaccurate) |

### Homepage Structure & Copy (`web/app/page.tsx`, Week 5)
- **H1:** *Talk to your PC. It actually listens.*
- **Subheadline:** *Hold any key and speak in English, Hindi, or Hinglish. Volume, apps, music, and reminders run offline; questions go to a fast cloud AI. Free for Windows 10 and 11.*
- **Tagline:** *Hold a key. Say it. Done.*
- **Primary CTA:** **Get it from Microsoft Store** (signed, no SmartScreen) · **Secondary CTA:** Watch a 30-second demo
- **Section Order:** Hero → 3 real unedited command clips → Offline vs. Cloud privacy table → The Notch → Install in 60s → Free vs. Pro (hide Ultra) → Make it yours (pets/scenes) → FAQ → Final CTA.

---

## 2. Phase 3 Beta & Reliability Gate (Weeks 6–9 | 18 Jan – 14 Feb 2027)

### 2.1 The 1,000-Phrasing Reliability Harness
Build an automated test dataset (`tests/fixtures/command_harness_1000.json`):
- **700 English phrasings** + **300 Hinglish/Hindi phrasings** covering volume, brightness, app launch, Spotify/YouTube playback, timers/reminders, Focus DND, and cancellable power.
- Include realistic Hinglish phrasing (`"bhai volume kam kar"`, `"Spotify pe lo-fi chala"`, `"10 minute ka timer laga"`, `"brightness 50 kar de"`, `"kal 9 baje meeting yaad dilana"`).
- **Gate:** Must reach **`≥90%`** before recruiting beyond 15 students, and **`≥95%`** before starting Phase 4 public growth.

### 2.2 50-Student Beta Recruiting (Discord)
- **Channels:** `#start-here`, `#bugs`, `#ideas`, `#wins`, `#hinglish-phrases`.
- **Pipeline:** 15 testers (own class & hackathon contacts) → +20 testers (2 partner campuses via friends) → +15 testers (`r/developersIndia` + student WhatsApp groups).
- **Offer:** **Founding Tester** badge + **6 months free Pro** + direct access to the developer.
- **Feedback Loop:** Route in-app `Report Bug` directly to `#bugs` / roadmap and publish a weekly **"You asked, we shipped"** changelog update.

---

## 3. Free Growth Channels (Priority Order — Phase 4 | Weeks 10–13)

| # | Channel | Why | First Action (Week 10+) |
|---|---|---|---|
| 1 | **Microsoft Store ASO** | Signed install, zero SmartScreen | Title `"KALKI – Voice Assistant for Windows"`, 5 screenshots, 30s real video |
| 2 | **Instagram Reels / YouTube Shorts** | Visual product; pets/notch hook viewers | 3 real screen-recorded command clips/week (hook in 2s, payoff in 5s) |
| 3 | **Campus WhatsApp & Clubs** | High trust, Hinglish-speaking Windows laptops | Live demo + Store link |
| 4 | **Hinglish Tech Creators** | Borrowed high-intent student audience | Send demo kit + free Pro keys to 10 creators (target `≥3` videos) |
| 5 | **SEO Comparison / How-To Pages** | Compounds; bypasses `"Kalki"` search clash | 1 page/week (keep existing schema & `hreflang`) |
| 6 | **Reddit (`r/Windows11`, `r/desktops`, `r/developersIndia`)** | High-intent desktop users | Honest `"I built…"` post with GIF, limits & `95%+` test result |
| 7 | **LinkedIn Build-in-Public** | Portfolio & career leverage | Weekly metric post |
| 8 | **Product Hunt** | Backlinks & launch spike | Week 12, only after `≥50` weekly actives & Reddit learnings |

---

## 4. 30-Day Public Content Sprint (Starts Week 10: Mon, 15 Feb 2027)

**Content Rules:** Real screen recordings only (no mockups); 2s hook + 5s visible result; voice is the payoff, pets/notch are the hook; never claim `"open source"`, `"local-first"`, or `"better than ChatGPT"`.
**Cadence:** Mon/Wed/Fri Short video · Tue/Thu Community/Reddit/LinkedIn · Sat SEO page · Sun (bi-weekly) Long-form build log.

| Day | Format | Hook / Topic | Execution |
|---|---|---|---|
| 1 Mon | Short | *"I control my PC with one key"* | Hold key: `"volume 20"`, `"open Chrome"`, `"play lo-fi"` |
| 2 Tue | Reddit | *"Student-built Windows voice assistant"* | Honest story, real GIF, link Store |
| 3 Wed | Short | *"Hinglish works"* | `"Bhai volume kam kar"`, `"kal ka weather"` |
| 4 Thu | Discord / WA | Beta invite & Store link | Collect Hinglish command failures |
| 5 Fri | Short | *"My desktop pet reacts to my music"* | Pet + Notch visual hook → voice command payoff |
| 6 Sat | SEO | *"Hindi voice assistant for PC"* | How-to page with real screenshots |
| 7 Sun | Long-form | Build log #1 | 5-min architecture & honest bugs fixed |
| 8 Mon | Short | *"Offline mode: pull the Wi-Fi"* | Commands still work with zero internet |
| 9 Tue | LinkedIn | Week-1 real metrics | Installs, top failure, fix shipped |
| 10 Wed | Short | *"Dynamic Island / Notch for Windows"* | Timer + music controls in the Notch |
| 11 Thu | Reddit | `r/desktops` setup post | Notch + optional scene/pet showcase |
| 12 Fri | Short | *"Copilot vs KALKI: change volume"* | Unedited side-by-side speed test |
| 13 Sat | SEO | *"Copilot alternative for Windows 11"* | Honest comparison table |
| 14 Sun | Long-form | 60-second setup tutorial | Store install → first voice command |
| 15 Mon | Short | *"Saying weird Hinglish to my PC"* | Failure & live matcher fix |
| 16 Tue | Community | *"You asked, we shipped"* #1 | Fixes from beta feedback |
| 17 Wed | Short | *"Remind me at 6, in Hinglish"* | Voice reminder + Notch Next Up |
| 18 Thu | Outreach | 10 Hinglish creator DMs | Demo kit + free Pro keys |
| 19 Fri | Short | *"Study mode: timer + music by voice"* | Focus DND + lo-fi workflow |
| 20 Sat | SEO | *"Control Spotify with voice on Windows"* | Step-by-step tutorial |
| 21 Sun | Long-form | Build log #2: cost & privacy | What stays offline vs goes to cloud |
| 22 Mon | Short | *"Keyboard shortcuts vs voice"* | Real speed race |
| 23 Tue | LinkedIn | Reliability benchmark | *"95%+ of 1,000 English & Hinglish phrasings passed"* |
| 24 Wed | Short | Tester spotlight | Real student clip (with permission) |
| 25 Thu | Reddit | *"Try to break my Hinglish voice assistant"* | Harvest missing phrases for harness |
| 26 Fri | Short | *"Optional pets for your desktop"* | Showcase + Store CTA |
| 27 Sat | SEO | *"Cortana replacement for Windows 11"* | Comparison page |
| 28 Sun | Long-form | Month-1 recap | Honest numbers, mistakes, next month |
| 29 Mon | Short | *"Top requests from 50 student testers"* | Public roadmap update |
| 30 Tue | Community | Retro & Founding Tester credits | In-app/Discord credits |

---

## 5. Weekly KPI Scorecard (Phase 3–4 Targets)

| Metric | Target |
|---|---|
| Store download → first launch | `≥70%` (`≥50%` direct EXE) |
| First successful voice command within 10 min | `≥60%` of launches |
| Retention (`D1` / `D7` / `D30`) | `40%` / `20%` / `10%` |
| Offline command success rate (1,000-phrasing harness) | `≥95%` |
| Cloud cost per DAU per day | `≤ $0.005` Free · `≤ $0.01` blended |
| Free → Paid conversion (30-day) | `2–3%` (at `₹199` Pro test) |
| Crash-free sessions | `≥99.5%` |
