import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

test('only committed consent enables reporting and opt-out cancels pending events', async (t) => {
  const profile = mkdtempSync(join(tmpdir(), 'kalki-consent-'))
  t.after(() => rmSync(profile, { recursive: true, force: true }))
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === 'electron' || name === './account') {
        const stub = name === 'electron'
          ? 'export const app = { isPackaged: true, getPath: () => ' + JSON.stringify(profile) + ' }'
          : 'export const ACCOUNT_URL = "https://fixture.invalid"'
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stub) }
      }
      if (name.startsWith('.') && !name.endsWith('.ts')) return next(name + '.ts', context)
      return next(name, context)
    },
  })
  t.after(() => hooks.deregister())
  const { prefs, updatePrefs } = await import('../src/main/prefs.ts')
  const { cancelUsageReports, reportTurn, reportUsage } = await import('../src/main/usageTelemetry.ts')
  const requests: { signal: AbortSignal; finish: (response: Response) => void }[] = []
  t.mock.method(globalThis, 'fetch', (_url: string, init: RequestInit) =>
    new Promise<Response>(finish => requests.push({ signal: init.signal!, finish })))
  const launch = () => reportUsage({ event: 'first_launch' })

  // Block the temp file with a directory, even on privileged CI runners.
  const temp = join(profile, 'desktop.json.tmp')
  mkdirSync(temp)
  assert.throws(() => updatePrefs({ usageTelemetry: true }))
  assert.equal(prefs().usageTelemetry, false)
  await launch()
  assert.equal(requests.length, 0)
  rmSync(temp, { recursive: true })
  updatePrefs({ usageTelemetry: true })
  const { app } = await import('electron')
  app.isPackaged = false
  await launch()
  await reportUsage({ event: 'command_failed', category: 'voice', errorCode: 'stt_failed' })
  await reportUsage({ event: 'first_command_success', category: 'chat' })
  await reportUsage({ event: 'crash' })
  assert.equal(requests.length, 0)
  assert.deepEqual(prefs().usageTelemetryMarks, {})
  app.isPackaged = true
  const old = launch()
  const crash = reportUsage({ event: 'crash' })
  assert.equal(requests.length, 2)
  updatePrefs({ usageTelemetry: false })
  cancelUsageReports()
  assert.ok(requests.every(request => request.signal.aborted))
  await launch()
  assert.equal(requests.length, 2)

  updatePrefs({ usageTelemetry: true })
  const current = launch()
  assert.equal(requests[2].signal.aborted, false)
  requests[0].finish(new Response())
  requests[1].finish(new Response())
  await Promise.all([old, crash])
  assert.equal(prefs().usageTelemetryMarks.first_launch, undefined)
  await launch()
  assert.equal(requests.length, 3)
  requests[2].finish(Response.json({ recorded: true }))
  await current
  const saved = JSON.parse(readFileSync(join(profile, 'desktop.json'), 'utf8'))
  assert.equal(saved.usageTelemetryMarks.first_launch, 'recorded')

  // A portal, empty response or rejected write must not suppress a later retry.
  const install = () => reportUsage({ event: 'app_installed' })
  for (const response of [new Response('<html>Sign in</html>'), new Response(null, { status: 204 }),
    Response.json({ recorded: false }), Response.json({ recorded: 'true' })]) {
    const request = install()
    requests.at(-1)!.finish(response)
    await request
    assert.equal(prefs().usageTelemetryMarks.app_installed, undefined)
  }
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const limited = install()
  requests.at(-1)!.finish(Response.json({}, { status: 429, headers: { 'Retry-After': '9' } }))
  await limited
  const count = requests.length
  now += 8999
  const blocked = reportUsage({ event: 'crash' })
  assert.equal(requests.length, count)
  await blocked
  now += 1
  const retry = install()
  assert.equal(requests.length, count + 1)
  requests.at(-1)!.finish(Response.json({ recorded: true }))
  await retry
  assert.equal(prefs().usageTelemetryMarks.app_installed, 'recorded')

  // Revocation can happen after the headers arrive but before JSON decoding finishes.
  const body = Promise.withResolvers<{ recorded: boolean }>()
  const reading = Promise.withResolvers<void>()
  const delayed = Response.json({})
  delayed.json = () => { reading.resolve(); return body.promise }
  const pending = reportUsage({ event: 'talk_key_set' })
  requests.at(-1)!.finish(delayed)
  await reading.promise
  updatePrefs({ usageTelemetry: false })
  cancelUsageReports()
  updatePrefs({ usageTelemetry: true })
  body.resolve({ recorded: true })
  await pending
  assert.equal(prefs().usageTelemetryMarks.talk_key_set, undefined)

  const events: { event: string }[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    events.push(JSON.parse(String(init.body)))
    return Response.json({ recorded: true })
  })
  reportTurn('voice', 'local', true)
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(!prefs().usageTelemetryMarks.first_command_success)
  assert.deepEqual(events.filter(item => item.event === 'command_failed'), [
    { event: 'command_failed', category: 'voice', errorCode: 'turn_failed' },
  ])
  reportTurn('voice', 'local')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(prefs().usageTelemetryMarks.first_command_success, 'recorded')
})
