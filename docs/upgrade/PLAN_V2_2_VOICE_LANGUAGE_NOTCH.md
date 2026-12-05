# Plan: faster speech, voices and languages for Pro/Ultra, themed notch (v2.2)

Owner request (2026-12-05), after testing 2.1: speech takes too long to start; voices and
languages need to be clear, choosable options in Pro and Ultra; the notch should follow the
chosen theme and scene. Not started. Work on a new branch from `main`.

## 1. Speech starts too slowly (do this first)

Goal: KALKI starts speaking in under ~1 s after the reply text arrives, on every voice.

1. **Measure before changing anything.** Log timestamps in the voice path: reply text ready,
   TTS request sent, first audio byte, playback start. Do this for each voice tier (free local
   voice, Pro neural voices) and for short vs long replies. Use `kalki.voice.diag()` and add the
   timings to it.
2. **Likely causes to check** (confirm with the timings, don't assume):
   - The whole reply is synthesised before playback starts. Fix: split by sentence and stream.
     Synthesise sentence 1, start playing it, and synthesise sentence 2 while it plays.
   - The cloud TTS round trip (`/api/desktop/ai/tts`): connection setup on every call. Fix: keep
     the connection alive and warm it when the mic opens.
   - Waiting for the full LLM reply before any TTS starts. Fix: send the first complete sentence
     to TTS as soon as it streams in.
   - Audio decode or format conversion on the main thread.
3. **Cache** short fixed phrases ("On it", greetings, confirmations) per voice.
4. **Acceptance:** median time to first audio under 1 s and p95 under 2 s, measured on this PC
   for 20 replies per voice; no gaps between sentences longer than 150 ms.

## 2. Voices and languages for Pro and Ultra

Goal: a clear Voice & Language section where people see every voice and language, can preview
them, and know which plan includes each.

1. **Audit what exists:** the voice catalogue in Settings > Voice (`VOICE_CATALOG` in
   `pages/Settings.tsx`, locked Pro voices such as Neerja and Steffan), "Language & voice
   locale" in Settings > General, the seven onboarding languages, and the server voice gate in
   `shared/entitlement.ts` (`premiumVoices`).
2. **One model in `desktop/src/shared/voices.ts`** (like `pets.ts` and `theme.ts`): each
   language with its locale code and its voices (name, gender, style, plan). Main process gates
   the choice by plan (`kalki:prefs:set`), and the server checks it again before cloud TTS.
3. **Plans (proposal, owner to confirm):**
   - Free: English and Hindi, one standard voice each.
   - Pro: all supported languages, two neural voices per language, Hinglish.
   - Ultra: every voice, including expressive and studio voices, and auto-switching to the
     language you speak.
4. **Languages to support** (owner to confirm the list): English (IN, US, UK), Hindi,
   Hinglish, Marathi, Gujarati, Tamil, Telugu, Bengali, Punjabi, Urdu, Spanish, French, German,
   Arabic, Japanese. For each, check speech recognition, TTS, and that replies come back in that
   language.
5. **Settings UI:** one "Voice & language" section with a language list (search, flags off,
   native names), and voice cards under it with a Play preview button, plan badges and the
   current pick. The language should also be easy to change from the voice console and in
   onboarding. It must also be found by Settings search.
6. **Acceptance:** every listed language works end to end (speak, understand, reply, speak
   back) on Pro; locked voices show the plan and can be previewed; tests for the plan gate.

## 3. The notch follows the theme

Goal: when the user changes mode, palette, accent or scene, the notch matches within a second,
without restarting.

1. The notch window already receives prefs; today `applyTheme` skips scenes outside the main
   window, and the notch keeps fixed dark colours in its own styles.
2. Give the notch theme tokens: background, pill, text, accent, glow. Map them from the active
   palette and accent, and from the scene's tint and accent when a scene is on (scenes stay
   art-free in the notch: tint and accent only, no backdrop).
3. Light mode: decide with the owner whether the notch stays dark (like a hardware notch) or goes
   light. Recommendation: stay dark and take the accent.
4. Check that text and icons keep contrast in every palette and scene, and that the media pill,
   timers and quick toggles all use the tokens.
5. **Acceptance:** switching any theme option updates the open notch live; screenshots of the
   notch in each palette and scene; no hard-coded colours left in `notch/`.

## 4. Order and checks

1. Speech latency (biggest user-facing problem).
2. Voices and languages (needs the owner's plan and language list confirmed first).
3. Themed notch.
4. Then the usual: tests, typecheck, web build, HANDBOOK §6/§7, version 2.2.0, installers, and
   the owner tests before any release is published.
