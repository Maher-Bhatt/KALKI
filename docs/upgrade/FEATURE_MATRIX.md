# KALKI closed beta feature matrix

> Historical evidence. The active consolidated execution plan is [MASTER_PLAN.md](MASTER_PLAN.md).

Baseline for `main` at `351b3bf`, 2026-12-03. A row covers the scope named in its first column. Automated evidence does not certify live Windows or cloud behavior.

| Area | Status | Current evidence and remaining check |
| --- | --- | --- |
| Chat, providers, streaming | PARTIAL | `server.py`, `cloud_ai.py`, `api_app.py`; mocked streaming and cancellation coverage. Validate local provider and cloud fallback end to end. |
| Action cards and approvals | WORKING_AUTOMATED_ONLY | `action_registry.py`, `tool_policy.py`, `Conversation.tsx`; approval and execution tests. Exercise UI state transitions. |
| History, FTS, retry and chat sync | PARTIAL | `threads.py`, `search_fts.py`, `sync.ts`; local tests. Run two-account isolation, conflicts and offline recovery. |
| Memory CRUD, search and sync | PARTIAL | `MemoryPage.tsx`, `semantic_memory.py`, `web/lib/memoryStore.ts`; local hybrid retrieval and encryption tests. Mutation error feedback and sync verification remain. |
| Voice, wake word, devices and DSP | PARTIAL | `voiceEngine.ts`, `speech.ts`, `listener.py`; mocked STT, TTS and cancellation. Physical audio and sleep/resume remain. |
| Personas and preferences | WORKING_AUTOMATED_ONLY | `persona.py`, `Settings.tsx`; persona and settings tests. Check consistency across desktop and voice. |
| Companion movement, dock and modes | PARTIAL | `PetWindow.tsx`, `Mascot.tsx`, `Companion3DPreview.tsx`; Sentinel GLB and sprite atlas tests. Original cat art and runtime acceptance are open. |
| Rage Lock and glitch | WORKING_AUTOMATED_ONLY | `lockController.ts`, `rageLockLogic.ts`, `GlitchOverlay.tsx`; six desktop tests plus Python checks. Real lock and unlock require owner-approved hardware test. |
| Separate companion sleep action | NOT_PRESENT | Proposed independently of the lock feature. |
| 12-tile Notch | PARTIAL | `NotchWindow.tsx`, `prefs.ts`; layout and bindings exist. Verify all tiles, DPI, drag/dock, hover and hit regions in Electron. |
| Planner, tasks, notes, calendar | PARTIAL | `PlannerPage.tsx` and Python feature tests. Desktop CRUD, recurrence, and calendar provider tests remain. |
| Focus and reminders | WORKING_AUTOMATED_ONLY | `focus.py`, `tasks.py`; focused tests. Verify Windows notification delivery and resume. |
| Daily briefing | WORKING_AUTOMATED_ONLY | `briefing.py` and tests. Check partial source failures and startup delivery. |
| Music and media controls | PARTIAL | `MusicPage.tsx`, `media_mod.py`, `commands_media.py`; classification tests exist. Suite entered real Windows media code during a mocked turn. |
| Integrations, mail and messaging | BLOCKED_EXTERNAL | `IntegrationsPage.tsx`, `integrations_hub.py`; Gmail/IMAP, Google/iCal, Spotify, GitHub, Discord and Telegram need isolated live credentials for provider verification. |
| Routines and schedules | BROKEN | `RoutinesPage.tsx`, `scheduler_mod.py`; non-time schedules save but are never consumed, invalid times save, and deduplication has an edge case. |
| Designs Studio | PARTIAL | `DesignsPage.tsx`, `image_gen.py`; verify provider generation, asset persistence and export. |
| Activities and analytics | PARTIAL | `ActivitiesPage.tsx`, `AnalyticsPage.tsx`, `analytics_mod.py`; backend tests. Trace a real action through both views. |
| Alerts and system telemetry | PARTIAL | Alerts and System pages, oversight and API routes. Verify dismissal, partial metrics and Defender status on a dedicated Windows profile. |
| Security, screen guide and system actions | PARTIAL | `tool_policy.py`, `antivirus.py`, `screen_guide.py`; bounded unit and mocked API coverage. Physical permission and process confirmation checks remain. |
| Settings, vault, backup and restore | PARTIAL | `settings_schema.py`, `secure_store.py`, backup route and settings tests. Packaged upgrade/restore cycle remains. |
| Auth and onboarding | PARTIAL | `account.ts`, Auth and Onboarding pages, Clerk web routes. Test first run, offline startup and protocol ownership on a disposable Windows account. |
| Help, beta reports and diagnostics | PARTIAL | `HelpPage.tsx`, `BugReportModal.tsx`, web admin and report routes. Validate redacted preview and submission with fixtures. |
| Account site, hosted AI and quota | BLOCKED_EXTERNAL | Web typecheck and lint pass. Verify current deployment and provider contracts with isolated credentials. |
| Billing | NOT_PRESENT | Plan/upgrade surfaces exist and describe future paid plans. Checkout and entitlement flows are later work. |
| Installer, updater and uninstall | PARTIAL | beta.9 EXE/MSI, blockmap and update manifest present locally. Clean install, rollback and update were not run. |
| Streamer-specific panel and tools | NOT_PRESENT | Removed before baseline in `e1182ab`; the reference screenshot is not evidence of a current KALKI feature. |

