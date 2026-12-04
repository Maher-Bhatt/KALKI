# KALKI master plan

**4 December 2026 execution update:** [Reliability/security/Notch/TTS audit](AUDIT_2026-12-04.md) records implemented fixes, actual offline Hindi/English speech, no-key Piper setup, test evidence and next-build gates. Prioritize those release gates while preserving the entire feature roadmap below. This update supersedes the older baseline claims where explicitly noted.

Updated 3 December 2026. This is the active whole-application improvement plan. The Handbook remains the source of truth for architecture and working rules. Earlier audits and dated plans provide evidence and history; execution priorities come from this document.

## 1. Outcome and scope

Make KALKI useful and dependable throughout an ordinary day. A user should be able to start work, ask questions, dictate commands, plan tasks, retrieve information, control media, run routines and recover from failures with confidence.

Preserve every retained feature. Improve the implementation behind existing controls before expanding the surface area. Riff is one workstream alongside assistant quality, productivity, integrations, security, data reliability, performance and release engineering.

Every feature must have:

1. A concrete user outcome and a reachable entry point.
2. Validated input, permission checks and explicit prerequisites.
3. Real execution with observable progress and cancellation where possible.
4. An authoritative completion signal, persisted result or verifiable external effect.
5. Useful failure messages that preserve work and explain recovery.
6. Correct behavior on retries, restart, offline use and concurrent requests.
7. Measured latency/resource use and tests through the normal UI/API path.

For example, “create a reminder” is complete when the correct time is persisted, survives restart and produces one notification when due. A successful HTTP response alone cannot establish that outcome.

## 2. Current evidence and planning assumptions

The current working tree includes broad beta.10 changes and the Riff integration atop commit `0157f58`. Review the combined changes before choosing a release candidate. Preserve unrelated work while assigning file ownership.

Recent evidence includes desktop typecheck/build success, ten desktop test passes, four asset test passes, and eight browser-rendered companion states. A later focused Python run completed with 18 passes while emitting native access-violation diagnostics. The native cause remains unresolved. Full candidate, live integration and physical release verification remain open.

Scheduler validation, occurrence tracking and memory error feedback are now implemented in the working tree. Re-test the historical failures against that code. The old feature matrix is a dated baseline.

Riff has 44 named animation clips and a parented-object rig. Clip presence does not prove distinct animation quality. Playback metadata drives contextual reactions; music beat detection and understanding movie scenes are future capabilities requiring separate technical and privacy decisions.

## 3. Shared engineering foundation

### Action execution and truthful results

Extend the existing action registry rather than adding a competing executor. Use a stable operation ID across UI, service, provider request and activity history. Represent queued, awaiting approval, running, succeeded, failed, canceled and outcome-unknown states. “Outcome unknown” is essential when a remote request times out after it may have completed.

Use idempotency keys where supported. For external sends without idempotency support, reconcile the provider result before offering a repeat. Display partial completion for multi-step actions. Retry only transient failures with bounded backoff; never automatically repeat an irreversible operation whose outcome is unknown.

Define cancellation semantics per action. Explain when work has already completed or a provider cannot cancel it. Preserve failed inputs and offer a recovery action appropriate to the actual error.

### Ownership, persistence and contracts

Use account ownership checks at storage/API boundaries, not only list filtering. Validate runtime payloads in addition to TypeScript types. Keep UI/backend schemas synchronized and cover backward-compatible stored data.

Make migrations transactional where supported, version the schema, and create verified safety snapshots before destructive transformations. Use consistent SQLite backups and validate restore candidates before replacing active data. Preserve a rollback copy.

Record structured failures with operation ID and redacted context. Bound log growth, cache size, queue size and task concurrency. Treat provider data, webpage text and model output as untrusted content.

### Tests and observability

Separate pure logic, mocked provider tests, local integration tests, UI journeys and physical Windows tests. Prevent fixture tests from invoking real media playback, account storage, messaging or workstation power actions.

Measure success rate, latency, cancellation completion, recovery and resource growth by feature. Keep telemetry opt-in and redact content and secrets. Include build/commit identity in diagnostics.

## 4. Improve each existing feature

