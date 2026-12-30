# KALKI — 90-Day Master Execution Plan

**Window:** Monday, 14 Dec 2026 → Sunday, 14 Mar 2027 (13 Weeks)
**Baseline:** `v2.4.1` · branch `audit/optimize-and-harden` (`7f45e1f`)
**Capacity:** 1 developer @ **~25 hours/week** (alongside college)
**Effort Scale:** `S` ≤ 0.5 day · `M` 1–2 days · `L` 3–4 days
**Priorities:** `P0` Existential/Blocker · `P1` High · `P2` Medium · `P3` Low

---

## Current stabilization pass

- [x] December 30 · Updated desktop packaging and website lint dependencies. Alerts 25, 27, 28 and 29 are fixed. Both npm audits now run in CI with development dependencies included.
- [x] Aligned the public download guide and source documentation with the [published 2.5.1 builds](upgrade/2.5.1-STABILITY.md). Keep the [release checklist](SUPPORT_AND_OPERATIONS.md) and public files in sync for the next version.

### Earlier checkpoints

- [x] Confirm GitHub marks #24 fixed. Isolate the guide test timers from unrelated services. Keep monitoring Pillow #23.

- [x] Prevent the stable updater from returning a stale manifest for a different release. Test changed metadata, missing installers and an inconsistent file URL.

- [x] Deploy the 2.5.0 website preview and Marketplace expiry to main. Replace real-time lock waits with deterministic timer checks including the unconfirmed case.

- [x] Add isolated clean and 2.4.6 upgrade checks to Windows packaging. Block drafts until CI and both installed launches pass. Check pypdf inside the packaged server and exclude the affected Pillow ImageMath modules.

