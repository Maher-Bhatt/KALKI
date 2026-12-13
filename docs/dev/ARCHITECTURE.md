# KALKI Technical Architecture

**Updated:** 13 Dec 2026 (`v2.4.1`, branch `audit/optimize-and-harden`)

The diagram shows the target architecture after the planned hardening. The v2.4.1 baseline still awaits the dynamic sidecar port and nonce, outbound tool approval after taint, Piper by default, cloud cost metering, persistent auth replay protection, and staged releases. Track readiness in the [execution plan](../PLAN_90_DAY_EXECUTION.md).

## 1. System Topology

```mermaid
flowchart LR
  subgraph PC["User's Windows PC"]
    R["Renderer (React 19, sandboxed)<br/>Main, Notch, Pet overlays"] -- "contextBridge IPC<br/>(senderFrame validated)" --> M["Electron Main<br/>index.ts, sidecar.ts, updater.ts"]
    M -- "HTTP 127.0.0.1:<port><br/>X-KALKI-Token + launch nonce" --> F["FastAPI Sidecar (api_app.py)<br/>Host/Origin/Token checks + /ws/events + /ws/voice"]
    F -- "legacy_bridge (shrinking)" --> L["Legacy Handler (server.py)<br/>9.8k lines → modular extraction"]
    F --> T["tool_policy.py / approvals.py<br/>taint + outbound READ gate"]
    L --> W["Windows Integrations<br/>commands_*.py, power.py, media_mod.py, uiohook/koffi"]
    L --> S["Local Storage<br/>SQLite FTS5 (db.py), DPAPI vault"]
    L --> LT["Local Speech & AI<br/>Piper TTS (default), optional Ollama"]
  end

  subgraph Cloud["getkalki.xyz (Next.js 16 on Vercel)"]
    A["/api/desktop/ai/*<br/>chat, Whisper STT, Pro TTS"] --> Q["Neon Postgres<br/>quotas, cost ledger, threads, memories, auth replay"]
    A --> P["AI Providers (single paid keys + caps)<br/>Groq (gpt-oss-20b/120b), Gemini Flash"]
    B["Razorpay Checkout + HMAC Webhook"] --> Q
    C["Clerk Auth"] --> A
  end

  M -- "Bearer desktop token" --> A
  M -- "electron-updater (staged)" --> GH["Microsoft Store (primary) / GitHub Releases"]
```

## 2. Layer Responsibilities & Security Invariants

1. **Electron Shell (`desktop/`):**
   - Renderers run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP (`script-src 'self'`, `object-src 'none'`), and `@electron/fuses` enabled (`desktop/scripts/afterPack.mjs`).
   - Main process validates `event.senderFrame` on IPC (`desktop/src/main/index.ts`) and proxies `/api/*` requests with `X-KALKI-Token`.
   - `sidecar.ts` must bind a dynamic port + startup nonce (Phase 2 `P2-06`) instead of attaching blindly on `8888`.
2. **Python Local Sidecar (`app/`):**
   - FastAPI (`api_app.py`) owns `/ws/events`, `/ws/voice`, `Host`/`Origin`/`X-KALKI-Token` verification, and modern `routes_*.py` routers.
   - `tool_policy.py` enforces `READ` / `REVERSIBLE` / `CONSEQUENTIAL` risk tiers, tracks untrusted-content taint, and (Phase 1 `P1-05`) gates outbound `READ` requests after taint.
3. **Cloud Backend (`web/`):**
   - Next.js 16 + Clerk auth + Neon Postgres + Razorpay HMAC-verified billing (`web/lib/billing/`).
   - Model selection lives in `web/lib/cloudAi.ts` (moving to remote JSON config in `P1-02`), metered by tokens and daily micro-USD cost in `web/lib/quota.ts`.

## 3. `app/server.py` Strangler Extraction Plan (Week 13+)

`app/server.py` is currently ~9,871 lines and routes unmatched FastAPI calls through `api_app.py`'s `legacy_bridge`. Follow these rules to shrink it safely:

1. **Freeze `server.py`:** Never add new HTTP endpoints or domain modules inside `server.py`. All new routes go into `app/routes_*.py` FastAPI routers.
2. **Extract One Cohesive Slice per Release:**
   - Slice 1 (Phase 1 `P1-08`): Remove `edge-tts` and extract speech synthesis routing into `app/speech_router.py` + `app/piper_speech.py`.
   - Slice 2 (Week 13): Extract media & GSMTC endpoints into `app/routes_media.py`.
   - Slice 3 (Week 13): Extract status/diagnostics into `app/routes_status.py`.
3. **Retire `legacy_bridge`:** Once telemetry/tests confirm zero hits to legacy routes, drop `legacy_bridge` in `api_app.py` and keep `server.py` solely as a thin launcher.
