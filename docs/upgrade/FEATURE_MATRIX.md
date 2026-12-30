# KALKI Feature & Risk Matrix

See [2.5.1 results](2.5.1-STABILITY.md) for the published build and outstanding checks.

## Historical 2.5.0 stabilization checks
**Updated:** 27 Dec 2026
**Active Execution Plan:** [`MASTER_ROADMAP.md`](../MASTER_ROADMAP.md) · [`PLAN_90_DAY_EXECUTION.md`](../PLAN_90_DAY_EXECUTION.md)

| Existing feature | Verified locally | Release check |
| --- | --- | --- |
| Screen guide tests | Simulate threads and delays only within the guide to preserve normal polling intervals in unrelated workers. | Exercise desktop actions on a test profile |
| Windows update feed | Verify stable metadata against the checksum file. Mismatch tests and a check against the published 2.4.6 files passed. | Compare the live manifest and both download destinations after rollout |
| Windows release checks | Verify the frozen PDF version and reject ImageMath in either packaged program. Separate Windows jobs install the EXE fresh and over checksum-pinned 2.4.6. | Check both job results against the exact installer hash. Confirm real account and hardware behavior separately. |
| Marketplace orders | Verified unpaid checkouts expire locally after 24 hours on reconciliation. Cancelled filter and counts, authorization protection and concurrent payment checks passed locally. | Deploy the website after staging checks for pending, cancelled and delayed capture cases |
| Lock preview | Simulated timers cover the last countdown millisecond, completion, denied native calls and missing OS confirmation. | Keep real OS lock disabled during automated checks |
| What’s new | Per-account version history, ten one-at-a-time previews, Help replay, shortcut capture, conflicts and unavailable hooks. Simulated same-version restart and next release. | Check standalone, automatic and Store upgrades, tray startup and physical shortcut registration |
| Appearance and Bolt | Glacier Glass default, optional Last Light, three classic modes, 440 × 600 sign-in, account-specific preferences | High-DPI display, touch laptop and reduced motion on device |
| First 50 welcome gift | 50 reservations across 55 synthetic users. Repeated requests, deferred claim and interrupted delivery tested. | Staging sign-in, grant both items once, verify on another PC after trial and set campaign start |
| Language discovery | Verified ten built pages including seven localized homepages, setup locale metadata and English FAQ | Check deployed search metadata and translations |
| Account switch | A → B → A with saved looks, new setup, a blocked save and failed engine restoration | Connected browser login, cloud profile and legacy upgrade |
| Trial and onboarding | Compiled UI, simulated active trial, paid, manual, Free and expired states. Eight language selections and narrow window checked. | Confirm entitlement and date against production-like billing, microphone and screen reader |
| Language | Local UI packs, accessible labels, settings, navigation, tray, companion menu and localized dates | Native review, dynamic labels, service messages and untranslated fallbacks |
| Welcome | Admin pause and enable, single claim per account, verified address checks, suppression and uncertain provider outcome | Default off. Verify against staging DB and inbox before enabling |
| Lapsed feedback | Google Forms respondent URL validation, lapsed-only recipient list, opt-in filters and send-time checks | Confirm respondent access and test renewal during queue delay |
| Engine and packaging | Rebuilt server and listener match the checked source and template. Workshop sync passes. | [EXE payload and MSI metadata verified](../STABILIZATION_AUDIT.md#windows-package-and-marketplace-expiry). Resolve signing and Pillow review, then verify clean install and upgrade |
| Admin overview | Daily activity, repeat cloud use, metered cost, opt-in activation and failures, split revenue, missing sources and signed-out view. Five viewport widths checked. | Verify signed-in roles and reconcile staging records against invoices and orders. |
| Diagnostics and example review | Missing, false and malformed engine opt-ins stay off. Counts and reviewed examples remain separate. | Test clean install and upgrade preferences. Keep model ingestion outside this release. [Decision plan](../ADMIN_AI_PLAN.md) |
| Copilot, personalities and greetings | Prompt budget, explicit Savage voice guidance, quiet and disabled startup paths | Live responses and voice quality by language |
| Video and power controls | Contextual fullscreen shortcuts, mandatory shutdown and restart approval, cancellation | Real player focus and timeout UX |
| Speech | Neural HD default, optional Hybrid and offline paths, three-language packaged diagnostic | Clean EXE and upgrade playback |
| Companion and touch | Drag recovery, scaled hit areas, notch tap and low-memory defaults | Physical 4/8 GB and mixed-DPI devices |
| Site | Public installer metadata and localized application links | Validate after deployment |

| **CI/CD & Packaging** | `SHIPPED (Green)` | `.github/workflows/ci.yml` passing on `main`, `npm audit = 0` (`@electron/asar` Dependabot resolved), `v2.4.6` released on GitHub & Partner Center MSIX (`2.4.6.0`), Linux/macOS native previews added, SBOM & Pillow ImageMath audit hardening merged. | Rebuild & promote `v2.5.0` release out of Draft (`V25-01` & `V25-03`). | `KEEP_CORE` · `V25-01` / `V25-03` |
| **Cloud AI Routing & Resilience (27 Dec audit)** | `SHIPPED (Hardened)` | Offline provider/manifest URL preflight (`check:providers`), strict `cerebras`/`openrouter` model ID parsing, vision empty-usage billing separate from fallback, split CRLF SSE metering, and desktop/Python SBOM hash checks. | Live billing ledger & deployed manifest refresh verification. | `KEEP_CORE` · `W1/W2` |