## Checkout inventory

- Desktop entry points: Home/Chat, Planner, Memory, Routines, Music, Integrations, Designs, Activities, Analytics, Alerts, System, Settings, Help, Plan, sign-in and onboarding. Additional windows: Notch, companion, screen pointer and glitch. See `desktop/src/renderer/src/pages`, `main.tsx` and `desktop/src/main/index.ts`.
- Notch tiles: Talk, Chat, Music, Focus, Modes, Next, PC, Screen, Clipboard, Notifications, Tasks and Shortcuts. The default enables a subset. `desktop/src/main/prefs.ts` contains desktop flags and defaults. `app/settings_schema.py::SCHEMA` defines backend settings.
- Python route sources: native FastAPI in `app/api_app.py` and `app/routes_ecosystem.py`, compatibility dispatch in `app/server.py` and `app/routes_*.py`; `/ws/events` and `/ws/voice` are native. The classic renderer under `app/ui` and the legacy HTTP fallback remain in the checkout. Keep them until supported entry points are explicitly assessed.
- Tool contracts: `app/tools.py::TOOLS_SCHEMA`, policy in `app/tool_policy.py`, dispatch in `app/server.py` and execution history/catalog in `app/action_registry.py`. These sources are the item-level inventory for actions and configuration.
- Web pages: landing, sign-in/up, desktop sign-in and completion, upgrade, admin. API groups: desktop token, me, profile, threads, memories, bugs, AI chat/transcribe/TTS/vision/usage, beta summary and admin overview/bug record.
- Local SQLite: tasks, reminders, notes, legacy imports, history, simple memories, memories, activity, threads, thread messages, focus sessions, action executions, alerts, designs, integration state, routine runs, routine schedules and analytics events, plus three FTS tables for notes, threads and thread messages. SQL names and migration order are in `app/db.py`.
- Web database: `kalki_threads`, `kalki_memories`, `kalki_beta_accounts`, `kalki_bug_reports`, `kalki_user_profiles`, `kalki_rate_limits` and `kalki_daily_usage` are defined in `web/lib`.
- Background work: routine dispatch, reminders/focus, alerts, calendar alerts, UI cache, watchdog, Shield monitors, event snapshots and wake listener. The Electron main process also drives updater and account sync lifecycle.
- Release inputs: `desktop/electron-builder.yml`, `desktop/scripts/afterPack.mjs`, `desktop/build/sidecar`, the canonical ICO under `assets`, and marketing and Microsoft Store assets under their respective directories. Local `desktop/dist` contains beta.9 EXE/MSI, blockmap, update manifest and checksums.
