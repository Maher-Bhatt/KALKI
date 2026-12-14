# KALKI 2.4.2 · Product audit and premium design plan

14 December 2026 · Windows desktop and web · **6.3/10** · Hold the paid rollout

KALKI has enough variety. A customer should be able to choose a look, read every action, trust the price and see the same result after a restart. Fix those four moments before expanding the collection.

## Current candidate

See the [15 December release plan](KALKI-Release-Check.md) for the current counts, normal production build, admin changes and remaining release checks. The render sheets reflect the latest candidate. The original findings and first implementation checkpoint below are historical.

## First implementation checkpoint, 14 December 2026

The score and findings below describe the pre-change snapshot. Keep the release on hold until the remaining live checks are complete. No new scenes, pets or catalog IDs were added in this redesign.

[Companion render sheet](KALKI-Companions.png) · [Live theme render sheet](KALKI-Live-Themes.png) · [Built-in palette sheet](KALKI-Palettes.png)

| Area | Implemented locally | Remaining verification |
|---|---|---|
| Companions | Rebuilt 22 marketplace looks with custom hair silhouettes, six garment cuts, headwear, accessories and a shared desktop pose rig. Bolt retains its original character design. Wallet and roster IDs are unchanged. | Inspect motion, saved outfit combinations, small dock faces and physical click targets. Existing custom outfits can change the rendered colours. |
| Appearance | Reworked 15 palettes and 65 packs. The 24 live presets share eight composition families. Studio now includes static miniatures, full-body previews, built-in palettes, illustrated scenes and a reset to System. Main window and notch share artwork. | Existing 12 illustrated scenes retain their original illustrations. Review legibility over real wallpaper and at 125–200% display scaling. |
| Consistency | Desktop visuals generate the web artwork using node tools/sync-workshop.mjs. Run it with --check to detect stale generated files. The web and desktop tests compare the palettes, live settings and list prices. | Use the generated artifacts when deploying the web app. Review the actual account and purchase flows after deployment. |
| Contrast | All 80 default palettes pass 4.5 to 1 for normal text, secondary labels, accents and status colours on base, panel, raised and overlay surfaces. All button label pairs also pass. | Solid colour tests do not cover composited glass or arbitrary imported colours. |
| Checkout | A pending callback is rechecked and the catalog must confirm ownership. Paid orders require DATABASE_URL. The ledger checks account, SKU, amount, currency and paid/pending state. Webhook completion follows processing. | Run the Razorpay sandbox with delayed, duplicate and out-of-order deliveries, a refund, two accounts and a browser restart. Pending UI state is in memory. Cross-service writes still require reconciliation testing. |
| Pack trust | The desktop uses its bundled definitions for official artwork. A remote pack selects a known record and cannot supply the official visual payload. Paid themes require ownership. Personal imports cannot claim a store ID. Remote wallpaper URLs are ignored. | This approach replaces downloaded visual definitions with trusted bundled data. No new public-key signing service was deployed. Future official visuals require an app update. |
| Analytics | Replaced minimum segment heights with cumulative boundaries, stable order, category totals, focus, tap and keyboard navigation. Unavailable security data is distinct from zero. | Test missing periods and screen-reader output with long histories. |
| Windows and speech | WMI denial produces a partial report. Absolute escaped SQLite URIs handle the restricted temporary path. Piper is the default with Windows fallback. Legacy Edge and hybrid choices migrate to Piper. | Test physical audio devices, language model availability and restore on clean Windows profiles. |

**Verification.** Python completed with 1,216 passes and one skip. Ruff passed. Desktop type checks, 83 tests and the Electron build passed. Web type checking, 77 tests and targeted ESLint passed. The normal web build was blocked while loading four Google Fonts. The offline validation run substituted local Arial through a temporary Next font fixture and generated 80 routes. Do not publish the test output. Run the normal production build in connected CI. Check Windows 10/11, GPU performance, account switching and payment sandbox results before release.

### Research applied

