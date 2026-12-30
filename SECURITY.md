# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in the **KALKI** desktop app or native beta, local Python/FastAPI sidecar, or `getkalki.xyz` web portal, please report it responsibly rather than opening a public issue.

- **Contact:** Email the maintainer via the contact details listed on [getkalki.xyz/contact](https://www.getkalki.xyz/contact) or follow the [public reporting guide](https://github.com/Maher-Bhatt/kalki-releases/blob/main/SECURITY.md).
- **Please include:**
  - Affected component (`desktop/`, `app/`, or `web/`) and version (`v2.4.6`, `v2.5.1`, or commit SHA)
  - Clear reproduction steps or proof-of-concept
  - Potential impact

We aim to acknowledge reports within **72 hours** and prioritize fixes for local API isolation, authentication/token handling, prompt-injection tool policy bypasses, Vision `ControlGuard` safety, and billing/email signature integrity.

## Supported Versions

| Version | Supported | Notes |
|---|---|---|
| Windows 2.5.1 | Yes | Stable EXE and MSI. The Store has a separate release schedule. |
| macOS and Linux 2.5.1 preview | Beta | Include OS, architecture and package format when reporting. |
| Windows 2.4.6 | Yes | Prior hotfix branch. Prefer the current release. |
| `< v2.4.5` | No | Upgrade via Microsoft Store or latest GitHub Release |

## Security Architecture & Hardening Status

- **Renderer & Electron Fuses:** Electron BrowserWindows run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, `senderFrame`-validated IPC, and `@electron/fuses` enabled (`ASAR` integrity validation, `RunAsNode` disabled in `desktop/scripts/afterPack.mjs`).
- **Completed Hardening (`v2.4.2 – v2.5.1`):**
  1. **Local Loopback Auth (`KSEC-01`):** FastAPI binds to `127.0.0.1` on an ephemeral port + per-launch nonce, refuses cookie auth, and enforces `X-KALKI-Token`.
  2. **Tool Policy & Taint Gate (`S3`):** `app/tool_policy.py` classifies tools (`READ` / `REVERSIBLE` / `CONSEQUENTIAL`) and gates tainted outbound `READ` actions behind explicit approval.
  3. **Vision Safety (`ControlGuard`):** `app/control_guard.py` verifies active window/fullscreen state and aborts on physical mouse/hotkey takeover.
  4. **Cloud Auth & Billing Integrity:** Persistent Neon Postgres `redeemedCodes` replay guard (`KSEC-07`), Clerk server-only plan trust, Razorpay HMAC webhooks + capture reconciliation, and HMAC-signed 1-click email unsubscribe links.
  5. **Continuous integration**. [CI](.github/workflows/ci.yml) checks Python, desktop and web changes. Both npm projects audit development dependencies at moderate severity and above. The Python audit has an explicit exception for the unused Pillow ImageMath module. Review it against the locked version before release.
- **Remaining Backlog:** Evaluate publisher OV Authenticode code-signing for non-Store `.exe`/`.msi` installers (`V26-02`).