### A. Chat, reasoning, providers and agent tools

**Daily-use outcome:** a user can ask a question or request several actions, understand progress, and trust the reported result.

- Improve request routing between quick local commands, retrieval, external research and model generation. Preserve an explicit user-selected provider and explain fallback.
- Build context deliberately from the current thread, relevant memories and selected attachments. Apply per-request token and attachment budgets; summarize long history without dropping task constraints.
- Preserve stream state on disconnect. Distinguish a canceled answer from a completed one. Ensure retry/edit creates the intended branch or replacement without duplicate history.
- Validate tool arguments before invocation. Require the appropriate approval after model planning and before execution. Verify actual results before the assistant claims success.
- For multi-step requests, show dependencies and partial results. Persist resumable progress for long operations; avoid restarting completed external actions.
- Track provider latency, errors and token cost. Use bounded retries and circuit breakers for repeated outages. Support clear offline/local-provider states.

**Acceptance:** deterministic scenarios cover normal chat, tool success/failure, multi-action partial failure, malformed arguments, approval refusal, streaming disconnect and retry. Every claim of action completion matches an execution record. No duplicate turn or unintended repeat action appears after restart.

### B. Voice, wake word and speech

**Daily-use outcome:** speech works from anywhere, stops immediately when interrupted, and recovers when devices change.

- Consolidate recording/transcribing/thinking/speaking/canceling into one lifecycle with a turn ID. Discard stale callbacks from earlier turns.
- Handle missing microphone, revoked permission, unplugged device, Bluetooth switching, silence and excessive recording duration.
- Improve endpoint detection, noise handling, multilingual transcription and pronunciation through a fixed evaluation set. Test quiet and noisy rooms.
- Keep sentence playback ordered. Bound audio queues, cancel both capture and queued speech, and release media tracks and audio contexts.
- Verify hotkey press/release across focus changes and sleep/resume. Surface conflicts and unsupported combinations.
- Keep wake-word inference local where implemented. Benchmark false activations and missed activations rather than judging by a short demonstration.

**Acceptance:** 50 start/cancel cycles, device-switch and resume cases leave no active recorder or orphan audio. Record p50/p95 transcription and first-audio latency. Separate local latency from provider/network delay. Test supported languages with real speakers before claiming quality.

### C. Conversations, search and memory

**Daily-use outcome:** users find previous work and stored preferences accurately, can correct them, and can remove them.

- Add stable message IDs, consistent edit/truncate behavior and transaction boundaries between thread metadata and messages.
- Validate keyword/semantic search with typos, punctuation, long queries, empty queries and large histories.
- Track memory source and last update. Allow correction, deletion and importance adjustments without silently reintroducing removed content.
- Deduplicate memories and resolve contradictions explicitly. Apply retention and deletion consistently to local search and sync.
- Evaluate retrieval on a fixed, versioned dataset containing relevant, irrelevant, duplicate and contradictory examples. Measure ranking and answer grounding.
- Expose pending/synced/conflict/error states. Preserve edits through storage failure and support safe export/restore.

**Acceptance:** restart-safe CRUD, correct deletion, relevant retrieval, no cross-account results, and predictable concurrent edits across two isolated profiles. Benchmark results are attached to the change.

### D. Personas and personalization

- Apply Buddy/Savage/Calm, language, reply length and user notes consistently across chat, voice, briefing and companion reactions.
- Keep personality from obscuring errors, permissions or actual action status.
- Validate prompt-injection resistance of user notes and retrieved content. Keep behavioral preferences separate from tool authorization.
- Improve memory-based personalization with source visibility and an easy reset.

**Acceptance:** a fixed set of prompts demonstrates consistent tone and task correctness across all surfaces, including failures and refusals.

### E. Planner, tasks, reminders, notes and calendar

**Daily-use outcome:** a user can plan work, receive accurate reminders and keep notes without losing edits.

