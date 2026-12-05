// Usage: node mouse.mjs <win> move <x> <y> | click <x> <y>
// Sends real Chromium mouse input to one KALKI page through the local debugging port (sandbox
// runs only). It reaches the page directly, so it tests the page's own handlers, not Windows'
// click-through; the main process hit state is reported by `cdp.mjs main "kalki.diag()"`.
const [win, action, xs, ys] = process.argv.slice(2)
const x = Number(xs), y = Number(ys)
const pages = await (await fetch('http://127.0.0.1:9333/json')).json()
const page = pages.find((p) => p.url.includes(`win=${win}`))
if (!page) { console.error('no page', win); process.exit(1) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const call = (method, params = {}) => new Promise((resolve) => {
  const my = ++id
  const onMsg = (e) => {
    const m = JSON.parse(e.data)
    if (m.id === my) { ws.removeEventListener('message', onMsg); resolve(m) }
  }
  ws.addEventListener('message', onMsg)
  ws.send(JSON.stringify({ id: my, method, params }))
})
await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
if (action === 'click') {
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
}
console.log(action, x, y)
ws.close()
