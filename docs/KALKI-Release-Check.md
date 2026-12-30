# KALKI · 15 December 2026 release review

> Historical review. For the current release, use [the release record](upgrade/2.5.1-STABILITY.md) and [operations checklist](SUPPORT_AND_OPERATIONS.md).

**Decision on 14 December — internal candidate only.** The desktop project reports 2.4.2. The most recent tag available locally is v2.4.1. The live release and remote branch could not be checked. Reserve a version only after checking the release list and comparing the upstream branch to 17813da.

## What changed

| Area | Candidate | Evidence |
|---|---|---|
| Appearance | All 15 built-in palettes are free. 71 live themes include 14 free packs. Each pack supplies its own colours. The 12 illustrated scenes keep their existing tiers. | [All live themes](KALKI-Theme-Gallery.html) · [Print sheet](KALKI-Live-Themes.png) · [Palettes](KALKI-Palettes.png) |
| Companions | 26 marketplace companions, six free to claim. Existing IDs and Bolt are preserved. The common animation rig now uses different silhouettes, proportions and idle motions. | [Character sheet](KALKI-Companions.png) · Desktop pose tests exercise all 26 IDs |
| GetKalki | The homepage opens on Monsoon Local. The marketplace shows local previews before prices arrive, with 12 cards at a time. Search includes the complete catalog. No external fonts are needed at build time. | [Homepage](KALKI-Homepage.png) · [Marketplace](KALKI-Marketplace.png) |
| Admin | Verified account status precedes access, including ID allowlist matches. Reports label service failures. Overview contacts are masked and CSV cells are escaped. Private response headers are configured. | Admin policy tests, static review and web build. Verify effective deployed headers with the hosting provider. |
| Purchase integrity | Official packs resolve to bundled artwork. Paid items require ownership. The order ledger checks account, SKU, amount and currency. Pending payments require ownership confirmation. | [Original audit and remediation notes](KALKI_PREMIUM_AUDIT_2026-12-14.md) |

The six added free themes are Monsoon Local, Salt Lake, Jellyfish Radio, Lunar Platform, Kite Festival and Saffron Dunes. The four added free companions are Mira, Morel, Pip and Ori. This expansion is limited to the requested marketplace work. No new service or admin page was added.

## Local evidence

| Check | Result |
|---|---|
| Python and Ruff | 1,216 passed, one skipped and two warnings. Ruff passed. |
| Desktop | 83 tests passed. Both TypeScript targets and the Electron production build passed. |
| Web | 80 tests passed, including 12 cloud tests. Full ESLint and normal Next production build passed with 80 pages generated. |
| Catalog | Desktop and web IDs, prices, live specs, theme package validation and generated source parity passed. Tests check solid text and button colours for all 86 palettes. |
| Static visuals | Reviewed browser renders of compiled markup and CSS at desktop width and inside a 390 px viewport. Neither the homepage nor marketplace overflowed horizontally there. Static renders omit sign-in and other client interactions. Marketplace pre-rendered HTML fell from 2,037,986 to 394,895 bytes in the local build. These are file sizes before compression. |

## Release sequence

1. **Reconcile GitHub.** Fetch audit/optimize-and-harden and compare with the candidate. Preserve any newer changes. Confirm the latest GitHub release, Store version and package version agree before tagging. Run clean Windows CI, both builds, tests and node tools/sync-workshop.mjs --check.
2. **Test the website privately.** Use a staging deployment with real sign-in configuration. Check primary verified email and ID access, denied accounts and unavailable identity service. Verify private responses, masked overview, unavailable reports, keyboard navigation, CSV output and small-screen checkout. Confirm product copy and live quota settings before public promotion. The reconciled candidate defaults to 20 Free cloud messages and 10 Free cloud voice turns per day. Verify deployed settings after the branch update.
3. **Exercise ownership.** Use test payments only. Claim a free companion, apply a free pack offline, purchase in each supported currency and confirm ownership after restart. Check delayed, duplicate and out-of-order callbacks, refunds, account changes and an unavailable ledger. A missing purchase, incorrect discount or unexpected access blocks paid rollout.
4. **Validate packaged Windows builds.** Test clean Windows 10 and 11 profiles and an upgrade with existing preferences. Verify all 71 previews, artwork after switching themes, Bolt, individual gestures, wardrobe persistence and notch clicks with companions on and off. Check the settings panel, timer, music, DPI 100–200%, reduced motion, keyboard focus and low-end GPU load. Include voice fallback, analytics and a disposable restore test.
5. **Promote only after evidence is recorded.** Keep a compatible prior build available. Publish through the existing release pipeline after sign-off. If a release fails, stop new installs and paid checkout, revert the deployment to the prior tested revision, preserve entitlements and reconcile outstanding orders before reopening.

This is a scoped engineering review of changed systems. It does not certify the deployed service, signing, provider settings or physical devices. The [90-day plan](PLAN_90_DAY_EXECUTION.md) retains its separate reliability and public marketing gates.
