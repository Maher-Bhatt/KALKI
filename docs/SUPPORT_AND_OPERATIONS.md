# KALKI Support, Release & Operations Runbook

**Updated:** 13 Dec 2026 (`v2.4.1`)

## 1. Pre-Release Checklist (Every Public Build)

Do not publish any GitHub Release or Microsoft Store submission unless every check passes:

- [ ] **CI Green:** GitHub Actions (`windows-latest` + `ubuntu-latest`) passed `pytest`, `ruff`, desktop/web `node --test`, `tsc`, `npm audit`, and `pip-audit`.
- [ ] **Version Alignment:** `.\.venv\Scripts\python.exe tests\version_check.py` passes (`desktop/package.json`, `app/version.py`, `AppxManifest.xml`, `web/lib/site.ts`).
- [ ] **Security Gates:** Confirm `KSEC-01` (`GET /` returns no token cookie), `tool_policy.py` prompt-injection suite, and `source_maps == 0` in `app.asar`.
- [ ] **Windows Sandbox Smoke Test:** Clean install (or `N-1 → N` upgrade) inside Windows Sandbox completes first hold-to-talk command in `< 60s` with zero console/sidecar errors.
- [ ] **Microsoft Defender Submission:** Submit the built `.exe` / `.msi` / `KALKI_Server.exe` to Microsoft Security Intelligence (false-positive portal) before lifting staged rollout beyond `20%`.
- [ ] **Staged Rollout:** Publish direct GitHub release with `stagingPercentage: 20`; monitor crash reports for 48 hours before promoting to `100%`.

Version tags trigger a Windows package only after the reusable CI jobs pass. The release workflow prepares a GitHub draft with the NSIS installer, MSI, update metadata, CycloneDX SBOMs, and `SHA256SUMS.txt`. Set the repository variable `KALKI_RELEASE_STAGING_PERCENTAGE` when staged updates are ready in Phase 3. Leave it unset until then. Complete the Windows Sandbox smoke check before publishing any draft.

---

## 2. SmartScreen & Windows Defender Playbook

- **Primary User Recommendation:** Always route standard users to the **Microsoft Store** (`9P6HJPQZBGFQ`), which provides free Store signing and eliminates SmartScreen warnings.
- **Direct Installer Handling:** Until an OV code-signing certificate (`~$219/yr`) is purchased in Phase 3/4, keep `SHA256SUMS.txt` on every GitHub Release and display the Store CTA above the direct `.exe` on `/download`.
- **False Positives:** Because KALKI bundles PyInstaller Python executables + `uiohook` global hotkeys, heuristic scanners may flag new builds. Submit every tagged release binary proactively via Microsoft WDSI before announcing publicly.

---

## 3. Cloud AI & Billing Operations

- **Provider Spend Caps:** Maintain hard monthly spend caps (`$20–50/mo`) in Groq and Google AI Studio consoles. Never deploy un-capped keys or multi-account free-tier pools.
- **Emergency AI Kill-Switch:** If an upstream provider outages or spikes in cost:
  1. Update the remote model config JSON (`P1-02`) to fall back to the lowest-cost healthy model or disable cloud vision/TTS temporarily.
  2. Offline Windows PC commands remain 100% functional during any cloud outage.
- **Refunds & Billing Support (`getkalki.xyz`):**
  - First-time subscription payments are eligible for refund within the policy window stated on `/refunds`; renewals are non-refundable except for erroneous/duplicate charges.
  - All plan upgrades/cancellations flow strictly through verified Razorpay webhooks (`web/lib/billing/`), never client overrides.
- **Account & Privacy Requests (DPDP Act 2023):** Handle data export/deletion requests via `/admin/users` (deleting Neon `kalki_threads`, `kalki_memories`, usage rows, and Clerk account metadata) within 72 hours.
