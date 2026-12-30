# KALKI upgrade baseline

> Historical evidence. The active consolidated execution plan is [MASTER_PLAN.md](MASTER_PLAN.md).

**Phase 0 · 2026-12-03 · Review required.** Inspected `main` at `351b3bfd5a23072fb9558312166337ab572513aa` (beta.9). GitHub CLI returned zero open pull requests. The checkout already had unstaged desktop package and lockfile changes adding `koffi`, the previous audit documentation, and an untracked `.serena/` directory. This phase changes documentation only. Keep existing features and use the supplied Dexter screenshots as references for movement, docking and expression.

Read the repository instructions, Handbook, Roadmap, v2 plan and supplied whole-application plan. The [feature matrix](FEATURE_MATRIX.md) maps the current checkout to the brief. The [December audit](PROJECT_REPORT_AND_PLAN_2026-12-03.md) records the earlier defect reproductions.

| Plan area | Status | Baseline evidence |
| --- | --- | --- |
| Canonical logo and asset consistency | CONFIRMED | Symbol mark, layered ICO and companion asset tests exist. Installer and marketing rendering still need visual checks. |
| Cyber-cat and companion pipeline | PARTIAL | Beta.9 includes the original Sentinel model and pose atlas. The approved cat concept, rig and full animation catalogue remain open. |
| Rage Lock and glitch | PARTIAL | Opt-in native lock path, Escape, cooldown and OS event confirmation are present and mocked tests pass. Physical lock and unlock remain an owner gate. |
| Notch and Electron behavior | PARTIAL | Twelve tiles and display removal handlers exist. Physical hit zones, focus, fullscreen and DPI remain unverified. |
| Renderer error boundary | ALREADY FIXED | `RootErrorBoundary` wraps the entry points in `desktop/src/renderer/src/main.tsx`. |
| Voice, media and memory | PARTIAL | DSP, media confidence, local hybrid retrieval and encrypted persistence are present. The real-device and failure-path checks remain. |
| Productivity and routines | BROKEN | Non-time trigger records save without dispatch. Invalid time specs and silent failures need repair. |
| Current web deployment and physical release | NOT TESTED | Existing artifacts and code do not verify today's deployment, actual installer, updater or uninstall. |
| Companion art and beta distribution | OWNER DECISION REQUIRED | Review original concept before rigging. Installer distribution and physical power tests have separate approval gates. |

## Checks on this checkout

- Desktop `npm --prefix desktop run typecheck`, `npm --prefix desktop run build` and `npm --prefix desktop test` passed. Six tests cover Rage Lock logic. The build reports a 1,353.12 kB main renderer bundle. This measures bundle size only.
- Web `npm exec -- tsc --noEmit` and `npm run lint` passed from `web/`. ESLint reported two `no-img-element` warnings in the admin client. A web production build and provider-backed workflows still need isolated configuration.
- Full `npm audit` reported zero known vulnerabilities for both npm projects on the observed local manifests.
- Full Python command `.venv\Scripts\python -m pytest -o addopts= -q -rs` used the test profile isolation hook. During `test_llm_multi_tool_orchestration_play_music_and_dance`, pytest's fault handler reported Windows COM error `0x8001010e` from `media_mod._run_coro`. The mocked AI request had reached native Apple Music code. The run later displayed a failure marker and stalled without producing a summary. It was interrupted. See the focused rerun below.
- Focused rerun of isolation, brand, rage lock, media detection, memory, ecosystem and M4 backend tests with `-k 'not llm_multi_tool and not apple_music'` finished with **39 passed, one failed, one deselected**. The playlist test expected `KALKI Music` and got `Apple Music` (`tests/test_m4_backend.py:437`). This is a second check that depends on ambient media state. The filter excludes the known COM test but does not isolate the remaining tests from Windows media.
- Visual captures and startup/idle measurements are open. The development Electron entry point calls `setAsDefaultProtocolClient` before the single instance check even with a separate user-data directory. Use a disposable Windows account or add an isolated launch path before capturing real windows. The attached screenshots show the reference app and cannot serve as KALKI baseline measurements.

## Prioritized work packages

| ID | Priority | Work and acceptance check |
| --- | --- | --- |
| UP-01 | P0 | Isolate Windows effects in tests. Stub native playback at the orchestration boundary, ensure the suite cannot touch desktop media or lock state, and rerun the full suite to completion. Separately validate real media handling on a dedicated Windows account. |
| UP-02 | P0 | Add a safe desktop review entry point. Keep OS protocol registration and native hooks scoped to normal launches. Capture actual windows and record repeatable startup, idle CPU and memory observations. |
| UP-03 | P0 | Verify account/IPC/sidecar/updater and backup invariants with temporary profiles, mocked external services, two-account sync and failure/restart cases. |
| UP-04 | P1 | Fix schedule validation, trigger dispatch and duplicate execution. Make memory and history errors visible. Retain every trigger and feature. |
| UP-05 | P1 | Review original cyber-cat concepts, then implement and verify the approved art and companion runtime. Exercise Notch and desktop interactions without copying the reference visuals. |
| UP-06 | P1 | Complete the feature matrix with real UI and physical evidence. Verify microphone, displays, fullscreen, installer, updates and lock recovery before closed beta. |

Phase 0 has established the source and test baseline. Its visual, performance and review gates remain open. No release or product acceptance is implied by the completed checks.
