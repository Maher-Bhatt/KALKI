// Give a sandbox copy of the desktop app a signed-in session for testing, without the browser.
//
//   KALKI_TEST_EMAIL=<your dev Clerk email> node tools/dev/seed_account.mjs <userDataDir> [--onboarded]
//
// Uses the LOCAL account site's keys (web/.env.local → Clerk development instance), so the
// session belongs to your *development* account, never production. Then start Electron with
// --user-data-dir=<userDataDir> and KALKI_ACCOUNT_URL=http://localhost:3000. Secrets are never printed.
import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..', '..')
const userDataDir = process.argv[2]
if (!userDataDir) { console.log('usage: seed_account.mjs <userDataDir> [--onboarded]'); process.exit(1) }

const env = Object.fromEntries(readFileSync(resolve(root, 'web/.env.local'), 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_0-9]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
if (!env.CLERK_SECRET_KEY?.startsWith('sk_test_')) { console.log('refusing: web/.env.local is not a Clerk development key'); process.exit(1) }

const email = process.env.KALKI_TEST_EMAIL ?? ''
const users = await (await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(email)}`, {
  headers: { Authorization: `Bearer ${env.CLERK_SECRET_KEY}` },
})).json()
const userId = users?.[0]?.id
if (!userId) { console.log('no development Clerk user with that email'); process.exit(1) }

const expiresAt = Math.floor(Date.now() / 1000) + 24 * 3600
const body = Buffer.from(JSON.stringify({ kind: 'desktop', sub: userId, exp: expiresAt, v: 1 })).toString('base64url')
const token = `${body}.${createHmac('sha256', env.KALKI_DESKTOP_SECRET).update(body).digest('base64url')}`

const electron = resolve(root, 'desktop/node_modules/electron/dist/electron.exe')
const r = spawnSync(electron, [resolve(here, 'seed_account_main.cjs'), `--user-data-dir=${resolve(userDataDir)}`], {
  env: { ...process.env, KALKI_SEED_ACCOUNT: JSON.stringify({ token, expiresAt }), KALKI_SEED_ONBOARDED: process.argv.includes('--onboarded') ? '1' : '' },
  encoding: 'utf8',
})
console.log((r.stdout || '').trim() || (r.stderr || '').trim().slice(0, 300), '| exit', r.status)
