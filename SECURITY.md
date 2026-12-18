# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in the **KALKI** Windows desktop app, local Python/FastAPI sidecar, or `getkalki.xyz` web portal, please report it responsibly rather than opening a public issue.

- **Contact:** Email the maintainer via the contact details listed on [getkalki.xyz/contact](https://www.getkalki.xyz/contact) or via GitHub Private Vulnerability Reporting on [`Maher-Bhatt/KALKI`](https://github.com/Maher-Bhatt/KALKI/security/advisories).
- **Please include:**
  - Affected component (`desktop/`, `app/`, or `web/`) and version (`v2.4.6`, `v2.5.0`, or commit SHA)
  - Clear reproduction steps or proof-of-concept
  - Potential impact

We aim to acknowledge reports within **72 hours** and prioritize fixes for local API isolation, authentication/token handling, prompt-injection tool policy bypasses, Vision `ControlGuard` safety, and billing/email signature integrity.

## Supported Versions

| Version | Supported | Notes |
|---|---|---|
| `v2.5.0` (`main`) & `v2.4.6` (`hotfix/2.4.6`) | Yes | Current release candidate & live Store/GitHub release |
| `< v2.4.5` | No | Upgrade via Microsoft Store or latest GitHub Release |

## Security Architecture & Hardening Status

- **Renderer & Electron Fuses:** Electron BrowserWindows run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, `senderFrame`-validated IPC, and `@electron/fuses` enabled (`ASAR` integrity validation, `RunAsNode` disabled in `desktop/scripts/afterPack.mjs`).
- **Completed Hardening (`v2.4.2 – v2.5.0`):**
  1. **Local Loopback Auth (`KSEC-01`):** FastAPI binds to `127.0.0.1` on an ephemeral port + per-launch nonce, refuses cookie auth, and enforces `X-KALKI-Token`.
  2. **Tool Policy & Taint Gate (`S3`):** `app/tool_policy.py` classifies tools (`READ` / `REVERSIBLE` / `CONSEQUENTIAL`) and gates tainted outbound `READ` actions behind explicit approval.
  3. **Vision Safety (`ControlGuard`):** `app/control_guard.py` verifies active window/fullscreen state and aborts on physical mouse/hotkey takeover.
  4. **Cloud Auth & Billing Integrity:** Persistent Neon Postgres `redeemedCodes` replay guard (`KSEC-07`), Clerk server-only plan trust, Razorpay HMAC webhooks + capture reconciliation, and HMAC-signed 1-click email unsubscribe links.
  5. **Automated CI (`ci.yml`):** GitHub Actions runs Python (`ruff`, `pytest`), Desktop (`typecheck`, `test`), and Web (`test`, `lint`, `build`) checks on PRs and pushes to `main`.
- **Remaining Backlog:** Evaluate publisher OV Authenticode code-signing for non-Store `.exe`/`.msi` installers (`V26-02`).
