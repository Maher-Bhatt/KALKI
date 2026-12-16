// Dev-only: the notch with a stub bridge, so each state can be seen in a browser.
// `npm --prefix desktop run petlab`, then open /notch.html
import './lab.css'
import { createRoot } from 'react-dom/client'

type Fn = (...a: unknown[]) => unknown
const q = new URLSearchParams(location.search)
const subs: Record<string, Fn[]> = {}
const on = (name: string) => (cb: Fn) => { (subs[name] ||= []).push(cb); return () => undefined }
const emit = (name: string, v: unknown) => (subs[name] || []).forEach((cb) => cb(v))

const plan = (q.get('plan') || 'ultra') as 'free' | 'pro' | 'ultra'
let prefs: Record<string, unknown> = {
  notchMode: 'always', sounds: false, petVisible: true,
  theme: q.get('theme') === 'light' ? 'light' : 'dark',
  accent: q.get('accent') || '',
  palette: q.get('palette') || '',
  scene: q.get('scene') || '',
  customThemeId: q.get('look') ? 'kalki-horizon-' + q.get('look') : '',
  lowEndMode: q.has('low'),
  notchDeckTiles: [],
}
// A tiny warm gradient "album cover" as a data URL so the artwork tint can be sampled.
const cover = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = gContext(c); const gr = g.createLinearGradient(0, 0, 64, 64)
  gr.addColorStop(0, '#2b1d5c'); gr.addColorStop(0.5, '#c2417a'); gr.addColorStop(1, '#f2a65a')
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c.toDataURL()
})()
function gContext(c: HTMLCanvasElement) { return c.getContext('2d')! }
let media: Record<string, unknown> = q.has('music')
  ? { status: 'Playing', title: 'Golden Hour', artist: 'JVKE', thumbnail: cover, source: 'Spotify', mediaKind: 'audio', position: 42, duration: 209 }
  : { status: 'NoMedia', title: '', artist: '', thumbnail: null, source: '' }
const status = { cpu: 23, ram: 61, pendingApprovals: 0, focus: { active: false }, todayEvents: [], gcalConfigured: false, listenerOnline: true,
  // ?timer=1 shows a running voice timer.
  timers: new URLSearchParams(location.search).has('timer') ? [{ id: 't1', label: 'pasta', seconds: 300, endsAt: Date.now() + 272_000 }] : [] }

let labVolume = 40
const respond = (path: string, body?: { step?: number }) => {
  if (path.startsWith('/api/media/app_volume')) { labVolume = Math.max(0, Math.min(100, labVolume + (body?.step || 0))); return { ok: true, data: { ok: true, app: 'spotify', volume: labVolume } } }
  if (path.startsWith('/api/status')) return { ok: true, data: status }
  if (path.startsWith('/api/media/now_json')) return { ok: true, data: media }
  if (path.startsWith('/api/media/lyrics')) return { ok: true, data: { synced: Array.from({ length: 40 }, (_, i) => ({ t: i * 3, line: `Golden light, line ${i + 1} of the chorus` })) } }
  if (path.startsWith('/api/media/seek')) return { ok: true, data: { ok: true } }
  if (path.startsWith('/api/tasks/list')) return { ok: true, data: { tasks: [{ id: '1', text: 'Finish physics notes' }] } }
  return { ok: false, data: {} }
}
const noop: Fn = () => undefined
// Anything not stubbed: callable, and the result works both as an unsubscribe function and as a
// real resolved Promise (supports chained .then().catch()).
const settled = (): unknown => Object.assign(() => undefined, {
  then: (res: Fn, rej?: Fn) => Promise.resolve({ ok: false, data: {} }).then(res as never, rej as never),
  catch: (rej: Fn) => Promise.resolve({ ok: false, data: {} }).catch(rej as never),
})
const fallback = (): unknown => new Proxy(noop, {
  get: (_t, k) => (k === 'then' || k === 'catch' ? undefined : fallback()),
  apply: () => settled(),
})
const loose = <T extends object>(o: T): T => new Proxy(o, { get: (t, k) => (k in t ? t[k as keyof T] : fallback()) })
const bridge = {
  prefs: loose({ get: () => Promise.resolve(prefs), set: (p: Record<string, unknown>) => { prefs = { ...prefs, ...p }; emit('prefs', prefs); return Promise.resolve(prefs) }, onChange: on('prefs') }),
  account: loose({ get: () => Promise.resolve({ phase: 'signedIn', user: { id: 'u1', name: 'Maher', email: 'maher@example.com', profile: { plan } } }), onChange: on('account') }),
  themes: loose({ list: () => Promise.resolve([]), onChanged: on('themes') }),
  voice: loose({ onState: on('voice'), toggle: noop, stop: noop }),
  events: loose({ on: on('events') }),
  notch: loose({ onPreview: on('preview'), onCursorInside: on('cursorInside') }),
  guide: loose({ onState: on('guide'), getState: () => Promise.resolve({ active: false }) }),
  overlay: loose({ report: noop, lock: noop, focus: noop, hits: noop }),
  sidecar: () => Promise.resolve({ phase: 'ready', port: 1, owned: true, detail: '' }),
  onSidecar: on('sidecar'),
  get: (p: string) => Promise.resolve(respond(p)),
  post: (p: string, b?: { step?: number }) => Promise.resolve(respond(p, b)),
  clipboard: loose({ read: () => Promise.resolve('Copied text sample'), list: () => Promise.resolve([]) }),
  shelf: loose({ list: () => Promise.resolve([]) }),
}
;(window as unknown as { kalki: unknown }).kalki = new Proxy(bridge, { get: (t, k) => (k in t ? t[k as keyof typeof t] : fallback()) })

