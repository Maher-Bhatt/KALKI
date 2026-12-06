# KALKI 2.3: Reels, Store and LinkedIn kit

A fast cut built from real KALKI footage. Every screen, scene, notch state and pet comes from the app itself,
recorded frame by frame in the petlab preview with sample data. No AI-generated UI, no stock footage and no
licensed music.

The edit runs at **120 BPM**: one beat is 0.5 s, and every cut, word and zoom lands on a beat.

| Time | Beats | Shot |
| --- | --- | --- |
| 0–2 s | 0–3 | Hook: "YOUR PC IS BORING." one word per beat, then a glitch |
| 2–4 s | 4–7 | Drop: "NOT ANYMORE." Bolt drops in shredding, the scene flips on every beat, "MEET KALKI" |
| 4–8 s | 8–15 | Voice: hold a key, just talk, "awaaz 40 kar do" (English, Hinglish, Hindi), the notch listens and answers |
| 8–12 s | 16–23 | Notch: "LOOK UP." it opens, then punch-zooms on music and lyrics, the focus timer and one-tap modes |
| 12–18 s | 24–35 | 12 live scenes, one per beat, counting 01 to 12 with their plan |
| 18–22 s | 36–43 | Pets: the crew piles in one per beat, "it dances to your music" |
| 22–24 s | 44–47 | Pet moments: shreds, says hi, naps, hypes you up |
| 24–28 s | 48–55 | Planner, Settings, Routines, Music, Shield, Designs, Chat, Plan: one page per beat |
| 28–32 s | 56–63 | Logo, "Your desktop, alive.", call to action |

## What's here

| Folder | File | Size | Use |
| --- | --- | --- | --- |
| instagram | `reel.mp4` | 1080×1920, 32 s, original score | Reel |
| instagram | `reel-silent-for-trending-audio.mp4` | 1080×1920, 32 s, no audio | Reel with a trending sound (below) |
| instagram | `story.mp4` | 1080×1920, 15 s | Story, add a link sticker to getkalki.xyz |
| instagram | `story.png` | 1080×1920 | Still Story |
| instagram | `post-carousel-1…5.png` | 1080×1350 (4:5) | Carousel post, in order |
| microsoft-store | `trailer.mp4` | 1920×1080, 32 s, original score | Store trailer |
| microsoft-store | `trailer-thumbnail.png` | 1920×1080 | Trailer thumbnail |
| microsoft-store | `screenshot-1…6.png` | 1920×1080 | Store screenshots: voice, notch, scenes, pets, planner, Shield |
| linkedin | `video.mp4` | 1920×1080, 32 s | Video post |
| linkedin | `post-image.png` | 1200×627 | Link or image post |

## Using a trending sound on Instagram

Upload `reel-silent-for-trending-audio.mp4` and pick the sound in Instagram's audio picker, so the music is
licensed through Instagram. Pick a sound **around 120 BPM** (or 60 or 240). Set its start so the drop lands at
**2.0 s**, where Bolt drops in after "BORING.". The cuts then fall on the beat. Business accounts only get
Instagram's commercial sound library; if a trending song isn't offered, use `reel.mp4` with its own score.

The POV, Vibe and Day reels have silent versions too. They're cut at 120 BPM from 0.0 s, so start the sound on a
downbeat.

The original score (in `reel.mp4`, `story.mp4`, `trailer.mp4` and `video.mp4`) was synthesised for this kit by
`source/score.py`. It's ours, so it's safe for the Store and LinkedIn.

## Captions

**Instagram Reel**
Your PC is boring. Not anymore. 🎧
Hold a key and talk (Hinglish works too), music and timers in the notch, 12 live scenes and a pet that dances to
your music. KALKI is free for Windows 10 and 11: link in bio.
#KALKI #WindowsApps #DesktopSetup #PCSetup #Productivity #DeskSetup #IndieDev

