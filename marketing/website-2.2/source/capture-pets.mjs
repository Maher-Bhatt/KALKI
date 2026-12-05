// Screenshot each pet on a transparent background with headless Edge (CDP). Usage: node capture-pets.mjs <outDir>
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const out = process.argv[2]
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const PORT = 9341
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), 'kalki-art-edge')}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let pages
for (let i = 0; i < 40; i++) { try { pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (pages.length) break } catch { /* starting */ } await wait(250) }
const page = pages.find((p) => p.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const base = pathToFileURL(resolve('pets.html')).href
const SIZE = 360
const PETS = [['bolt', 'wave'], ['cat', 'happy'], ['dog', 'celebrate'], ['fox', 'dance'], ['bunny', 'laugh'], ['panda', 'idle'], ['bolt', 'head-bob'], ['cat', 'head-bob']]
await send('Emulation.setDeviceMetricsOverride', { width: SIZE, height: SIZE, deviceScaleFactor: 2, mobile: false })
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
for (const [s, pose] of PETS) {
  await send('Page.navigate', { url: `${base}?s=${s}&pose=${pose}&size=${SIZE}` })
  await wait(1500)
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: SIZE, height: SIZE, scale: 1 } })
  const file = `${s}-${pose}.png`
  writeFileSync(`${out}/${file}`, Buffer.from(shot.result.data, 'base64'))
  console.log('saved', file)
}
ws.close()
edge.kill()