- Parse natural-language dates into an explicit preview with timezone and recurrence. Ask only when ambiguity affects the scheduled result.
- Preserve structured due dates, priority, category, completion time and recurrence rules. Support clear overdue and missed-reminder behavior.
- Use stable occurrence IDs to prevent duplicate notifications. Define what happens after sleep, app downtime, timezone changes and daylight-saving transitions.
- Make note edits durable, with conflict handling, undo where supported and export that retains formatting and attachments.
- Reconcile calendar refresh, removed events and expired provider access. Show last successful refresh and incomplete-source warnings.
- Make task suggestions actionable links to real records, with confirmation before changing existing commitments.

**Acceptance:** restart, sleep/resume and simulated-clock tests produce the expected occurrences exactly once. UI round trips preserve task/note content and failed saves keep drafts.

### F. Focus and daily briefing

- Base timers on elapsed time with persisted session state, not a decrementing UI counter. Define pause, stop, completion and resume semantics.
- Respect do-not-disturb without silently losing important reminders.
- Build briefings from current tasks, calendar, reminders and configured sources. Mark stale/unavailable sources and link to the underlying item.
- Avoid duplicate startup greetings or repeated briefings across main window, sidecar and voice.

**Acceptance:** one focus session has one history record across restart. A briefing remains useful when some sources fail and never invents an event or unread count.

### G. Routines and automation

**Daily-use outcome:** a saved automation runs for the configured event, reports every step, and can be stopped or repaired.

- Verify time, manual, voice and app-launch triggers through actual event sources. Reject unsupported or malformed definitions at save time.
- Atomically claim occurrences. Define overlap policy, concurrency limits, retry policy and missed-run handling.
- Model steps with validated inputs, explicit dependencies and result references. Check requirements before starting.
- Offer a dry-run preview for consequential routines. Require per-action approval where appropriate, including background runs.
- Persist run/step status and errors. Distinguish recovery from a new execution; retain completed step results.
- Handle deletion/renaming of routines with attached triggers and reload schedules after edits.

**Acceptance:** every accepted trigger has a demonstrable execution path. Duplicate events, restart during a run and partial provider failure do not produce unapproved repeat actions. Run history accurately identifies the failing step.

### H. Integrations, mail, messaging and GitHub

**Daily-use outcome:** connecting a service enables a clearly described capability with reliable status and recovery.

- Report disconnected, connecting, connected, degraded, expired and permission-denied states based on verified responses.
- Store secrets in the existing vault and tokens with appropriate account ownership. Revoke/clear local access on disconnect.
- Validate scopes and recipient/channel/repository targets before actions. Show an exact preview before external messages or destructive changes.
- Use pagination, incremental sync, timeouts, rate-limit handling and bounded caches.
- Implement provider-specific health checks that avoid side effects. A token being present is insufficient to show “connected.”
- For mail, distinguish drafts, sending, sent and unknown delivery outcome. For GitHub, show repository/branch and operation result. For messaging, show destination and external message ID when available.

**Acceptance:** test each connector with isolated credentials through connect, read, authorized write, expired token, revoked scope, offline and disconnect. Every failure provides a usable recovery path.

### I. Music and media

- Prefer authoritative playback sessions and preserve source/confidence when falling back to window-title hints.
- Keep play/pause/next/previous, queues and imported playlists consistent with the actual selected player.
- Resolve multiple-player conflicts predictably and expose the active target.
- Isolate Windows media/COM work on a correct lifetime/thread boundary; reproduce native diagnostics before treating that path as stable.
- Cancel metadata work when views close and coalesce repeated requests across Home, Music, Notch and Riff.

**Acceptance:** external playback changes appear consistently across views. Track changes and player exits never leave a false playing state. Tests cannot control the owner's player.

### J. Designs Studio

- Persist generation jobs with provider, prompt, dimensions, state and errors. Validate provider/model capabilities before submission.
- Show real progress when available and honest waiting state otherwise. Handle cancellation and provider completion after client disconnect.
- Store output atomically with metadata, thumbnails and exportable originals. Validate files before declaring success.
- Support reopening and exporting saved designs after restart. Preserve prompts after failures and make retry costs/limits visible.

**Acceptance:** successful output is a usable file; failed/canceled jobs retain understandable status. Repeated clicks and refreshes do not accidentally create duplicate billable requests.

### K. Activities, analytics and notifications

