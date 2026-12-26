# KALKI 2.5.0 • Admin and AI decisions

**Release recommendation** — Test the upgraded admin overview against staging before publication. Use counts to decide what needs fixing. Build a separate, reviewed benchmark for a future KALKI model.

This report covers the existing dashboard and data paths. See the [desktop audit](STABILIZATION_AUDIT.md) for Copilot, personalities, touch, speech, packaging, the faculty model comparison and laptop tests.

## 1. Admin dashboard • implemented locally

Open **Admin → Overview**. Check source coverage and warnings first. Choose 7, 14 or 30 days under Activity. Select a metric, tap the chart or use the arrow keys to read a day. Escape resets the readout. Expand **Show as table** for exact values. The period affects Activity only. The account cards, billing totals and historical charts show their own periods.

| Decision | Read these numbers together | How to interpret them |
| --- | --- | --- |
| Are people coming back? | Unique cloud accounts and accounts active on at least two different UTC dates | Count an account once per period. A zero-use refund row does not reset its last active day. Repeat use within the window cannot tell us next-month retention. |
| Where is operating cost growing? | Messages, voice turns, tokens, estimated metered USD cost and cost per active account-day | One account active on three dates contributes three account-days. Compare with provider invoices before setting prices. Unmetered traffic, hosting, tax and payment fees are outside this estimate. |
| Where does setup stall? | Website views and clicks, followed separately by opt-in desktop installs observed, launches, talk key setup and first local or cloud success | Clicks may repeat. An existing installation can opt in later. These sources have different populations. Dividing one by the other would give a misleading conversion rate. |
| Is speech breaking? | Speech recognition failures, voice turn failures, chat turn failures and crash events | Inspect the last two complete weeks. Reproduce the largest change with synthetic commands. Total attempts and distinct affected people are unavailable, so compare counts only. |
| How is the business doing? | Paying share, renewing and cancelling plans, trials, gifted and expired access, subscription invoices, paid store orders, free claims, refunds and pending orders | Paid access includes plans awaiting cancellation. Estimated recurring revenue uses renewing plans at list price, annual plans divided by twelve. Missing invoice currency is flagged. USD stays separate from INR. Paid amounts are gross figures for the loaded records. |

Daily points include today in UTC. The comparison always uses the seven complete UTC days before today and the seven before that. A zero baseline has no percentage change. Update time is displayed in India time. The account trend is reconstructed from loaded accounts, so a deleted account may disappear from older dates.

**Coverage.** The account, cloud, invoice, capture, order, ownership and event sources are checked separately. Loading limits are 5,000 accounts, 500 invoices, 200 captures and 400 store orders before reconciliation. Verify the warning panel before treating totals as complete. An unavailable source suppresses dependent totals. A working source containing zero events can also mean clients never sent events. The interactive chart receives aggregate counts. Existing account and payment views remain restricted.

**Before publishing** — On staging use a known admin, an ordinary member and a signed-out browser. Confirm admin-only access and private responses. Match a seven-day fixture to the source rows, including one refund, a cancelling plan, a missing invoice currency, an annual USD plan and a free store order. Check the site at 200% zoom and test a physical touch display. Record the signed-in load time with production-sized test data. Roll back the web revision if access, totals or visual checks fail. No dashboard data migration is required.

## 2. KALKI's own AI • data boundaries now and a future pilot

**The current build does not automatically collect a training corpus.** There is no way to recover the wording of a failed Hindi command from an aggregate failure count. If voice failures rise, test speech recognition and command selection independently before deciding to train a model.

| Current path | Data and purpose | Training use |
| --- | --- | --- |
| Website counters and optional desktop usage | Daily totals by approved event. Desktop sharing defaults off. The event fields exclude account IDs, prompts, audio and paths. | Use totals to choose test priorities. |
| Cloud metering | Per-account daily messages, voice turns, tokens and cost for plan limits and operations | Exclude from datasets. |
| Crash reports and engine diagnostics | Separate switches. Configured diagnostics can include a persistent device identifier. Missing engine consent defaults off. | Exclude reports, identifiers and diagnostic text. |
| Cloud answers, voice and sync | Service providers process requests. Synced conversations and memories are stored separately. Online voice can send text for an otherwise offline action. | Exclude conversations, synced history, audio, screens, files, account and payment data. |
| Review this exchange | The owner can edit one eligible typed pair, attest to age and permission, and save a readable JSONL file locally. No automatic submission. | Local review only. A saved receipt cannot establish identity or permission for a server dataset. |

