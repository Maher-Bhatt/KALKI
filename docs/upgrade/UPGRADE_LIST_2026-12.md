# What to upgrade next (December 2026)

Research inputs: Windows "dynamic island" apps (Notchify, WinIsland, Yata Notch, Isle Notch,
DynamicWin), local-first desktop assistants (Deyana, Jarvey, KLIP, ContextPulse), and a walk
through KALKI's own pages and endpoints. Clean-room: this lists behaviours, not anyone's code.

Ordered by what a paying user will notice first. **Done** marks what shipped in this pass.

## 1. Look and feel (premium "golden hour")

- **Done.** One warm palette everywhere (champagne, gold, sun, dusk, sage, coral) on warm charcoal.
  Light theme is warm porcelain too.
- **Done.** Notch moves on spring curves: it opens with a small overshoot and folds back up with
  no bounce. Content blurs and morphs between states, and tiles spring in one after another.
- **Done.** The music pill takes its colour from the album art (WinIsland does this; it's the
  single most "premium" cue). It falls back to a soft tint per app.
- **Done.** The glow follows your voice level while KALKI listens or speaks.
- **Done.** Settings > Appearance has an accent picker that really applies. The old preset,
  colour-swatch, "motion intensity" and "filament glow" rows saved values that nothing read.
- Next: give every page the same entrance and empty state. Replace spinners with skeletons and
  make toasts consistent. Run one pass of focus rings and keyboard navigation on each page.
- Next: a short "first minute" tour after onboarding that shows the notch, Bolt and the
  talk key once, using real UI and not a slideshow.

## 2. Music (the most-used notch feature in every competitor)

- **Progress and seek.** Show elapsed/total and a draggable seek bar in the notch tile and on the
  Music page. It needs `/api/media/position` and `/api/media/seek` on top of the Windows media session
  (SMTC timeline properties).
- **Synced lyrics.** Show the current line under the title in the open notch. LRCLIB is free and
  needs no key; cache lyrics per track.
- **Volume per app** from the notch (scroll on the pill to change volume).
- **Library and queue.** "Play my liked songs", "play something like this", "add this to my
  study playlist" and "what was that song from earlier?" all need saved playlists, a play
  history, and a queue view on the Music page.
- **Voice commands, tested end to end.** Commands to cover: play/pause/next/previous, play
  <artist/song/genre>, volume up/down/to N, shuffle, repeat, like this, what's playing, and play
  the next song by this artist. Each needs a regression test with natural phrasings in English,
  Hinglish and Hindi.
- Bolt already dances while music plays. Next: make the dance follow the beat, using the system
  audio level the notch waveform already gets.

## 3. Assistant quality (so features aren't toys)

- **Every command has a test that runs it.** Walk the command list in Help, and for each command
  add one test with a mocked side effect, the same way shutdown is tested. Today, many commands
  are only checked by reading the source.
- **Clear failure messages.** When something can't be done (no calendar connected, mic busy,
  offline), say what to do next and give a button that does it.
- **Memory you can see and edit.** The Memory page should show what KALKI remembers, where it
  learned it, and let you edit or forget it. That's the main trust feature in local-first rivals.
- **Screen context only when asked**, with a visible indicator (the notch's "Watching screen" state
  already exists) and a log of what was captured.
- **Undo** for actions that change things (files moved, settings changed, apps closed).

## 4. Notch widgets competitors have that KALKI doesn't

- File shelf: drop files on the notch to hold them, then drag them out somewhere else.
- Clipboard history (the last 10 items, not just the latest).
- Battery, Wi-Fi and volume quick toggles.
- Live timers and countdowns started by voice, shown in the pill like focus mode.
- Lyrics line in the resting pill while music plays (optional).

## 5. Performance and reliability

- Notch CPU budget: users complain when notch apps idle above about 1% CPU. Measure KALKI idle
  with the notch closed and Bolt asleep, and cut work (polls, timers) until it's under budget.
  The notch polls now-playing every 2.2 to 3.2 s; switch it to the push events the service
  already sends.
- Fix the two timing-flaky websocket tests in `tests/test_m4_backend.py` (joke offer and the
  first-event race) so the test gate is trustworthy.
- Crash and error reporting that is opt-in and local first, with a "send report" button.

## 6. Selling it

- Free tier against Pro: decide which features are Pro (cloud voices, sync, advanced routines)
  and show the line clearly in Settings > Plan.
- Microsoft Store listing assets: screenshots of the golden-hour notch, Bolt and the Music page,
  plus a 30-second video.
- A privacy page in plain words: what stays on the PC, what goes to which service, and how to
  turn each one off.

## Sources

- [Windows Central: Notchify](https://www.windowscentral.com/software-apps/notchify-brings-macos-style-dynamic-island-flair-to-windows-11)
- [AlternativeTo: WinIsland](https://alternativeto.net/software/winisland/about/)
- [Toolradar: Isle Notch](https://toolradar.com/tools/isle-notch)
- [GitHub: DynamicWin](https://github.com/FlorianButz/DynamicWin)
- [GitHub: Deyana](https://github.com/vkshdev/deyana)
- [AWS Builder Center: KLIP](https://builder.aws.com/content/3JaOQ0Xkw6y1cv5E8zqDfqABaCr/klip-building-a-voice-driven-screen-aware-ai-companion-for-the-desktop)
- [Vellum: best local AI assistants](https://vellum.ai/blog/best-local-ai-assistants)
