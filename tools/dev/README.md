# Dev helpers (testing the desktop app safely)

Never test against the owner's real `%APPDATA%\KALKI` profile.

- `run_ui_review.py` — serves KALKI's Python API on port 10022 from a throwaway profile
  (`tools/dev/kalki_sandbox_data`, git-ignored). No speech, no background loops.
  `.venv\Scripts\python tools\dev\run_ui_review.py`
- Start Electron against it (Git Bash):
  `KALKI_PORT=10022 KALKI_SANDBOX_DATA_DIR="E:\KALKI-main\tools\dev\kalki_sandbox_data" desktop/node_modules/electron/dist/electron.exe desktop --remote-debugging-port=9333`
  (build first: `npm --prefix desktop run build`). The debugging port is for test runs only.
- Account site: `npm --prefix web run dev` (port 3000). Keys are in `web/.env.local`.
- `node tools/dev/cdp.mjs <main|notch|pet|auth> "<js>"` — evaluate JS inside one app window.
- `node tools/dev/snap.mjs <win> <out.png>` — full-resolution screenshot of one window.
- `chat_smoke.mjs` — end-to-end check of chat sync on the real Neon DB through the local
  account site: `KALKI_TEST_EMAIL=<email> node tools/dev/chat_smoke.mjs`. Cleans up after itself.
