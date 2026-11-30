// Usage: node snap.mjs <win> <out.png> [expressionToRunFirst]
// Screenshots one KALKI page (transparent areas come out transparent) via the debugging port.
import { writeFileSync } from 'node:fs'
const [win, out, pre] = process.argv.slice(2)
const pages = await (await fetch('http://127.0.0.1:9333/json')).json()
const page = pages.find((p) => p.url.includes(`win=${win}`))
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const call = (method, params = {}) => new Promise((resolve) => {
  const my = ++id
  const on = (e) => { const m = JSON.parse(e.data); if (m.id === my) { ws.removeEventListener('message', on); resolve(m.result) } }
  ws.addEventListener('message', on)
  ws.send(JSON.stringify({ id: my, method, params }))
})
if (pre) { await call('Runtime.evaluate', { expression: pre, awaitPromise: true }); await new Promise((r) => setTimeout(r, 900)) }
await call('Emulation.setDefaultBackgroundColorOverride', { color: { r: 40, g: 40, b: 46, a: 1 } })
const shot = await call('Page.captureScreenshot', { format: 'png' })
await call('Emulation.setDefaultBackgroundColorOverride', {})
writeFileSync(out, Buffer.from(shot.data, 'base64'))
console.log('saved', out)
ws.close()
