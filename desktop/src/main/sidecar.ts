/**
 * Finds or starts KALKI's local Python service and talks to it for the renderer.
 *
 * The renderer never sees the API token and never makes cross-origin requests: every
 * call goes through here. Node's fetch sends no Origin header and a 127.0.0.1 Host, which
 * is exactly what the service's Host/Origin checks allow.
 *
 * Today this attaches to (or launches) app/server.py on the configured port. When the
 * FastAPI sidecar lands it slots in behind the same interface.
 */
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { app } from 'electron'

export type SidecarPhase = 'starting' | 'ready' | 'failed' | 'stopped'
export interface SidecarState {
  phase: SidecarPhase
  port: number
  owned: boolean
  detail: string
}

export interface SidecarEvent {
  type: string
  data?: unknown
  ts?: number
}

const TOKEN_HEADER = 'X-KALKI-Token'
const HEALTH_TIMEOUT_MS = 45_000
/** How long to keep waiting for an engine process that is still running but not answering yet. */
const SLOW_START_MAX_MS = 4 * 60_000

/** Where KALKI's Python app lives: the repo's app/ in development, resources/ when packaged. */
function appDir(): string {
  if (process.env.KALKI_APP_DIR) return resolve(process.env.KALKI_APP_DIR)
  if (app.isPackaged) return join(process.resourcesPath, 'sidecar')
  return resolve(app.getAppPath(), '..', 'app')
}

