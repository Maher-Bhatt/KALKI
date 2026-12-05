# Security remediation (v2.1)

Source: [SECURITY_AUDIT_2026-12-05.md](SECURITY_AUDIT_2026-12-05.md), plus issues found while doing the v2.1 work. No product is breach-proof; this file tracks what was changed and how it was checked.

## Audit findings

| ID | Sev. | Finding | v2.1 status | Evidence |
|---|---|---|---|---|
| KSEC-01 | High | Public local UI issues the privileged sidecar token | **Open.** Needs a scoped browser-UI session; touches every legacy UI call. | — |
| KSEC-02 | High | Admin email allowlist accepted an unverified address | **Fixed.** Only a verified primary email can match; the user-ID allowlist is unchanged. | `web/lib/adminAuth.ts`; tsc, build |
| KSEC-03 | High | Installers not Authenticode-signed | **Open, needs the owner.** A code-signing certificate or Azure Trusted Signing account is required. The download page and FAQ now say plainly that the installer is unsigned. | — |
| KSEC-04 | High | Quarantine resolve defaulted to permanent delete | **Partly fixed.** No default action: a missing or unknown action returns 400 and changes nothing on disk. Action-bound approval is still open. | `app/server.py` resolve handler; both UI callers send an action |
| KSEC-05 | Med | Recovery page printed the raw crash log as HTML | **Fixed.** The page shows no log contents; the log stays on disk. | `app/server.py` |
| KSEC-06 | Med | Quarantine index can diverge from disk | Open | — |
| KSEC-07 | Med | Desktop sign-in replay map is per-process; tokens not revocable | Open | — |
| KSEC-08 | Med | Billing updates can race | **Fixed.** Event-id ledger plus a per-account lease around webhook, verify and cancel. | `web/lib/billing/ledger.ts`; live test against Neon with throwaway ids |
| KSEC-09 | Med | URL heuristic called links "Clean" | **Fixed.** "No flags" plus a stated coverage; the link check has new risk classes (see below). | `app/antivirus.py`, `tests/test_link_safety_v21.py` |
| KSEC-10 | Med | Broad IPC trust | Open | — |
| KSEC-11 | Med | Body size checked after buffering | Open | — |
| KSEC-12 | Med | Vulnerable `glob` in the desktop build chain | Open (dependency upgrade plus a packaging check) | — |

## Found during v2.1

| Issue | Fix |
|---|---|
| Shield link check flagged legitimate sites (instagram.com "caution", microsoft.com "unsafe") because owner-hardening notes counted as visitor risk | Visitor risk only. Owner notes are INFO; unreachable → `unknown`. No allowlist. |
| `HTTPS://` (upper case) parsed with hostname "https" | Scheme normalised in `_norm_url` |
| Desktop link panel showed a green lock for "unsafe" (it compared against values the server never sends) | Maps safe / caution / unsafe / unknown |
| getkalki.xyz had no security headers | HSTS, nosniff, X-Frame-Options DENY, `frame-ancestors 'none'`, Referrer-Policy, Permissions-Policy, `poweredByHeader: false` |
| Receipts must not leak other users' data | `invoiceFor` returns an invoice only if it belongs to the signed-in account's own subscription id (read from the server, never from the URL) |
| Account pages indexable | `robots: noindex` on /account; robots.txt disallows /account, /admin, /api |

## Next

1. KSEC-01 and KSEC-04 (action-bound approval), then KSEC-06.
2. A full script CSP for getkalki.xyz, tested against Clerk and Razorpay Checkout.
3. Code signing (owner) → KSEC-03, and signer verification in the updater.
4. Revocable desktop sessions (KSEC-07).
