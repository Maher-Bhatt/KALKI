// Render each poster at its exact size in a running KALKI dev window (CDP on :9333) and save PNGs.
// Usage: node capture.mjs <outDir>
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const out = process.argv[2]
const pages = await (await fetch('http://localhost:9333/json')).json()
const page = pages.find((p) => p.url.includes('win=main'))
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const back = page.url
const base = pathToFileURL(new URL('./index.html', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')).href
const sizes = { story: [1080, 1920, 'kalki-2.1-instagram-story.png'], x: [1600, 900, 'kalki-2.1-x-post.png'], linkedin: [1200, 627, 'kalki-2.1-linkedin-post.png'] }
for (const [hash, [w, h, file]] of Object.entries(sizes)) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `${base}?p=${hash}` })
  await new Promise((r) => setTimeout(r, 1800))
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 }, captureBeyondViewport: true })
  writeFileSync(`${out}/${file}`, Buffer.from(shot.result.data, 'base64'))
  console.log('saved', file)
}
await send('Emulation.clearDeviceMetricsOverride')
await send('Page.navigate', { url: back })
ws.close()
