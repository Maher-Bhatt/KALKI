// Dev-only: the main KALKI window with a stub bridge and sample data, to review pages and
// themes in a browser. `npm --prefix desktop run petlab`, then open /app.html?win=main
// Pick a page from the sidebar; add &theme=light or &accent=%23a995e6 to try other looks.
import './lab.css'

type Fn = (...a: unknown[]) => unknown
const q = new URLSearchParams(location.search)
const subs: Record<string, Fn[]> = {}
const on = (name: string) => (cb: Fn) => { (subs[name] ||= []).push(cb); return () => undefined }
const emit = (name: string, v: unknown) => (subs[name] || []).forEach((cb) => cb(v))
let prefs: Record<string, unknown> = {
  onboarded: true, theme: q.get('theme') === 'light' ? 'light' : 'dark', accent: q.get('accent') || '', sounds: false,
  notchMode: 'always', petVisible: true, cloudSync: true, lyrics: true, companionStyle: 'pet', name: 'Maher',
}
const status = {
  ok: true, cpu: 23, ram: 61, disk: 48, pendingApprovals: 1, focus: { active: false }, gcalConfigured: true,
  todayEvents: [{ summary: 'Physics lab', when: '3:00 PM' }], listenerOnline: true, owner: 'Maher', weather: { temp: 24, summary: 'Clear' },
}
const respond = (path: string) => {
  if (path.startsWith('/api/status')) return { ok: true, data: status }
  if (path.startsWith('/api/media/now_json')) return { ok: true, data: { status: 'Playing', title: 'Golden Hour', artist: 'JVKE', source: 'Spotify', mediaKind: 'audio', position: 40, duration: 209 } }
  if (path.startsWith('/api/settings/get')) return { ok: true, data: { settings: { STT_LANGUAGE: 'en-IN', TTS_VOICE: 'en-US-AndrewNeural', MODEL_CHAT: 'auto' }, secretStatus: {} } }
  if (path.startsWith('/api/tasks/list')) return { ok: true, data: { tasks: [{ id: '1', text: 'Finish physics notes' }, { id: '2', text: 'Call Riya' }] } }
  return { ok: false, data: {} }
}
const noop: Fn = () => undefined
// Unknown bridge calls return something that works both as a promise and as an unsubscribe function.
const settled = (): unknown => {
  const p = Promise.resolve({ ok: false, data: {} })
  return Object.assign(() => undefined, { then: p.then.bind(p), catch: p.catch.bind(p), finally: p.finally.bind(p) })
}
const fallback = (): unknown => new Proxy(noop, { get: (_t, k) => (k === 'then' ? undefined : fallback()), apply: () => settled() })
const loose = <T extends object>(o: T): T => new Proxy(o, { get: (t, k) => (k in t ? t[k as keyof T] : fallback()) })
const bridge = {
  prefs: loose({ get: () => Promise.resolve(prefs), set: (p: Record<string, unknown>) => { prefs = { ...prefs, ...p }; emit('prefs', prefs); return Promise.resolve(prefs) }, onChange: on('prefs') }),
  account: loose({ get: () => Promise.resolve({ phase: 'signedIn', user: { id: 'u1', name: 'Maher', email: 'maher@example.com' } }), onChange: on('account') }),
  sync: loose({ get: () => Promise.resolve({ phase: 'idle', lastSyncedAt: null }), onChange: on('sync') }),
  voice: loose({ onState: on('voice') }),
  events: loose({ on: on('events') }),
  sidecar: () => Promise.resolve({ phase: 'ready', port: 1, owned: true, detail: '' }),
  onSidecar: on('sidecar'),
  onRoute: on('route'),
  get: (p: string) => Promise.resolve(respond(p)),
  post: (p: string) => Promise.resolve(respond(p)),
}
;(window as unknown as { kalki: unknown }).kalki = loose(bridge)
await import('@/main')
