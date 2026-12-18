# KALKI Technical Architecture

**Updated:** 18 Dec 2026 (`v2.4.6` Live Release · `v2.5.0` Release Candidate on `main`)

KALKI pairs a sandboxed **Electron 45 + React 19** Windows workstation (`desktop/`) with an embedded local **Python 3.13 + FastAPI** loopback service (`app/`) and a **Next.js 16** cloud, billing, sync, and telemetry portal at [`getkalki.xyz`](https://www.getkalki.xyz) (`web/`).

## 1. System Topology

```mermaid
flowchart LR
  subgraph PC["User's Windows 10/11 PC"]
    R["Renderer (React 19, sandboxed)<br/>Main, Notch, Pet, Auth, PointerOverlay"] -- "contextBridge IPC<br/>(senderFrame validated)" --> M["Electron Main<br/>index.ts, accountLifecycle.ts, sidecar.ts, updater.ts"]
    M -- "HTTP 127.0.0.1:<ephemeralPort><br/>X-KALKI-Token + launch nonce" --> F["FastAPI Sidecar (api_app.py)<br/>Host/Origin/Token checks + /ws/events + /ws/voice"]
    F -- "legacy_bridge (1,777 lines remaining)" --> L["server.py + Modular Engines<br/>chat_engine, local_commands, lifecycle, tool_dispatch"]
    F --> T["tool_policy.py / approvals.py / control_guard.py<br/>taint tracking, outbound gate & takeover pause"]
    L --> W["Windows Native & Speech<br/>uia_map (COM UIA), ocr_native (WinRT), power, media_mod<br/>tts_service (Edge Neural HD, cloud_ai, Piper, SAPI)"]
    L --> S["Local Storage<br/>SQLite FTS5 (db.py), DPAPI Vault"]
  end

  subgraph Cloud["getkalki.xyz (Next.js 16 on Vercel)"]
    A["/api/desktop/ai/*<br/>chat, Whisper STT, Free+Paid Hosted TTS, Vision, Live Token"] --> Q["Neon Postgres<br/>quotas, cost ledger, threads, memories, receipts, auth replay"]
    A --> P["AI Providers (Standby Rotation + Cooldowns)<br/>Groq (gpt-oss-20b/120b, Orpheus TTS), Gemini Flash & 3.8 Live"]
    B["Razorpay Checkout + HMAC Webhook"] --> Q
    E["Resend Transactional PDFs & Campaigns<br/>HMAC RFC 8058 Unsubscribe"] --> Q
    C["Clerk Auth"] --> A
  end

  M -- "Bearer desktop token" --> A
  M -- "electron-updater / Store" --> GH["Microsoft Store (2.4.6.0) / GitHub Releases"]
```

## 2. Layer Responsibilities & Security Invariants

1. **Electron Shell (`desktop/`):**
   - Renderers run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP (`script-src 'self'`, `object-src 'none'`), and `@electron/fuses` enabled (`ASAR` integrity validation, `RunAsNode` disabled in `desktop/scripts/afterPack.mjs`).
   - `desktop/src/main/index.ts` awaits `initAccount()` and cold-launch `kalki://` deep links before entering the app, gating `main`, `notch`, and `pet` behind `AuthWindow.tsx` whenever signed out.
   - `sidecar.ts` binds an ephemeral loopback port + per-launch nonce and forwards `/api/*` requests with `X-KALKI-Token`.
   - `guideOverlay.ts` + `PointerOverlay` render numbered badges (`1–48`) and coordinate highlights without stealing physical clicks (`suppressGuideTargetClick`, `ControlGuard` drift & takeover pause).

2. **Python Local Sidecar (`app/`):**
   - FastAPI (`app/api_app.py`) owns `/ws/events`, `/ws/voice`, `Host`/`Origin`/`X-KALKI-Token` verification (cookie auth removed — `KSEC-01` resolved), and modular routers (`routes_*.py`).
   - **Native Screen Intelligence & Live (`v2.5.0`):** `uia_map.py` (COM UIA), `ocr_native.py` (WinRT OCR), `quick_actions.py` (zero-LLM follow-ups), `control_guard.py`, and `live_session.py` (Gemini 3.8 Live ephemeral sessions).
   - **Speech Pipeline (`app/tts_service.py`):** Defaults to **Edge Neural HD (`edge_tts`)** with frozen `certifi` CA bundle -> `cloud_ai.speak_bytes` (Groq Orpheus via `getkalki.xyz`) -> offline **Piper / Windows SAPI** (`SVSFIsXML = 8` fix).
   - **Tool Policy (`app/tool_policy.py`):** Enforces `READ` / `REVERSIBLE` / `CONSEQUENTIAL` risk tiers, taint tracking, and approval gates on tainted outbound reads (`S3` fix).

3. **Cloud Backend (`web/`):**
   - Next.js 16 + Clerk Auth + Neon Postgres (with persistent desktop auth replay protection) + Razorpay HMAC billing + 3-day Ultra trial + Founders Circle.
   - Hosted AI routes (`/api/desktop/ai/chat`, `transcribe`, `tts`, `vision`, `live-token`) meter daily quotas and micro-USD budgets (`Free: 30/15/$0.05`, `Pro: 250/100/$0.15`, `Ultra: 800/350/$0.45`). Hosted English TTS (`web/lib/hostedSpeech.ts`) is enabled for all signed-in plans (`Free`, `Pro`, `Ultra`).
   - Resend email engine (`web/lib/email*`) delivers transactional PDF receipts, billing lifecycle notices, 1-click RFC 8058 unsubscribe preferences, and admin/release campaigns.

## 3. `app/server.py` Final Extraction Plan (`v2.5.1+`)

`app/server.py` has been reduced from `9,871` lines down to **`1,777` lines** via Wave 1 (`chat_engine.py`, `local_commands.py`, `lifecycle.py`, `memory_hooks.py`, `tts_service.py`, `pc_hardware.py`, `web_search_mod.py`, `media_apple.py`, `tool_dispatch.py`, `llm_providers.py`, `http_legacy.py`). To finish retiring `legacy_bridge` in `v2.5.1+`:

1. Keep `server.py` frozen — place all new routes in `app/routes_*.py` FastAPI routers.
2. Extract remaining media/SMTC and status/diagnostics HTTP handlers into `app/routes_media.py` and `app/routes_status.py`.
3. Retire `legacy_bridge` in `api_app.py` once regression tests confirm zero dependencies on legacy handlers.