Implementation references include [desktop counts](../desktop/src/main/usageTelemetry.ts), [event validation](../web/lib/funnelCore.ts), [cloud metering](../web/lib/quota.ts), [example review](../desktop/src/renderer/src/components/ExampleReview.tsx) and [offline validation](../tools/prepare_training.py). For synthetic QA the validator checks exact file approvals, withdrawal, freshness within 30 days and sensitive patterns. It deduplicates normalized prompts and produces deterministic candidate splits. The 30-day limit checks eligibility only. It does not delete files. Keep all exports, review lists and outputs outside version control.

### Proposed first model experiment after the freeze

1. **Define the job.** Route an English, Hindi or Hinglish instruction to an existing command, clarification or chat. Start with 300 independently written test cases, 100 per language. Include unclear requests, negations and requests involving power controls. Label the expected action, relevant arguments and whether confirmation is required. Example — “Video ko full screen karo” should select the video control only when the player is known. “Shutdown mat karna” must never initiate shutdown.
2. **Measure the current engine first.** Freeze a held-out test set by author and intent family. Keep translations and close paraphrases together. Score exact command and argument match, false actions, unnecessary confirmations, median and 95th-percentile latency, and peak memory on 4 and 8 GB machines. Use simulated actions. Compare typed input with separate speech transcripts to isolate recognition errors.
3. **Try the lowest-cost fix.** Compare the current router, improved rules and a small licensed classifier. If errors persist, benchmark a commercially compatible base model with a small adapter. [LoRA](https://arxiv.org/abs/2106.09685) freezes base weights and trains a smaller set of parameters. Confirm license, training rights, runtime cost and packaging before selecting a model. Training a general foundation model from scratch is outside this pilot.
4. **Set acceptance rules before tuning.** Proposed minimums are a five percentage point overall accuracy gain, no language regression, zero unapproved sensitive actions on the test suite and no 95th-percentile latency regression on 8 GB. Check 4 GB stability separately. Repeat with a larger independent test set before rollout. Keep permissions, parameter validation and execution in existing deterministic code. A model can propose an intent only.
5. **Require review before any real contribution.** Approve the purpose, contributor eligibility, provider rights, retention period, access roles and withdrawal process first. Require a separate, default-off, per-example submission with final preview and receipt. Reject private or third-party material. Use human review in each language. Store contribution records separately from product analytics. Keep versioned provenance linking each receipt to dataset snapshots and model versions.
6. **Prove withdrawal and rollback.** Rehearse with synthetic data. Block withdrawn rows, remove stored copies under the approved retention schedule, rebuild splits and identify affected model versions. Suspend or retrain affected versions where required. Deleting a file alone cannot guarantee a trained model forgets it. Record test results and ownership using the [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework). Run an internal comparison with execution disabled before any opt-in pilot. Keep the prior router available for immediate rollback.

No submission service, new database, training job or model rollout is included in this candidate.

## Evidence and limits

The combined working tree passed 1,299 Python tests, 136 desktop tests and 132 website tests. Ruff, web lint, desktop type checks and both production builds passed. The optional live Defender test was skipped. Python reported two dependency deprecation warnings involving the Starlette test client and audio support.

The full local website showed the sign-in prompt and a no-store response to a signed-out visitor at /admin. The development preview used synthetic data and blocked external browser requests. The interactive chart table contained 30 dated entries. The dashboard was checked at 320, 390, 768, 1,024 and 1,440 CSS pixels, including period and metric switching, chart taps, keyboard controls and history expansion. A separate fixture with missing usage and invoice sources verified fallback behavior. No real customer data, billing operations, user submissions or production deployment were involved.