- Derive counts from defined events and execution records. Document each metric's time range, timezone and inclusion rules.
- Make activity entries navigable to the underlying action/result. Offer undo only when reversal is actually supported.
- Surface persistence/query errors separately from an empty history.
- Deduplicate notifications and synchronize dismissal across surfaces. Preserve a bounded history and respect user severity/channel preferences.

**Acceptance:** a known action sequence yields predictable totals and timeline entries. No fabricated metric, double count or resurrected dismissed alert appears after refresh.

### L. System, security, screen understanding and controls

- Timestamp telemetry and handle partial/unsupported hardware explicitly. Bound polling and expensive process enumeration.
- Use exact targets for process control, file changes and system actions. Validate again immediately before execution.
- Name the actual scan engine and distinguish clean, suspicious, incomplete, failed and unavailable results.
- Bound web/deep scans by authorized target and scope. Support cancellation and evidence-based reports.
- Keep screenshot/clipboard/location access tied to clear user intent and visible state. Redact diagnostics and avoid silent uploads.
- Test screen-guide coordinate transforms on multiple displays and DPI levels. Avoid automatic clicks unless explicitly enabled.

**Acceptance:** unavailable capabilities report accurate status; canceled scans stop work; denied approvals prevent execution; screen targets align on tested displays.

### M. Riff and the Notch

- Refine the current dark, matte design at actual desktop sizes. Keep the 3D model, docked head, Settings preview and fallback visually consistent.
- Review all 44 clips for distinct poses, anticipation, timing, weight, follow-through and clean loops. Improve weak clips before counting more animations.
- Check arms, ears, eyes, tail and accessories through transitions. Add export sampling tests so important transforms survive Blender-to-GLB export.
- Use one prioritized behavior controller for lock/hidden, drag, safety countdown, voice, direct interaction, contextual reactions and random habits.
- Vary music moves and cooldown-based habits while suppressing repetition. Preserve Cinema Quiet and reduced-motion preferences throughout movement and rendering.
- Keep drag/dock/perch/teleport within usable display bounds. Verify display removal, taskbar placement, fullscreen and click-through regions.
- Verify each Notch tile from action through result. Keep keyboard access, focus behavior and small text usable.
- Preserve explicit Rage Lock arming, deliberate taps, Escape cancellation, cooldown and OS confirmation. Validate physical lock separately from animation previews.

**Acceptance:** all clips and key transitions are visually reviewed; 100 scripted transitions leave no stuck state. Docking and display changes produce no focus theft, invisible click blockers or window-size drift.

### N. Accounts, cloud, web, plans and entitlement

- Harden callback state/verifier handling, token lifecycle, logout, offline cached identity and explicit revocation semantics.
- Verify account ownership on every cloud read/write. Keep chat/memory synchronization resumable and conflict-aware.
- Enforce quotas server-side with atomic reservation/refund semantics and bounded request sizes. Test concurrent requests and provider failures.
- Keep admin authorization separate from ordinary user access; validate reporting and bug-upload permissions.
- Make current plan limits and usage accurate. Existing upgrade surfaces should describe available behavior. Paid checkout and entitlement implementation require approved product scope and credentials.

**Acceptance:** unauthorized requests fail, simultaneous requests cannot bypass quotas, logout clears active access, and cross-account reads/writes are denied in independent tests.

### O. Settings, onboarding, help and diagnostics

- Validate settings centrally, migrate old preferences and show when a restart is needed.
- Explain unavailable capabilities at the point of use, preserve user input on save failure and support scoped reset with a preview.
- Make onboarding reach a successful chat/voice/task outcome. Support permission denial, missing devices, offline state and returning users.
- Offer searchable help linked to actual features, build/version identity and a redacted diagnostic preview.
- Make bug reports capture reproducible steps, expected/actual outcome, relevant logs and optional user-approved screenshots.

**Acceptance:** a new isolated profile completes onboarding; denied permissions remain recoverable; diagnostics contain no secrets or unrelated personal content.

## 5. Optimization programme

Performance targets below are provisional engineering budgets. Establish a reproducible baseline on an 8 GB integrated-GPU Windows laptop and the development PC, then adjust only with recorded reasons.

