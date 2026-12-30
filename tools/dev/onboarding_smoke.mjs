// Build the desktop renderer first. Run with playwright-core available to Node
// and CHROMIUM_PATH set to an installed Chromium executable. No server or login needed.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  const origin = 'https://renderer.invalid'
  await page.route('**/*', async route => {
    const request = new URL(route.request().url())
    if (request.origin !== origin || !/^\/(index\.html|assets\/[a-zA-Z0-9_.-]+)$/.test(request.pathname)) {
      return route.abort()
    }
    const file = new URL('../../desktop/out/renderer' + request.pathname, import.meta.url)
    await route.fulfill({ path: fileURLToPath(file) })
  })
  page.on("pageerror", error => console.error(error))
  page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()) })
  await page.addInitScript(() => {
    const defaults = { onboarded: false, usageTelemetry: false, labsEnabled: false, hotkeyAvailable: location.search !== '?unsupported', hotkeyCaptureAvailable: location.search !== '?poll', talkKey: { kind: 'key', code: 3640, label: 'Right Alt' } }
    const listeners = new Set()
    const noop = () => () => {}
    const failedApi = async () => ({ ok: false, data: {} })
    window.ob = { settings: [], retries: 0, writes: [], done: false, query: null, reply: null, prefs: defaults }
    const stub = new Proxy({}, { get: () => noop })
    const bridge = {
      prefs: { get: async () => defaults, onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn) },
        captureKey: async () => location.search === '?cancel'
          ? new Promise(resolve => { window.ob.cancel = () => resolve(null) })
          : { kind: 'mouse', code: 5, label: 'Mouse 5' },
        cancelCapture: async () => window.ob.cancel(),
        set: async (value) => {
          window.ob.writes.push(value)
          if (window.ob.failSave) throw new Error('fixture')
          Object.assign(defaults, value)
          listeners.forEach(fn => fn({...defaults}))
          return defaults
        } },
      sidecar: async () => ({ phase: location.search ? 'failed' : 'ready', port: 1234 }),
      openWindowsSettings: async page => {
        window.ob.settings.push(page)
        return page === 'sound'
      },
      onSidecar: fn => { window.ob.updateEngine = fn; return noop },
      sidecarRestart: async () => {
        if (++window.ob.retries === 1) throw new Error('fixture')
        const ready = { phase: 'ready', port: 1234 }
        window.ob.updateEngine(ready)
        return ready
      },
      get: failedApi, post: failedApi,
      voice: { onState: (fn) => { window.ob.reply = fn; return () => { window.ob.reply = null } } },
      chat: { start: async (_id, data) => { window.ob.query = data.messages.at(-1).content; return true }, onFrame: noop, onEnd: noop },
      pet: { onboarded: () => { window.ob.done = true }, cue: noop },
      themes: { list: async () => [], onChanged: noop }, notch: stub, sync: stub, updates: { get: async () => ({phase:'idle'}), onChange: noop }, events: stub, window: stub, activeThread: stub,
      account: { get: async () => ({phase:'signedOut'}), onChange: noop },
    }
    window.kalki = new Proxy(bridge, { get: (target, key) => target[key] ?? noop })
  })
  const url = origin + '/index.html'
  await page.goto(url)
  await page.getByRole('heading', {name:'Pick your talk key'}).waitFor()
  const consent = page.getByRole('checkbox', {name: /Share anonymous usage counts/})
  assert.equal(await consent.isChecked(), false)
  assert.deepEqual(await page.evaluate(() => window.ob.writes), [])
  await consent.check()
  assert.deepEqual(await page.evaluate(() => window.ob.writes), [{ usageTelemetry: true }])
  await consent.uncheck()
  assert.equal(await page.evaluate(() => window.ob.prefs.usageTelemetry), false)
  await page.getByRole('button', {name:'Capture talk key'}).click()
  await page.getByText('Hold Mouse 5 while you speak.', {exact:false}).waitFor()
  await page.getByRole('button', {name:'Continue'}).click()
  await page.getByRole('heading', {name:'Say “volume thirty”'}).waitFor()
  await page.getByText('Troubleshoot the microphone').click()
  await page.getByText('In Windows Settings', {exact:false}).waitFor()
  await page.getByRole('button', {name:'Microphone permissions'}).click()
  await page.getByText(/Could not open Settings/).waitFor()
  await page.getByRole('button', {name:'Sound settings'}).click()
  await page.getByText(/Could not open Settings/).waitFor({ state: 'hidden' })
  assert.deepEqual(await page.evaluate(() => window.ob.settings), ['privacy-microphone', 'sound'])
  await page.evaluate(() => window.ob.reply({phase:'speaking', level:0.4, reply:'Volume set to 30 percent.', error:'', heard:'volume thirty'}))
  await page.getByText('Volume set to 30 percent.').waitFor()
  assert.equal(await page.getByRole('meter').getAttribute('value'), '0.4')
  await page.getByRole('button', {name:'Continue'}).click()
  await page.getByRole('heading', {name:'Ask anything'}).waitFor()
  await page.getByRole('textbox', {name:'Your question'}).fill('Why is the sky blue?')
  await page.getByRole('button', {name:'Ask KALKI'}).click()
  await page.waitForFunction(() => window.ob.done && window.ob.query === 'Why is the sky blue?')
  await page.goto(url)
  await page.getByRole('button', {name:'Continue'}).click()
  await page.getByRole('button', {name:'Skip voice test'}).click()
  await page.getByRole('button', {name:'Skip to app'}).click()
  assert.deepEqual(await page.evaluate(() => [window.ob.done, window.ob.query]), [true, null])
  await page.goto(url + '?cancel')
  await page.getByRole('button', {name:'Capture talk key'}).click()
  await page.getByRole('button', {name:'Cancel capture'}).click()
  await page.getByText(/No key captured/).waitFor()
  assert.deepEqual(await page.evaluate(() => window.ob.writes), [])
  await page.goto(url + '?poll')
  await page.getByRole('button', {name:'Mouse 5'}).click()
  await page.getByText(/Hold Mouse 5/).waitFor()
  assert.equal(await page.getByRole('button', {name:'Capture talk key'}).count(), 0)
  await page.getByRole('button', {name:'Right Alt'}).click()
  await page.getByText(/Hold Right Alt/).waitFor()
  assert.equal(await page.evaluate(() => window.ob.prefs.talkKey.code), 3640)
  await page.goto(url + '?unsupported')
  await consent.check()
  await page.getByText(/global talk key is unavailable/).waitFor()
  assert.equal(await page.getByRole('button', {name:'Capture talk key'}).count(), 0)
  await page.goto(url + '?failed')
  await page.evaluate(() => { window.ob.failSave = true })
  await consent.click()
  await page.getByText(/Could not change sharing/).waitFor()
  assert.equal(await consent.isChecked(), false)
  await page.getByRole('button', {name:'Continue'}).click()
  const retry = page.getByRole('button', {name:'Retry local engine'})
  await retry.click()
  await page.getByText(/still could not start/).waitFor()
  await page.getByRole('button', {name:'Skip voice test'}).click()
  const question = page.getByRole('textbox', {name:'Your question'})
  await question.fill('What is gravity?')
  const ask = page.getByRole('button', {name:'Ask KALKI'})
  assert.equal(await ask.isDisabled(), true)
  await question.press('Enter')
  assert.equal(await page.evaluate(() => window.ob.done), false)
  await retry.click()
  await ask.click()
  await page.waitForFunction(() => window.ob.done && window.ob.query === 'What is gravity?')
  console.log('Quick setup passed with simulated IPC: consent, save failure, key capture, voice meter, skip, retry and question handoff.')
} finally {
  await browser.close()
}
