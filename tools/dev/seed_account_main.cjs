// Electron main script: writes account.bin into this Electron's --user-data-dir, encrypted
// with safeStorage exactly like desktop/src/main/account.ts, then quits. The token comes in
// KALKI_SEED_ACCOUNT (JSON) and is never printed. Run only via tools/dev/seed_account.mjs.
const { app, safeStorage } = require('electron')
const { writeFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')

app.whenReady().then(() => {
  const raw = process.env.KALKI_SEED_ACCOUNT
  if (!raw) { console.error('KALKI_SEED_ACCOUNT missing'); app.exit(2); return }
  if (!safeStorage.isEncryptionAvailable()) { console.error('safeStorage unavailable'); app.exit(3); return }
  const dir = app.getPath('userData')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'account.bin'), safeStorage.encryptString(raw))
  // Skip first-run setup unless asked, so the app opens straight into the main UI.
  if (process.env.KALKI_SEED_ONBOARDED === '1') {
    writeFileSync(join(dir, 'desktop.json'), JSON.stringify({ onboarded: true, petVisible: true }, null, 2))
  }
  console.log('seeded account into', dir)
  // quit(), not exit(): Chromium must flush 'Local State', which holds the key safeStorage just
  // created. exit() skips that, and the app can then never decrypt account.bin.
  app.quit()
})