- [x] Build Windows 2.5.0 x64 installers, verify the extracted payload, test packaged startup and record [hashes and outstanding checks](STABILIZATION_AUDIT.md#windows-package-and-marketplace-expiry).
- [x] Move verified unpaid Marketplace checkouts to Cancelled on reconciliation after 24 hours. Preserve authorizations and accept verified late captures.
- [ ] Resolve signing and Pillow review, test clean install and upgrade, and validate the order fix on staging before site rollout.

### Release guide · 2.5.0 and later

- Owner-requested extension of the existing update card and Help Centre. After setup, present the installed release once per local account, including new users and Microsoft Store installs. Keep future content separate from the interface, support direct feature trials, and offer Talk and Live Copilot shortcut capture without starting either service. Keep this work independent of publication.
- [x] Ten guided previews, direct links and return, shortcut assignment and replay from Help. Verified the compiled desktop flow with simulated accounts, alternate versions, missing shortcuts and eight language settings. 146 desktop tests passed.
- [ ] Repeat the [release guide acceptance checks](STABILIZATION_AUDIT.md#release-guide) on a real installer, an automatic update and a Store update before publication.

### 2.5.0 setup and language improvements

1. P0 • Preserve saved choices, default fresh profiles to Glacier Glass and offer Last Light alongside all existing modes.
2. P1 • Owner-requested exception to the freeze for this pass only. Offer the first 50 new signed-in accounts reaching appearance setup after activation one permanent Marketplace gift containing Cyberpunk Gold Edition and Kuro Cyber Shiba together. Refresh the existing sign-in screen and Bolt artwork. Keep both built-in looks free for everyone. No automatic purchases or changes to Founders Meet or Ultra.
3. P1 • Align search descriptions, visible copy and language metadata with the seven interface languages plus Hinglish.
4. P0 • Verify isolation, claims, localization, production builds and packaging inputs before building an installer. Keep public release and campaign activation separate.


**Local implementation complete.** 1,315 Python, 146 desktop and 144 web tests passed. One opt-in Windows check was skipped. The compiled setup and temporary database checks passed. Follow the [campaign launch and release checks](STABILIZATION_AUDIT.md#first-50-rollout) before activating the offer or distributing a new installer.

### 26 December 2026 · Existing setup, language, plan and email workflows

- [x] Scope personal desktop preferences to the signed-in account. Queue engine writes, reject stale saves and test a second login while the previous save is pending.
- [x] Add the current email and account switch to setup. Show an active trial’s end date and a separate benefits view. Verify the five simulated account states, language changes and small-screen navigation.
- [x] Bundle seven translated UI packs plus English. Verification covers the shell and selected flows. Complete native-language review, remaining dynamic labels and service-generated messages before claiming full parity.
- [x] Add welcome delivery controls and a feedback starter to Admin → Email. Verify the duplicate claim, failed delivery, audience and form rules with mock providers. The controls are local and welcome starts off.
- [x] Recheck Live capture shutdown, fullscreen focus, negated power requests, version consistency and workshop sync. Rebuild and inspect the packaged server and listener.
- [ ] Run the [connected and installed checks](STABILIZATION_AUDIT.md#next-build-acceptance-plan) with the real Google Form, staging accounts, test mailbox and physical Windows hardware. Use the staged 2.5.0 installers. No public release change.

### Admin and data review

1. Improve the existing admin overview using the daily counts already available. Show usage, operating costs, failures, activation and billing coverage. Keep account details behind the existing gate.
2. Verify the current opt-in and local export boundaries. Document a future supervised model pilot. Keep training outside this release.
3. Check aggregation, unavailable sources, keyboard and touch use, responsive layouts and production builds. Use synthetic data for visual checks.

**Completed locally** — [Admin and AI decisions](ADMIN_AI_PLAN.md) records the implemented report, privacy controls, metrics and acceptance checks. The 7, 14 and 30 day views, chart controls, missing sources, signed-out gate and production builds passed local checks. Connected account and payment reconciliation remain staging checks. Model training remains deferred.

### Desktop and website stabilization

1. Trace Copilot approvals, keep power actions explicit, and verify ordinary video controls.
2. Differentiate existing personalities and greetings across speech paths. Verify the installer’s natural voice selection and preserve manual offline choices.
3. Repair pet input recovery, touch controls and resource defaults on smaller laptops.
4. Check public search metadata and release links. Compare the faculty’s proposed stack without adding services.
5. Run regression suites and record remaining installed-device checks before release.

**Implementation status** — Source changes, automated tests, desktop and web builds, and a packaged voice diagnostic passed. [Audit, faculty stack comparison and hardware gates](STABILIZATION_AUDIT.md). The current voice choice supersedes the historical Piper default target below. Neural HD is the default, Hybrid permits offline fallback, and explicit offline choices remain available.

## Executive Guardrails (Read Before Every Work Session)

1. **Strict 90-Day Feature Freeze:** Zero new features, scenes, pets, cyber tools, or integrations unless explicitly listed below.
2. **One Standardized Economics Target:** Free tier = **unlimited offline PC commands** + **20 cloud messages / 10 cloud voice turns per day** + **`$0.005/DAU` soft cost cap**, powered by **local Piper TTS (`$0`)** and **`gpt-oss-20b` default routing**.
3. **No Public Marketing Until Proven:** The 30-day Reels/Shorts/SEO sprint starts in **Week 10**, *only after* Phase 1 fixes, offline-first onboarding, and the 1,000-phrasing Hinglish reliability gate (`≥95%`) pass.
4. **Weekly Release Discipline:** Once CI is live in Week 2, every release comes from GitHub Actions (`windows-latest`), tested in Windows Sandbox before publishing.
5. **GitHub Checkpoints:** After every two locally verified implementation tasks, sync the plan, handbook, and feature matrix, commit the scoped changes, and push the working branch. Keep live gates open until verified. If a dependency is unavailable, record the blocker and continue independent work.

## 25 December 2026 - Private source and public Windows downloads

- [x] Confirm that Maher-Bhatt/KALKI is private. The six public v2.4.6 installer and updater files in Maher-Bhatt/kalki-releases have the same published SHA-256 values as the originals. The website checksum link returned the matching file.
- [x] Align the packaging test with the generic HTTPS update feed. Require pypdf 7.2.0 or newer and pin 7.2.0 on Windows. Use direct download anchors and reject mismatched version and filename metadata.
- [x] Point release links and the Python updater at the installer repository. Require the release credential for drafts. Only retrieve customer-facing notes from a published public tag.
- [ ] Confirm a clean Windows installation and a real update after the new build reaches a test channel. Standalone clients built against the former GitHub provider may need a manual installer from https://www.getkalki.xyz/download. Store installations use Store updates.
- [ ] Check KALKI_RELEASES_TOKEN on the source repository before drafting. A release in another repository does not trigger the source repository's publication event. Use the release mail workflow with a reviewed public tag only when approved. Do not enable automatic delivery during testing.

## 24 December 2026 - 2.5.0 glitch repair and release checklist

Work in E:\KALKI-main. Check items in order. A passing development test does not close an installed Windows check. Record the build date and version for each run. The December 22 installer predated these changes; rebuilt `v2.5.0` installers and validated MSIX (`2.5.0.0`) were packaged on 24 December 2026 with the updated Python sidecar.

| Priority | Work | Local evidence | Remaining acceptance test |
|---|---|---|---|
| P0 | Account switching, Back and first setup | Tests cover stale callbacks, account-specific shortcut defaults, explicitly disabled shortcuts and delayed clipboard results after switch or Clear. | Switch A to fresh B, then back to A. Check setup, user name, talk and Copilot keys, chats and preferences. Cancel an in-flight callback. |
| P0 | Live Copilot, microphone and screen | Tests cover delayed starts, missing responses, hotkey Stop, downgrade, restart and disabling mic or screen while devices load. Lock and suspend now request Stop. | Start by key and button. Stop while connecting. Lock and resume. Unplug the microphone. No capture, stale speech or reconnect until a fresh start. |
| P0 | Notch and companion input | Tests cover stationary hover, delayed resizing, click recovery after drag, shared visible dock bounds and timeout on lost button state. | Use companion off and on, hover and right alignment, mixed DPI, monitor removal and fullscreen. Drag again immediately. Test all buttons and click-through outside the notch. |
| P0 | Trial expiry and purchases | Web billing and desktop expiry tests pass. | End a trial offline, resume, then renew. Free and purchased themes survive. Verify the First 100 count and checkout on test accounts. |
| P1 | Alerts, voice, chat and Vision | Automated coverage includes alert clearing, stale chat loads and same-frame OCR. | Verify clear and unread counts on each surface. Check Bluetooth idle audio, voice commands, Chrome and YouTube handoff with permission, and Stop during a multi-step request. |
| P1 | Site, onboarding, accessibility and media | Local reel audio and 42 built routes checked. | Test real sign-in navigation, all seven languages, narrow screens, reduced motion and production playback. Finish P2-09 captures. |
| P1 | Receipts, release email and privacy | Local example review and deliberate export only. | Verify PDF and unsubscribe in a test inbox, opt-out before dispatch, retries and duplicate prevention. Keep training uploads off. |
| Release | Build and deliver | Rebuilt Python sidecar (`tools/build_sidecar.py`), desktop app, `desktop/dist/2.5.0/KALKI-2.5.0-win-x64.exe` & `.msi`, and validated `microsoft_store/output/KALKI.msix` (`16/16` checks, `0` warnings) on 24 Dec 2026. Kept source private. | Test install and upgrade on a clean Windows profile. Verify connected CI, encrypted delivery, release and deployment separately. |

### How to verify a fix

1. Reproduce the glitch on a known build and record the steps, expected outcome and actual result. Use test accounts and omit personal data.
2. Add a failing test, fix the cause and rerun the affected suite. Keep the installed Windows checks open until they pass on a fresh package.
3. Check the P0 rows before the P1 rows. Run both a clean install and an upgrade with existing preferences. Record the package hash, Windows version, display scale, device and pass or fail for each check.
4. Reopen a failed row with the shortest reproduction. Only mark release ready after all P0 checks pass, CI completes and the published package matches the tested build.

## 24 December 2026 - Windows integration checkpoint

- [x] Integrate the account, setup, plan expiry, Live Copilot, companion and Vision fixes with existing Windows changes. Separate temporary Ultra access from purchases. Keep example review and export on the PC.
- [x] Replace the old website clip with the supplied 26-second stereo reel. Verify the production output for six routes in seven languages. Chrome component checks cover user-initiated playback, audio decoding and stopping on dismissal or scroll.
- [x] Desktop and website builds, type checking, lint and automated suites passed. One Python test was skipped. See the handbook section 6 for counts.
- [ ] Verify two real accounts, checkout, plan transitions, physical audio devices, OS lock and installed upgrade. P2-09 remains partial. The edited reel does not fulfill the unedited command clips, 30-second recording or five Store screenshots. Keep publication and automatic training collection off.

---

## 16 December 2026 · Vision and release announcement candidate

- Tested Windows Calculator with development modules, local socket peer, simulated YouTube tab handoff and simulated provider/route tests. Real installed 2.4.5 is not the candidate. Live browsing, remote vision, actual microphone, real delivery and packaged upgrade remain open.
- Run a staging release with a verified opted-in account and a second address opting out before dispatch. Check unsubscribe, cap, retry, campaign counters, duplicate version, bounce and batch sizes at production volume. The snapshot uses one transaction. Measure the payload against the database request limit.
- Deploy the web route and workflow together. Set a matching random RELEASE_MAIL_SECRET of at least 32 characters in the website environment and GitHub Actions secrets. Configure Resend, sender, unsubscribe signing and EMAIL_MARKETING_DAILY_CAP. Set GitHub variable RELEASE_MAIL_ENABLED=true only after checks. Disable it to stop future workflow runs.
- Publish stable vX.Y.Z with reviewed customer-facing bullet points (8–220 characters each). Replace the CI placeholder. Public text only. AI ranks up to five highlights and selects an introduction using Gemini, optional XAI_API_KEY with RELEASE_GROK_MODEL, then Groq. No provider is required. Seven existing landscapes and eight accents rotate. Configure RELEASE_GEMINI_MODEL or RELEASE_GROQ_MODEL to override models.
- One verified opted-in audience snapshot per version. The hourly worker drains pending chunks. Retry by published tag through Actions. Review failed and unknown deliveries in Admin Email and Resend before taking action. Do not recreate sent campaigns. No automatic retry of uncertain sends.

## 16 December 2026 · v2.5.0 email and desktop follow-up

- Six transactional emails and five campaign starters share a responsive layout with seven original site landscapes, text alternatives, receipt summaries and direct account links. Preview sample data on desktop, mobile or in plain text under Admin → Email. Preview, self-test and snapshot use the selected edition. Editing the message invalidates the tested draft.
- Review invitations and marketing use separate audiences. Campaign snapshots require unsubscribe signing. Dispatch rejects mismatched legacy audiences or missing unsubscribe headers. Existing snapshots retain their original HTML. Recreate an unsent draft to use the new design. Avoid re-sending to recipients of a partially delivered campaign.
- Delayed chat loads no longer overwrite newer selections in the regression tests. Partial answers stay marked after interruption and are excluded from subsequent prompts. Retry save does not re-run the prompt. The pet fallback uses visible notch bounds. Overlay crash recovery is rate limited. Memory reports resolved sync failures, Planner validates payloads and Analytics avoids false “today” zeros.
- Local checks passed for 100 desktop and 109 website tests, both production builds, desktop type checking and web lint. No email was sent.

Before public rollout, verify an installed Windows build after sleep, unlock and mixed-scale display changes with the pet on and off. Check real inbox rendering with images blocked, unsubscribe links and PDF attachments on test accounts. Verify Copilot, sign-in, payment and live provider behavior separately.

## 16 December owner request · illustrated pages

Extend the approved hero across existing pages, including all localized landings. Reuse KALKI's artwork for the interactive notch, illustrated features, themed marketplace, support, pricing and the footer. Give the music demo real previews from the original instrumentals. Keep checkout, authentication and safety controls unchanged.

- [x] Implement and verify the web build, lint and 93 tests. Check 60 public routes at 360, 768 and 1440 CSS pixels for overflow.
- [x] Verify skip while playing, theme changes, timer, pause and volume in the offline browser fixture.
- [ ] Check real sign-in, checkout and deployment after a successful push.

## 15 December owner request · desktop reliability and visual refresh

The owner requested this desktop pass after reviewing the animated website. Keep it within the existing notch, companion, gallery and tools. Preserve Bolt, saved identifiers, purchase gates and opt-in Labs. Keep the default install quiet. Do not introduce new cyber tools or external integrations.

1. Fix dropped clicks, stuck drags, lost placement and recovery without closing the client. Test hover, interrupted drags, fullscreen, unlock and display changes.
2. Render full live art in the notch. Reuse the original KALKI landscapes in the existing gallery. Give each existing companion distinct movement. Keep static art in reduced motion and low-power modes.
3. Make today's work reliable. Check planner and memory persistence, music transport, routines, greeting and connection states. Show stale or missing data explicitly in the system and security views. Use the existing voice, text, guide and stop controls for assisted work.
4. Keep anonymous metrics separate from any future training examples. Limit this version to local review and deliberate export. No automatic collection, server ingestion or training run. A future release requires separate consent, deletion and governance checks.
5. Run focused regression tests, production build, offline service tests and isolated preview checks. Require real Windows hardware confirmation before publication.

### Implementation checkpoint · 16 December

- [x] Overlay recovery, dock placement, four bundled looks, companion movement, desktop data and playback feedback, assisted-session stop controls and optional local review. Passed desktop type checking, production build, 90 tests, Ruff and four targeted Python tests.
- [ ] Real Windows recovery and input testing, installed GPU load and media playback. Test provider-backed flows separately. The full Python suite remains unverified because automatic review stopped a potential speech network call.
- [ ] No automated training or collection. Retain the release and privacy checks above.

## 14 December owner request · 15 December release review

Scope for the requested marketplace expansion only, within the existing workshop and companion systems. No new pages, services or cyber tools.

1. Restore bundled previews and instant local application for free and owned packs. Keep pricing and ownership authoritative. Provide a clear retry when the online catalog is unavailable.
2. Make all 15 built-in palettes free. Refresh existing live artwork and add six free live packs. Preserve the separate illustrated scene tiers.
3. Preserve Bolt. Differentiate existing companions through anatomy and individual motion, then add four original free marketplace companions. Keep existing account IDs and reduced-motion behaviour.
4. Simplify GetKalki around real product interactions. Improve admin readability, access checks and private response handling.
5. Verify both builds, tests, generated data and patch integrity. Hold publication until the remote revision, connected CI, payment sandbox and Windows profiles are verified.

**Local result, 14 December.** Items 1–4 implemented for the candidate. Desktop and web builds passed. Publication remains on hold pending source synchronization and live checks. See the [final plan, test results and rollback steps](KALKI-Release-Check.md).

## Day 0 — Emergency Triage (Mon, 14 Dec 2026 | ~3 Hours)

Before changing code, resolve the two biggest unknowns left open by the audit:

- [ ] **D0.1 — Provider Console Check (`P0`, 1h):** Log into Groq, Gemini, Cerebras, and OpenRouter dashboards. Confirm which models succeed right now (check if Llama 3.1/3.3/4 are failing with 404/400 and whether the 14 Dec free-tier limits hit), and enable billing/spend caps (`$20–50/mo` max).
- [ ] **D0.2 - Clean Windows 11 Smoke Test (`P0`, 1.5h):** Use a clean Windows 11 profile or VM with `KALKI_SANDBOX_DATA_DIR`. Record the signed-out launch result, then use a test account for flows gated by the v2.4.1 sign-in screen. Verify physical hold-to-talk capture, offline `volume 30` and `open Chrome`, online `play lo-fi`, cloud chat, vision (`inspect_screen` using a blank test desktop), and Notch clicks and click-through with the companion disabled. Log every broken flow.
- [ ] **D0.3 — Account Lockdown (`P0`, 0.5h):** Order a FIDO2 hardware security key (`~₹2,000`) and verify strong 2FA is active on GitHub, Vercel, Clerk, Neon, and Razorpay.

### Preflight evidence (13 Dec 2026)

| Check | Verified | Still open |
|---|---|---|
| **D0.1 Provider supply** | Groq retired the listed Llama chat models for free/developer tiers and deprecated the Scout/Maverick vision IDs. Google reroutes `gemini-2.5-flash` to `gemini-3.5-flash-lite` at the replacement rates. The visible AI Studio default project is on the free tier and its connection to KALKI production is unverified. [Groq deprecations](https://console.groq.com/docs/deprecations) · [Gemini deprecations](https://aistudio.google.com/docs/deprecations) | Groq, Cerebras, and OpenRouter require sign-in. The local web environment has no configured keys for the four providers. Verify the deployed project's actual models, rates, December 14 limits, and billing caps using the correct accounts. |
| **D0.2 Windows smoke** | Version alignment passed for `2.4.1` (MSIX `2.4.1.0`). Four isolated Python command suites and all 73 desktop tests passed. The isolated FastAPI health endpoint returned HTTP `200`. The desktop launch code routes signed-out users to the Clerk sign-in window. | Windows Sandbox was unavailable on the host. Complete the clean Windows desktop run, including microphone, OS actions, cloud chat/vision, and physical Notch clicks. |
| **D0.3 Account lockdown** | The GitHub CLI could not reach the GitHub API from this session. | Verify 2FA on the listed accounts and select and purchase a FIDO2 key. |

---

## Phase 1 — Supply, Security & Cost Survival (Weeks 1–2 | 14–27 Dec 2026)

*Objective: Make cloud AI reliable and margin-positive, close the two high-severity local/agent vulnerabilities, eliminate GPL/ToS TTS risk, and establish automated CI.*

### Week 1 (14–20 Dec) — AI Supply & Critical Security

| ID | Task | Pri | Effort | Target Files | Done When |
|---|---|---|---|---|---|
| **P1-01** | Replace retired Groq Llama IDs; route fast/short turns to `gpt-oss-20b`, complex/tools to `gpt-oss-120b`, vision to Gemini Flash | P0 | S | `web/lib/cloudAi.ts` | 0 calls to retired models; vision works end-to-end |
| **P1-02** | Move model routing list to remote JSON config with local fallback | P0 | M | `web/lib/cloudAi.ts`, `web/lib/modelConfig.ts` | Model swap requires config update only, no desktop release |
| **P1-03** | Replace 20-key rotation (`NAME_API_KEY_1..20`) & `:free` OpenRouter models with single paid org keys + hard spend caps | P0 | S | `web/lib/cloudAi.ts`, Vercel env | Clean single-key config; spend capped at provider console |
| **P1-04** | **Fix KSEC-01:** Remove `/` & `/index.html` from `PUBLIC_GET_PATHS`, delete `Set-Cookie`, refuse cookie auth in FastAPI | P0 | S | `app/server.py`, `app/api_app.py`, `tests/` | Regression pytest proves `/` returns no token cookie & cookie auth fails `401` |
| **P1-05** | **Fix S3 Exfiltration:** Gate outbound `READ` tools (`read_url`, `search_web`) after taint; strip URL query strings chosen by LLM | P0 | M | `app/tool_policy.py`, `tests/` | 10 prompt-injection unit tests pass |

| Task | Locally verified | Live gate |
|---|---|---|
| **P1-01** | Hosted chat uses Groq GPT-OSS 20B for short tool-free turns and 120B for tool turns or at least 12,000 characters of context. Tool-free chat falls back to Gemini 3.5 Flash-Lite. Hosted vision tries Gemini, Groq Qwen 3.8 27B, then configured OpenAI. Most desktop turns advertise tools and use 120B. | Verify live chat and vision. Preserve Gemini thought signatures before enabling Gemini fallback for tool turns. |
| **P1-02** | Hosted chat, vision, and transcription use a validated, optional remote manifest. Tests cover model changes, last-known-good behavior, and bundled fallback. | Configure the intended HTTPS manifest URL on Vercel and verify a live manifest edit without a build or desktop release. |
| **P1-03** | One active credential per attempt. Groq slots 1–5 and Gemini slots 1–4 can serve as standbys. Retry a second credential once for HTTP 5xx only. HTTP 429 pauses that provider model across slots on the worker. Comma lists remain disabled. | Verify the deployed provider settings, spend caps and live chat. |
| **P1-04** | FastAPI and legacy HTTP require `X-KALKI-Token` for protected routes and issue no session cookie. Query-based authentication is confined to the Electron WebSocket handshakes. | Verify the packaged desktop client in the clean Windows smoke. |
| **P1-05** | After seeing untrusted content, a tool must get approval for new web destinations or search queries. Explicitly named URLs can be read without approval after their query and fragment are removed. Tainted URL reads cannot redirect. | Verify the approval UX on clean Windows. |

**Local verification:** 199 focused Python tests passed across the sidecar, security, and desktop approval contracts. The broader Python run encountered a Windows SAPI COM error. The separate backup restore test could not open its SQLite file on this host. The GitHub checkpoint could not be finalized from the current session because Git could not write the index or resolve `github.com`.

### Week 2 (21–27 Dec) — CI Pipeline, Local TTS & Cost Structure

| ID | Task | Pri | Effort | Target Files | Done When |
|---|---|---|---|---|---|
| **P1-06** | Add GitHub Actions CI on `windows-latest`: `ruff`, `pytest`, desktop/web `node --test` + typechecks, `npm audit`, `pip-audit` | P0 | M | `.github/workflows/ci.yml` | Green CI badge required on PRs/main |
| **P1-07** | Add CI release workflow: build PyInstaller sidecar + electron-builder installers, generate CycloneDX SBOM, upload draft release | P1 | M | `.github/workflows/release.yml` | First CI-drafted installer tested in Windows Sandbox |
| **P1-08** | **Switch TTS Default to Local Piper & Remove `edge-tts`:** Bundle/lazy-fetch Piper voices (+ Windows OneCore fallback for Hindi/Hinglish if needed); gate Groq Orpheus to Pro + English | P0 | L | `app/server.py`, `app/piper_speech.py`, `app/locale_voices.py`, `app/requirements*.txt`, `web/app/api/desktop/ai/tts/route.ts` | `edge-tts` removed from code & lockfile; Free users incur `$0` TTS cost |
| **P1-09** | **Enforce Sustainable Quotas:** Set Free caps to `20 msgs / 10 voice turns / day`; add daily USD cost tracking & `$0.005/DAU` Free soft cap | P0 | S | `web/lib/billing/core.ts`, `web/lib/quota.ts`, `web/lib/chatQuota.ts` | Unit tests + Postgres ledger track cost/DAU ≤ `$0.005` on Free |
| **P1-10** | **Store-First Download & Truthful Docs:** Promote Microsoft Store CTA above direct EXE on `/download` with SmartScreen note; ensure all docs/site copy match `LICENSE` (`source-available`) | P0 | S | `web/app/download/page.tsx`, `web/app/faq/page.tsx` | Store is primary CTA; zero `"open source"`/`"local-first"` contradictions |

| Task | Locally verified | Live gate |
|---|---|---|
| **P1-06** | Added reusable GitHub Actions checks for web on Ubuntu and Python and desktop on Windows. The workflow parsed locally. Web tests, typecheck and lint, desktop tests, typecheck and build, and Ruff passed during local verification. | Verify fresh hosted installs and audits, resolve hosted Python failures if reproduced, and require the resulting checks on `main`. |
| **P1-07** | Added a version-tag workflow that requires green CI before packaging and generates CycloneDX SBOMs, SHA-256 checksums, and draft releases. Verified version alignment, desktop SBOM generation, staging metadata, and the checksum step locally. | Run the tag workflow on GitHub and verify the resulting draft installer in Windows Sandbox before publishing. |
| **P1-08** | Hosted Orpheus now checks Pro/Ultra entitlement, an explicit English locale, and Latin-script text before consuming voice quota. Fixed the Windows SAPI stream reset and verified a real in-memory WAV. The optional Piper runtime generated valid English and Hindi WAVs from locally installed voices. | Choose a redistribution-compatible runtime and voice pack, remove the default Edge path, listen-test Hindi/Hinglish, and meter hosted voice cost with P1-09. The installed Piper runtime is GPL-3.0-or-later. [Piper upstream](https://github.com/OHF-Voice/piper1-gpl) |

**Phase 1 Exit Gate:** Cloud error rate `< 2%` · `S1` & `S3` tests green · CI passing · `edge-tts` removed · modelled Free cost/DAU `≤ $0.005`.

---

## Phase 2 — Product Focus, Activation & Trust (Weeks 3–5 | 28 Dec 2026 – 17 Jan 2027)

*Adjusted across 3 weeks to respect the `25 hrs/week` solo budget. Objective: Cut time-to-first-command under 60 seconds, remove bloat/legal liabilities, and harden desktop/web auth.*

### Week 3 (28 Dec – 3 Jan) — Offline-First Launch & Analytics

| ID | Task | Pri | Effort | Target Files | Done When |
|---|---|---|---|---|---|
| **P2-01** | **Unlock Signed-Out Offline Mode:** Open main window & allow offline PC voice commands without Clerk sign-in; prompt sign-in only on first cloud AI call | P1 | L | `desktop/src/main/index.ts`, `desktop/src/main/account.ts`, `desktop/src/renderer/` | Fresh install runs `"volume 30"` with zero internet & zero login |
| **P2-02** | **Privacy-Safe Activation & Retention Telemetry:** Add opt-in anonymous events (`app_installed`, `first_launch`, `talk_key_set`, `first_command_success`, `first_cloud_answer`, `command_failed`, `daily_active`, `crash`) — zero prompt/audio/path content | P1 | M | `desktop/src/main/`, `web/lib/funnelCore.ts`, `web/app/api/telemetry/` | Funnel dashboard shows download → launch → first command conversion |
| **P2-03** | **3-Step Onboarding:** Replace 16-page tour with: `(1) Pick Talk Key → (2) Say "volume thirty" → (3) Ask one question` | P1 | M | `desktop/src/renderer/src/pages/OnboardingPage.tsx` | ≥60% onboarding completion in internal/sandbox tests |

### Week 4 (4–10 Jan) — Declutter, Legal Risk Removal & Auth Hardening

| ID | Task | Pri | Effort | Target Files | Done When |
|---|---|---|---|---|---|
| **P2-04** | **Labs Declutter:** Move Designs, Analytics, Activities, Rage Lock, Vault, Shield widgets, and secondary Integrations (keep Spotify + Google Calendar) behind opt-in **Labs** toggle (off by default); keep Pets & Scenes off by default | P1 | M | `desktop/src/renderer/src/components/Shell.tsx`, `prefs.ts`, `Settings.tsx` | Default sidebar shows ≤6 core items |
| **P2-05** | **Remove/Gate High-Risk Tools:** Remove or DNS-verify gate `webscan.py` / `deepscan.py` / `shodan_mod.py`; remove `"Savage"` swearing from defaults; remove `/api/system/exec` or strip bypassable denylist | P1 | M | `app/webscan.py`, `app/deepscan.py`, `app/shodan_mod.py`, `app/persona.py`, `app/server.py` | Zero unverified third-party scanning; clean default tone |
| **P2-06** | **Fix S5 (Dynamic Port + Nonce):** Bind sidecar to port `0` (`127.0.0.1:0`), pass port + per-launch cryptographic nonce cleanly to Electron | P1 | M | `desktop/src/main/sidecar.ts`, `app/server.py`, `app/api_app.py` | Zero conflict with Jupyter on `:8888`; port-squatting blocked |
| **P2-07** | **Fix S6 / KSEC-07 (Persistent Replay Guard):** Store redeemed desktop auth code digests in Neon Postgres with unique index & TTL cleanup | P1 | S | `web/lib/desktopAuth.ts`, `web/lib/db.ts`, `web/tests/` | Replay fails across separate serverless processes |

### Week 5 (11–17 Jan) — Job-First Homepage & Proof Clips

| ID | Task | Pri | Effort | Target Files | Done When |
|---|---|---|---|---|---|
| **P2-08** | **Reposition Homepage (`getkalki.xyz`):** Update H1 to *"Talk to your PC. It actually listens."*, add "Offline vs Cloud" table, Store-first CTA, hide Ultra, frame Pets/Scenes as optional | P1 | L | `web/app/page.tsx`, `web/app/pricing/page.tsx`, `web/lib/billing/core.ts` | Live site passes 5-second clarity test |
| **P2-09** | **Capture Real Proof Media:** Record 1× 30-second hero demo + 3× 10-second unedited command clips (English, Hinglish, Music/Notch) + 5 Store screenshots | P1 | M | `web/public/reel/`, `microsoft_store/` | Real clips embedded on homepage & ready for Store |

**P2-08 site rollout · 15 Dec 2026.** Shared pixel illustrations now cover the storefront, download and support journeys, plus authentication, account and admin layouts. The narrow-screen layout was checked with sample admin data. Verify the member library and checkout against a connected staging account.

**P2-08 implementation update · 15 Dec 2026.** The seven homepages now lead with the Windows voice job, a Store button, a replayable app recording, and an offline/cloud comparison. The homepage highlights Free and Pro and links to full pricing. Verify the five-second comprehension test after deployment. P2-09 still needs new captures.

**19 Dec 2026 receipt maintenance.** Existing payment-receipt routes share the storefront design. New receipts use a persisted April-March serial and issue date and require the seller's configured postal address and a buyer name. Production verification is pending a confirmed merchant address and an authorized paid-invoice check.

**Phase 2 Exit Gate:** Signed-out first command < 60s · zero legal/scanner exposure · dynamic port + Neon replay guard live · job-first site deployed.

---

## Phase 3 — Reliability Proof & Private Campus Beta (Weeks 6–9 | 18 Jan – 14 Feb 2027)

*Objective: Turn engineering into verified quality (`≥95%` command accuracy, `D7 ≥ 20%`) with 50 real Windows students.*

| Week | Dates | Task | Pri | Effort | Done When |
|---|---|---|---|---|---|
| **6** | 18–24 Jan | Build **1,000-phrasing command harness** (700 EN + 300 Hinglish) & fix top 20 matcher failures | P1 | L | Offline command success **`≥90%`** |
| **6** | 18–24 Jan | Launch Discord (`#start-here`, `#bugs`, `#ideas`, `#wins`, `#hinglish-phrases`) & recruit **15 students** (own class/hackathons) | P1 | M | 15 active Founding Testers installed via Store |
| **7** | 25–31 Jan | Benchmark idle RAM/CPU; lazy-create pet/scene/glitch windows only when toggled on | P2 | L | Published idle RAM & CPU measurements |
| **7** | 25–31 Jan | Ship weekly *"You asked, we shipped"* patch cycle from Bug Report modal + Discord | P2 | S/wk | Weekly feedback loop live |
| **8** | 1–7 Feb | Enable `stagingPercentage: 20` in `electron-updater` + N-1 → N update test in Windows Sandbox | P2 | M | Failed updates `< 1%` |
| **8** | 1–7 Feb | Expand beta to **50 students** (2 partner campuses via friends + 1 `r/developersIndia` tester post) | P1 | M | 50 total testers; ≥30 weekly actives |
| **9** | 8–14 Feb | Push command harness to **`≥95%`**, review `D7` cohort retention, & decide **OV cert (`~$219/yr`) vs. Store-only (`$0`)** | P1 | M | **Go/No-Go:** `≥30 WAU`, `D7 ≥ 20%`, `≥95%` command reliability |

**Phase 3 Exit Gate (Required Before Phase 4 Public Push):** `50 testers` · `≥30 WAU` · `D7 ≥ 20%` · `≥95%` offline command accuracy.

---

## Phase 4 — Public Growth & Monetisation Test (Weeks 10–13 | 15 Feb – 14 Mar 2027)

*Objective: Scale verified value via free channels, test `₹199` pricing, clean up `server.py`, and make the Day-90 strategic decision.*

| Week | Dates | Task | Pri | Effort | Done When |
|---|---|---|---|---|---|
| **10** | 15–21 Feb | **Store ASO + Start 30-Day Content Sprint:** Update Store title (*"KALKI – Voice Assistant for Windows"*), 5 screenshots, 30s video; start 3 Shorts/Reels/wk + 1 SEO page/wk | P1 | M | Store updated; Week 1 of [`GROWTH_AND_POSITIONING_PLAYBOOK.md`](GROWTH_AND_POSITIONING_PLAYBOOK.md) published |
| **11** | 22–28 Feb | **Creator Outreach + Pricing Test:** Send demo kits + Pro keys to 10 Hinglish tech creators; test **Pro `₹199/mo` (`₹1,799/yr`) / `$4.99/mo`** + **50% student discount**; hide Ultra; grandfather existing payers | P1 | M | `≥3` creator videos scheduled; conversion baseline tracked |
| **12** | 1–7 Mar | **Public Launch:** Reddit (`r/Windows11`, `r/desktops`) + LinkedIn build story with published `95%+` reliability stats, followed by **Product Hunt**; evaluate **Paddle** (`5% + $0.50`) for USD taxes | P2 | L | Launch week installs + Product Hunt feedback collected |
| **13** | 8–14 Mar | **Architecture Refactor + Day-90 Review:** Extract TTS & media blocks out of `app/server.py` (`< 8,000` lines); evaluate 90-day KPIs (`1,000` installs, `D30 ≥ 10%`, `2–3%` conversion, cost/DAU `≤ $0.01`, crash-free `≥99.5%`) | P0 | L | Written Go / Pivot / Portfolio decision |

---

## Minimum 90-Day Budget

| Item | Planned Spend | Free / Zero-Cash Fallback |
|---|---|---|
| Hardware FIDO2 key | `~₹2,000` one-off | Authenticator app + passkeys (weaker) |
| Paid AI API cap (Groq + Gemini) | `$20–50/mo` hard cap | Required — free-key rotation is not viable |
| OV Code-Signing Certificate | `~$219/yr` (optional in W9) | **Store-only distribution (`$0`, signed by Microsoft)** |
| CI, Discord, Store, Neon/Vercel/Clerk | `$0` | Included in existing free/public tiers |

---

## Execution Log (Cycle 1 — Completed 13 Dec 2026)

- **14 Dec 2026, local corrective checkpoint.** Reapplied P1-08 Piper defaults, corrected restore paths and WMI fallback, refreshed existing marketplace and chart surfaces and tied purchase confirmation to ownership. The desktop build and regression checks passed. Connected web build, payment sandbox, physical Windows, accessibility and performance checks remain open. [Evidence and visual sheets](KALKI_PREMIUM_AUDIT_2026-12-14.md).


- **Done locally (all verified passing on `audit/optimize-and-harden`):**
  - `P1-01..P1-10` & `P2-01..P2-08`: Signed-out offline mode, Piper local TTS (`edge-tts` removed, `hi-Latn` routed cleanly, Groq fallback safe), opt-in telemetry, dynamic sidecar port + nonce, Neon replay guard, Store-first `/download`, mid-tier quotas (`30/250/800`), 3-day Ultra Trial, First-100 Paid Founders Meet, 8-language parity (`en-IN`, `hi-Latn`, `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP`, `nl-NL`), and restored core Bolt onboarding / companion / scenes / `Savage` option.
  - `P3` (`1,000`-phrasing NLU gate): `tests/test_command_harness_1000.py` (`700 EN + 300 HI/Hinglish`) reached **1000/1000 (100%)** (`ruff`, full `pytest` 0 failures / 1 opt-in live skip).
  - `P3-02` (Idle overhead & overlay lifecycles): Lazy creation and idle destruction for `notch`/`pet`/`pointer` windows + conditional fullscreen & `500ms` hit-poll backoff (`desktop/src/main/overlayLifecycle.ts`, `desktop/tests/overlayLifecycle.test.ts` — `78/78` desktop tests + `electron-vite build` + `web` `70/70` tests & `next build` clean).
- **Cycle 2 (Completed 13 Dec 2026):**
  - `P4-01`: Extracted `app/tts_service.py`, `app/pc_hardware.py`, `app/web_search_mod.py`, and `app/media_apple.py`, reducing `app/server.py` to `7,911` lines (`< 8,000` exit gate) while adding `tools/build_sidecar.py` hidden imports and a 32-entry short-phrase WAV LRU cache in `app/piper_speech.py`.
  - SEO / ASO alignment: Synced `web/public/llms.txt`, `web/app/ai-voice-assistant/page.tsx`, `web/app/hindi-voice-assistant/page.tsx`, and `marketing/store/LISTING.md` (`KALKI – Voice Assistant for Windows`, 3-day Ultra trial, Founders Circle, `30/250/800` quotas). All Python (`ruff` + full `pytest`), Desktop (`typecheck` + `78/78`), and Web (`tsc` + `lint` + `70/70` + `next build` 72 routes) green.
- **Cycle 3 (Completed 13 Dec 2026):**
  - Verified `.github/workflows/{ci,release}.yml`, `tests/version_check.py` (`2.4.1` / MSIX `2.4.1.0`), `web` `npm audit` (`0` vulnerabilities), and `desktop` `npm audit --audit-level=high` (`0` high/critical).
  - Verified live FastAPI ASGI sidecar (`app/api_app.py`) on ephemeral port `0`: `KSEC-01` (`401` unauthenticated), `/api/tts/voices` (`200`), `/api/system/capabilities` (`200`), signed-out offline `/api/chat` (`200` local reply), and signed-out cloud turn (`403 CLOUD_SIGN_IN_REQUIRED`).
  - Verified live Next.js `next start` via headless Edge Playwright across 11 routes (`/`, `/pricing`, `/ai-voice-assistant`, `/hindi-voice-assistant`, `/download`, `/hi`, `/es`, `/de`, `/fr`, `/ja`, `/nl`, plus `/sitemap.xml` and `/llms.txt`) at `1440x900` and `1920x906` with zero console/page/HTTP errors, zero horizontal overflow, above-the-fold hero CTA, and verified 3-day Ultra trial + Founders Circle display.
- **Cycle 4 (Completed 13 Dec 2026):**
  - Pushed Cycles 1–3 (`f1b87ed`) to `origin audit/optimize-and-harden`, completed full codebase audit & rating (`128` Python files / `44,744` lines, `95` Desktop files / `35,990` lines, `192` Web files / `20,323` lines post-split), eliminated the remaining `app/workflows.py` `shell=True` subprocess call (`shlex.split` + `shell=False`), and converted `web/app/admin/AdminClient.tsx` screenshots to `next/image` (`0` ESLint warnings/errors).
  - Further shrank `app/server.py` (`7,911 -> 5,264` lines) by extracting `app/tool_dispatch.py`, `app/llm_providers.py`, and `app/http_legacy.py` (with `tools/build_sidecar.py` `HIDDEN_IMPORTS` updated), and split Desktop `Settings.tsx` (`2,685 -> 2,275`) and `SystemPage.tsx` (`2,764 -> 2,354`) via `components/settings/` and `components/system/`.
- **Cycle 5 (Completed 13 Dec 2026 — Master Roadmap Execution Wave 1):**
  - Authored exhaustive Waves 1–6 task-by-task Master Plan in [`MASTER_ROADMAP.md`](MASTER_ROADMAP.md) (`W1-01..W6-06`).
  - Completed `W1-01` (eliminated `_async_get_all_info` unawaited coroutine warning), `W1-02` (extracted `app/chat_engine.py` `1,012` lines, cutting `app/server.py` to `4,284` lines), and `W2-01` (extracted `CyberToolkitPanel.tsx` `377` lines, cutting `SystemPage.tsx` to `1,997` lines) — verified with `ruff`, `1,190` Python tests (`1` opt-in skip), Desktop `78/78` + `electron-vite build`, and Web `57 + 12` tests + `72/72`-route `next build`.
- **Cycle 6 (Completed 2026-12-13 — Wave 2 Complete + Wave 1/2 Audit Upgrades):**
  - Completed `W2-02`..`W2-07` (`SystemPage.tsx` `569`, `Settings.tsx` `433`, `main/index.ts` `337`, `NotchWindow.tsx` `560`, `PlannerPage.tsx` `688`, `OnboardingPage.tsx` `442`, `MusicPage.tsx` `514`, `SceneBackdrop.tsx` `48`, and `0` ESM warnings in Desktop tests).
  - Applied Wave 1/2 audit & research upgrades: React `lazy` + `Suspense` + `startTransition` code splitting (`main-*.js` cut `1,996.81 kB` -> `418.35 kB`), strict `URL` origin / `OWN_RENDERER_FILES` validation in `windowFactory.ts`, interval teardown (`overlay.dispose()`), exception hygiene in `app/{tool_dispatch,llm_providers,http_legacy}.py`, and updated `tests/test_beta7_upgrades.py` for the split `desktop/src/main/` structure.
- **Cycle 7 (Completed 2026-12-13 — Wave 1 Complete `W1-03..W1-08`):**
  - Extracted `app/local_commands.py` (`1,078`), `app/memory_hooks.py` (`431`), and `app/lifecycle.py` (`855`), slimming `app/server.py` (`4,284 -> 2,039` lines), and drove broad silent `except ...: pass` across `app/` down from `129` to `0`.
  - Enforced fail-closed external scan gating (`SECURITY_LABS_ENABLED` + `VERIFIED_SCAN_DOMAINS` / DNS TXT + link-local/metadata SSRF blocks) and single-use digest-bound HMAC `execToken` host-execution hardening (`tests/test_webscan_scan.py`, `tests/test_security_host_exec.py`). All Python (`ruff`, `version_check.py`, full `pytest -q` 0 failures / 1 skip), Desktop (`typecheck`, `78/78`, `electron-vite build`), and Web (`tsc`, `0`-warning `eslint`, `57 + 12`, `72/72`-route `next build`) suites passed cleanly.
- **Cycle 8 (Completed 2026-12-13 — `W4-02` Supply Chain, SBOM, Sidecar Imports & NLU/Web Polish):**
  - Resolved `dependabot/19` (`glob@7.2.3`) via `desktop/package.json` `app-builder-lib` overrides (`@electron/asar@^4.3.4`, `glob@^14.0.9`, `rimraf@^6.1.4`), clearing `desktop` & `web` `npm audit` to `0` vulnerabilities and fixing `npm sbom --sbom-format=cyclonedx --package-lock-only`.
  - Added missing `core.*` & utility `HIDDEN_IMPORTS` in `tools/build_sidecar.py`, expanded Hinglish/ASR normalization in `app/command_normalize.py` (`tests/test_voice_commands_regression.py`), verified `12` built `web/` routes across `1440x900`, `1920x906`, `390x844`, and `prefers-reduced-motion`, and re-verified all Python, Desktop, and Web suites cleanly.
  - Bumped desktop/app/MSIX manifests to `v2.4.2`, added `version` + `events` to `tools/build_sidecar.py`, built the PyInstaller sidecar and local Windows NSIS EXE + MSI installers (`desktop/dist/2.4.2/KALKI-2.4.2-win-x64.exe`), and verified frozen `KALKI_Server.exe` sandbox boot + full `pytest` & `78/78` Desktop tests.
- **Remaining Owner / Live Console Gates:** Merge `audit/optimize-and-harden` → `main`, verify Vercel deploy (`getkalki.xyz`) + Clerk/Razorpay production webhook + single paid AI provider keys, fill real Store rating / testimonials / community links in `web/`, run CI release tag in Windows Sandbox, configure FIDO2 hardware 2FA, and run physical Windows 10/11 mic soak & real screen recordings (`W3`, `W4-01`/`03`–`05`, `W5`, `W6`).
