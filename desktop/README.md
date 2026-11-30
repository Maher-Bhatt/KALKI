# KALKI desktop (v2, alpha)

Electron + React 19 + TypeScript + Tailwind v4 + Zustand. KALKI's Python service stays the
brain; this app is the window, tray and (soon) the notch, companion and pointer overlays.
Plan: `docs/KALKI_V2_PLAN.md`.

## Run it

```powershell
cd desktop
npm install
npm run dev        # hot reload
npm run build      # builds to out/
npx electron .     # runs the build
```

On start it looks for KALKI's service on the configured port (`app/config.py` `PORT`, or
`KALKI_PORT`). If none is running it starts `app/server.py` and `app/listener.py` with the
repo's `.venv` Python, and stops them again on Quit. A KALKI that was already running is left
alone.

## How it's put together

- `src/main/sidecar.ts`: finds or starts the service, reads the API token, and makes every
  request. The page never sees the token and never talks to the network itself.
- `src/main/index.ts`: single instance, tray (closing the window keeps KALKI running), sandboxed
  window with contextIsolation, a strict path allow-list on IPC, no popups or navigation.
- `src/preload/index.ts`: the narrow, typed bridge (`window.kalki`). Built as CommonJS, which
  sandboxed preloads require.
- `src/renderer/`: boot splash in `index.html` (paints before any script), voice-first Home with
  the filament orb, calm answer view, status chips from `/api/status`.

Screens not rebuilt yet (Today, Memory, Workbench, Security, Settings) open classic KALKI in its
own window, and the rail says so.

## Not done yet

WebSockets instead of status polling (needs the FastAPI sidecar), push-to-talk inside this app,
overlays, packaging with locked Electron fuses.
