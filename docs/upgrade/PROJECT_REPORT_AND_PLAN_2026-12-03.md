# KALKI project report and improvement plan

> Historical evidence. The active consolidated execution plan is [MASTER_PLAN.md](MASTER_PLAN.md).

Prepared 3 December 2026. Covers the current working tree on `main`, based on commit `0157f58`, including substantial uncommitted beta.10 and Riff work. Preserve every currently retained feature. The goal is a dependable closed beta with a distinctive dark cartoon companion.

## Project assessment

KALKI has broad functionality and a working desktop build. The largest gap is consistent, reproducible evidence that its combined features work together on real Windows hardware. Priorities should therefore move from feature expansion toward integration, animation quality, error recovery and release verification.

The earlier audit is historical. Current scheduler code now includes trigger validation, occurrence keys and persistence-error reporting. Memory UI now displays load and mutation errors. These changes deserve verification against the original failure cases rather than repeating the old bugs as current facts.

| Area | Current evidence | Main improvement |
| --- | --- | --- |
| Desktop platform | Electron main/preload/React build previously passed after Riff integration | Review the accumulated diff as coherent work packages and verify lifecycle, IPC, startup and shutdown together |
| Backend | New regression tests cover scheduler, media, hardware and memory | Eliminate native test diagnostics and isolate OS integrations |
| Riff | Editable Blender scene, approximately 1 MB GLB, 44 named clips, common desktop/Notch/Settings renderer | Improve motion distinctiveness, transitions and small-size readability; measure resource use |
| Voice | Device handling, audio processing, transcription, TTS and interruption paths exist | Verify actual microphones, Bluetooth changes, silence, cancellation and offline recovery |
| Productivity | Planner, focus, notes, reminders and routines have UI/backend implementations | Verify every save, trigger and restart path through the UI |
| Data and accounts | Local encrypted storage, Clerk account flow, cloud chat/memory sync | Prove ownership isolation, migration safety, conflict handling and recoverability |
| Integrations | Music, calendar, mail, GitHub, Discord and Telegram paths exist | Exercise connection, expired credentials, denied scopes, failures and explicit approval flows |
| Creative and insight tools | Designs, activities and analytics exist | Trace real user actions into persisted assets, history and accurate metrics |
| Release | Historical beta.9 installers exist; package version now reads beta.10 | Build and test a reproducible candidate from a reviewed commit |

## Verification and uncertainty

Latest check in this reporting task:

`.venv\Scripts\python -m pytest -o addopts= -q tests/test_riff_asset.py tests/test_beta10_core_and_astra.py tests/test_ecosystem_upgrades.py`

The command completed with **18 passed, one warning**, but emitted native access-violation diagnostics during module import/garbage collection. The stack included configuration/vault/keyring imports. That stack alone does not establish the native root cause. A successful pytest exit cannot close this reliability issue.

Earlier in this session, desktop typecheck/build, ten desktop tests and four asset tests passed. Eight Riff states were rendered in headless Edge with no page errors. Those checks do not establish complete runtime behavior or packaged-install quality. No full suite, live cloud, hardware soak, fresh installer or update test was performed for this report.

The working tree contains broad changes from overlapping work. Preserve them, identify provenance, and review in focused groups before preparing a release. Avoid staging unrelated files into a companion-only commit.

## Research and implications

