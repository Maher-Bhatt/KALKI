// Usage: node cdp.mjs <win> <expression>   (win = main | notch | pet)
// Evaluates the expression in that KALKI page via the local debugging port and prints it.
const [win, expression] = process.argv.slice(2)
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
const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
console.log(JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails ?? r, null, 1))
ws.close()
