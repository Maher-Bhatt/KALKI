// Click through every sidebar page of the running app (debug port 9333), collecting console
// errors, exceptions and a full-resolution screenshot per page. Test runs only.
//   node tools/dev/page_audit.mjs <outDir>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = process.argv[2] ?? 'page_audit'
mkdirSync(out, { recursive: true })
const pages = await (await fetch('http://127.0.0.1:9333/json')).json()
const main = pages.find((p) => p.url.includes('win=main'))
const ws = new WebSocket(main.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
const events = []
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  else if (m.method === 'Runtime.exceptionThrown') events.push(['exception', m.params.exceptionDetails?.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails?.text])
  else if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) events.push([m.params.type, m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)])
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') events.push(['log', `${m.params.entry.text} ${m.params.entry.url ?? ''}`.slice(0, 300)])
})
const call = (method, params = {}) => new Promise((resolve) => { const my = ++id; pending.set(my, resolve); ws.send(JSON.stringify({ id: my, method, params })) })
const evaluate = async (expression) => (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await call('Runtime.enable'); await call('Log.enable')

const labels = await evaluate(`[...document.querySelectorAll('nav[aria-label="Main"] button, nav button')].map(b => b.innerText.trim().split('\\n')[0]).filter(Boolean)`)
console.log('nav:', JSON.stringify(labels))
const report = []
for (const label of [...new Set(labels)]) {
  events.length = 0
  await evaluate(`(() => { const b = [...document.querySelectorAll('nav button')].find(x => x.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)}); b && b.click(); return !!b })()`)
  await sleep(3500)
  const text = await evaluate(`(document.querySelector('main') || document.body).innerText.slice(0, 1500)`)
  const shot = await call('Page.captureScreenshot', { format: 'png' })
  const file = join(out, `${label.replace(/[^\w]+/g, '_').toLowerCase()}.png`)
  writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
  const suspicious = (text.match(/[^\n]*(error|failed|couldn't|could not|unavailable|undefined|NaN|not found|\[object)[^\n]*/gi) ?? []).slice(0, 6)
  report.push({ page: label, errors: [...events], suspicious, file })
  console.log(`\n## ${label}  (${events.length} console issues)`)
  for (const e of events.slice(0, 8)) console.log('  -', e[0], e[1])
  for (const s of suspicious) console.log('  ? text:', s.trim().slice(0, 160))
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2))
ws.close()
