# KALKI Privacy Notice

**Version:** 2.0.0-beta.11  
**Last updated:** December 3, 2026

KALKI is built as a local-first AI desktop companion for Windows. This Privacy Notice explains what data stays on your device, what can leave your device when you enable optional cloud or AI features, and how you control it.

## 1. Local Data on Your PC

By default, KALKI keeps runtime state locally inside `%APPDATA%\KALKI\` and `%APPDATA%\KALKI\desktop\`:
- Conversation threads, semantic memories, notes, tasks, reminders, routines, and run history (`SQLite`).
- Desktop preferences, voice/hotkey settings, and window positions (`desktop.json`).
- User-supplied provider keys, tokens, and session credentials sealed with **Windows DPAPI** and **AES-256-GCM**.
- Local diagnostic logs and optional screen-time summaries.

The Electron desktop shell communicates with the local FastAPI backend strictly over loopback (`127.0.0.1`) protected by a per-installation bearer token (`X-KALKI-Token`).

## 2. Optional KALKI Account, Cloud Sync & Hosted AI

You may use KALKI completely locally with your own API keys or local models (Ollama, LM Studio, ComfyUI) without signing in. If you choose to sign in at [getkalki.xyz](https://www.getkalki.xyz):
- **Authentication:** Handled via **Clerk**; the desktop app receives a short-lived single-use authorization code over `kalki://` and stores the resulting session token encrypted locally.
- **Cross-Device Sync:** Conversation threads and semantic memories synced to **Neon Postgres** are encrypted client-side before upload so synced records remain isolated per account ID.
- **KALKI Cloud AI:** When no local provider key overrides it, chat, vision, transcription, and TTS requests routed through `kalki-cloud` pass through `getkalki.xyz` to configured inference providers (e.g., Groq, Google Gemini) with UTC daily usage counters enforced server-side.
- **Bug Reports:** If you voluntarily submit a bug report via `<Report Bug>`, only your chosen description, attached/pasted screenshots, and redacted diagnostic excerpts (`desktop/src/main/redact.ts` scrubs tokens, API keys, emails, and user home paths) are uploaded.

## 3. Voice, Microphone & Global Input

- **Audio Capture:** In push-to-talk mode (`Mouse 5`, `F9`, etc.), KALKI captures microphone audio only while you hold the talk key (resampling locally to `16 kHz` PCM) and sends the short utterance to your configured speech-to-text service (local cloud key, Whisper, Google STT, or `kalki-cloud`). Raw voice clips are not retained permanently; only transcripts are saved in your local chat history.
- **Global Hotkey:** The keyboard/mouse hook (`uiohook-napi` + optional Win32 `GetAsyncKeyState` check for your bound talk key) detects push-to-talk transitions and does not log general typing or passwords.

## 4. Media Telemetry, Hardware & Screen Features

- **Now Playing / Dynamic Island Notch:** Reads active Windows media session metadata (`source`, track title, artist, playback state) through Windows Runtime (`GlobalSystemMediaTransportControls`) plus optional active foreground window titles strictly to distinguish music apps from video/cinema playback. KALKI **never** reads browser history, cookies, or browser profile databases.
- **Hardware & System Controls:** Reads local CPU, RAM, GPU, display metrics, DDC/CI brightness, Bluetooth radio state, and Windows Defender status locally on your machine.
- **Screen Vision & Clipboard:** Screen captures or clipboard checks occur only when you invoke them (or enable explicit clipboard safety checks). Unredacted secrets should never be pasted into third-party AI prompts.

## 5. Location, Weather & Screen Time

- Location access is **off by default**. When turned on, KALKI queries Windows location services and uses coordinates in memory strictly for Open-Meteo weather and OpenStreetMap city naming.
- Screen-time tracking is **off by default**, stores application names and daily minutes locally, and can be inspected, paused, excluded, or erased in Settings.

## 6. Your Controls

At any time you can:
- Use offline AI (`Ollama` / `LM Studio` / `ComfyUI`) with zero cloud traffic.
- Sign out of `getkalki.xyz`, delete synced data, revoke OAuth integrations, remove vault entries, pause/delete routines and memories, or turn off microphone/camera/location permissions in KALKI Settings or Windows Privacy settings.

See [TERMS.md](TERMS.md) and [LICENSE](LICENSE) for usage terms and limitations.