| Layer | Concrete changes to evaluate | Measurements and gate |
| --- | --- | --- |
| Startup | Paint shell before slow initialization; defer optional integrations and heavy views; lazy-load Three.js and Settings tools | Ten cold/warm runs, p50/p95 time to first useful UI; target 20% improvement in the slowest measured startup stage |
| Electron main | Remove synchronous heavy I/O/CPU work; bound IPC payloads; use async workers where profiling justifies it | Main-thread responsiveness and long-task traces during startup, scans, sync and shutdown |
| React UI | Narrow store subscriptions, avoid broad rerenders, paginate/virtualize long lists and cache bounded derived results | Smooth scrolling with 10,000-history fixtures; local input feedback targeted below 100 ms p95 |
| Riff/GPU | Lazy model loading, reuse immutable resources, cache object references, reduce repeated scene traversal, stop idle frame scheduling | Stable 30 fps on target GPU; no repeated GPU draws when hidden/locked; 50 mount/unmount cycles with stable resource counts |
| Notch | Coalesce status updates, share media/telemetry snapshots, refresh only visible content where possible | No duplicate periodic requests from each tile; stable CPU while collapsed |
| Python service | Bound worker pools, isolate native integrations, avoid repeated imports/probes, cancel stale work | Queue depth, concurrency, p95 local API latency and shutdown completion |
| Database | Inspect query plans, add justified indexes, batch writes and incremental reads, bound transactions and history retention | Search/CRUD on realistic 10k–100k fixtures; record query plans and before/after timings |
| Network/sync | Incremental cursors, pagination, exponential backoff, deduplication and bounded concurrency | Requests/bytes per idle hour and sync lag; zero busy retry loop while offline |
| AI/voice | Trim irrelevant context, reuse safe cached metadata, stream results, bound audio queues and cancel promptly | Tokens/cost per successful task, first token/audio latency, proposed local cancel target below 200 ms |
| Background work | Single scheduler ownership, event-driven updates, adaptive polling and sleep awareness | Idle CPU/power with main closed, pet visible, pet hidden and laptop on battery |
| Packaging | Audit native binaries, exclude development assets and inspect sidecar dependencies | Installer/download size, fresh-install success, cold launch and update success |
| Resource lifecycle | Dispose renderer resources, remove listeners/timers, close audio/media handles and release subprocesses | One-hour soak followed by repeated navigation; no monotonic retained-resource growth |

Use Chrome/Electron traces, Python profiling, SQLite query plans and renderer counters. Optimize measured hotspots. Retain a reference measurement fixture so improvements are comparable.

## 6. Cross-feature acceptance journeys

1. **Morning start:** cold launch, restore account, refresh sources, show an honest briefing, create a task and reminder, begin focus.
2. **Hands-free work:** hold-to-talk, ask for an action, approve it, hear the result, interrupt playback, continue the same conversation.
3. **Research to memory:** research a question, inspect supporting sources, save a note and memory, restart, retrieve and correct both.
4. **Music and concentration:** start an external player, control it through Notch, observe Riff, enter focus/movie quiet mode, pause playback and return to idle.
5. **Automation under failure:** launch a routine, complete the first step, fail the provider step, inspect history, retry safely and verify no duplicate external effect.
6. **Two-device continuity:** edit a thread and memory, go offline, make another edit, reconnect and resolve conflict without crossing accounts.
7. **Creative session:** submit a design job, navigate away, reopen status, export the result, then test provider failure and cancellation.
8. **System help:** inspect a real system issue, approve a bounded action, cancel a scan and verify both the action record and visible status.
9. **Recovery day:** disconnect network, unplug mic, sleep/resume, remove a monitor and restart the sidecar. Preserve work and recover each surface.
10. **Upgrade day:** install a candidate on a dedicated profile, migrate existing data, update, simulate failure, restore safely and uninstall with the requested data policy.

Each journey records build identity, environment, steps, expected result, actual result and evidence. Screenshots alone cannot verify persistence, permissions or external effects.

## 7. Delivery sequence