1. **Profile before setting performance claims.** Electron recommends measuring the running application and optimizing observed bottlenecks. Record cold start, idle CPU, process memory and interaction latency on named hardware. The renderer bundle grew from roughly 1.35 MB before the 3D integration to roughly 2.93 MB afterward, measured as build output rather than runtime memory. Lazy-load the 3D renderer and heavy pages, then compare actual startup traces. [Electron performance guidance](https://www.electronjs.org/docs/latest/tutorial/performance)
2. **Audit native boundaries.** Electron's guidance calls for sandboxing, context isolation, restrictive CSP, safe navigation and validation of IPC senders. Add negative tests for untrusted frame/sender, malformed route, external URL and privilege-sensitive action. Keep the existing protections while expanding features. [Electron security checklist](https://github.com/electron/electron/blob/main/docs/tutorial/security.md)
3. **Manage GPU resources deliberately.** Three.js requires explicit disposal of GPU-backed objects. Test repeated mount/unmount and context loss, inspect renderer resource counts, and verify stabilization after cleanup. The existing renderer disposes resources, but sustained measurements remain missing. [Three.js cleanup](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)
4. **Make movement optional.** Reduced motion should suppress nonessential animation. Verify the whole behavior controller as well as visual rendering, so random movement/teleports do not continue merely because model clips are paused. [W3C animation guidance](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)
5. **Back up databases through a consistent snapshot.** Validate current backup code against SQLite's backup API and restore the snapshot into a temporary database for integrity checks. Avoid assuming a copied live database file is sufficient. [SQLite backup API](https://sqlite.org/c3ref/backup_finish.html)
6. **Keep flaky tests visible.** Use repeat runs and diagnostic traces to investigate instability. Classify retries explicitly instead of presenting eventual passes as consistently reliable tests. [Playwright retries](https://playwright.dev/docs/test-retries)

These sources guide the proposed work. They do not certify KALKI's implementation.

## Ordered delivery plan

Effort ranges are planning estimates for focused engineering work, excluding provider access, owner reviews and elapsed hardware soak. Re-estimate after each gate.

| Order | Package | Estimated effort | Deliverable and exit gate |
| --- | --- | --- | --- |
| 1 | Reconcile and stabilize | 2–4 days | Review current changes, record dependency versions and native diagnostics, reproduce in minimal subprocesses, and complete the entire isolated test suite without unexplained native faults |
| 2 | Protect data and actions | 3–5 days | Cross-account and IPC negative tests, tested migrations and backup/restore, explicit approval behavior, safe cancellation and authenticated cloud limits |
| 3 | Refine Riff | 4–7 days | Distinct movement sequences and expressions, deterministic behavior priorities, verified transitions, small-size visual QA, reduced-motion and resource tests |
| 4 | Finish feature journeys | 5–8 days | End-to-end evidence for every retained feature family, including failure and retry paths |
| 5 | Voice and media quality | 3–5 days | Real-device test matrix, interruption/recovery, reliable media classification and quiet behavior |
| 6 | Release qualification | 3–5 days plus 7-day soak | Packaged clean install, update, rollback, uninstall, DPI/multiple displays, signed-off known issues and closed-beta candidate |

Packages 2–5 can be split into non-overlapping work after package 1 stabilizes the baseline. Start with a single reviewed change at a time where files or contracts overlap.

## Riff improvement specification

### Visual direction

- Preserve charcoal fur, a black hoodie, smoked goggles and restrained silver details. Keep a small warm accent for intentional state feedback.
- Test on light and dark desktops at 24, 48, 96 and 156 pixels. Separate face, hoodie and background with shape and value, with minimal gradients.
- Improve the cat silhouette, paws, ears and hoodie folds through deliberate modelling. Inspect side and rear views as well as the front.
- Keep Blender, GLB, runtime face overlays and the SVG fallback visually consistent. The current fallback still reflects the earlier design.

### Animation quality

The 44 clip names establish coverage, but several clips share motion patterns. Current articulation uses parented objects rather than a skinned skeleton. Evaluate clip quality individually before deciding whether armature deformation is needed for shoulders, elbows and expressive paws.

| Family | Desired behavior | Acceptance |
| --- | --- | --- |
| Idle | Breathing, blinks, ear flick, subtle tail motion, brief glances | Natural variation with cooldowns and no constant distraction |
| Music | Head-bob, foot tap, sway, dance and air guitar | Rotate distinct moves while audio is playing; stop on pause or higher-priority activity |
| Movie | Settle into a chair, glance, relaxed watching | Use confident media metadata; quiet mode stays silent and still; avoid invented reactions to movie content |
| Appearance | Peek, entrance, teleport-out/in and landing | Complete once, keep bounds stable and avoid appearing over active controls |
| Poke and anger | Flinch, side-eye, annoyance, warning and rage | Escalation is visually distinct; drag/double-click cannot count as deliberate pokes |
| Voice | Listening attention, thinking, speaking and recovery | Voice states interrupt idle work; mouth follows actual speech level |
| Habits | Watch-check, grooming, yawn, stretch, laptop, shrug and tail chase | Distinct poses, prop alignment and repeat suppression |
| Movement | Walk, dash, drag, drop, perch and dock | No foot sliding, clipping, stuck pose, growing window or focus theft |
| Rest | Drowsy, asleep and wake | Closed eyes, gentle rest and reliable wake after user activity |

Create a contact sheet and short video for every clip and representative transition. Compare the first, middle and final frame. The asset test currently checks named channels, not whether the intended movement survived export. Add sampled-transform checks for key body parts and visual checks for silhouette, clipping and props.

Implement one explicit interruption policy: OS lock/hidden state, drag, armed safety countdown, voice, direct interaction, contextual reaction, then random habit. Validate the exact precedence with tests. Ensure canceled asynchronous habits cannot move the pet later.

Music behavior currently uses playback metadata, not beat detection. Improve variation first. Any future audio analysis needs an explicit user-controlled capture choice. Movie context should remain metadata-based unless the user deliberately enables screen understanding.

## Whole-application work

| Feature family | Work to complete | Proof of completion |
| --- | --- | --- |
| Chat and providers | Stream interruption, retry/edit history, provider timeout/fallback, attachment limits and actionable errors | Same turn completes or cancels once; history remains correct after restart |
| Memory and search | CRUD failures, query edge cases, deletion, encrypted persistence and retrieval benchmark | Relevant results on a fixed dataset, deleted memories absent, no lost edits |
| Accounts and sync | Sign-in callback validation, logout, offline cache, two-account boundaries, concurrent edits and revocation behavior | Two isolated profiles exchange only authorized data and resolve conflicts predictably |
| Planner and calendar | Dates/time zones, recurring reminders, missed events, snooze and calendar-provider failures | Simulated clock, restart and offline journeys produce expected notifications |
| Routines | Revalidate new validator/claim code; test all trigger types, overlapping runs, reboot and error history | Each accepted trigger has a demonstrable dispatch path and duplicate claims are prevented |
| Focus | Start/pause/stop, restart, sleep and notification suppression | Timer/history remain accurate across lifecycle transitions |
| Integrations and mail | Credential expiry, scopes, disconnect, rate limits and send confirmation | Sandbox provider tests and visible errors, with no unapproved outbound action |
| Music | Provider selection, queue, playback status and media event ordering | Consistent controls and metadata with external players starting/stopping |
| Designs | Provider errors, job cancellation, export and library persistence | Generated or failed status matches actual job outcome; saved assets reopen |
| Activities and analytics | Persist action results, reconcile counts, expose history errors | Known fixture actions generate the expected timeline and totals |
| System and security | Partial telemetry, Defender unavailable, scan cancellation, process target/approval checks | Unknown/error states remain explicit; bounded authorized actions complete correctly |
| Notch and navigation | Tile hit zones, keyboard navigation, focus, clipboard and notification behavior | No invisible click blocking or unintended focus changes across layouts |
| Settings and onboarding | Defaults, reset scope, permission denial, recovery and first successful task | New test profile reaches a useful result and can revisit setup |
| Help and diagnostics | Version/build identity, redaction, export preview, known issues and reproducible bug reports | Tester report is useful without exposing secrets or unrelated content |
| Cloud and web | API auth, quotas, payload limits, concurrency and provider failure behavior | Isolated API tests verify access, billing-independent quotas and retries |
| Installer and updates | Packaged native modules, protocol registration, upgrade, rollback and uninstall | Dedicated Windows test account preserves data across successful and failed upgrades |

## Measurement and testing gates

Proposed targets below are engineering goals, not current measured results.

- Riff renders at a stable 30 fps on the target integrated GPU, with a 95th-percentile animation frame under 33 ms.
- Hidden/locked companion performs no repeated GPU rendering. Paused previews redraw only when the user changes the view or pose.
- Fifty open/close cycles show no monotonic resource growth after cleanup.
- Record cold and warm startup separately across ten runs. First establish a baseline, then target a 20% improvement for the slowest measured stage.
- Voice cancellation stops local recording/playback within a proposed 200 ms budget. Report server/network completion separately.
- Run 100 scripted companion transitions and 50 voice start/cancel cycles without a stuck state.
- Capture 100%, 125%, 150% and 200% DPI layouts on supported display setups.
- Test each feature in success, empty, loading, offline, permission-denied and failure/retry states where applicable.
- Maintain fixture-based CI for Python, desktop and web. Hardware/provider jobs are explicitly opt-in and use dedicated test profiles.

## Release decision

Prepare a beta only after the candidate commit has a complete reproducible test report, no unexplained native faults, no known data-loss or ownership defect, and successful install/update checks. Keep real workstation locking as an explicit physical-test action. Distribute to the first small tester group with a seven-day feedback window and prioritize crashes, lost data, stuck voice and focus theft.

Paid checkout, new paid providers and broad new features can follow the reliability gates. Preserve the current feature set throughout this work.

## Immediate work queue

1. Reproduce the native test diagnostic in isolated subprocesses and identify the responsible native dependency or initialization path.
2. Review current scheduler, memory, media and sync changes against their regression tests; reconcile historical reports.
3. Add Riff transition/export validation, fix fallback style consistency and make paused rendering event-driven.
4. Split heavy 3D code from initial UI loading and measure startup/GPU/process usage.
5. Build reproducible end-to-end journeys and produce the dedicated Windows verification report.
