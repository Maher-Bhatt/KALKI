import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { desktopChannel } from '../src/main/desktopChannel.ts'
import { accessWindow } from '../src/shared/accessWindow.ts'

// Run the actual main-process state machine without an Electron profile or browser.
function session() {
  const source = stripTypeScriptTypes(readFileSync(new URL('../src/main/account.ts', import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  const requests = []
  let link
  const account = runInNewContext(source + ';({startSignIn, handleDeepLink, cancelSignIn, accountState, signOut, refreshAccount, saveProfile})', {
    desktopChannel, isStoreBuild: () => false,
    process: { env: {}, platform: 'win32' }, app: { isPackaged: true, getVersion: () => '2.5.1', getPath: () => 'mock' }, safeStorage: { isEncryptionAvailable: () => false },
    shell: { openExternal: async url => { link = new URL(url) } },
    fetch: (url, init) => new Promise(resolve => requests.push({ url, init, respond: data => resolve({ status: 200, json: async () => data }) })),
    createHash, randomBytes, join, existsSync: () => false, rmSync() {}, accessWindow,
    clearTimeout, setTimeout, URL, URLSearchParams, AbortSignal,
  })
  return {
    ...account, requests,
    async begin() {
      await account.startSignIn()
      return 'kalki://auth/callback?code=test&state=' + link.searchParams.get('state')
    },
  }
}

const tick = () => new Promise(resolve => setImmediate(resolve))
const token = { token: 'test', expiresAt: Math.floor(Date.now() / 1000) + 60 }
const user = { id: 'A', profile: { plan: 'free' } }

test('an old browser tab cannot consume a later sign-in and Back ignores an in-flight exchange', async () => {
  const s = session()
  const old = await s.begin()
  const current = await s.begin()
  await s.handleDeepLink(old)
  assert.equal(s.accountState().phase, 'waiting')
  assert.equal(s.requests.length, 0)
  const result = s.handleDeepLink(current)
  s.cancelSignIn()
  s.requests.shift().respond(token)
  await result
  await s.handleDeepLink(current)
  assert.equal(s.requests.length, 0)
  assert.equal(s.accountState().phase, 'signedOut')
})

test('late profile and billing responses from a signed-out account cannot change a new session', async () => {
  const s = session()
  async function login(data) {
    const result = s.handleDeepLink(await s.begin())
    s.requests.shift().respond({ ...token, token: data.id })
    await tick()
    s.requests.shift().respond(data)
    await result
  }
  await login(user)
  const save = s.saveProfile({ name: 'A' })
  const pendingSave = s.requests.shift()
  const refresh = s.refreshAccount(0)
  const pendingRetry = s.requests.shift()
  s.signOut()
  await login({ ...user, id: 'B' })
  pendingSave.respond({ profile: { name: 'A', plan: 'ultra' } })
  pendingRetry.respond({ profile: user.profile })
  await Promise.all([save, refresh])
  assert.equal(s.requests.length, 0)
  assert.equal(s.accountState().user.id, 'B')
  assert.equal(s.accountState().user.profile.name, undefined)
})

test('only packaged desktop releases report their channel and version on authenticated refresh', async () => {
  for (const [platform, store, expected] of [
    ['win32', true, 'store'], ['win32', false, 'windows'], ['linux', false, 'linux'], ['darwin', false, 'macos'],
  ]) {
    assert.equal(desktopChannel(platform, store, true), expected)
    assert.equal(desktopChannel(platform, store, false), '')
  }
  const s = session()
  const signIn = s.handleDeepLink(await s.begin())
  s.requests.shift().respond(token)
  await tick()
  const me = s.requests.shift()
  assert.ok(me.url.endsWith('/api/desktop/me'))
  assert.equal(me.init.headers['X-Kalki-Channel'], 'windows')
  assert.equal(me.init.headers['X-Kalki-Version'], '2.5.1')
  me.respond(user)
  await signIn
})
