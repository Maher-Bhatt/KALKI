# KALKI Terms and Conditions

**Version:** 2.4.6 / 2.5.0  
**Last updated:** December 24, 2026

These Terms and Conditions govern the installation and use of **KALKI**, a proprietary voice-first AI assistant for Windows built on Electron and Python/FastAPI, together with its web account, cloud AI, Marketplace, email receipts, and billing portal at [getkalki.xyz](https://www.getkalki.xyz). By installing, copying, or using KALKI, you agree to these terms and the project [LICENSE](LICENSE). If you do not agree, do not install or use the software.

## Trial and theme access

Eligible accounts get one 3-day Ultra trial. It ends automatically without a charge. Ultra includes all marketplace themes while access lasts. When Ultra ends, free themes and themes purchased separately remain available. The first 100 verified paid subscribers qualify for a Founders Circle meeting. Trials do not reserve a place.

## 1. Responsible and Authorized Use

You may use KALKI only for lawful purposes and only with systems, accounts, devices, networks, data, files, applications, and services that you own or are explicitly authorized to access. This requirement applies especially to cybersecurity check-ups, network diagnostics, clipboard handling, screen analysis, Vision/Live UI automation, routine automation, system/power controls, and any action involving a third-party service.

You must not use KALKI to bypass access controls, compromise systems, deploy malware, harass or surveil people, send unauthorized messages, exfiltrate information, damage data, violate privacy, or violate third-party platform terms.

## 2. Account Sign-In, Trial, Marketplace & Sync

- Starting in `v2.4.6`, signing in via **Clerk** (`getkalki.xyz`) is required at launch to use KALKI. New accounts receive an automatic one-time **3-day Ultra trial**; Free, Pro, and Ultra accounts include daily Cloud AI and **hosted English voice** limits enforced server-side.
- KALKI stores local settings, SQLite conversation history, semantic memories, tasks, notes, reminders, routine schedules, logs, and encrypted secrets (protected with Windows DPAPI and AES-256-GCM) inside `%APPDATA%\KALKI\` and `%APPDATA%\KALKI\desktop\`.
- Signing in enables encrypted cloud backup/sync across your linked devices (stored via Neon Postgres) and Marketplace theme/pet/bundle entitlements reconciled via Razorpay. KALKI does not guarantee against data loss caused by operating-system corruption, hardware failure, key loss, or external outages; maintain independent backups of important information.

## 3. Optional AI Providers and External Integrations

When you use **KALKI Cloud AI** or configure your own external provider keys/integrations (such as Groq, Google Gemini, OpenAI, Anthropic Claude, ElevenLabs, Edge TTS, Google Calendar, Gmail, Spotify, Telegram, GitHub, or Shodan), prompts, transcripts, files, images, or metadata needed for that feature are transmitted to the relevant provider.

Review each provider's current terms, privacy policy, and pricing before enabling it. KALKI is not responsible for the uptime, accuracy, rate limits, retention, or billing of third-party services.

## 4. Voice, Microphone, Vision, Media & Hardware Features

Push-to-talk (`Mouse 5`, `F9`, or custom shortcuts), wake-word detection, microphone audio resampling, Neural HD / hosted speaker synthesis, WinRT media session monitoring, WMI/DDC-CI display brightness, Bluetooth radio toggling, Vision click/type automation (`ControlGuard`), Live Copilot, and Windows workstation lock/sleep controls depend on OS permissions, hardware drivers, and user configuration.

- Do not record audio or activate wake-word or Live Copilot streaming where doing so violates local notice or consent laws.
- Hardware controls and **Vision / Live Copilot** desktop actions operate on live UI windows; `ControlGuard` includes drift detection and physical mouse/hotkey takeover pause, and **Rage Lock** includes confirmation and `Escape` abort controls, but you remain responsible for reviewing active windows before running automated actions.

## 5. Approvals, System Actions & Diagnostic Scope

KALKI includes explicit confirmation prompts and `tool_policy.py` taint checks for consequential local, file, power, and external actions. Confirmation gates are safeguards, not infallible guarantees. Always inspect commands, targets, and generated code before approving or running them.

Security check-up results rely on local tools (including Windows Defender exit codes and DNS-verified Security Labs probes) and are informational only — not a substitute for dedicated endpoint management or professional security audits.

## 6. AI Accuracy & Disclaimer

Generative AI outputs, translations, summaries, code snippets, routine plans, Vision guidance, and security explanations may be inaccurate, incomplete, or outdated. Do not rely on KALKI for medical, legal, financial, emergency, or safety-critical decisions. You are encouraged to use the in-app feedback/report controls whenever you encounter harmful or incorrect outputs.

## 7. Distribution & Updates

KALKI **`v2.4.6`** (live) and **`v2.5.0`** (release candidate on `main`) are distributed via the [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) (recommended, Store-signed), [getkalki.xyz/download](https://www.getkalki.xyz/download), and [kalki-releases](https://github.com/Maher-Bhatt/kalki-releases/releases) (Windows `.exe`/`.msi` with automatic updates via `getkalki.xyz/updates`, plus reference Partner Center `.msix`). Direct builds are currently unsigned artifacts and require user confirmation on SmartScreen prompts.

## 8. License, No Warranty & Limitation of Liability

Use of KALKI is governed by the [LICENSE](LICENSE) EULA (`Copyright (c) 2026 Maher Hardik Bhatt`). **THE SOFTWARE IS PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.** To the maximum extent permitted by applicable law, the author and contributors are not liable for any direct, indirect, incidental, special, or consequential damages, loss of data, downtime, or system/account impacts arising from use or misuse of KALKI.

## 9. Updates to These Terms

These terms may be updated as KALKI evolves. Continued use after updated terms are published constitutes acceptance of the revised terms where permitted by law.