const { NotchWindow } = await import('@/notch/NotchWindow')
createRoot(document.getElementById('root')!).render(<NotchWindow />)

let levelTimer: ReturnType<typeof setInterval> | undefined
const voice = (phase: string, extra: Record<string, unknown> = {}) => {
  clearInterval(levelTimer)
  const send = () => emit('voice', { phase, level: 0.25 + Math.random() * 0.7, heard: 'what is the weather', reply: phase === 'speaking' ? 'It is 24 degrees and clear, perfect golden hour light.' : '', error: '', ...extra })
  send()
  if (phase === 'listening' || phase === 'speaking') levelTimer = setInterval(send, 110)
}
const chooseLook = (key: string) => {
  void bridge.prefs.set({customThemeId:'kalki-horizon-' + key, scene:''})
  emit('preview', {open:true,tab:'grid'})
}
const actions: Record<string, () => void> = {
  'Last light': () => chooseLook('afterglow'),
  'Night market': () => chooseLook('arcade'),
  'Polar lodge': () => chooseLook('summit'),
  'Lunar harbour': () => chooseLook('launch'),
  Open: () => emit('preview', { open: true, tab: 'grid' }),
  Close: () => emit('preview', { open: false }),
  Idle: () => { voice('idle'); media = { status: 'NoMedia', title: '' }; emit('events', { type: 'music', data: { status: 'NoMedia', title: '' } }) },
  Music: () => { media = { status: 'Playing', title: 'Golden Hour', artist: 'JVKE', thumbnail: cover, source: 'Spotify', mediaKind: 'audio', position: 31, duration: 209 }; emit('events', { type: 'music', data: media }) },
  'Music no art': () => { media = { status: 'Playing', title: 'Night Drive', artist: 'Lo-fi', thumbnail: null, source: 'YouTube Music', mediaKind: 'audio' }; emit('events', { type: 'music', data: media }) },
  Listening: () => voice('listening'),
  Thinking: () => voice('thinking'),
  Speaking: () => voice('speaking'),
  Error: () => voice('error', { error: 'Mic not found' }),
  Notice: () => emit('events', { type: 'reminder', data: { title: 'Stand up and stretch' } }),
  Docked: () => bridge.prefs.set({ petDocked: !prefs.petDocked }),
}
const bar = document.getElementById('controls')!
for (const [name, fn] of Object.entries(actions)) {
  const b = document.createElement('button'); b.textContent = name; b.onclick = fn; bar.appendChild(b)
}
;(window as unknown as { lab: unknown }).lab = actions
if (q.has('open')) {
  const show = () => {
    if (!subs.preview?.length) return false
    actions.Open()
    return true
  }
  if (!show()) {
    const timer = window.setInterval(() => { if (show()) window.clearInterval(timer) }, 100)
    window.setTimeout(() => window.clearInterval(timer), 5000)
  }
}