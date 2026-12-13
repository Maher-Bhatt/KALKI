# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in the **KALKI** Windows desktop app, local Python/FastAPI sidecar, or `getkalki.xyz` web portal, please report it responsibly rather than opening a public issue.

- **Contact:** Email the maintainer via the contact details listed on [getkalki.xyz/contact](https://www.getkalki.xyz/contact) or via GitHub Private Vulnerability Reporting on [`Maher-Bhatt/KALKI`](https://github.com/Maher-Bhatt/KALKI/security/advisories).
- **Please include:**
  - Affected component (`desktop/`, `app/`, or `web/`) and version (`v2.4.1` or commit SHA)
  - Clear reproduction steps or proof-of-concept
  - Potential impact

We aim to acknowledge reports within **72 hours** and prioritize fixes for local API isolation, authentication/token handling, prompt-injection tool policy bypasses, and billing integrity.

## Supported Versions

| Version | Supported | Notes |
|---|---|---|
| `v2.4.x` (current `main` / `audit/optimize-and-harden`) | Yes | Active security hardening underway (see [`docs/PLAN_90_DAY_EXECUTION.md`](docs/PLAN_90_DAY_EXECUTION.md)) |
| `< v2.4.0` | No | Upgrade via Microsoft Store or latest release |

## Security Architecture & Known Hardening Backlog

- **Renderer Isolation:** Electron BrowserWindows run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, and `@electron/fuses` enabled (`ASAR` integrity validation, `RunAsNode` disabled).
- **Local Loopback API:** The Python/FastAPI sidecar binds to `127.0.0.1` and enforces `Host`, `Origin`, rate limits, and `X-KALKI-Token` authentication.
- **Tool Risk Policy:** `app/tool_policy.py` classifies tools (`READ` / `REVERSIBLE` / `CONSEQUENTIAL`) and tracks untrusted-content taint.
- **Active Hardening (Phase 1–2):**
  1. Removing the legacy `GET /` cookie token path (`KSEC-01`)
  2. Gating outbound `READ` tools after taint in `app/tool_policy.py`
  3. Switching from fixed port `8888` to a dynamic port + startup nonce in `desktop/src/main/sidecar.ts`
  4. Moving the desktop auth replay guard (`web/lib/desktopAuth.ts`) from process memory to Neon Postgres (`KSEC-07`)
  5. Adding CI verification and publisher code-signing for non-Store installers