| Milestone | Work | Completion gate |
| --- | --- | --- |
| M0 — Reproducible baseline | Reconcile accumulated changes, investigate native test diagnostics, isolate real OS effects, establish measurements | Full candidate suite completes without unexplained native faults; current feature evidence is accurate |
| M1 — Trustworthy execution and data | Shared operation states, safe retries/cancellation, ownership, migration/backup/restore, IPC boundaries | Fault-injection and two-account tests pass; no known data-loss or unauthorized-action defect |
| M2 — Core daily workflows | Chat, voice, memory, planner, focus and routines | Journeys 1–3 and 5 pass through real UI with fixture providers and isolated storage |
| M3 — Connected capabilities | Integrations, media, designs, activities, system tools and cloud APIs | Provider-specific tests and journeys 4, 6–8 pass using authorized test accounts |
| M4 — Experience and efficiency | Riff quality, Notch, accessibility, startup, CPU/GPU/RAM, packaging optimization | Visual/interaction acceptance and measured performance improvements |
| M5 — Release qualification | Recovery journeys, physical Windows tests, installer/update/rollback, seven-day soak | Candidate evidence, known issues and rollback procedure are complete |
| M6 — Closed beta learning | Small tester group, structured feedback, crash and task-success triage | Critical defects resolved and ordinary daily workflows remain stable |

Performance measurement starts at M0 and continues through every milestone. M4 consolidates improvements rather than postponing them. Split work into focused, reviewable changes; parallel work requires distinct file ownership and agreed API contracts.

## 8. Definition of done and release gates

A feature is ready when its user outcome, normal entry point, error recovery, persistence/ownership, performance and tests all meet its acceptance criteria. Track implementation and verification separately.

Release requires:

- No known critical crash, data-loss, account-leakage or unapproved-action defect.
- A completed isolated automated suite and explained warnings/skips/native diagnostics.
- Verified supported Windows layouts, devices, lifecycle and key feature journeys.
- A reproducible packaged build, successful fresh install/update and tested recovery path.
- Honest known issues, redacted diagnostics and useful tester feedback collection.

Use proposed reliability targets such as 100 consecutive scripted local journeys without unexplained failure as gates for the tested environment, not guarantees for all hardware or providers.

## 9. Work-item format and coordination

Every work item records the user problem, current evidence, implementation scope, dependencies, owned files, acceptance checks, performance comparison, rollback and remaining limitations. Update the Handbook and this plan's progress entry with verified outcomes.

Prefer fixing normal code paths over test-only bypasses. A native dependency or external service failure must be diagnosed or represented explicitly. Retrying until green does not resolve instability.

Immediate queue:

1. Capture and reproduce the native diagnostic in minimal subprocesses; identify dependency and thread/lifetime conditions.
2. Reconcile current scheduler, memory, media, sync and security changes against historical findings and regression tests.
3. Define common action/result/cancellation semantics and implement the highest-risk inconsistencies.
4. Complete daily-use journeys for chat/voice, planner/routines and memory/sync.
5. Profile startup/background usage and Riff lifecycle; implement measured optimizations.
6. Extend remaining provider, system, creative and release journeys until all retained features have evidence.

## 10. Research basis

The following primary documentation informs the implementation and verification strategy:

- [Electron performance](https://www.electronjs.org/docs/latest/tutorial/performance) — profile startup, process work and resource usage before optimizing.
- [Electron security guidance](https://github.com/electron/electron/blob/main/docs/tutorial/security.md) — sandboxing, isolation, permissions, navigation and IPC sender validation.
- [Three.js resource lifecycle](https://threejs.org/manual/pages/how-to-dispose-of-objects.html) — explicit GPU resource cleanup and diagnostic counters.
- [SQLite backup API](https://sqlite.org/c3ref/backup_finish.html) — consistent database snapshots and backup connection lifecycle.
- [Playwright retries](https://playwright.dev/docs/test-retries) — distinguish stable results from intermittent passes.
- [W3C animation accessibility](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions) — allow suppression of nonessential motion.
- [Windows media sessions](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssession) — playback information depends on participating applications.

Targets and proposed improvements in this plan are engineering recommendations. They are not statements that the current implementation has passed these gates.
