# KALKI v2.0.0 security audit

5 December 2026 · source baseline `bc9fed3`. Scope covered the Windows desktop and sidecar, the legacy browser UI, protection tools, hosted account and billing code, dependency lock files, and locally available Windows release artifacts.

**Release assessment:** Address the four high-priority findings before the next public distribution. The review found code and release weaknesses. Production breach status remains undetermined because the review did not include deployed configuration, provider logs, or endpoint forensics.

Severity reflects impact and prerequisites. “Source confirmed” means the behavior follows directly from checked-in code. “Conditional” means exposure or practical impact depends on deployment settings, permissions, or prior access.

## High priority

| ID | Finding and evidence | Impact and prerequisites | Recommended fix and acceptance check |
|---|---|---|---|
| KSEC-01 | **Public local UI issues the privileged sidecar token.** The public HTML helper sets the same credential the API accepts for authenticated calls. FastAPI delegates the public HTML response to the legacy handler and copies its headers. Source confirmed. [Server](../../app/server.py#L7124) · [Cookie issuance](../../app/server.py#L7206) · [FastAPI bridge](../../app/api_app.py#L1213) | A local client with access to the loopback service can receive a credential intended to protect the owner's sidecar. This can cross Windows user-session boundaries on shared hosts if another local account can reach the port. Loopback binding and Host/Origin checks constrain remote websites. | Give the browser UI a short-lived, scoped session after an authenticated launch. Keep the desktop service credential private. Verify that anonymous local clients get no privileged credential and that both UI entry points work for the owner. |
| KSEC-02 | **Admin email allowlist accepts an unverified address.** The condition accepts either verified status or a populated address, and the resulting value feeds the authorization check. Source confirmed. [Admin authorization](../../web/lib/adminAuth.ts#L24) | An authenticated account with a matching unverified primary address can qualify under email-based admin authorization if the deployment permits that account state and configures an email allowlist. The stable user-ID path is independent. Live Clerk configuration was outside scope. | Require verified status for email-based grants, prefer stable Clerk IDs, and require MFA for privileged accounts. Verify denial for unverified addresses and record grant decisions without secrets. |
| KSEC-03 | **Local stable release artifacts lack an Authenticode signature.** Windows reported `NotSigned` for the v2.0.0 x64 EXE, MSI and MSIX examined. The desktop updater enables auto-download and install on quit. Artifact verified. [Build config](../../desktop/electron-builder.yml) · [Updater](../../desktop/src/main/updater.ts#L68) | If distributed, these artifacts lack a trusted publisher identity. The local result does not establish the signature status of files on the public release feed. | Require a valid signature and expected publisher for shipped installers and updater payloads. Verify final artifacts after signing, and verify update rejection when signer checks fail. |
| KSEC-04 | **Quarantine file actions lack a server-side action approval.** The authenticated handler accepts a caller-provided path and moves the file via encryption and removal. The resolve handler defaults an omitted action to permanent deletion. Source confirmed. [API handlers](../../app/server.py#L8027) · [Quarantine implementation](../../app/antivirus.py#L818) | A privileged client, including one holding a leaked sidecar credential, can remove files readable and writable by the KALKI process. Accidental omitted parameters can also cause irreversible deletion. | Require explicit validated actions and action-bound authorization. Preserve manual quarantine with a file picker and confirmation. Enforce protected-path policy server-side and verify that missing action, stale approvals, and mismatched files leave disk state unchanged. |

## Other vulnerabilities and security bugs

| ID | Severity | Finding | Recommended fix |
|---|---|---|---|
| KSEC-05 | Medium | **Recovery page exposes raw crash contents and renders them as HTML.** On the public recovery path, log text is interpolated directly. Disclosure depends on a crash file being present. Script execution would additionally require control over text entering that file. [Recovery HTML](../../app/server.py#L7362) | Keep public recovery generic. Offer an authenticated and redacted diagnostic view. Render log contents as text and apply a restrictive CSP. |
| KSEC-06 | Medium | **Quarantine state can diverge from disk.** Removal precedes index persistence. Restore trusts indexed paths and writes the original after an existence check. A crash or write failure can orphan a payload. A modified index or concurrent file changes can redirect operations, subject to filesystem permissions. [Quarantine write](../../app/antivirus.py#L818) · [Restore and delete](../../app/antivirus.py#L881) | Journal operations, validate canonical vault paths and file identity, and restore with no-overwrite semantics. Exercise crash recovery at each filesystem step. |
| KSEC-07 | Medium | **Desktop sign-in redemption is only single-use within one server process, and issued tokens lack revocation.** Replay tracking lives in an in-memory map. Bearer tokens remain valid for up to 30 days, and desktop sign-out clears local state. Redemption still requires the original verifier. [Token issue and verification](../../web/lib/desktopAuth.ts#L19) · [Desktop sign-out](../../desktop/src/main/account.ts#L239) | Use atomic shared redemption and revocable, per-device sessions. Check parallel workers and a server restart as part of the sign-in tests. |
| KSEC-08 | Medium | **Billing updates can race.** The signed webhook reads current state, computes an update, and writes it separately. The freshness guard operates on what that request read. It cannot stop a concurrent older update from winning the final write. [Webhook](../../web/app/api/billing/razorpay/webhook/route.ts#L24) · [Freshness check](../../web/lib/billing/core.ts#L182) | Store provider event IDs and update billing state transactionally. Test duplicate deliveries, same-timestamp events, and concurrency with checkout verification and cancellation. |
| KSEC-09 | Medium | **The URL scanner calls a small heuristic check “Clean.”** It performs string checks and returns a clean verdict when none match. It does not determine destination reputation or follow redirects in this scan. [URL verdict](../../app/antivirus.py#L712) | Show “No heuristic flags found” and disclose coverage. Distinguish invalid, unsupported, unchecked, and flagged URLs. Keep this feature available as a lightweight check. |
| KSEC-10 | Medium | **Privileged IPC trust is broader than necessary.** The code checks the top frame, but recognizes own pages with a dev URL prefix or a loose file URL match. Trusted pages can use a generalized sidecar request handler. There is no demonstrated remote route into an approved frame in this review. [Sender validation](../../desktop/src/main/index.ts#L242) · [Request dispatch](../../desktop/src/main/index.ts#L1023) | Match the exact registered window, parsed origin and expected path. Assign capabilities by window type and enforce sensitive actions again at the service. [Electron IPC guidance](https://www.electronjs.org/docs/latest/tutorial/security/) |
| KSEC-11 | Medium | **Request-size checks can occur after full buffering.** The middleware checks declared length, but the legacy bridge reads the entire body before checking its actual size. Requests with no declared length can exceed the intended memory limit before rejection, subject to transport and authentication. [Middleware](../../app/api_app.py#L139) · [Bridge](../../app/api_app.py#L1213) | Enforce byte limits as data arrives, including streamed requests, and set per-route concurrency budgets. |
| KSEC-12 | Medium | **Desktop build graph carries a vulnerable glob dependency.** npm reported ten moderate affected packages, including transitive parents, and identified one direct advisory in the returned dependency graph. The condition relates to build file exclusion. Impact on a shipped artifact has not been established. | Upgrade the build chain, regenerate the lockfile, and check the packaged manifest for excluded files. [GitHub advisory](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) |

## Verification

| Check | Result |
|---|---|
| Python security, approvals and hardening regression subset | 258 passed, 1 skipped. The skip was the live Defender test. |
| Additional FastAPI Host, Origin, token and WebSocket tests | 2 passed. The existing suite also explicitly expects the home page to establish a session, which explains why green tests do not resolve KSEC-01. |
| Web billing tests | 11 passed, including signature checks and sequential stale-event handling. They do not verify concurrent persistence. |
| Web production npm lockfile audit | No known advisories reported for the scanned production dependency graph. |
| Desktop npm lockfile audit, including build dependencies | Ten moderate affected package entries. See KSEC-12. |
| Python requirements lock audit | No known advisories reported for the pinned entries checked by pip-audit. Installed and frozen dependency inventories were outside scope. |
| Source and history credential pattern check | Targeted indicators for private-key markers and selected live payment key formats appeared in scanner source or generated Google discovery documentation. No confirmed credential disclosure from this limited sample. |
| Local installer signature check | v2.0.0 x64 EXE, MSI and MSIX each returned `NotSigned`. |

Existing controls to retain include loopback binding, Host and Origin validation, top-frame IPC checks, Electron renderer isolation, encrypted desktop token storage, Razorpay raw-body signature verification, and Clerk-based account scoping. The audit used source review, read-only artifact inspection, and isolated existing tests. It did not contact production APIs or run active security probes.

## Breach assessment

No evidence reviewed establishes that an account, PC, payment system, or release was compromised. A source audit cannot determine whether the findings were used. If investigating suspected compromise, preserve the relevant period before making changes and correlate:

- Clerk account activity and admin access with hosted route logs. Check admin sessions against approved user IDs and historical verification status.
- Desktop token issuance and account activity with chat and memory sync access. Review unexpected device activity with log access controls in place.
- Razorpay delivery and checkout records with entitlement changes and timestamps. Preserve event IDs and status while excluding payment secrets.
- Windows endpoint telemetry, process and installer history, quarantine records, and hashes of distributed installers. Compare release and artifact upload history with expected maintainers.

If logs establish unauthorized access, scope affected identities, sessions, data and release artifacts before deciding which credentials or sessions require rotation or revocation. Treat missing telemetry as an evidence gap.

## Next build

1. Close the local credential, admin allowlist and quarantine authorization issues. Keep the affected features and add tests across their normal UI and API paths.
2. Fix recovery-page encoding and durable quarantine writes. Validate the file changes with disposable fixtures and failure injection.
3. Enforce signer verification in the release pipeline and updater. Compare actual release assets and provenance with the locally verified installer outputs.
4. Add revocable desktop sessions and transactional billing updates. Run the sign-in and billing tests across more than one worker.
5. Retest IPC capabilities, body-size controls and scan coverage. Track results against study scope and separately record any incident evidence.
