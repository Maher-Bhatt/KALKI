// Smoke test of chat sync against the real Neon DB through the local account site.
// Usage: KALKI_TEST_EMAIL=<account email> node tools/dev/chat_smoke.mjs  (account site running on :3000)
// Reads secrets from web/.env.local and never prints them.
import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import { neon } from 'file:///E:/KALKI-main/web/node_modules/@neondatabase/serverless/index.mjs'

const env = Object.fromEntries(readFileSync('E:/KALKI-main/web/.env.local', 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const BASE = 'http://localhost:3000'

const users = await (await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(process.env.KALKI_TEST_EMAIL ?? '')}`, {
  headers: { Authorization: `Bearer ${env.CLERK_SECRET_KEY}` },
})).json()
const userId = users?.[0]?.id
if (!userId) { console.log('no Clerk user found'); process.exit(1) }

const body = Buffer.from(JSON.stringify({ kind: 'desktop', sub: userId, exp: Math.floor(Date.now() / 1000) + 300, v: 1 })).toString('base64url')
const token = `${body}.${createHmac('sha256', env.KALKI_DESKTOP_SECRET).update(body).digest('base64url')}`
const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

const id = `smoketest-${Date.now()}`
const thread = { id, title: 'Smoke test', createdAt: Date.now(), updatedAt: Date.now(), messages: [{ id: 'm1', role: 'user', content: 'secret words 42', ts: Date.now() }] }

const push = await fetch(`${BASE}/api/desktop/threads`, { method: 'POST', headers: auth, body: JSON.stringify({ threads: [{ id, updatedAt: thread.updatedAt, thread }] }) })
console.log('push', push.status, JSON.stringify(await push.json()))

const pull = await (await fetch(`${BASE}/api/desktop/threads?after=0`, { headers: auth })).json()
const got = pull.threads?.find((t) => t.id === id)
console.log('pull roundtrip ok:', got?.thread?.messages?.[0]?.content === 'secret words 42', '| cursor', pull.cursor)

const sql = neon(env.DATABASE_URL)
const rows = await sql`SELECT blob, size FROM kalki_threads WHERE user_id = ${userId} AND thread_id = ${id}`
console.log('db holds ciphertext only:', !!rows[0]?.blob && !rows[0].blob.includes('secret words'), '| size', rows[0]?.size)

const stale = await (await fetch(`${BASE}/api/desktop/threads`, { method: 'POST', headers: auth, body: JSON.stringify({ threads: [{ id, updatedAt: thread.updatedAt - 1000, thread }] }) })).json()
console.log('older write ignored:', stale.saved === 0)

const del = await (await fetch(`${BASE}/api/desktop/threads`, { method: 'POST', headers: auth, body: JSON.stringify({ threads: [{ id, updatedAt: Date.now() + 1, deleted: true }] }) })).json()
const after = await (await fetch(`${BASE}/api/desktop/threads?after=${pull.cursor}`, { headers: auth })).json()
console.log('delete synced:', del.saved === 1 && after.threads?.some((t) => t.id === id && t.deleted))

const noAuth = await fetch(`${BASE}/api/desktop/threads?after=0`)
console.log('no token rejected:', noAuth.status === 401)

await sql`DELETE FROM kalki_threads WHERE user_id = ${userId} AND thread_id = ${id}`
console.log('test row removed')