**Instagram carousel**
5 things your Windows PC can do with KALKI. Swipe →
Which scene are you picking? 👇 Free at getkalki.xyz
#KALKI #Windows11 #PCSetup #DesktopPet #Productivity

**LinkedIn**
I built KALKI because Windows deserves an assistant with some personality.
Hold a key and talk, in English, Hinglish or Hindi. Music, focus timers and quick modes sit in a notch at the top
of the screen. Planner, routines and Shield security checks run on your PC. And yes, there's a desktop pet that
dances to your music.
32 seconds of the real app, no mockups. Free for Windows 10 and 11: https://www.getkalki.xyz

**Microsoft Store trailer title:** Meet KALKI
**Screenshot captions:** Hold a key. Just talk. · Everything at the top edge. · 12 live scenes. · A pet with moves. · Plan your day. · Stay safe.

## Three more edits, each with a different idea

Each edit comes in three sizes from the same timeline: Instagram (9:16), Microsoft Store (16:9) and LinkedIn
(4:5). Each has its own original score at 120 BPM.

| # | Edit | Length | Idea | Hook (first second) | What makes people stay or share |
| --- | --- | --- | --- | --- | --- |
| 2 | **POV** | 28 s | Listicle with an open loop | "POV: your PC after you install one app. 5 things it does now. Wait for #5." | Numbered items keep people counting; #5 (the pets) is held back to the end; it ends on "Which pet are you?" to get comments |
| 3 | **Vibe** | 24 s | Your desktop vs mine, then a game | Split screen: a plain grey desktop vs KALKI with Bolt walking in. "Want the glow-up?" | "Pause on your vibe" scene roulette gets pauses and replays; "Comment your combo, like 7 + B" asks for a comment |
| 4 | **A day with KALKI** | 55 s | What it does *for you*, not a feature list | "Your PC can do a lot. So why are you doing everything?" | Seven real moments of a day, each with a problem, what you say, the real screen and the result. Ends: "KALKI doesn't add to your day. It takes things off it." |

The seven moments in edit 4: 8:00 "Brief me." (home cards) · 9:30 "Focus for 25 minutes." (focus timer) ·
11:00 "Remind me to call Riya." (planner) · 1:30 PM "Is this link safe?" (Shield link scan) · 4:00 "What's
the weather?" (voice answer in the notch) · 7:00 PM music in the notch and a dancing pet · 11:30 PM you step
away and the pet naps.

| Folder | Files |
| --- | --- |
| instagram | `reel-2-pov.mp4`, `reel-3-vibe.mp4`, `reel-4-day.mp4`, and a `-silent-for-trending-audio` version of each |
| microsoft-store | `trailer-2-pov.mp4`, `trailer-3-vibe.mp4`, `trailer-4-day.mp4` (1920×1080) |
| linkedin | `video-2-pov.mp4`, `video-3-vibe.mp4`, `video-4-day.mp4` (1080×1350, 4:5 takes more of the feed) |

**Covers:** `instagram/reel-N-*-cover.png`, `linkedin/video-N-*-cover.png` and
`microsoft-store/trailer-N-*-thumbnail.png` for each new video.

**Microsoft Store art and screenshots:** `microsoft-store/poster-art-2x3.png`, `box-art-1x1.png`,
`super-hero-art-16x9.png` (no text, as the Store requires), `app-tile-icon-300.png` and the text-free
`store-screenshots-clean/`. Everything to change on the Store listing is in `MICROSOFT_STORE_UPDATE.md`.

**Stories:** share each reel to your Story and add a link sticker to getkalki.xyz. `story.mp4` from the first
kit is still the 15 s Story cut.

**Which goes where:** POV and Vibe are made for Reels. A Day with KALKI is the best fit for LinkedIn and the
Store, where people watch longer and want to know what it does for them. On Reels, post it as the third one,
after the short ones have brought people in.

### What the research said, and how the edits use it

