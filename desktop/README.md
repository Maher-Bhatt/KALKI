# KALKI Desktop (`desktop/`)

Electron 45 + React 19 + TypeScript + Tailwind CSS v4 + Zustand shell for Windows 10 and 11 (x64), paired with KALKI's local Python / FastAPI sidecar (`app/api_app.py`).

The same shell powers the [macOS and Linux previews](../docs/NATIVE_PREVIEWS.md). Platform-specific integrations differ. Start with [Windows development setup](../INSTALLATION_GUIDE.md#development-on-windows) to install the service dependencies. Run the following from the repository root. Stop the development server before packaging.

## Run in Development

```powershell
Set-Location desktop
npm ci
npm run dev        # Electron + hot reload (launches local FastAPI sidecar)
npm run typecheck  # tsc --noEmit on both tsconfig.node.json and tsconfig.web.json
npm test           # Node desktop unit & regression suite
npm run build      # Builds main, CJS preload, and renderer to out/
npm audit --include=dev --audit-level=moderate
# Build the matching service before packaging
..\.venv\Scripts\python.exe ..\tools\build_sidecar.py
npm run pack:win   # Builds NSIS .exe + .msi installers into desktop/dist/<version>/
```

On launch, `src/main/index.ts` awaits account state resolution (`initAccount()`) and cold-start `kalki://` deep links, opens `AuthWindow.tsx` when signed out, and spawns/attaches `src/main/sidecar.ts` on `127.0.0.1:<ephemeralPort>` using the repo `.venv` (dev) or bundled PyInstaller sidecar (packaged), authenticated via `X-KALKI-Token` and launch nonce.

## Architecture Overview

- `src/main/index.ts`, `windowFactory.ts`, `accountLifecycle.ts`, `ipcHandlers.ts`: Single-instance lifecycle, mandatory launch sign-in gate, sandboxed BrowserWindows (`main`, `notch`, `pet`, `auth`, `guideOverlay`), tray menu, and strict IPC routing (`senderFrame` verified).
- `src/main/sidecar.ts`: Sidecar process supervisor, ephemeral port & nonce handshake, WebSocket `/ws/events` & `/ws/voice` relay, crash recovery.
- `src/main/hotkey.ts`, `overlayHitTest.ts`, `overlayLifecycle.ts`, `guideOverlay.ts`: Global push-to-talk (`uiohook-napi` + `koffi` `GetAsyncKeyState` fallback), 25 Hz DPI-aware click-through polling, and `PointerOverlay` / `ControlGuard` guide coordination.
- `src/preload/index.ts`: Narrow typed `window.kalki` bridge built as CommonJS for sandboxed renderers.
- `src/renderer/src/`: Code-split pages (`Home`, `Chat`, `Music`, `Planner`, `Memory`, `Integrations`, `Routines`, `Designs`, `Activities`, `Alerts`, `System & Security`, `Analytics`, `Settings`, `Plan`), 12-tile Dynamic Notch (`notch/`), Procedural Companions (`pet/Bolt.tsx` + 26 companions), and audio capture/playback (`audio/voiceEngine.ts`).
- `desktop/scripts/afterPack.mjs`: Verifies native Windows modules and sets `@electron/fuses` (`ASAR` integrity validation, `RunAsNode` disabled).
