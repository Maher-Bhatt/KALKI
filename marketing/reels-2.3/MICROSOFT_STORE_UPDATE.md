# Microsoft Store: everything to update for KALKI 2.3

Listing: https://apps.microsoft.com/detail/9P6HJPQZBGFQ (product ID `9P6HJPQZBGFQ`, package family
`MaherBhatt.Kalki_24tv38zydv2yg`).

**What's live today:** I read it from the Store's public catalog on 2026-12-06. The listing was last
updated **2026-11-26**, before KALKI 2.0. Almost everything on it describes the old 1.x app:
- the beige design and the mountain logo
- "Hey KALKI"
- 3D mascots called Gobi, Kittu, Byte, Draco, Nova and Kitsu
- a PowerShell terminal
- bring-your-own API keys

The app people download is 2.3, so the page doesn't match the product.

How to read this file:
- **Fix before submitting:** things that can fail certification or mislead people.
- **Partner Center, field by field:** every field, with the live value and the new value ready to paste.
- **Package:** things to change in the code or manifest before you build.
- **Files to upload:** every file, with its path.

Paths are relative to `marketing/reels-2.3/` unless they start with the repo root.

---

## 1. Fix before submitting

| # | Problem | Why it matters | What to do |
|---|---|---|---|
| 1 | **There is no "Report this response" button in the 2.x app.** The live listing and `microsoft_store/docs/Submission.md` both say every AI answer has one. The service still accepts reports (`/api/report` in `app/server.py`, written to `ai_reports.jsonl`), but nothing in `desktop/src` calls it. | Store policy 11.16 requires apps with generative AI to let users report harmful AI content, and the listing says the button exists. A tester who looks for it won't find it. | Add a report button under each AI reply in Chat and the notch chat drawer. It should post to `/api/report` with a reason and show a confirmation. Until that ships, take the button claim out of the description and the certification notes. |
| 2 | **There is no "AI can be wrong" notice near the chat box.** The 1.x certification notes describe one; I found no such text in the 2.x renderer. | Same policy. | Add one line above or below the composer, for example: "KALKI's answers are AI-generated and can be wrong. Check anything important." |
| 3 | **The description claims features that are gone or not shown in 2.x:** a "Hey KALKI" wake word, 3D mascots that follow the cursor, a PowerShell terminal and code editor, and "Gobi, Kittu, Byte, Draco, Nova, Kitsu". | Misleading descriptions are a listing policy problem, and people leave bad reviews when the app doesn't match. | Replace the description, the features and What's new with the text in section 2. |
| 4 | **The manifest says "Dynamic Island Notch".** `microsoft_store/AppxManifest.xml` has this `VisualElements` description: "…with Dynamic Island Notch, Bolt companion…". | "Dynamic Island" is Apple's trademark. | Change it to the text in section 3. |
| 5 | **The age rating may be out of date.** The live rating is ESRB **Everyone**. Since 2.4, Savage mode can swear when the user escalates (see the 2.4 notes in `docs/HANDBOOK.md`). | You have to answer the IARC questionnaire truthfully. Crude language can change the rating. | Re-take the IARC questionnaire in Partner Center. Answer yes to user-driven AI chat and to occasional crude language (opt-in mode). Accept the new rating. |
| 6 | **Paid plans aren't mentioned anywhere on the Store page.** Pro and Ultra are sold on getkalki.xyz through Razorpay. The Store shows "Free" and "HasThirdPartyIAPs: false". | People should know before installing that some scenes, pets and higher limits are paid. | Say it in the description (the text below does). Check whether Partner Center asks you to declare subscriptions sold outside the Store; if it does, declare them. |
| 7 | **The Store shows a "free trial" SKU.** The catalog lists a trial SKU and `HasFreeTrial: true`, but the app is free. | It's confusing next to "Free". | Pricing and availability → Free trial → **No free trial**. |
| 8 | **Website and support point to maherbhatt.me.** | That's your personal site, not the product site. | Website: `https://www.getkalki.xyz`. Support: `https://www.getkalki.xyz/support`. |
| 9 | **The privacy policy is an uploaded text file.** The live link goes to a `.txt` file on Microsoft's CDN. | It doesn't stay in sync with the policy on the site. | Use `https://www.getkalki.xyz/privacy`. |
| 10 | **The Security screenshots show "Unknown" for Defender.** The clean screenshots come from the petlab preview, which has no Python service, so the Defender status reads "Unknown". | It looks broken. | Before submitting, retake the System & Security screenshot in an installed 2.3 build where Defender is reported. Swap it for `screenshot-5-security.png`. |

