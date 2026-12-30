# KALKI Privacy Notice

**Desktop version:** 2.5.1 · Windows and native betas

**Last updated:** December 30, 2026

KALKI is a voice-first AI assistant for Windows, with public macOS and Linux betas. It includes offline PC controls and optional cloud AI/sync. This Privacy Notice explains what data stays on your device, what can leave your device when you use optional cloud or AI features, and how you control it.

## Local example review

Reviewing an example or saving an edited copy on your PC does not upload it for training. KALKI does not automatically collect chats for model training. Keep exported files private and remove personal details before sharing.

## 1. Local Data on Your PC

By default, KALKI keeps runtime state locally inside `%APPDATA%\KALKI\` and `%APPDATA%\KALKI\desktop\`:
- Conversation threads, semantic memories, notes, tasks, reminders, routines, and run history (`SQLite`).
- Desktop preferences, voice/hotkey settings, and window positions (`desktop.json`).
- User-supplied provider keys, tokens, and session credentials sealed with **Windows DPAPI** and **AES-256-GCM**.
- Local diagnostic logs and screen-time summaries.

The Electron desktop shell communicates with the local FastAPI sidecar strictly over loopback (`127.0.0.1`) using an ephemeral per-launch port, startup nonce, and bearer token (`X-KALKI-Token`).

## 2. KALKI Account, Cloud Sync & Hosted AI

Starting in `v2.4.6`, signing in via **Clerk** is required at launch (`AuthWindow`) to activate your KALKI session, 3-day Ultra trial on new accounts, and daily cloud quotas (`Free`, `Pro`, `Ultra`). Everyday Windows PC voice commands (volume, brightness, app launch, media playback, timers, Focus mode, and cancellable power controls) still process locally without sending prompts to the cloud. When you use [getkalki.xyz](https://www.getkalki.xyz):
- **Authentication:** Handled via **Clerk**; the desktop app receives a short-lived single-use authorization code over `kalki://` (with replay protection in Neon Postgres) and stores the resulting session token encrypted locally.
- **Cross-Device Sync:** Conversation threads and semantic memories synced to **Neon Postgres** are encrypted before storage so synced records remain isolated per account ID.
- **KALKI Cloud AI, Hosted Voice & Vision:** Chat, Whisper STT, hosted English Neural TTS (`Free`, `Pro`, and `Ultra`), Vision screen analysis (`Pro` / `Ultra`), and ephemeral single-use **Live Copilot** tokens (`Pro` / `Ultra`) route through `getkalki.xyz` (hosted on **Vercel**) to configured inference providers (such as Groq, Google Gemini, Cerebras, OpenRouter, or OpenAI) with UTC daily usage and cost counters enforced server-side.
- **Billing & Email:** Paid subscriptions and Marketplace orders are processed by **Razorpay**. Transactional payment PDF receipts, billing notices, and opted-in release/product updates (delivered via **Resend** with HMAC-signed 1-click unsubscribe links) store only required billing/preference metadata.
- **Optional desktop usage counts:** If you enable **Share anonymous usage counts**, KALKI sends setup, activity, return visit, command outcome and crash event codes. The app tracks which counts it has sent in local preferences. The server stores daily aggregate counts. Event payloads contain no account or installation ID, conversation text, audio, or file paths.
- **Bug Reports:** If you voluntarily submit a bug report via `<Report Bug>`, only your chosen description, attached/pasted screenshots, and redacted diagnostic excerpts (`desktop/src/main/redact.ts` scrubs tokens, API keys, emails, and user home paths) are uploaded.

## 3. Voice, Microphone & Global Input

- **Audio Capture:** In push-to-talk mode (`Mouse 5`, `F9`, etc.), KALKI captures microphone audio only while you hold the talk key (resampling locally to `16 kHz` PCM) and sends the short utterance to your configured speech-to-text service (hosted `kalki-cloud` Whisper, local key, or Google STT). When **Live Copilot** (`v2.5.0`, Pro/Ultra) is explicitly enabled and started, bidirectional audio/screen frames stream directly over an ephemeral session token while active. Raw voice clips are not stored permanently; only transcripts are saved in your local chat history.
- **Global Hotkey:** The keyboard/mouse hook (`uiohook-napi` + optional Win32 `GetAsyncKeyState` check for your bound talk key) detects push-to-talk transitions and does not log general typing or passwords.

## 4. Media Telemetry, Hardware & Screen Features

- **Now Playing / Dynamic Island Notch:** Reads active Windows media session metadata (`source`, track title, artist, playback state) through Windows Runtime (`GlobalSystemMediaTransportControls`) plus optional active foreground window titles strictly to distinguish music apps from video/cinema playback. KALKI **never** reads browser history, cookies, or browser profile databases.
- **Hardware & System Controls:** Reads local CPU, RAM, GPU, display metrics, DDC/CI brightness, Bluetooth radio state, and Windows Defender status locally on your machine.
- **Screen Intelligence, Vision & Clipboard:** In `v2.5.0`, native Windows UI Automation (`uia_map`) and Windows WinRT OCR (`ocr_native`) inspect on-screen controls locally; screenshots and screen vision payloads are sent to cloud vision/Live Copilot **only** when you invoke them (with `ControlGuard` drift and physical takeover abort safety). Clipboard checks run only when invoked or explicitly enabled. Never expose passwords or unredacted secrets on screen during a Vision/Live capture.

## 5. Location, Weather & Screen Time

- Location access is **off by default**. When turned on, KALKI queries Windows location services and uses coordinates in memory strictly for Open-Meteo weather and OpenStreetMap city naming.
- Automatic Screen Time tracking (`SCREEN_TIME_ENABLED = True`) records application names and hourly focus minutes locally in SQLite so your Analytics heatmap and category breakdowns stay accurate; you can pause, exclude specific apps, or clear history anytime in Analytics or Settings.

## 6. Your Controls

At any time you can:
- Use offline PC voice commands or local AI (`Ollama` / `LM Studio`) without cloud inference.
- Sign out of `getkalki.xyz`, delete synced data, manage email preferences (`/unsubscribe`), revoke OAuth integrations, remove vault entries, pause/delete routines and memories, exclude/clear Screen Time, or turn off microphone/camera/location permissions in KALKI Settings or Windows Privacy settings.
- Request account/data deletion or contact the operator regarding India **DPDP Act 2023** data rights via [getkalki.xyz/contact](https://www.getkalki.xyz/contact).

See [TERMS.md](TERMS.md) and [LICENSE](LICENSE) for usage terms and limitations.
