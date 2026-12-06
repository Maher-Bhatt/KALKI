// Tiny Chrome DevTools Protocol client for headless Edge (local only).
export async function connect(port = Number(process.env.KALKI_CDP_PORT || 9344)) {
  // A fresh tab each time: virtual time, once paused, can't be returned to real time.
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  const pending = new Map()
  let id = 0
  const listeners = new Set()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id) } else listeners.forEach((l) => l(m)) }
  const once = (method) => new Promise((r) => { const l = (m) => { if (m.method === method) { listeners.delete(l); r(m.params) } }; listeners.add(l) })
  const send = async (method, params = {}) => {
    const reply = await new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
    if (reply.error) throw Error(method + ' ' + JSON.stringify(reply.error))
    return reply.result
  }
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails).slice(0, 600))
    return r.result.value
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const viewport = (width, height, scale = 1, transparent = false) => Promise.all([
    send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false }),
    send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {}),
  ])
  const shot = async (format = 'png', quality = 92) => Buffer.from((await send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality } : {}) })).data, 'base64')
  const go = async (url, ready = 'Boolean(document.querySelector("#root")?.childElementCount)') => {
    await send('Page.navigate', { url })
    for (let i = 0; i < 100; i++) { await wait(200); if (await js(ready).catch(() => false)) return }
    throw Error('page did not load: ' + url)
  }
  // Freeze every CSS/Web animation at time t (ms), so each frame is exact.
  const at = (t) => js(`(async()=>{for(const a of document.getAnimations()){a.pause();a.currentTime=${t}};await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return 1})()`)
  // Virtual time: everything (CSS, requestAnimationFrame, timers, React) advances exactly `ms` per call.
  const freeze = () => send('Emulation.setVirtualTimePolicy', { policy: 'pause' })
  const advance = async (ms) => { const done = once('Emulation.virtualTimeBudgetExpired'); await send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }); await done }
  const film = async (frames, each, ms = 1000 / 30) => { for (let i = 0; i < frames; i++) { await each(i); await advance(ms) } }
  await send('Page.enable')
  return { freeze, advance, film, send, js, wait, viewport, shot, go, at, close: async () => { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`) } }
}
