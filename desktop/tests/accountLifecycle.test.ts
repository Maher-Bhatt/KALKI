import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { registerHooks } from 'node:module'
import test from 'node:test'

// Exercise the actual lifecycle with no Clerk browser, real tokens or desktop windows.
test('cloud handoff orders session updates and never resumes a turn for a different account', async (t) => {
  const account = `
    let state = { phase: 'signedOut' }
    const listeners = new Set()
    export const accountState = () => state
    export const onAccountChange = fn => { listeners.add(fn); return () => listeners.delete(fn) }
    export const cloudCredentials = () => state.user ? { url: 'https://fixture.invalid', token: state.user.id } : null
    export const saveProfile = () => {}
    export const change = id => {
      state = id ? { phase: 'signedIn', user: { id } } : { phase: 'signedOut' }
      for (const fn of listeners) fn(state)
    }
  `
  const stubs = new Map([
    ['./account', account], ['electron', 'export const app = {}'],
    ['./accountUtils', 'export const currentPlan = null'],
    ['./clipHistory', 'export const clipHistory = null, startClipHistory = null, stopClipHistory = null'],
    ['./fileShelf', 'export const clearShelf = null'],
    ['./prefs', 'export const prefs = null, updatePrefs = null'],
    ['./sync', 'export const startSync = null, stopSync = null'],
    ['../shared/entitlement', 'export const normalizePlan = null'],
  ])
  const hooks = registerHooks({ resolve(name, context, next) {
    const source = stubs.get(name)
    if (source) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) }
    return next(name, context)
  } })
  t.after(() => hooks.deregister())
  const { createAccountLifecycle } = await import('../src/main/accountLifecycle.ts')
  const { change } = await import('./account')
  const win = Object.assign(new EventEmitter(), { show() {}, focus() {}, isDestroyed: () => false })
  const requests: { token: string; finish: (configured: boolean) => void }[] = []
  const sidecar = {
    state: { phase: 'ready' },
    request: (_method: string, _path: string, body: { token: string }) =>
      new Promise(resolve => requests.push({
        token: body.token, finish: configured => resolve({ ok: true, data: { ok: true, configured } }),
      })),
  }
  const lifecycle = createAccountLifecycle({ windows: {}, createAuth: () => win, sidecar } as any)
  const tick = () => new Promise(resolve => setImmediate(resolve))
  const wait = () => lifecycle.waitForCloudSignIn(new AbortController().signal)

  const switched = wait()
  change('first')
  change('second')
  assert.equal(await switched, false)
  assert.equal(requests.length, 0)
  assert.equal(win.listenerCount('closed'), 0)

  const pending = wait()
  await tick()
  change(null)
  const clear = lifecycle.pushCloudSession()
  change('next')
  await tick()
  assert.deepEqual(requests.map(r => r.token), ['second'])
  requests[0].finish(true)
  assert.equal(await pending, false)
  await tick()
  assert.equal(requests[1].token, '')
  requests[1].finish(false)
  await clear

  change(null)
  const rejected = wait()
  change('third')
  await tick()
  requests[2].finish(false)
  assert.equal(await rejected, false)
  const accepted = wait()
  await tick()
  requests[3].finish(true)
  assert.equal(await accepted, true)
})