function readPort(dir: string): number {
  const fromEnv = Number(process.env.KALKI_PORT)
  if (Number.isInteger(fromEnv) && fromEnv > 0) return fromEnv
  for (const name of ['config.py', 'config.example.py']) {
    const file = join(dir, name)
    if (!existsSync(file)) continue
    const match = readFileSync(file, 'utf8').match(/^PORT\s*=\s*(\d+)/m)
    if (match) return Number(match[1])
  }
  return 8888
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export class Sidecar {
  private child: ChildProcess | null = null
  private listener: ChildProcess | null = null
  private token = ''
  private readonly dir = appDir()
  readonly port = readPort(this.dir)
  private listeners = new Set<(s: SidecarState) => void>()
  private eventListeners = new Set<(ev: SidecarEvent) => void>()
  private ws: WebSocket | null = null
  private wsTimer: ReturnType<typeof setTimeout> | null = null
  private wsStopped = false
  private wakeListenerWanted = false
  private autoRetried = false
  private intentionalRestart = false
  state: SidecarState = { phase: 'starting', port: this.port, owned: false, detail: '' }

  get baseUrl(): string {
    return `http://127.0.0.1:${this.port}`
  }

  onChange(fn: (s: SidecarState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  onEvent(fn: (ev: SidecarEvent) => void): () => void {
    this.eventListeners.add(fn)
    return () => this.eventListeners.delete(fn)
  }

  private emitEvent(ev: SidecarEvent): void {
    for (const fn of this.eventListeners) fn(ev)
  }

  private connectEvents(attempt = 0): void {
    if (this.wsStopped || this.state.phase !== 'ready' || !this.token) return
    if (this.wsTimer) {
      clearTimeout(this.wsTimer)
      this.wsTimer = null
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return
    }
    const url = `ws://127.0.0.1:${this.port}/ws/events?token=${encodeURIComponent(this.token)}`
    try {
      const sock = new WebSocket(url)
      this.ws = sock
      let nextAttempt = attempt
      sock.addEventListener('open', () => {
        nextAttempt = 0
      })
      sock.addEventListener('message', (msg) => {
        try {
          const parsed = JSON.parse(String(msg.data)) as SidecarEvent
          if (parsed && typeof parsed.type === 'string') this.emitEvent(parsed)
        } catch {
          // ignore malformed non-JSON frames
        }
      })
      const scheduleReconnect = (): void => {
        if (this.ws === sock) this.ws = null
        if (this.wsStopped || this.state.phase !== 'ready') return
        if (this.wsTimer) return
        const delay = Math.min(4000, 600 * Math.pow(2, Math.min(nextAttempt, 3)))
        this.wsTimer = setTimeout(() => {
          this.wsTimer = null
          this.connectEvents(nextAttempt + 1)
        }, delay)
      }
      sock.addEventListener('close', scheduleReconnect)
      sock.addEventListener('error', () => {
        try {
          sock.close()
        } catch {
          // ignore close errors during teardown
        }
      })
    } catch {
      const delay = Math.min(4000, 600 * Math.pow(2, Math.min(attempt, 3)))
      this.wsTimer = setTimeout(() => {
        this.wsTimer = null
        this.connectEvents(attempt + 1)
      }, delay)
    }
  }

  private set(patch: Partial<SidecarState>): void {
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn(this.state)
  }

  private async healthy(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { signal: AbortSignal.timeout(1500) })
      return res.ok
    } catch {
      return false
    }
  }

  /** Same place server.py keeps it: KALKI_SANDBOX_DATA_DIR when set, else %APPDATA%\KALKI\data. */
  private readToken(): string {
    const sandbox = process.env.KALKI_SANDBOX_DATA_DIR?.trim()
    const dataDir = sandbox ? resolve(sandbox) : join(app.getPath('appData'), 'KALKI', 'data')
    try {
      const value = readFileSync(join(dataDir, 'api_token.txt'), 'ascii').trim()
      return value.length >= 32 ? value : ''
    } catch {
      return ''
    }
  }

  /** A packaged EXE when there is one, otherwise the script with the repo's Python. */
  private command(exeName: string, script: string): [string, string[]] {
    const exe = join(this.dir, exeName)
    if (existsSync(exe)) return [exe, []]
    const venvPython = resolve(this.dir, '..', '.venv', 'Scripts', 'python.exe')
    return [existsSync(venvPython) ? venvPython : 'python', [join(this.dir, script)]]
  }

  /** The microphone listener ("Hey KALKI"), ONLY started when explicitly enabled by the user. */
  private launchListener(): void {
    if (!this.wakeListenerWanted || this.listener) return
    const [command, args] = this.command('KALKI_Listener.exe', 'listener.py')
    this.listener = spawn(command, args, { cwd: this.dir, windowsHide: true, stdio: 'ignore' })
    this.listener.once('exit', () => { this.listener = null })
  }

  setWakeListener(enabled: boolean): void {
    this.wakeListenerWanted = enabled
    if (!enabled) {
      if (this.listener?.pid) {
        if (process.platform === 'win32') execFile('taskkill', ['/PID', String(this.listener.pid), '/T', '/F'], () => {})
        else this.listener.kill()
      }
      this.listener = null
    } else if (this.state.phase === 'ready' && !this.listener) {
      this.launchListener()
    }
  }

  private launch(): void {
    const [command, args] = this.command('KALKI_Server.exe', 'server.py')
    this.child = spawn(command, args, {
      cwd: this.dir,
      windowsHide: true,
      stdio: 'ignore',
      env: { ...process.env, KALKI_ELECTRON_HOST: '1' },
    })
    this.intentionalRestart = false
    this.child.once('exit', (code) => {
      this.child = null
      if (this.intentionalRestart || this.state.phase === 'stopped') return
      if (!this.autoRetried) {
        this.autoRetried = true
        this.set({ phase: 'starting', owned: false, detail: 'Restarting KALKI service…' })
        setTimeout(() => {
          if (!this.intentionalRestart && this.state.phase !== 'stopped') void this.start()
        }, 1200)
        return
      }
      this.set({ phase: 'failed', owned: false, detail: `KALKI's service stopped (exit ${code}).` })
    })
    this.set({ owned: true })
  }

  async restart(): Promise<SidecarState> {
    this.intentionalRestart = true
    this.autoRetried = true
    if (this.child?.pid) {
      const p = this.child
      this.child = null
      if (process.platform === 'win32') execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], () => {})
      else p.kill()
      await sleep(500)
    }
    this.intentionalRestart = false
    await this.start()
    return this.state
  }

  async start(): Promise<void> {
    this.wsStopped = false
    this.set({ phase: 'starting', detail: '' })
    if (!(await this.healthy())) this.launch()
    const started = Date.now()
    let slowNoted = false
    // The first start after installing or updating can take a minute or more while Windows
    // (Defender, Smart App Control) checks the engine's files. While the engine process is still
    // running it's still starting: keep waiting instead of giving up at 45 s and staying stuck.
    while (Date.now() - started < HEALTH_TIMEOUT_MS || (this.child && Date.now() - started < SLOW_START_MAX_MS)) {
      if (await this.becameReady()) return
      if (this.state.phase === 'failed' || this.state.phase === 'stopped') return
      if (!slowNoted && Date.now() - started > 20_000) {
        slowNoted = true
        this.set({ detail: 'The first start after installing takes a little longer.' })
      }
      await sleep(400)
    }
    this.set({ phase: 'failed', detail: "KALKI's service didn't start in time." })
    this.watchForLateStart()
  }

  private async becameReady(): Promise<boolean> {
    if (!(await this.healthy())) return false
    this.token = this.readToken()
    if (!this.token) return false
    this.autoRetried = false
    if (this.state.owned && this.wakeListenerWanted && !this.listener) this.launchListener()
    this.set({ phase: 'ready', detail: '' })
    this.connectEvents()
    return true
  }

  /** After a failed start, keep checking now and then: if the service does come up, use it. */
  private watchForLateStart(): void {
    const tick = async (): Promise<void> => {
      if (this.state.phase !== 'failed') return
      if (await this.becameReady()) return
      setTimeout(() => void tick(), 5000)
    }
    setTimeout(() => void tick(), 5000)
  }

  /** Stop the service only if this app started it. A KALKI that was already running is left alone. */
  stop(): void {
    this.wsStopped = true
    if (this.wsTimer) {
      clearTimeout(this.wsTimer)
      this.wsTimer = null
    }
    if (this.ws) {
      try {
        this.ws.close()
      } catch {
        // ignore close errors during shutdown
      }
      this.ws = null
    }
    this.set({ phase: 'stopped' })
    for (const proc of [this.listener, this.child]) {
      if (!proc?.pid) continue
      if (process.platform === 'win32') execFile('taskkill', ['/PID', String(proc.pid), '/T', '/F'], () => {})
      else proc.kill()
    }
    this.child = null
    this.listener = null
  }

  private headers(): Record<string, string> {
    return { 'Content-Type': 'application/json', [TOKEN_HEADER]: this.token }
  }

  async request(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
    if (this.state.phase !== 'ready') return { ok: false, status: 0, data: { error: "KALKI's service isn't running." } }
    try {
      const res = await fetch(this.baseUrl + path, {
        method,
        headers: this.headers(),
        body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
        signal: AbortSignal.timeout(method === 'GET' ? 15_000 : 120_000),
      })
      if (res.status === 401) this.token = this.readToken() // The token was rotated; pick up the new one.
      const text = await res.text()
      let data: unknown = text
      try { data = JSON.parse(text) } catch { /* Not JSON: hand it over as text. */ }
      return { ok: res.ok, status: res.status, data }
    } catch (error) {
      return { ok: false, status: 0, data: { error: String((error as Error).message || error) } }
    }
  }

  /** Stream audio bytes cleanly with X-KALKI-Token and optional Range header for HTML5 <audio>. */
  async proxyAudio(
    params: string | { trackId?: string; videoId?: string },
    rangeHeader?: string | null,
  ): Promise<Response> {
    if (this.state.phase !== 'ready') return new Response('Sidecar offline', { status: 503 })
    const hdrs: Record<string, string> = this.headers()
    delete hdrs['Content-Type']
    if (rangeHeader) hdrs.Range = rangeHeader
    const qs = new URLSearchParams()
    if (typeof params === 'string') {
      if (params) qs.set('videoId', params)
    } else {
      if (params.trackId) qs.set('trackId', params.trackId)
      if (params.videoId) qs.set('videoId', params.videoId)
    }
    try {
      const upstream = await fetch(`${this.baseUrl}/api/music/stream?${qs.toString()}`, {
        method: 'GET',
        headers: hdrs,
        signal: AbortSignal.timeout(20_000),
      })
      const outHeaders = new Headers()
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = upstream.headers.get(h)
        if (val) outHeaders.set(h, val)
      }
      outHeaders.set('cache-control', 'no-store')
      return new Response(upstream.body, { status: upstream.status, headers: outHeaders })
    } catch {
      return new Response('Stream unavailable', { status: 502 })
    }
  }

  /** Fetch raw TTS audio bytes directly from /api/voice/speak_raw (skips base64/JSON overhead). */
  async speakBytes(text: string): Promise<ArrayBuffer | null> {
    if (this.state.phase !== 'ready' || !text.trim()) return null
    try {
      const res = await fetch(`${this.baseUrl}/api/voice/speak_raw`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ text: text.slice(0, 1500) }),
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) return null
      return await res.arrayBuffer()
    } catch {
      return null
    }
  }

  /** POST /api/chat with stream: true, calling onFrame for each SSE data payload. */
  async stream(body: unknown, onFrame: (payload: Record<string, unknown>) => void, signal: AbortSignal): Promise<void> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST', headers: this.headers(), body: JSON.stringify(body), signal,
    })
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let sawFrame = false
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let cut: number
      while ((cut = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, cut).trim()
        buffer = buffer.slice(cut + 2)
        if (!frame.startsWith('data:')) continue
        sawFrame = true
        try { onFrame(JSON.parse(frame.slice(5).trim())) } catch { /* A broken frame is skipped. */ }
      }
    }
    // When the AI fails before its first word, the service answers with plain JSON.
    if (!sawFrame) {
      let detail = buffer.trim()
      try { detail = (JSON.parse(detail) as { error?: string }).error || detail } catch { /* keep as text */ }
      throw new Error(detail || 'No answer from the AI service.')
    }
  }

  /** Run a voice turn over /ws/voice, streaming tokens and supporting mid-turn abort, with HTTP fallback. */
  async voiceTurn(
    body: Record<string, unknown>,
    onToken: (token: string) => void,
    signal?: AbortSignal,
    onEvent?: (ev: SidecarEvent) => void,
  ): Promise<{ ok: boolean; reply: string; error?: string }> {
    if (this.state.phase !== 'ready' || !this.token) {
      return { ok: false, reply: '', error: "KALKI's service isn't running." }
    }
    if (signal?.aborted) return { ok: false, reply: '', error: 'cancelled' }

    const wsUrl = `ws://127.0.0.1:${this.port}/ws/voice?token=${encodeURIComponent(this.token)}`
    try {
      return await new Promise((resolve, reject) => {
        const sock = new WebSocket(wsUrl)
        let settled = false
        let opened = false
        let sentTurn = false
        let fullReply = ''

        const timeoutTimer = setTimeout(() => {
          if (!settled) {
            if (sock.readyState === WebSocket.OPEN) {
              try { sock.send(JSON.stringify({ type: 'stop' })) } catch { /* ignore */ }
            }
            finish({ ok: !!fullReply, reply: fullReply, error: fullReply ? undefined : 'Timed out waiting for response.' })
          }
        }, 45_000)

        const cleanup = (): void => {
          clearTimeout(timeoutTimer)
          signal?.removeEventListener('abort', onAbort)
        }
        const finish = (res: { ok: boolean; reply: string; error?: string }): void => {
          if (settled) return
          settled = true
          cleanup()
          try { sock.close() } catch { /* ignore teardown */ }
          resolve(res)
        }
        const onAbort = (): void => {
          if (sock.readyState === WebSocket.OPEN) {
            try { sock.send(JSON.stringify({ type: 'stop' })) } catch { /* ignore */ }
          }
          finish({ ok: false, reply: '', error: 'cancelled' })
        }
        signal?.addEventListener('abort', onAbort, { once: true })

        sock.addEventListener('open', () => { opened = true })
        sock.addEventListener('message', (msg) => {
          let parsed: { type?: string; data?: Record<string, unknown> }
          try { parsed = JSON.parse(String(msg.data)) } catch { return }
          if (parsed.type === 'ready' && !sentTurn) {
            sentTurn = true
            sock.send(JSON.stringify({ type: 'turn', stream: true, ...body }))
          } else if (parsed.type === 'token') {
            const tok = typeof parsed.data?.token === 'string' ? parsed.data.token : ''
            if (tok) {
              fullReply += tok
              onToken(tok)
            }
          } else if (parsed.type === 'tool') {
            const ev: SidecarEvent = {
              type: 'tool',
              data: parsed.data,
              ts: typeof (parsed as { ts?: unknown }).ts === 'number' ? (parsed as { ts: number }).ts : Date.now(),
            }
            if (onEvent) onEvent(ev)
            else this.emitEvent(ev)
          } else if (parsed.type === 'done') {
            const replyText = fullReply || (typeof parsed.data?.reply === 'string' ? parsed.data.reply : '')
            finish({ ok: true, reply: replyText })
          } else if (parsed.type === 'error') {
            const err = typeof parsed.data?.error === 'string' ? parsed.data.error : "KALKI couldn't answer that."
            finish({ ok: false, reply: '', error: err })
          } else if (parsed.type === 'stopped') {
            finish({ ok: false, reply: '', error: 'cancelled' })
          }
        })
        sock.addEventListener('error', () => {
          if (!opened && !settled) {
            settled = true
            cleanup()
            reject(new Error('ws_voice_unavailable'))
          } else {
            finish({ ok: false, reply: '', error: 'Voice socket error.' })
          }
        })
        sock.addEventListener('close', () => {
          if (!settled) {
            if (!opened) {
              settled = true
              cleanup()
              reject(new Error('ws_voice_unavailable'))
            } else {
              finish({ ok: !!fullReply, reply: fullReply, error: fullReply ? undefined : 'Voice stream closed.' })
            }
          }
        })
      })
    } catch {
      const res = await this.request('POST', '/api/chat', { ...body, stream: false })
      const data = (res.data && typeof res.data === 'object' ? res.data : {}) as { reply?: string; error?: string }
      const reply = typeof data.reply === 'string' ? data.reply : ''
      if (!res.ok || !reply) return { ok: false, reply: '', error: data.error || `HTTP ${res.status}` }
      return { ok: true, reply }
    }
  }
}