- [Microsoft Windows layering](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/layering) informed the separation between atmospheric artwork and stable reading surfaces.
- [W3C contrast guidance](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum) informed the text and button tests. [Motion control guidance](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) informed the still previews and reduced-motion rules.
- [Carbon chart legends](https://www.carbondesignsystem.com/building-blocks/data-visualization/legends) informed the stable mapping and exact values next to the plot.
- [Razorpay checkout guidance](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) informed server-side payment verification and delayed confirmation handling.

## Baseline audit

## Scorecard

| Area | Weight | Score / 10 | Basis |
|---|---:|---:|---|
| Theme foundation | 20% | 8 | Shared semantic colours, separate light and dark surfaces, adjustable accent, coordinated notch |
| Workshop and polish | 20% | 6 | Strong variety, repetitive motion, small labels, missing direct access to earlier choices |
| Accessibility and control | 20% | 5.5 | Strong body contrast, weak button labels, motion and mode gaps |
| Analytics plots | 15% | 6 | Useful daily and hourly views, distorted small segments and mouse-only details |
| Companions | 10% | 7 | Distinct traits and ownership-aware roster, head-only previews hide important differences |
| Purchase and release readiness | 15% | 5 | Premature success, inconsistent packs, incomplete Windows verification |

Weighted score 6.25 rounded to one decimal. This is an engineering and design assessment from the source and tests. A live visual review, frame timing, real payments and a packaged Windows trial remain open. No penetration test or production security certification was performed.

## Evidence and boundaries

Reviewed the change inventory from c6d04a2 through 17813da plus the working tree on audit/optimize-and-harden. The diff covered 112 tracked files, 8,963 additions and 944 deletions. At intake 32 tracked files had local edits. Three additional source files were untracked. The detailed review concentrated on appearance, pets, analytics and marketplace flows. Other changes received regression coverage and targeted checks, not a line-by-line audit.

| Check | Result |
|---|---|
| Desktop | 80/80 tests and both TypeScript projects passed |
| Web | 65 core and 12 server tests passed. TypeScript passed |
| Python | Ruff passed. Four failures in the full pytest run, reproduced on retry. 1,217 tests collected on rerun |
| Environment isolation | Moving TEMP and TMP to E:\workspace cleared all three restore failures on a targeted rerun. The capabilities test still failed |
| Catalog | 15 built-ins, 65 desktop marketplace themes across 24 presets, 8 zero-INR entries, 22 marketplace pets. Theme names and INR/USD list prices agreed. Web tests cover theme and pet ID order |

The earlier AUDIT_COMPARISON_v242.md describes a different snapshot. Do not carry its green build status into this candidate. Keep LiveShaderScenes.tsx, desktop/src/shared/marketplaceCatalog.ts and web/lib/marketplaceCatalogData.ts together with their imports in a reviewed change. Verify from a clean checkout. The freeze still applies. This report proposes corrections to existing work and does not authorize new catalog items or mark any execution phase complete.

## Release blockers and defensive checks

| Priority and evidence | Correction | Evidence required to close |
|---|---|---|
| P0 · False unlock. web/app/api/marketplace/verify/route.ts 39–40 and 66 can return 202. web/components/marketplace/MarketplaceClient.tsx 399–420 resolves that response and announces success. | Show “Payment pending. We’ll check your purchase again.” Keep Install unavailable until the account confirms ownership of the selected item. Retry status with a bounded delay, then offer Refresh. Never prompt for a second payment during reconciliation. | Simulate pending, delayed grant, cancellation, duplicate notification, refund and restart. No premature success or duplicate grant. |
| P0 · Package trust needs explicit policy. desktop/src/main/themes.ts 37–43 treats signatures as optional. Local packs and store packs share the save path. This does not establish an unauthorized purchase. | Separate personal imports from official packs. Verify official provenance with a public verification key and a canonical signed payload. Keep signing keys on the service. Use account ownership for paid items. Constrain file operations to validated IDs inside the theme directory. Preserve personal files during refunds. | Test signed releases, unavailable verification, personal imports, offline ownership, account switching and refunds. A personal file never earns an official badge or purchase right. |
| P0 · Voice default conflicts with P1-08. app/config.example.py 39 and app/tts_service.py 697 select Edge. The local-only branch at 961–962 exists. | Reconcile with the execution plan before release. Restore Piper as the default with local SAPI fallback, remove the Edge route as specified, and keep cloud speech an explicit choice. | Fresh profile, missing model and disconnected machine all speak locally. Mock outbound calls and require zero in offline mode. |
| P0 · Windows acceptance incomplete. app/pc_hardware.py 512 raises COM access denied while importing WMI. app/db.py 567 and 586 open read-only SQLite URIs. | Isolate unavailable hardware providers and return a partial capability result with an unavailable reason. Reproduce backup failures with disposable databases in both temp locations. Check permissions and encoded absolute file URIs before changing restore logic. | Capabilities returns usable remaining fields under denied access. Restore and safety-copy tests pass under both paths, including spaces and Unicode. Verify with a clean Windows profile. No data loss was demonstrated. |

Retain existing order signature, account and paid-state checks. Before charging customers, verify order identity, item, currency and amount against the service’s saved order and confirm that verification and webhook processing converge on one entitlement. Test with fixtures and the payment sandbox. Production configuration was not inspected.

## Measured design issues

**1. Fix colour pairs before tuning effects.** Measured solid desktop token pairs using relative sRGB luminance and (lighter + 0.05) / (darker + 0.05). The project target below is 4.5:1 for small text. These numbers exclude transparency, wallpaper, custom accents and rendered states.

| Pair below target | Built-in / 15 | Marketplace / 65 | Lowest ratio |
|---|---:|---:|---:|
| Body on base | 0 | 0 | 10.97 |
| Muted on base | 1 | 0 | 4.43 |
| Faint on base | 14 | 65 | 2.46 |
| Button label on accent | 4 | 17 | 2.69 |
| Accent text on base | 4 | 7 | 2.98 |

GeneralTab.tsx uses 11 px text-on-fil actions and 9.5 px faint metadata. AnalyticsPage.tsx uses faint chart dates. Keep faint for decoration. Give dates, categories and prices a legible secondary colour. In lib/theme.ts applyAccent, recompute the foreground when the fill changes. Separate accent text from the button fill. Test default and user colours on base, raised, glass, hover and focus states. Use a stable opaque backing where wallpaper changes readability.

Start with Fuji Dusk Silhouette (2.69 button ratio) and Solarized Amber (3.21). The other affected built-ins are Alabaster Daylight, Glacier Glass and Linear Indigo Glass. Run the token check across all 80 entries in CI, then check actual pixels on the brightest and darkest wallpaper frames.

**2. Restore predictable controls.** GeneralTab.tsx 223–230 changes only the mode. Reset Plain at 340 pins obsidian-core. main/prefs.ts 226 normalizes an empty palette to that ID. In a direct resolver check, Light with the normalized empty value produced Obsidian Core, while the original empty value produced Alabaster Daylight. A custom pack can also override the selected mode.

Preserve the unset palette through save and reload. Make an explicit mode selection clear conflicting overrides with visible feedback. Restore access to the existing 15 palettes and 12 scenes in the same settings group. Keep Reset Plain distinct from following Windows. Test Dark → Light → System, OS changes, custom pack → reset, restart and plan downgrade in both the main window and notch.

**3. Make the preview match the download.** Compared each desktop marketplace record with the web package builder. Four token sets and five live specifications differ. The ID parity test in web/tests/marketplace.test.ts misses these differences.

| Pack ID | Difference between web and desktop |
|---|---|
| paper-ink-minimal | Surface and text tokens, speed 0.85 vs 1 |
| kyoto-blossom-glass | Surface and text tokens, speed 0.9 vs 1 |
| cyberpunk-gold-pack | Surface and text tokens, background #0b0c14 vs #08080c |
| solar-flare-pro | Surface, status and text tokens, background #140b08 vs #0b0706 |
| miami-vice-palms | Particle colour #fb7185 vs #2dd4bf |

Generate both catalogs from one approved data source. Compare normalized tokens, live properties, names, prices and polarity in CI. Version installed packs so a corrected package can replace an older official version without touching personal edits. Use the same representative frame on the web and desktop.

**4. Stop unwanted movement.** GeneralTab.tsx 397 and 480 render mini artwork without the kl-scene-mini wrapper targeted by styles.css 547–550. LiveShaderScenes.tsx uses mini mainly for particle counts. The targeted pause rules miss these preview descendants. The grid maps every filtered item. This is a performance risk, with no measured FPS loss yet.

Use static thumbnails by default. Animate only the focused or hovered visible card. Under reduced motion or Low-End PC Mode, keep a still composition even on hover. Pause hidden windows. Apply speed consistently across existing layers. Give each SVG instance unique gradient IDs. Verify zero looping previews under reduced motion and at most one in the browsing grid otherwise.

**5. Make plots accurate and readable.** AnalyticsPage.tsx 743–795 gives every segment at least two SVG units and clamps its position. One 98% category and two 1% categories become 82 + 2 + 2 = 86 units for an intended 84. Six small categories can consume even more space. Sorted categories change position between dates. Detail depends on hover. The hourly view at 803–823 relies on title text.

Use cumulative boundaries on one scale, skip zeros, preserve category order and reserve minimum sizes for hit areas only. Give small categories exact values in the detail row. Make day selection work by focus and tap, with arrow navigation, visible focus, a readable date, total and category breakdown. Use a consistent legend and distinct marks in addition to colour. Label the two heatmap rows 00–11 and 12–23. Separate missing data from zero. Test zero days, long ranges, tiny segments and 200% scaling. Sum each stack to its scaled total within one pixel.

**6. Keep protection and analytics honest.** app/analytics_mod.py counts at most 100 recent security alerts, counts enabled shield settings and starts with zeros on failure. Carry a completeness flag, use a period count query, distinguish enabled from running, and show “Unavailable” on failure. Verify with 0, 1 and 101 alerts and a stopped provider. Check the Home/Chat split, voice controls, screen-time exclusions and System panel on a clean profile. Preserve Labs visibility rules. No new scanning capability is proposed.

## Art direction for the existing collection

Keep Golden Hour as the common identity. Preserve the same type hierarchy, spacing, corner shapes and button location across themes. Let the material, lighting and one distinctive motif carry each theme. The working surface should stay quiet enough to read a chart at a glance.

| Existing theme | Main window | Motion and notch | Reject the design if |
|---|---|---|---|
| Obsidian Core | Warm graphite, champagne text, restrained amber on the primary action. Hairlines separate rows. | Static workspace. A short amber response on the active control. Keep the notch dark. | A competing glow looks more important than the main action |
| Paper & Ink Editorial | Warm paper, charcoal type, crisp ruled rows, a single ink accent. Avoid white glass over cream. | Still paper behind text. Use the same ink accent and opaque backing in the notch. | The selected row disappears in daylight or a price looks disabled |
| Kyoto Blossom Glass | Put blossom colour along the outer edge. Use a warm solid reading panel and a deeper rose for actions. | Sparse, slow movement outside the reading column. One rose detail in the notch. | A petal crosses a label or changes its contrast |
| Cyberpunk Gold Edition | Near-black panels, gold for selection, fine grid confined to the perimeter. Preserve red for errors. | One slow peripheral sweep. Keep the media title steady while album art changes. | Gold overwhelms status colours or the chart needs a glow to remain visible |

### Workshop, companions and plots

- **Workshop.** Replace the 78 px art strip with a 16:9 crop of the actual shell showing a title, button, chart and notch. Use one status badge, a 14 px name, 12 px supporting text and a consistent action row. Keep one column at narrow widths and add columns only when cards have about 240 px. Test 125% and 150% Windows scaling. Replace promotional copy with “Choose a theme or import a wallpaper.” Make the selected theme obvious without relying on colour.
- **Pets.** GeneralTab.tsx renders a paused 58 px head. Use the existing full-body Bolt artwork in the same card so the tail, silhouette and outfit are visible. Keep eye highlights and outline thickness consistent. Compare all 22 at 48 and 96 px on light and dark backgrounds. Show owned, active and unavailable states consistently with CompanionTab and PetRoster. Replace franchise-based marketing in CompanionTab with descriptions of original traits. Review rights and provenance before publishing paid artwork.
- **Analytics.** Lead with one question, “Where did my time go?” Place the period total and selected day above the stack, the legend below and the hourly pattern second. Use tabular numerals for durations. Preserve category meaning as the theme changes. Reserve the theme accent for selection. Keep errors, missing data and genuine zero values visually distinct.
- **Notch.** Match surface warmth and focus colour to the main window. Preserve media artwork tint only within the media area. Verify collapsed, expanded, media, focus and warning states over both bright and dark desktop wallpapers. Check click targets with the companion on and off.

## Execution order for one developer

Estimates assume roughly 25 hours per week. These are effort estimates for the audit backlog, subject to the existing 90-day priorities. Do not start a new feature sprint.

| Order | Effort | Work and completion check |
|---|---:|---|
| 1 · Establish a reproducible build | 4–6 h | Include required sources in a reviewed branch, run a clean build and reproduce the Python issues. Record results by Windows profile. |
| 2 · Resolve trust blockers | 16–24 h | Correct pending payments and offline voice defaults, define official pack verification, handle WMI denial and isolate restore failures. Hold paid release until the P0 evidence above exists. |
| 3 · Fix the theme system | 10–14 h | Unify catalog values, restore previous choices, fix mode persistence and automate contrast checks. Require zero unexpected parity differences and zero failing small-text pairs. |
| 4 · Polish four examples | 8–12 h | Apply the art direction to the four existing looks, workshop cards, notch and companion previews. Review matched screenshots before propagating styles. |
| 5 · Correct plots and motion | 8–12 h | Verify proportional stacks, accessible day detail, accurate protection counts, static reduced-motion previews and hidden-window pause. |
| 6 · Verify the rest | 6–10 h | Run checks on all 80 palettes and 22 pets. Capture the Windows matrix below. Re-run desktop, web, Python and packaging gates. |

**Total estimate 52–78 hours**, about 2–3 full project weeks if uninterrupted. Production approvals, hardware access and remediation discovered in testing can extend it. After each pair of verified implementation tasks, synchronize the handbook, execution plan and feature matrix in the same scoped checkpoint. Keep unverified gates open.

### Release evidence

1. Capture the four reference themes at 1366×768 and 1920×1080 on Windows 10 and 11. Cover 100%, 125%, 150% and a 200% accessibility pass. Compare the same Home, Chat, Workshop, Analytics and notch content.
2. On an integrated-GPU laptop, compare a plain theme and the heaviest live preset over 60 seconds each. Record idle CPU, GPU, memory and scroll frame times. Proposed targets are no ongoing preview animation when hidden, no sustained memory growth over 20 switches and a 95th-percentile scroll frame below 33 ms on the low-end profile. Record actual hardware and results.
3. Run a fresh install, offline restart, sign-out, second account, pending payment, restored purchase and refund. Confirm personal wallpapers survive. Test backup restoration with disposable data only.
4. Ask five beta users to apply a free look, return to System, identify yesterday’s busiest category and distinguish pending from owned. Target four of five completing each task unaided and zero false purchase confirmations. Re-score with evidence before public promotion.

**Decision:** Keep this candidate in internal testing. First fix the false unlock and the Light/System override. Then use the four reference looks to decide whether the rest of the collection is ready.
