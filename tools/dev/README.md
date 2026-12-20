# Dev helpers (testing the desktop app safely)

Never test against the owner's real `%APPDATA%\KALKI` profile.

- `python tools/dev/sidecar_smoke.py` launches the development sidecar in a temporary profile and
  checks the ephemeral port, launch proof, HTTP token authentication, both WebSocket
  handshakes and signed-out routing.
  Pass `--sidecar <path-to-KALKI_Server.exe>` to check packaged builds. The Windows release workflow
  uses this mode before uploading checksummed artifacts. Manually running that workflow prepares
  installers and updater metadata as artifacts. The artifact job verifies the downloaded file list,
  SHA-256 manifest and both SBOMs. Only a matching version tag can create a release draft.
- `node desktop/scripts/check-updater-rollout.mjs <channel.yml> [installed-version]` checks
  the staged metadata with the installed NSIS updater and a temporary profile. Use the
  previously installed version for a release rehearsal. The default exercises an older fixture.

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
- `python tools/dev/check_public_web.py` checks public routes, canonical sitemap coverage, and
  signed-out admin responses. Use `--base-url` for a staging deployment.

## Idle Windows benchmark

Warm up the packaged app in a clean Windows profile. Close active work, finish any overlays'
animations, and leave the desktop untouched. In Task Manager → Details, find the parent KALKI PID,
then run `python tools/dev/measure_idle.py <pid> --profile fresh-defaults`. Repeat with the relevant
overlays enabled using `--profile overlays-enabled`. Keep the same hardware, power settings and
sample duration. The CPU figure uses one logical core as 100%. Working set is summed across
processes, so shared pages can appear more than once. Record the app version and test conditions
with the JSON output.