- **Win the first second, with words on screen.** The hook has to land in the first 1–3 s, and many people
  watch with the sound off. So every edit has a full sentence on screen at frame 0, and every line is burned
  in. ([Hootsuite](https://www.hootsuite.com/instagram-reels),
  [smmnut](https://smmnut.com/blog/hook-style-affects-watch-time),
  [Opus](https://www.opus.pro/blog/linkedin-video-caption-subtitle-best-practices))
- **Watch time, sends and comments drive reach.** Instagram's head has said watch time, likes per reach and
  sends per reach are its top signals. Open loops ("Wait for #5"), a pause-and-pick game and a comment prompt
  at the end are aimed at those. ([Creatorflow](https://creatorflow.so/blog/instagram-algorithm),
  [viral.app](https://viral.app/blog/insights/tiktok-hooks-vs-instagram-hooks))
- **Formats that travel:** POV framing, numbered lists, before and after, and "comment yours" games.
  ([dev.to: 5 viral script formats](https://dev.to/justincryptov))
- **LinkedIn wants longer, captioned, vertical.** 30–90 s vertical or 4:5 videos with captions burned in, so
  edit 4 runs 55 s and the LinkedIn versions are 4:5. ([Sprout Social](https://sproutsocial.com/insights/linkedin-video/),
  Kapwing's LinkedIn video size guide)
- **Show the benefit, not the feature.** The first kit lists tools; edit 4 shows what each one takes off your
  day, as the brief asked.

### Captions

**POV (Reel)**
POV: you installed one app and your PC got a personality 👀 Wait for #5.
Which pet are you? Comment 👇 Free for Windows: link in bio.
#KALKI #PCSetup #Windows11 #DeskSetup #DesktopPet

**Vibe (Reel)**
Your desktop vs mine. Pause on your vibe, then pick a pet.
Comment your combo (like 7 + B) 👇 Free for Windows 10 and 11, link in bio.
#KALKI #DesktopSetup #PCSetup #Aesthetic #Windows11

**A day with KALKI (LinkedIn)**
Your PC can do a lot, so why are you still doing everything yourself?
I made a short film of one day with KALKI: a morning brief, a focus timer, a reminder from one sentence, a link
check before you click, a quick question answered out loud, and music when the day's done. Real app, sample
data, no mockups.
Which moment would save you the most time? Free for Windows 10 and 11: https://www.getkalki.xyz

**A day with KALKI (Store trailer title):** A day with KALKI

## Honest-use notes

- The footage uses sample data (name "Maher", an example song in the player, a sample task list). The app
  shows the user's own data.
- Live scenes and some pets need Pro or Ultra. The scene countdown shows each scene's plan, and the end card
  says so.
- Before you submit to the Store, check that the screens match the build you're submitting.

## Optional AI hook clips

`SEEDANCE_PROMPTS.md` has prompts for Higgsfield (Seedance 2.5) B-roll for the first two seconds only. KALKI's
own screens always stay real footage.

## Rebuild

1. Start the petlab preview (`npm --prefix desktop run petlab`, port 10060) and a headless Edge with
   `--remote-debugging-port=9344`.
2. `node source/capture.mjs`: real captures into `captures/` (virtual time, 30 fps, 1.5× to 2× scale).
3. Scores: `python source/score.py captures/audio/score-reel.wav reel` and
   `python source/score.py captures/audio/score-story.wav story` (needs numpy and scipy). The new edits use
   the plans `pov`, `vibe` and `help` (written to `score-pov.wav`, `score-vibe.wav`, `score-help.wav`).
   `node source/capture.mjs pets2 shield` adds the walking and reaction pets and the Shield link page.
4. `cd studio && npm install && node render.mjs stills && node render.mjs videos`. This uses
   [Remotion](https://www.remotion.dev), which is free for individuals and companies of up to 3 people.
5. `bash source/finish.sh`: loudness to −14 LUFS and fast start.

To preview and tweak the edit live: `cd studio && npx remotion studio src/index.ts`.