---

## 2. Partner Center, field by field

Go to Partner Center → Apps and games → Kalki → **Update** (new submission) → Store listings →
English (United States).

Microsoft's listing-fields page returned 404 when I checked, so the limits below are from memory. Partner
Center shows a live character counter on each field; trust it over this file.

### Product name
- **Live:** Kalki
- **New:** keep **Kalki**. You reserved the name in this casing, and the app and website use KALKI.

### Description (10,000 characters max)
**Live:** the 1.x text. It covers "sovereign, privacy-first", Hey KALKI, the 3D mascots, the PowerShell
terminal, ShieldCore, BYO keys and the "Report this response" disclosure.

**New, ready to paste.** Only include the last paragraph once fix #1 has shipped.

```
KALKI is an AI assistant that lives on your Windows desktop. Hold a key, say what you need, and it answers out loud. Your music, timers and quick controls sit in a notch at the top of your screen, and a desktop pet keeps you company while you work.

WHAT IT DOES FOR YOU
• Morning, sorted: say "Brief me" and see your day in one look.
• Focus, protected: "Focus for 25 minutes" starts a timer at the top of your screen and turns on Do Not Disturb.
• Nothing forgotten: "Remind me to call Riya" becomes a task and a reminder in one sentence.
• Safer clicks: ask "Is this link safe?" and KALKI checks it before you open it.
• Hands free: ask the weather, play a song or set a timer without typing.

HOLD A KEY AND TALK
Pick a talk key (a mouse side button, F9 or your own). KALKI understands English, Hindi and Hinglish, plus Spanish, French, German and Japanese, and replies in a natural voice. Press again to interrupt.

THE NOTCH
Move your mouse to the top of the screen and it opens: now playing with live lyrics, a focus timer, your next event, PC stats, clipboard history, a file shelf and quick toggles. It steps aside for fullscreen games, movies and presentations.

DESKTOP PETS
Bolt the robot walks your screen, naps when you're away and dances to your music. Dress your pet in a hoodie, goggles, a watch and sneakers. Cat and Dog come with Pro; Fox, Bunny and Panda with Ultra.

LIVE SCENES AND THEMES
Twelve animated scenes, from Campfire Night to Deep Space, and light, dark and Windows system themes. Campfire Night and three colour palettes are free; the rest come with Pro or Ultra.

PLAN YOUR DAY
A planner for tasks, notes and reminders, routines that run on a schedule, a music studio with playlists and liked songs, and screen time that stays on your PC.

SHIELD
Microsoft Defender scans, link safety checks, a clipboard guard and a quarantine vault, explained in plain words.

FREE, WITH OPTIONAL PLANS
KALKI is free and needs no API keys: KALKI Cloud AI is built in, with 40 messages and 20 voice turns a day. Pro and Ultra add more daily AI, more pets, scenes and palettes, and premium voices. Plans are optional monthly subscriptions bought on getkalki.xyz.

YOUR DATA
Chats, notes, tasks and memories are stored on your PC. Cloud AI requests go to KALKI's servers to get an answer. Read more at getkalki.xyz/privacy.

AI NOTICE
KALKI uses generative AI. Answers can be wrong, so check anything important. Use "Report this response" under any answer to flag a harmful or wrong reply; reports are reviewed by the developer.
```

### What's new in this version (about 1,500 characters max)
**Live:** the 1.x notes (Hey KALKI, 3D mascot engine, terminal, onboarding).

**New, for a 2.3.1 package:**
```
KALKI 2.3
• Pet outfits: hoodies in 7 colours, goggles, a watch and sneakers, saved for each pet.
• Pull your pet out of the notch and it pops out reliably.
• Northern Lights, Deep Space and Sakura Dusk redrawn; your scene now plays behind the notch.
• New theme picker with live previews.
2.3.1
• The notch opens and closes reliably, even with the pet off or over it.
• The microphone is released as soon as you stop talking, so Bluetooth headsets hand back to your phone.
```

