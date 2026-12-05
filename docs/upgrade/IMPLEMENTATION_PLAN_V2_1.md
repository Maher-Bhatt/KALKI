# KALKI v2.1 implementation plan and status

Branch `release/v2.1` (from `main` at `2af6f66`). Status labels: **Implemented** (code written) · **Tested** (automated or live check run) · **Ready** (needs only deploy or merge) · **Owner** (needs the owner) · **Deferred**.

## Architecture (short)

- **Desktop** `desktop/`: Electron 45 + React 19 + Tailwind 4.
  - Main process: windows, account, updater, IPC.
  - Renderer pages: Home, Chat, Planner, Memory, Integrations, Routines, Music, Designs, Activities, Alerts, System & Security, Analytics, Help, Settings, Plan.
  - Windows for the notch and Bolt.
  - `src/shared/` is new in v2.1: code used by both the main process and the renderer.
- **Sidecar** `app/`: Python FastAPI on loopback. Voice, commands, Shield (`antivirus.py`, `webscan.py`, `shield_monitors.py`), planner and the local stores.
- **Web** `web/`: Next.js 16 (cacheComponents) on Vercel (`kalki-account` → getkalki.xyz). Clerk auth, Neon (rate limits, chat/memory sync, billing ledger), Razorpay subscriptions, desktop API.

## P0: release blockers

| Item | Status |
|---|---|
| Ultra shown as Free / "Get Pro" (one entitlement model) | Implemented · Tested |
| Payment correctness: idempotent webhook, per-account lock (KSEC-08) | Implemented · Tested (live DB, throwaway ids) |
| Admin verified-email check (KSEC-02) | Implemented · Tested (tsc/build) |
| Quarantine explicit action (KSEC-04, partial) · recovery page (KSEC-05) | Implemented · Tested (pytest) |
| KSEC-01 sidecar token · KSEC-03 signing · others | Open: see SECURITY_REMEDIATION_V2_1.md |

## P1: business infrastructure

| Item | Status |
|---|---|
| Razorpay live: subscriptions, 4 plans, webhook, bank/settlement verified | Done (owner + me) |
| International cards request (P0802) | Owner: tick the agreement and submit |
| Public website (home, features, pricing, download, docs, FAQ, support, about, changelog) | Implemented · Tested (build, 26 links, mobile) · Ready to deploy |
| Policies: subscription terms, acceptable use, cookies (+ existing 5) | Implemented · Owner: legal review recommended |
| Account dashboard: plan, renewal, cancel dialog, payment history, receipts, Clerk profile/security/sessions/deletion | Implemented · Tested (build); live payment rows untested (no real payment yet) |
| Shield false positives | Implemented · Tested |
| Plan copy limited to enforced benefits; "GST included" removed | Implemented · Owner: CA to confirm GST status |
| Transactional email (beyond Razorpay's and Clerk's built-in emails) | Deferred. Recommendation: Resend (free tier, simple API, domain verification); SPF/DKIM/DMARC records come from its dashboard. |
| Admin metrics (MRR, churn, DAU…) | Deferred. The existing admin overview is unchanged. |
| GST tax invoices | Not offered: no GSTIN. Receipts only. |

## P2: product

| Item | Status |
|---|---|
| Multiple Pets (Pro 3 / Ultra 6, server-enforced) | Deferred. Limits reserved in `FEATURES`. Needs a pet data model and a server endpoint. |
| Settings redesign + search, themes (light/dark/system, paid accents), onboarding theme step | Deferred |
| Central animation tokens, Planner redesign | Deferred |
| SEO technical work | Implemented · Owner: Search Console (SEO_STRATEGY_V2_1.md) |
| Desktop v2.1 EXE/MSIX | Deferred until the P2 desktop work lands. Builds are unsigned (KSEC-03). |
| Marketing assets | Deferred until v2.1 desktop screenshots exist |

## Order from here

1. Owner: submit international cards; merge `release/v2.1` → `main` so Vercel deploys the site.
2. Real ₹299 purchase + cancel on the live site (checks history, receipts, webhook ledger).
3. KSEC-01, KSEC-04 (rest), CSP.
4. Desktop P2: themes and settings → Pets → Planner → animation tokens.
5. Build and sign v2.1, write release notes, then marketing.
