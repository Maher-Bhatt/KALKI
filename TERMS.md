# KALKI Terms and Conditions

**Version:** 2.0.0-beta.11  
**Last updated:** December 3, 2026

These Terms and Conditions govern the installation and use of **KALKI**, a local-first AI desktop companion for Windows built on Electron and Python/FastAPI, together with its optional web account and cloud-sync portal at [getkalki.xyz](https://www.getkalki.xyz). By installing, copying, or using KALKI, you agree to these terms and the project [LICENSE](LICENSE). If you do not agree, do not install or use the software.

## 1. Responsible and Authorized Use

You may use KALKI only for lawful purposes and only with systems, accounts, devices, networks, data, files, applications, and services that you own or are explicitly authorized to access. This requirement applies especially to cybersecurity check-ups, network diagnostics, clipboard handling, screen analysis, routine automation, system/power controls, and any action involving a third-party service.

You must not use KALKI to bypass access controls, compromise systems, deploy malware, harass or surveil people, send unauthorized messages, exfiltrate information, damage data, violate privacy, or violate third-party platform terms.

## 2. Local-First Operation, Account Sync & Backups

KALKI stores local settings, SQLite conversation history, semantic memories, tasks, notes, reminders, routine schedules, logs, and encrypted secrets (protected with Windows DPAPI and AES-256-GCM) inside `%APPDATA%\KALKI\` and `%APPDATA%\KALKI\desktop\`.

Signing in to an optional **KALKI Account** at `getkalki.xyz` enables encrypted cloud backup/sync across your linked devices (stored via Neon Postgres and authenticated via Clerk) and access to managed **KALKI Cloud AI** quota failover. KALKI does not guarantee against data loss caused by operating-system corruption, hardware failure, key loss, or external outages; maintain independent backups of important information.

## 3. Optional AI Providers and External Integrations

When you choose **KALKI Cloud AI** or configure your own external provider keys/integrations (such as Groq, Google Gemini, OpenAI, Anthropic Claude, Edge TTS, Google Calendar, Gmail, Spotify, Telegram, GitHub, or Shodan), prompts, transcripts, files, images, or metadata needed for that feature are transmitted to the relevant provider.

Review each provider's current terms, privacy policy, and pricing before enabling it. KALKI is not responsible for the uptime, accuracy, rate limits, retention, or billing of third-party services.

## 4. Voice, Microphone, Media & Hardware Features

Push-to-talk (`Mouse 5`, `F9`, or custom shortcuts), wake-word detection, microphone audio resampling, speaker synthesis, WinRT media session monitoring, WMI/DDC-CI display brightness, Bluetooth radio toggling, and Windows workstation lock/sleep controls depend on OS permissions, hardware drivers, and user configuration.

- Do not record audio or activate wake-word listening where doing so violates local notice or consent laws.
- Hardware controls (display brightness, Bluetooth radio, workstation lock/sleep) affect the host PC directly; opt-in companion interactions such as **Rage Lock** include explicit safety gates, confirmation, and abort controls (`Escape`).

## 5. Approvals, System Actions & Diagnostic Scope

KALKI includes explicit confirmation prompts for consequential local, file, power, and external actions. Confirmation gates are safeguards, not infallible guarantees. Always inspect commands, targets, and generated code before approving or running them.

Security check-up results rely on local tools (including Windows Defender exit codes and diagnostic probes) and are informational only — not a substitute for dedicated endpoint management or professional security audits.

## 6. AI Accuracy & Disclaimer

Generative AI outputs, translations, summaries, code snippets, routine plans, and security explanations may be inaccurate, incomplete, or outdated. Do not rely on KALKI for medical, legal, financial, emergency, or safety-critical decisions. You are encouraged to use the in-app feedback/report controls whenever you encounter harmful or incorrect outputs.

## 7. Distribution & Updates

KALKI **v2.0.0-beta.11** is distributed via [GitHub Releases](https://github.com/Maher-Bhatt/KALKI/releases) (Windows `.exe`/`.msi` with `electron-updater`) and the [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) (where Store policies govern delivery and updates). Pre-release beta builds may change rapidly or contain rough edges on untested hardware configurations.

## 8. License, No Warranty & Limitation of Liability

Use of KALKI is governed by the [LICENSE](LICENSE) EULA (`Copyright (c) 2026 Maher Hardik Bhatt`). **THE SOFTWARE IS PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.** To the maximum extent permitted by applicable law, the author and contributors are not liable for any direct, indirect, incidental, special, or consequential damages, loss of data, downtime, or system/account impacts arising from use or misuse of KALKI.

## 9. Updates to These Terms

These terms may be updated as KALKI evolves. Continued use after updated terms are published constitutes acceptance of the revised terms where permitted by law.