**If the package is 2.4** (the 2.4 fixes are merged on `main`), add:
```
KALKI 2.4
• "Play X on Spotify / YouTube / Apple Music" opens it in that app.
• Link safety check: lookalike sites, redirects, new domains and login forms that send elsewhere.
• A guided app tour, and release notes after each update.
```

### Product features (up to 20 lines, about 200 characters each)
**Live:** 15 lines about the 1.x app. Replace them all with:

1. Hold a key and talk: ask questions, set timers, play music or control your PC by voice
2. Understands English, Hindi and Hinglish, plus Spanish, French, German and Japanese
3. A notch at the top of your screen with music and live lyrics, a focus timer, your next event and PC stats
4. Clipboard history, a drag-and-drop file shelf and quick toggles in the notch
5. Desktop pets that walk, nap and dance to your music (Bolt is free)
6. Pet outfits: hoodies in 7 colours, goggles, a watch and sneakers
7. 12 live animated scenes and 13 colour palettes (Campfire Night and 3 palettes free)
8. Planner: tasks, notes and reminders from one quick-capture bar
9. Focus mode with Pomodoro cycles and Windows Do Not Disturb
10. Music studio with lyrics, playlists and liked songs; works with Spotify, Apple Music and YouTube
11. Routines that run on a schedule, by voice or when an app opens
12. Shield: Microsoft Defender scans, link safety checks, clipboard guard and a quarantine vault
13. Screen time that stays on your PC
14. Memories you can read, edit and delete
15. No API keys needed: KALKI Cloud AI is built in, with daily limits per plan
16. Light, dark and Windows system themes
17. Steps aside for fullscreen games, movies and presentations
18. Optional Pro and Ultra plans for more AI, pets, scenes and premium voices

### Short description
**Live:** "Sovereign privacy-first AI desktop assistant for Windows. Features hands-free "Hey KALKI" voice
interaction, interactive 3D desktop companion mascots, embedded PowerShell terminal…"

**New:**
```
An AI assistant that lives on your Windows desktop. Hold a key and talk, keep music and timers in a notch at the top of your screen, and pick a desktop pet that dances to your music.
```

### Short title, sort title, voice title
- **Short title:** KALKI (live: KALKI, so no change)
- **Voice title:** Kalki (no change)
- **Sort title:** leave empty

### Search terms (up to 7)
**Live:** not visible in the public catalog. The old guide used "AI assistant, voice control, desktop
assistant, Spotify, productivity".

**New:** `AI assistant` · `voice assistant` · `desktop assistant` · `desktop pet` · `Hinglish assistant` ·
`focus timer` · `productivity`

### Screenshots (desktop, up to 10)
**Live:** 8 screenshots of the 1.x beige UI at 3840×2160, plus a "Meet KALKI" card.

**New:** delete all 8. Upload the clean set from `microsoft-store/store-screenshots-clean/`. These are
real app screens at 2400×1500 with no added text, as Microsoft's screenshot guidance asks. Put the
captions in the caption field (200 characters max):

