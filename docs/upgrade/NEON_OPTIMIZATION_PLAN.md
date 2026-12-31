# KALKI | Database and performance plan

**Decision for the next billing cycle** · Keep Free while service is healthy. Stop idle desktop requests first. Move to Launch if real traffic needs more capacity or an interruption would cost more than the hosted service. Keep all existing features.

**Status** · First implementation based on the 2.5.1 desktop and website revision `919d0da`. The usage targets below still require production measurements. No paid upgrade or schema change is required.

### Implementation record

- The desktop probes cloud configuration on first use and on stale foreground refreshes. Idle status broadcasts read the last result. The website still checks the shared database rate limit for legacy clients. Their health requests now skip billing and trial setup. Roll out the desktop update before measuring steady-state savings.
- The main process shares concurrent plan reads within one account snapshot. Activity, focus, account changes and reconnects replace fixed plan polling. Usage that cannot be verified is labelled unavailable.
- Idle sync starts with a five-minute check, then backs off to 15 and 30 minutes after empty passes. Edits, activity, focus, resume and manual sync can bring work forward. This keeps the existing two separate encrypted stores. A combined change endpoint is deferred.
- The admin dashboard shows metered AI cost by day. The database panel accepts a manual scenario without saving it. For automatic snapshots, set server-only `KALKI_NEON_PROJECT_ID` and `KALKI_NEON_METRICS_KEY` together in the website host. Use a dedicated key with the narrowest available access. Do not use a database password or put a key in a public variable. Leave the settings empty if suitable access is unavailable.
- Only an authorized overview request can read the [Neon project snapshot](https://neon.com/docs/introduction/usage-calculations). The server returns numeric consumption and timing fields only. The forecast uses the current period's average, since the Free API lacks daily consumption history. It is a scenario, not a bill. The seven-day operating forecast below still needs daily readings.
- Admin links avoid automatic prefetch. Unconfirmed payments retry only on a visible page with increasing delays and a manual refresh option. Payment reconciliation and access rules remain unchanged.
- Desktop package updates cover Dependabot alerts 30–32. Clean installs, upgrades on physical devices, user adoption and sustained database savings remain release checks.

## 1. The operating budget

The warning reported 100 of 100 CU-hours consumed. A read-only connectivity check succeeded afterwards. It tested the configured connection at one moment. Current billed usage, peak compute size and the contribution of each route still need measurement. The Neon management session had expired. Use the signed-in Console's billing period for the reset time.

| Metric | Proposed target | Why it matters |
| --- | ---: | --- |
| Compute per monthly period | ≤70 CU-hours | Leaves 30 CU-hours for growth, releases and retries |
| Compute per day in a 31-day period | 2.26 CU-hours on average | Recalculate as 70 divided by days in the period |
| PostgreSQL storage and public transfer | Below 80% of each allowance | These can become separate limits |
| Background database requests from a settled desktop | Zero health and plan calls in an idle hour | Keep a sleeping database asleep |
| Sync without edits | ≤2 combined catch-up passes in an idle hour after backoff | Retain remote updates and immediate manual sync |
| Correctness | Zero cross-account disclosures, lost edits, duplicate charges or duplicate grants | Stop rollout on any occurrence |

**How to read the bill.** Add up active hours multiplied by actual CU size for every compute in the project, including test branches. A compute at 0.25 CU for 24 hours uses 6 CU-hours. At that size the Free allowance buys 400 active hours and the 70 CU-hour target buys 280. In a 31-day month the target allows about nine active hours per day at that size, less when compute scales up.

Neon Free suspends an inactive compute after five minutes. A small request every two minutes can keep it running even if each query takes milliseconds. Requests that overlap share the same active minutes. **Do not multiply a single desktop's CU estimate by user count.** Measure the union of active intervals per compute, including the idle tail, and compare it with actual usage.

| Example, one compute at 0.25 CU for 31 days | Active hours | CU-hours | Launch compute only |
| --- | ---: | ---: | ---: |
| One isolated wake every hour, five active minutes each | 62 | 15.5 | $1.64 |
| Nine active hours each day | 279 | 69.75 | $7.39 |
| Same consumption as the warning | 400 | 100 | $10.60 |
| Always active | 744 | 186 | $19.72 |

These are scenarios. Real requests from many devices can fill almost every gap. The first row ignores execution time. On Launch, add $0.35 per GB-month of database storage, applicable history, transfer, additional branches, other projects and taxes. Free's 100 CU-hours do not carry into the paid estimate. Keep scale-to-zero enabled if upgrading. Review the whole organization's estimate and billing owner before approving a change.

Sources for [plan limits and prices](https://neon.com/docs/introduction/plans), [the five-minute timeout](https://neon.com/docs/introduction/scale-to-zero) and [usage monitoring](https://neon.com/docs/introduction/monitor-usage). Recheck at the time of purchase.

## 2. What to fix first

The code establishes which requests are possible. Production traffic has not been attributed to any one cause.

| Priority | Verified path | Cost mechanism | First change |
| --- | --- | --- | --- |
| P0 | [Status loop](../../app/events.py) → [snapshot](../../app/server.py) → [cloud client](../../app/cloud_ai.py) → [usage route](../../web/app/api/desktop/ai/usage/route.ts) | With subscribers, local snapshots can trigger a stale health check. A healthy check can recur after 120 seconds, an unhealthy one after 15. The server checks billing and writes a [rate-limit counter](../../web/lib/rateLimit.ts) before it sees the health flag. | Serve authenticated configuration status without touching Postgres, billing or trial creation. Make idle snapshots local only. |
| P0 | [Shell](../../desktop/src/renderer/src/components/Shell.tsx) and [notch](../../desktop/src/renderer/src/notch/NotchWindow.tsx) → [plan hook](../../desktop/src/renderer/src/lib/plan.ts) → [local plan route](../../app/routes_ecosystem.py) | Each ready renderer can schedule its own five-minute refresh. Sign-in, focus and readiness can also overlap. The 20-second throttle lives inside each renderer. | Give one process ownership of status reads and publish the same result to all windows for that account. |
| P0 | [Desktop sync](../../desktop/src/main/sync.ts) → [threads](../../web/app/api/desktop/threads/route.ts) and [memories](../../web/app/api/desktop/memories/route.ts) | Sync runs on start and every five minutes when enabled. Empty pulls can still read both stores and write two rate counters. | Start on changes, preserve remote catch-up, and progressively slow down empty passes. |
| P1 | [Account refresh](../../web/app/api/desktop/me/route.ts), [usage](../../web/lib/quota.ts) and [billing](../../web/lib/billing/razorpay.ts) | One refresh can combine identity, plan, founder information, usage and optional payment-provider work. Some caching already exists. | Separate display refresh from critical decisions and payment reconciliation. |
| P1 | [Admin aggregation](../../web/lib/adminMetrics.ts) and [order refresh](../../web/app/admin/payments/OrderTable.tsx) | The dashboard can load users, recent usage, invoices, orders and funnel data. Outstanding orders can trigger visible-page refreshes. | Refresh the affected order or panel and retain last-updated times. |
| P2 | [Consent-based usage reporting](../../desktop/src/main/usageTelemetry.ts) and [release mail](../../.github/workflows/release-mail.yml) | Several first-run events can arrive together. The mail job has an hourly schedule, but the three inspected scheduled runs were skipped. | Measure first. Preserve existing deduplication and consent. Do not count skipped jobs as savings. |

**Example request budget.** In one steady hour a healthy signed-in desktop with two ready windows and chat and memory sync enabled could generate roughly 30 health requests, 24 plan requests and 24 sync pulls. That is about 78 requests before user actions, startup, retries or paging. It is a model, not a captured trace. Keep measuring after reducing these calls. Many clients on different schedules can still keep a shared database online.

## 3. Delivery sequence

### Phase A · Today and the next reset — operations

1. Confirm the project, reset time, billing owner, current usage, compute sizes, active branches, storage and transfer in the Neon Console. Record hourly activity before the short Free monitoring history rolls over. Use existing provider metrics rather than a repeating SQL health probe.
2. Check existing service errors for quota suspension (HTTP 402 or SQLSTATE 53000). Check one normal sign-in and one previously owned item with a test profile. Separate a successful static homepage from working account services. Avoid real charges or unsolicited mail.
3. If suspended, keep local voice commands, timers, notes, music and the offline library working. Show cloud availability honestly. Keep pending sync data local. Avoid rapid retries, new payment attempts with unrecordable results, and misleading success notices. Verify webhook redelivery and reconcile open orders on recovery.
4. If users are blocked, decide immediately between waiting for the reset and an approved Launch upgrade. Waiting is reasonable only when the interruption is acceptable. After recovery, verify sign-in, usage, existing purchases, sync and one authorized test Live session before marking service healthy.

### Phase B · Days 1–2 — measure and ship the server fix first

- **Baseline.** Use existing request logs plus sampled aggregate counters in the hosting platform. Count requests, database calls, empty sync results, response status, elapsed time and response bytes by route family, client version and hour. Avoid a database insert per measurement. Exclude URLs with parameters, tokens, emails, device identifiers, prompts, audio, screen contents and sync payloads.
- **Old desktop compatibility.** Preserve the existing health endpoint, status codes and JSON shape. After local token verification, handle the read-only health request before billing and trial checks. Return only the existing configuration flag. No quota, plan, key, user details or provider calls. A configured provider is not proof of live service availability.
- **Keep rate protection.** Establish and test an equivalent shared request limit outside Postgres for this cheap route using existing hosting controls if available. Verify multiple instances and authenticated abuse limits. If unavailable, retain the current protected path and prioritize client suppression. Never silently drop the limiter or introduce an unapproved paid service.
- **Preserve onboarding.** Prove eligible trials still start exactly once at sign-in or first authorized use. Test eligibility for old clients that previously hit health before any other route. Keep the full usage path, token minting and all costly actions independently protected.
- **Acceptance.** A mocked old client can call the optimized health path repeatedly without SQL, external billing reads or trial grants. Invalid credentials still fail, excessive calls are limited and ordinary usage continues to enforce quota. Verify the production rollout by client version.

### Phase C · Days 2–5 — desktop and Live Copilot

1. **Health.** Compute the status badge from the latest real request and its timestamp. Refresh on explicit retry, meaningful reconnect or opening a cloud feature with stale status. Coalesce concurrent calls. Pause probes while idle, offline or asleep. Respect retry headers and back off transient failures with jitter. On quota suspension, stop automatic probes until the known reset or a user retry. Never delay a local command behind the cloud.
2. **Plan.** Use a single in-flight request and bounded per-account display cache in the main process. Broadcast to Home, notch and pets. Fetch once on login, on opening a stale account view, after a purchase or restore, and at expiry while active. Update visible usage from successful AI responses. Ignore responses from previous sessions, clear on sign-out and expire cached data. Distinguish unavailable usage from zero usage.
3. **Live Copilot.** Keep server-side plan checks, rate limiting, quota reservation, refund on failed token minting and short-lived credentials on every session. Keep the stream independent of background plan polling. Stop microphone and capture activity as soon as the corresponding sharing control is stopped. Never replay an external action on reconnect.
4. **Sync.** Reuse the existing single-running-pass logic, account ownership checks, encryption, user/sequence indexes and independent cursors. Debounce a burst of edits for up to five seconds. Pull before pushing changes, flush on reconnect, resume, manual sync and opening the relevant view. Keep the existing active-use freshness window. For unchanged idle passes, back off from 5 to 15 to 30 minutes. Reset on activity. Keep Sync off fully respected.
5. **Remote-only changes.** Document the proposed 30-minute idle catch-up bound for online, awake devices. Pull immediately on return. Preserve deletions, offline edits and conflict resolution. If this delay harms active multi-device use, keep the active interval and test account-specific invalidation before extending it. Only add a combined change check if measurements justify it. A database-backed poll still wakes Neon.

### Phase D · Days 5–8 — website, admin and database

| Area | Work | Evidence required |
| --- | --- | --- |
| Accounts and payments | Coalesce duplicate profile refreshes. Skip unchanged directory writes. Retain fresh authorization on purchase, claim, plan change and refund. Use unique provider event IDs and transactional ownership checks. | Duplicate and out-of-order events never grant twice. Late verified captures reconcile correctly. |
| Marketplace and public site | Reuse static descriptions, thumbnails and version metadata. Separate public data from account-specific prices, purchases, protected assets and downloads. Keep personalized responses private and uncached. | Guest, two accounts and two currencies see the correct results without cross-account leakage. |
| Admin and reporting | Page through large lists, calculate totals in the database when cheaper, fetch drill-down only when opened, and avoid reloading unrelated panels. Keep visible timestamps, partial-data warnings and reconciliation. | Compare every total and filter against fixed fixtures. No loss of paid, pending, cancelled, refunded or free-claim records. |
| Queries and transfer | Rank aggregate query patterns by calls, total execution time and returned bytes. Inspect slow plans on synthetic or isolated data. Select necessary columns and bound result sizes. Check existing indexes before adding one. | Compare latency, bytes and write cost at current and 10× fixture volume. Retain changes with measured benefits. |
| Maintenance | Review per-instance table creation and cleanup work. Move repeated schema work to versioned, backwards-compatible migrations only after measuring. Batch expired temporary records with a tested retention policy. | Clean install and upgrade both pass. Preserve billing history, audit records and sync deletion markers. No production deletes in this plan. |
| Telemetry and jobs | Batch eligible opt-in metrics during existing activity. Bound retries and discard unsent analytics on opt-out. Check whether an enabled job can run only when work is pending. Keep transactional mail independent. | No added idle wakes, duplicate messages, unconsented events or missed jobs. |

### Phase E · Days 8–14 — performance beyond Neon

- **Desktop and battery.** Profile a 4 GB and 8 GB Windows device, plus the supported beta platforms. Compare startup, idle memory, CPU, wakeups and frame timing. Suspend hidden rendering work, share status snapshots and cap background redraws. Keep hotkeys, wake handling, accessibility and alarms responsive.
- **Notch, pets and music.** Retain every animation. Test docking, dragging, hover, touch, fullscreen, multiple monitors, reduced motion and music reactions. Use playback events where available. Avoid decoding audio or rendering invisible frames solely for a hidden animation.
- **Voice and AI.** Track first audible response, transcription failures, Live connection delay and retries separately from database time. Test microphone denial, reconnects, English, Hindi and the other supported locales. Avoid sending duplicate audio or screen frames. Keep privacy controls and all voice choices.
- **Website and downloads.** Keep marketing pages and the Blender tour independent of signed-in data. Verify no video downloads before play, preserve original film and reduced motion, and test mobile Lighthouse on Home, Features, Live Copilot and Download. Target a median of 90+ over three comparable runs per page without removing interactions.
- **Reliability.** Run existing web, desktop and Python checks. Track the separate desktop dependency audit for `glob` and `js-yaml` before packaging. Verify install, upgrade and rollback with disposable profiles. Do not equate a successful web build with desktop release readiness.

## 4. Test and release gates

| Test | Pass condition |
| --- | --- |
| Idle desktop, main + notch + pet, 90 minutes | After 30 minutes of settling, zero automatic cloud health and plan reads in the next hour. At most two scheduled idle sync passes. No sync requests if disabled. |
| Server running with a legacy desktop | Same response contract and protections. Compare requests and SQL separately. No forced client upgrade. |
| Account A → B while requests are in flight | B sees none of A's name, themes, chats, memory, usage, purchases or pending requests. |
| Offline edits and two devices | Local changes survive restart. Remote updates and tombstones converge after reconnect or manual sync. No replay, duplication or resurrection. |
| Paid and Free, expiry and provider errors | No stale grant, bypass, double billing or duplicate quota consumption. Successful checkout appears promptly. Live failure releases its unused reservation once. |
| Simulated quota suspension and recovery | Local actions continue, cloud state is accurate, retries stay bounded, and queued writes recover once. Simulate with mocks, never exhaust production. |
| Realistic traffic | Replay anonymous synthetic schedules for one, ten and fifty staggered clients off production. Measure total awake minutes and p95 latency. Avoid extrapolating one device's savings to the fleet. |

**Release order.** Baseline → server compatibility patch → internal desktop builds → small opted-in group → wider rollout. Compare each stage over a full day, then evaluate seven comparable days including a weekend. Keep the previous server route and desktop build recoverable. Roll back individual changes if login or Live success drops by more than one percentage point, p95 latency rises by over 10% at comparable load, or sync misses its agreed bound. On low volume, reproduce failures individually. Any access, payment or data-integrity regression stops rollout immediately.

## 5. Weekly decision sheet

| Record at the same time each day | Baseline | After server change | After desktop adoption |
| --- | --- | --- | --- |
| CU-hours used in last 24 h and month to date | — | — | — |
| Awake minutes and peak CU by branch | — | — | — |
| Health / plan / empty pulls per active desktop hour | — | — | — |
| Active devices by version and completed cloud tasks | — | — | — |
| Login and Live success, p95 delay and sync lag | — | — | — |
| Storage, transfer and projected monthly cost | — | — | — |

Use the latest seven full days for the forecast. Add month-to-date CU-hours to average daily CU-hours multiplied by days remaining. Until seven days exist, label the estimate provisional. Compare similar traffic and desktop version mixes. Monitor both total usage and usage per active device.

| Forecast | Decision |
| --- | --- |
| ≤70 CU-hours | Stay Free if service quality is acceptable. Review weekly. |
| >70 to 85 | Inspect the busiest route families, branches and legacy client share. Review daily. |
| >85 to <100 | Prepare a Launch estimate and owner decision. Preserve user-facing services. |
| ≥100, or credible risk of a business-critical outage | Decide before suspension. If normal valued use keeps the database active, budget for paid capacity rather than delaying sync indefinitely. |

**Definition of done.** A complete billing cycle stays within the agreed budget, critical paths meet their gates, and measured usage is recorded here. If legitimate customer demand exceeds the Free allowance, document the approved paid budget and actual bill instead. No savings are claimed until measured.
