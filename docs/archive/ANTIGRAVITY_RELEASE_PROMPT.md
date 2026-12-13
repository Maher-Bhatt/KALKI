# Prompt for Antigravity: release KALKI v2.0.0-beta.13 (exe + MSIX + GitHub)

Copy everything below the line into Antigravity.

---

You are taking over KALKI (E:\KALKI-main) to cut the next beta release. Read `AGENTS.md` and
`docs/HANDBOOK.md` first (single source of truth). Update HANDBOOK §6 Status and §7 Next in the
same commit as your work. Never print or commit secrets (`web/.env.local`, root `.env.local`,
`.neon`, `app/config.py`, any `*.pfx`/signing material). Clean-room rule: never copy anything
from the Dexter app.

## 1. Where the code is

- Branch `audit/claude-2026-12-04` (pushed) is 5 commits ahead of `main`:
  1. `43cfa47` audit fixes: Wi-Fi status crash, CPU 0%, System page, truthful cloud status.
  2. `3897540` shutdown/restart/sleep now run when the user says "yes", "ok", "haan kar do",
     "हाँ" (not only "confirm"); "cancel the shutdown" runs `shutdown /a`.
  3. `0203a78` + `239e41b` **Bolt**, an original 2D robot pet, replaces the cat everywhere; all cat
     assets (Riff, kalki_cat.glb, sprite atlas, generators) deleted; three.js removed.
  4. `1d19139` pet can be dragged again after being pulled out of the notch.
  5. `cde395d` native free voice for every language (`app/locale_voices.py`) + "Voice for
     <language>" picker in Settings > Voice.
- **Uncommitted work in the tree is YOURS from the previous session** (not Claude's): changes in
  `.gitignore`, `app/{antivirus,config.example,hardware_detect,routes_settings,server,settings_schema}.py`,
  `desktop/package.json` (adds `tests/overlayHitTest.test.ts` to `npm test`),
  `desktop/src/main/index.ts` (overlay hit test refactor), `desktop/src/renderer/src/{lib/bridge.ts,notch/NotchWindow.tsx,pages/Settings.tsx}`,
  `docs/{HANDBOOK.md,upgrade/MASTER_PLAN.md}`, `tests/test_safe_json.py`, and untracked
  `app/{piper_speech.py,requirements-piper.txt,speech_providers.py}`,
  `desktop/src/main/overlayHitTest.ts`, `desktop/tests/overlayHitTest.test.ts`,
  `docs/upgrade/AUDIT_2026-12-04.md`, `tests/test_audit_regressions.py`.
  Review it with `git diff` / `git status`. Either finish and commit it in focused commits on this
  branch (tests green), or stash it, then decide with the owner. Do not release half-finished work.
  Note: in `server.py` your WIP adds `_SCRIPT_VOICES` and Piper/ElevenLabs/OpenAI routing next to
  Claude's `locale_voices` routing in `_select_speech_voice`; keep both working (native voice per
  language first, script voices for other scripts).

## 2. Gate before building (all must pass)

```
.venv\Scripts\python -m pytest tests -q          # ~620 tests
npm --prefix desktop run typecheck
npm --prefix desktop test
npm --prefix web run lint ; npx --prefix web tsc --noEmit
```
Known flake: `tests/test_m4_backend.py::TestWebSockets::test_ws_voice_turn_streaming_and_stop`
fails ~1 in 3 because a random "Want a joke?" offer is appended to the reply. Fix it properly
(patch `JOKE_OFFERS_ENABLED`/chance to off in that test) rather than re-running until green.

## 3. Merge and version

1. Open a PR `audit/claude-2026-12-04` → `main`, merge it (owner approves), pull `main`.
2. Bump to `2.0.0-beta.13` everywhere the HANDBOOK/tests list (at least
   `desktop/package.json`, `app/version.py`, `app/build_tools/file_version_info.txt`,
   `microsoft_store/AppxManifest.xml` → MSIX `2.0.0.13`, `tests/version_check.py`, README/CHANGES).
   Run `python tests/version_check.py` if present.
3. Write release notes (CHANGES.md): Bolt robot pet (dances while music plays, naps in a corner,
   portals, angry on pokes with optional lock-then-sleep), natural yes/no for power actions,
   native voices per language with a picker, undock drag fix, Wi-Fi/CPU/System/cloud status fixes.

## 4. Build

1. Sidecar: `python tools/build_sidecar.py` (PyInstaller `--onedir`: `KALKI_Server.exe` +
   `KALKI_Listener.exe`). Smoke-test: start `KALKI_Server.exe`, `GET /api/health` → 200.
2. Desktop installer: `npm --prefix desktop run pack:win` → `desktop/dist/`
   `KALKI-2.0.0-beta.13-win-x64.exe`, `.msi`, `.blockmap`, `latest.yml`. Confirm Electron fuses
   are locked and there are 0 source maps in `app.asar`.
3. MSIX: `microsoft_store/build_msix.ps1` (see `microsoft_store/docs/`). Output in
   `microsoft_store/output/`. Validate the manifest version is `2.0.0.13`.
4. `SHA256SUMS.txt` for every artifact.
5. Install the exe on this PC (a clean Windows user if possible) and check: sign-in, onboarding,
   Bolt appears and animates, drag Bolt into the notch and back out and drag again, play music
   (Bolt dances), leave idle 2+ min (Bolt walks to a corner and sleeps), say "shut down the PC" →
   "no" (cancels) and "restart" → "yes" → then "cancel the restart" (must abort), switch language to
   German and press Test voice (native German voice), Settings > Voice > "Voice for German" picker.
   Do NOT let a real shutdown run; cancel within the countdown.

## 5. Publish

- `gh release create v2.0.0-beta.13 --prerelease --title "KALKI v2.0.0-beta.13" --notes-file <notes>`
  with the exe, msi, blockmap, `latest.yml`, MSIX and `SHA256SUMS.txt`. `latest.yml` must be
  attached or auto-update from beta.12 breaks. Verify beta.12 → beta.13 auto-update finds it.
- Push tags. Update HANDBOOK §6/§7 and `docs/ROADMAP.md`, commit, push.
- Report back to the owner: links, checksums, what was tested by hand, anything that failed.

## 6. Things not to do

- Don't bring back any cat asset or three.js; the companion is Bolt (`pet/Bolt.tsx`). Preview
  every pose with `npm --prefix desktop run petlab` (http://localhost:10060).
- Don't test with the owner's real `%APPDATA%\KALKI` profile for destructive flows; use the
  sandbox (`tools/dev/`, `KALKI_SANDBOX_DATA_DIR`, `--user-data-dir`).
- Don't ship Piper model files unless their licences allow commercial redistribution
  (see `docs/upgrade/AUDIT_2026-12-04.md`).