| # | File | Caption |
|---|---|---|
| 1 | `screenshot-1-home.png` | Your day in one look: focus timer, now playing, next event and your PC. |
| 2 | `screenshot-2-chat.png` | Ask anything. Type it, or hold your talk key and say it. |
| 3 | `screenshot-3-planner.png` | Tasks, notes and reminders from one sentence. |
| 4 | `screenshot-4-music.png` | Music studio with live lyrics, playlists and liked songs. |
| 5 | `screenshot-5-security.png` (retake it, see fix #10) | Microsoft Defender scans, link checks and a clipboard guard, in plain words. |
| 6 | `screenshot-6-routines.png` | Routines that run on a schedule, by voice or when an app opens. |
| 7 | `screenshot-7-home-northern-lights.png` | 12 live scenes, from Campfire Night to Northern Lights. Some need Pro or Ultra. |
| 8 | `screenshot-8-plans.png` | Free, Pro or Ultra. Plans are optional. |

`microsoft-store/screenshot-1…6.png` are the captioned marketing cards from the first kit. Microsoft's
guidance says screenshots shouldn't carry added marketing messages. Use those cards on the website and
social media, or use them on the Store knowing it's a risk.

Neither set shows the notch or the pets on the desktop, because those aren't part of the main window. The
trailers cover them. If you want them in screenshots too, take a 1920×1080 or larger capture of the real
desktop in a 2.3 install, with the notch open and Bolt on screen.

### Trailers (up to 15; 1920×1080 MP4; 60 s or less recommended; each needs a 1920×1080 PNG thumbnail)
**Live:** one 1.x trailer titled "Kalki".

**New, in this order:**

| Order | Video | Thumbnail | Title (255 characters max) |
|---|---|---|---|
| 1 | `microsoft-store/trailer-4-day.mp4` (55 s) | `microsoft-store/trailer-4-day-thumbnail.png` | A day with KALKI |
| 2 | `microsoft-store/trailer.mp4` (32 s) | `microsoft-store/trailer-thumbnail.png` | Meet KALKI |
| 3 | `microsoft-store/trailer-2-pov.mp4` (28 s) | `microsoft-store/trailer-2-pov-thumbnail.png` | 5 things your PC does with KALKI |
| 4 | `microsoft-store/trailer-3-vibe.mp4` (24 s) | `microsoft-store/trailer-3-vibe-thumbnail.png` | 12 scenes, 6 pets: pick your vibe |

"A day with KALKI" goes first because Store visitors want to know what the app does for them.

Two things to check:
- Every trailer and thumbnail is 1920×1080, H.264 and AAC at 48 kHz, which matches Microsoft's MP4 spec.
- Trailers only appear at the top of the listing when the 16:9 super hero art is uploaded (below). Microsoft
  says this rule applies to games, but upload the art anyway.

### Store logos
**Live:** a 2160×2160 box art and a 1440×2160 poster, both in the old beige design with the mountain logo,
plus tiles from the package.

**New:**

| Asset | File | Size | Note |
|---|---|---|---|
| 1:1 app tile icon (strongly recommended) | `microsoft-store/app-tile-icon-300.png` | 300×300 | The real K icon, from `web/app/icon.png` |
| 2:3 poster art | `microsoft-store/poster-art-2x3.png` | 1440×2160 | Logo, name and "Your desktop, alive." in the top third, Bolt below |
| 1:1 box art | `microsoft-store/box-art-1x1.png` | 2160×2160 | Logo and name in the top half, Bolt below |
| 16:9 super hero art | `microsoft-store/super-hero-art-16x9.png` | 3840×2160 | No text and no app UI, as Microsoft requires: three pets on the Neon Drive scene, bottom third kept clear |

### Additional system requirements
**Live:** minimum and recommended are both Windows 10 build 17763 or later, x64, keyboard and mouse.

**Add:**
- Minimum: Microphone (for voice); Internet connection (for KALKI Cloud AI)
- Recommended: 8 GB memory. This is a suggestion, not something I measured. Change it if you have a real number.

### Copyright and trademark info
**Live:** "© 2026 Maher Bhatt. All rights reserved." Keep it.

### Website and support
| Field | Live | New |
|---|---|---|
| Website | https://maherbhatt.me/ | https://www.getkalki.xyz |
| Support contact | https://maherbhatt.me/ | https://www.getkalki.xyz/support |
| Privacy policy | uploaded `.txt` on Microsoft's CDN | https://www.getkalki.xyz/privacy |

The public listing also shows your **postal address and phone number**. Microsoft takes them from your
account. Keep them if that's intended. If not, change what's shown under Account settings → Contact info.

### Languages
**Live:** English (United States) only. KALKI's voice also works in Hindi, Spanish, French, German and
Japanese, but the app's interface is English. Keep English only, so you don't advertise a translated
interface that doesn't exist.

---

## 3. Package (before you build the MSIX)

| Where | Now | Change to |
|---|---|---|
| `microsoft_store/AppxManifest.xml` → `Identity Version` | `2.3.1.0` | Match the build you submit (`2.4.0.0` if you ship 2.4). It must be higher than the version in the Store. |
| `AppxManifest.xml` → `Properties/Description` | "KALKI - Your intelligent AI desktop assistant." | "KALKI: an AI assistant that lives on your Windows desktop." |
| `AppxManifest.xml` → `VisualElements Description` | "KALKI v2 — AI desktop companion with offline PC commands for Windows with Dynamic Island Notch, Bolt companion, neural voice, Focus DND, music studio, and local security." | "AI assistant for Windows: hold-to-talk voice, a notch for music and timers, desktop pets, live scenes, a planner and Shield security checks." |
| `AppxManifest.xml` → `StartupTask DisplayName` | "Kalki AI Assistant" | "KALKI" (this is the name people see in Task Manager → Startup apps) |
| `microsoft_store/assets/*` (tiles, splash, Store logo) | already the K icon | No change. They match the current icon. |
| `microsoft_store/docs/Submission.md` | the 1.x listing text, BYO keys, Spotify, Shodan, "Report this response" | Point it to this file, or copy in sections 2 and 4 |
| `microsoft_store/docs/StoreChecklist.md` | the 1.x PyInstaller targets | Update it for the Electron + sidecar build |

Don't edit these in this session. Another session has uncommitted changes in `microsoft_store/AppxManifest.xml`
and the version files on `main`.

---

## 4. Certification notes (Submission options → Notes for certification)

Replace the old notes with this, and only once fix #1 has shipped:

```
KALKI is a desktop AI assistant (Electron app with a local Python service). It contains live generative AI.

How to test:
1. Start KALKI. A short setup asks for a name and a talk key; any key works (F9 is easiest).
2. Type a question in Chat (or hold the talk key and speak). KALKI answers using KALKI Cloud AI; no API keys are needed.
3. Under the answer, select "Report this response", pick a reason and submit. KALKI confirms the report and stores it for developer review.
4. The notice above the chat box says that answers are AI-generated and can be wrong.
5. Move the mouse to the top centre of the screen to open the notch. The desktop pet can be turned off in Settings.

Paid plans (Pro, Ultra) are optional subscriptions sold on https://www.getkalki.xyz; every feature needed for testing works on the free plan.
```

If chat needs a KALKI account, put a **test account** in the notes field in Partner Center. Never put it in
this file or in the repo.

---

## 5. Order of work

1. Ship the report button and the AI notice (fixes #1 and #2) in the build you'll submit.
2. Update the manifest text and version (section 3), then build and test the MSIX.
3. Retake the Security screenshot in that build (fix #10).
4. In Partner Center:
   1. upload the package
   2. paste every field from section 2
   3. upload the screenshots, trailers and logos
   4. set the URLs
   5. set Free trial to "No free trial"
   6. re-take the IARC questionnaire
   7. paste the certification notes
5. Submit. Review usually takes 1–3 business days.

## 6. Everything to upload, in one list

```
microsoft-store/store-screenshots-clean/screenshot-1-home.png
microsoft-store/store-screenshots-clean/screenshot-2-chat.png
microsoft-store/store-screenshots-clean/screenshot-3-planner.png
microsoft-store/store-screenshots-clean/screenshot-4-music.png
microsoft-store/store-screenshots-clean/screenshot-5-security.png      (retake first)
microsoft-store/store-screenshots-clean/screenshot-6-routines.png
microsoft-store/store-screenshots-clean/screenshot-7-home-northern-lights.png
microsoft-store/store-screenshots-clean/screenshot-8-plans.png
microsoft-store/trailer-4-day.mp4            + trailer-4-day-thumbnail.png
microsoft-store/trailer.mp4                  + trailer-thumbnail.png
microsoft-store/trailer-2-pov.mp4            + trailer-2-pov-thumbnail.png
microsoft-store/trailer-3-vibe.mp4           + trailer-3-vibe-thumbnail.png
microsoft-store/app-tile-icon-300.png
microsoft-store/poster-art-2x3.png
microsoft-store/box-art-1x1.png
microsoft-store/super-hero-art-16x9.png
```

All of it comes from the real app (petlab preview, sample data such as the name "Maher" and an example
song), with original music. No third-party logos or assets.
