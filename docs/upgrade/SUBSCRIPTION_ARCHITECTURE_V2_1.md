# Subscription and entitlement architecture (v2.1)

## The v2.0 bug: Ultra shown as Free

Ultra subscribers saw "Get Pro / Unlock more features" in the sidebar and "Free Plan" in the profile footer, while the Plan page correctly said Ultra.

| Where | What it did | Effect |
|---|---|---|
| `desktop/.../components/Shell.tsx` | `plan === 'pro' ? 'pro' : 'free'` | Ultra collapsed to Free |
| `desktop/.../lib/bridge.ts` | `plan?: 'free' \| 'pro'` | the type itself had no Ultra |
| `app/server.py` `_resolve_tts_voice` | `tier != "pro"` → Free voice | Ultra lost premium voices |
| `desktop/.../pages/Settings.tsx` | `voicePlan === 'pro'` | Ultra saw "Closed Beta · 1 Voice" |
| `desktop/src/main/account.ts` | plan read only at startup | a new purchase needed a restart |
| `web/app/upgrade/UpgradeClient.tsx` | lower plans showed a disabled "Get Pro" | Ultra was offered Pro |

The server was right all along: `/api/desktop/me` returns `effectivePlan(kalkiBilling)`. Every client re-derived the plan its own way.

## Source of truth

```
Razorpay (subscription events, signed)        checkout verify (signed, re-fetched from Razorpay)
              \                                   /
               web/lib/billing/core.ts applySubscription  (freshness check)
                              |  under withBillingLock (ledger.ts), event id applied once
                              v
            Clerk privateMetadata.kalkiBilling  ← the only stored plan
                              |
                  effectivePlan(billing)   (3-day grace on failed renewals)
          /                   |                           \
  planOf() for limits   /api/desktop/me (profile.plan)   /api/billing/status, /account
  (every AI route)            |
                    desktop main: account.ts → ACCOUNT_PLAN in the sidecar (voices)
                              |
                desktop/src/shared/entitlement.ts  normalizePlan / hasPlan / nextPlan / resolvePlan
                              |
                renderer/src/lib/plan.ts  usePlanSync (Shell, once)  +  usePlan() (every screen)
```

Rules:

- **Only the server grants a plan.** Clients read it. Unknown or missing values normalise to Free.
- **Every "is this paid?" check is `hasPlan(plan, min)`.** Ranks are Free 0 < Pro 1 < Ultra 2, so Ultra inherits Pro.
- **Enforcement is on the server.** Daily limits come from `planOf` on every `/api/desktop/ai/*` route. The local voice gate runs in the sidecar from `ACCOUNT_PLAN`, which comes from the account. Premium voices are a local Edge TTS feature, so a user who edits local settings can unlock them on their own PC. Cloud limits can't be bypassed this way.
- **Freshness.** The account is re-read when the main window gains focus (throttled to 30 s), and the plan status every 60 s. A changed plan is pushed to the sidecar.

## Lifecycle (Razorpay states that are actually handled)

| Razorpay subscription status | Stored `status` | Plan the user gets |
|---|---|---|
| authenticated / active | active | paid until `current_end` |
| pending (renewal failed, retrying) | pending | paid until `until` + 3 days grace |
| halted (retries exhausted) | halted | Free after grace |
| cancelled (by user, at cycle end) | cancelled | paid until `until`, then Free |
| completed / expired | (end) | Free |

Not supported in v2.1: trials, in-place upgrade or downgrade (users cancel, then subscribe again), proration, admin suspension. Refunds are made by the owner in the Razorpay dashboard. A refund doesn't change the plan on its own; it changes only if Razorpay cancels the subscription.

## Free vs Pro vs Ultra (only what's enforced)

| | Free | Pro | Ultra |
|---|---|---|---|
| Everything on the PC (notch, Bolt, Planner, Shield, music, timers, screen time, offline voice) | ✓ | ✓ | ✓ |
| Cloud AI messages / day | 40 | 400 | 1,500 |
| Cloud voice turns / day | 20 | 200 | 800 |
| AI tokens / day | 100K | 1M | 4M |
| Screen understanding, research, sync | within limits | within limits | within limits |
| Neural voices | signature voice | all premium | all premium |
| Multiple Pets | not built yet | planned: 3 | planned: 6 (`FEATURES` in `shared/entitlement.ts`) |

v2.0 advertised "screen understanding and research mode", "sync" and "the most capable models first" as paid extras. None of them was enforced or implemented per plan, so v2.1 removes them from the copy (web `PLAN_COPY`, desktop `PlanPage`).

## Tests

- `desktop/tests/entitlement.test.ts`: normalisation, Ultra ⊇ Pro, `nextPlan`, `resolvePlan`.
- `tests/test_beta6_upgrades.py::test_ultra_keeps_pro_voices`.
- `web/tests/billing.test.ts` (11): signatures, freshness, grace.
- Ledger: verified against Neon with throwaway ids (serialisation, busy back-off, duplicate event id).
