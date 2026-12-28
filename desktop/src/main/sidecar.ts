/**
 * Starts KALKI's private Python service and talks to it for the renderer.
 *
 * The renderer never sees the API token and never makes cross-origin requests: every
 * call goes through here. Node's fetch sends no Origin header and a 127.0.0.1 Host, which
 * is exactly what the service's Host/Origin checks allow.
 *
 * The service chooses a loopback port and proves it belongs to this launch.
 */
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { createInterface } from 'node:readline'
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

export const CLOUD_SIGN_IN_REQUIRED = 'CLOUD_SIGN_IN_REQUIRED'

export class CloudSignInRequired extends Error {}

type VoiceResult = { ok: boolean; reply: string; error?: string; code?: string; source?: string }

const TOKEN_HEADER = 'X-KALKI-Token'
/** How long to keep waiting for an engine process that is still running but not answering yet. */
const SLOW_START_MAX_MS = 4 * 60_000

/** Where KALKI's Python app lives: the repo's app/ in development, resources/ when packaged. */
function appDir(): string {
  if (process.env.KALKI_APP_DIR) return resolve(process.env.KALKI_APP_DIR)
  if (app.isPackaged) return join(process.resourcesPath, 'sidecar')
  return resolve(app.getAppPath(), '..', 'app')
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export class Sidecar {
  private child: ChildProcess | null = null
  private listener: ChildProcess | null = null
  private token = ''
  private readonly dir = appDir()
  private launchNonce = ''
  private pendingPort = 0
  private listeners = new Set<(s: SidecarState) => void>()
  private eventListeners = new Set<(ev: SidecarEvent) => void>()
  private ws: WebSocket | null = null
  private wsTimer: ReturnType<typeof setTimeout> | null = null
  private liveWs: WebSocket | null = null
  private liveWsTimer: ReturnType<typeof setTimeout> | null = null
  private liveWsFrame: ((ev: SidecarEvent) => void) | null = null
  private liveWanted = false
  private wsStopped = false
  private wakeListenerWanted = false
  private autoRetried = false
  state: SidecarState = { phase: 'starting', port: 0, owned: false, detail: '' }

  get port(): number { return this.state.port }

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

  private async authenticateLaunch(port: number, nonce: string, token: string): Promise<boolean> {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
        signal: AbortSignal.timeout(1500), redirect: 'error',
      })
      if (!res.ok) return false
      const { launchProof } = await res.json() as { launchProof?: unknown }
      if (typeof launchProof !== 'string' || !/^[a-f0-9]{64}$/.test(launchProof)) return false
      const expected = createHmac('sha256', token).update(`${nonce}:${port}`).digest()
      return timingSafeEqual(expected, Buffer.from(launchProof, 'hex'))
    } catch {
      return false
    }
  }

  /** Same place server.py keeps it: KALKI_SANDBOX_DATA_DIR when set, else %APPDATA%\KALKI\data. */
  private readToken(): string {
    const sandbox = process.env.KALKI_SANDBOX_DATA_DIR?.trim()
    // Match Python expanduser even with a redirected HOME (e.g. isolated test profiles).
    const home = process.env.HOME || homedir()
    const root = process.platform === 'darwin'
      ? join(home, 'Library', 'Application Support')
      : process.platform === 'linux'
        ? process.env.XDG_DATA_HOME || join(home, '.local', 'share')
        : app.getPath('appData')
    const dataDir = sandbox ? resolve(sandbox) : join(root, 'KALKI', 'data')
    try {
      const value = readFileSync(join(dataDir, 'api_token.txt'), 'ascii').trim()
      return value.length >= 32 ? value : ''
    } catch {
      return ''
    }
  }

  /** A packaged EXE when there is one, otherwise the script with the repo's Python. */
  private command(exeName: string, script: string): [string, string[]] {
    const windows = process.platform === 'win32'
    const exe = join(this.dir, windows ? exeName : exeName.replace(/\.exe$/, ''))
    if (app.isPackaged || existsSync(exe)) return [exe, []]
    const venvPython = resolve(this.dir, '..', '.venv', windows ? 'Scripts/python.exe' : 'bin/python3')
    return [existsSync(venvPython) ? venvPython : windows ? 'python' : 'python3', [join(this.dir, script)]]
  }

  /** The microphone listener ("Hey KALKI"), ONLY started when explicitly enabled by the user. */
  private launchListener(): void {
    if (!this.wakeListenerWanted || this.listener) return
    const [command, args] = this.command('KALKI_Listener.exe', 'listener.py')
    const listener = spawn(command, args, {
      cwd: this.dir, windowsHide: true, stdio: 'ignore', env: { ...process.env, KALKI_PORT: String(this.port) },
    })
    this.listener = listener
    const cleanup = (): void => { if (this.listener === listener) this.listener = null }
    listener.once('exit', cleanup)
    listener.once('error', cleanup)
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

  private launch(): ChildProcess {
    const [command, args] = this.command('KALKI_Server.exe', 'server.py')
    this.launchNonce = randomBytes(32).toString('hex')
    this.pendingPort = 0
    const child = spawn(command, args, {
      cwd: this.dir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, KALKI_ELECTRON_HOST: '1', KALKI_PORT: '0', KALKI_LAUNCH_NONCE: this.launchNonce },
    })
    this.child = child
    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => {
      if (this.child !== child || this.pendingPort || line.length > 160 || !line.startsWith('{')) return
      try {
        const ready = JSON.parse(line) as { type?: unknown; port?: unknown }
        if (ready.type === 'kalki-sidecar-ready' && typeof ready.port === 'number' && Number.isInteger(ready.port) && ready.port > 0 && ready.port <= 65535) {
          this.pendingPort = ready.port
          if (process.env.KALKI_PREVIEW_DIAGNOSTICS === '1') {
            console.info('[kalki] engine listening, profile token present:', Boolean(this.readToken()))
          }
        }
      } catch { /* Startup logs can contain unrelated lines. */ }
    })
    const ended = (detail: string): void => {
      if (this.child !== child) return
      this.child = null
      const restartWake = this.wakeListenerWanted
      this.setWakeListener(false)
      this.wakeListenerWanted = restartWake
      this.token = ''
      this.pendingPort = 0
      if (!this.autoRetried) {
        this.autoRetried = true
        this.set({ phase: 'starting', port: 0, owned: false, detail: 'Restarting KALKI service…' })
        setTimeout(() => {
          if (this.state.phase === 'starting' && !this.child) void this.start()
        }, 1200)
        return
      }
      this.set({ phase: 'failed', port: 0, owned: false, detail })
    }
    child.once('exit', (code) => ended(`KALKI's service stopped (exit ${code}).`))
    child.once('error', () => ended("KALKI's service could not be launched."))
    this.set({ owned: true })
    return child
  }

  async restart(): Promise<SidecarState> {
    this.stop()
    this.autoRetried = true
    await this.start()
    return this.state
  }

  async start(): Promise<void> {
    if (this.child) return
    this.wsStopped = false
    this.set({ phase: 'starting', port: 0, detail: '' })
    const child = this.launch()
    const started = Date.now()
    let slowNoted = false
    // The first start after installing or updating can take a minute or more while Windows
    // (Defender, Smart App Control) checks the engine's files. While the engine process is still
    // running it's still starting: keep waiting instead of giving up at 45 s and staying stuck.
    while (this.child === child && Date.now() - started < SLOW_START_MAX_MS) {
      if (await this.becameReady()) return
      if (this.state.phase === 'failed' || this.state.phase === 'stopped') return
      if (!slowNoted && Date.now() - started > 20_000) {
        slowNoted = true
        this.set({ detail: 'The first start after installing takes a little longer.' })
      }
      await sleep(400)
    }
    if (this.child !== child || this.state.phase !== 'starting') return
    this.set({ phase: 'failed', detail: "KALKI's service didn't start in time." })
    this.watchForLateStart()
  }

  private async becameReady(): Promise<boolean> {
    const { child, pendingPort, launchNonce } = this
    if (!child || !pendingPort || !launchNonce) return false
    const token = this.readToken()
    if (!token || !(await this.authenticateLaunch(pendingPort, launchNonce, token)) || this.child !== child) return false
    this.token = token
    this.autoRetried = false
    this.set({ phase: 'ready', port: pendingPort, detail: '' })
    if (this.wakeListenerWanted && !this.listener) this.launchListener()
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

  /** Stop only the processes started by this desktop instance. */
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
    this.set({ phase: 'stopped', port: 0, owned: false })
    for (const proc of [this.listener, this.child]) {
      if (!proc?.pid) continue
      if (process.platform === 'win32') execFile('taskkill', ['/PID', String(proc.pid), '/T', '/F'], () => {})
      else proc.kill()
    }
    this.child = null
    this.listener = null
    this.token = ''
    this.launchNonce = ''
    this.pendingPort = 0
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
        redirect: 'error',
        signal: AbortSignal.timeout(method === 'GET' ? 15_000 : path === '/api/antivirus/scan/file' ? 135_000 : 120_000),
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
  async speakBytes(text: string, localOnly = false): Promise<ArrayBuffer | null> {
    if (this.state.phase !== 'ready' || !text.trim()) return null
    try {
      const res = await fetch(`${this.baseUrl}/api/voice/speak_raw`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ text: text.slice(0, 12_000), localOnly }),
        signal: AbortSignal.timeout(45_000),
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
    if (!res.ok) {
      const detail = await res.json().catch(() => null) as { code?: string; error?: string } | null
      if (detail?.code === CLOUD_SIGN_IN_REQUIRED) throw new CloudSignInRequired(detail.error)
      throw new Error(detail?.error || `HTTP ${res.status}`)
    }
    if (!res.body) throw new Error('No response from the local service.')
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
  ): Promise<VoiceResult> {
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
        const finish = (res: VoiceResult): void => {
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
            finish({ ok: true, reply: replyText, source: typeof parsed.data?.source === 'string' ? parsed.data.source : undefined })
          } else if (parsed.type === 'error') {
            const err = typeof parsed.data?.error === 'string' ? parsed.data.error : "KALKI couldn't answer that."
            finish({ ok: false, reply: '', error: err, code: typeof parsed.data?.code === 'string' ? parsed.data.code : undefined })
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
      const data = (res.data && typeof res.data === 'object' ? res.data : {}) as Partial<VoiceResult>
      const reply = typeof data.reply === 'string' ? data.reply : ''
      if (!res.ok || !reply) return { ok: false, reply: '', error: data.error || `HTTP ${res.status}`, code: data.code }
      return { ok: true, reply, source: data.source }
    }
  }

  connectLiveStream(onFrame: (ev: SidecarEvent) => void, attempt = 0): void {
    this.liveWanted = true
    this.liveWsFrame = onFrame
    if (this.liveWs && this.liveWs.readyState <= WebSocket.OPEN) return
    if (this.liveWsTimer) {
      clearTimeout(this.liveWsTimer)
      this.liveWsTimer = null
    }
    if (this.state.phase !== 'ready' || !this.token) return
    const url = `ws://127.0.0.1:${this.port}/ws/live?token=${encodeURIComponent(this.token)}`
    try {
      const sock = new WebSocket(url)
      this.liveWs = sock
      let nextAttempt = attempt
      sock.addEventListener('open', () => {
        nextAttempt = 0
      })
      sock.addEventListener('message', (msg) => {
        if (this.liveWs !== sock || !this.liveWanted) return
        try {
          const parsed = JSON.parse(String(msg.data)) as SidecarEvent
          if (parsed && typeof parsed.type === 'string') this.liveWsFrame?.(parsed)
        } catch {
          // ignore malformed frames
        }
      })
      const scheduleReconnect = (): void => {
        if (this.liveWs !== sock) return
        this.liveWs = null
        if (!this.liveWanted || this.wsStopped || this.state.phase !== 'ready' || this.liveWsTimer) return
        const delay = Math.min(3000, 350 * Math.pow(2, Math.min(nextAttempt, 3)))
        this.liveWsTimer = setTimeout(() => {
          this.liveWsTimer = null
          if (this.liveWanted && this.liveWsFrame) this.connectLiveStream(this.liveWsFrame, nextAttempt + 1)
        }, delay)
      }
      sock.addEventListener('close', scheduleReconnect)
      sock.addEventListener('error', scheduleReconnect)
    } catch {
      this.liveWs = null
    }
  }

  sendLiveFrame(msg: Record<string, unknown>): boolean {
    if (!this.liveWs || this.liveWs.readyState !== WebSocket.OPEN) return false
    try {
      this.liveWs.send(JSON.stringify(msg))
      return true
    } catch {
      return false
    }
  }

  disconnectLiveStream(): void {
    this.liveWanted = false
    this.liveWsFrame = null
    if (this.liveWsTimer) {
      clearTimeout(this.liveWsTimer)
      this.liveWsTimer = null
    }
    const s = this.liveWs
    this.liveWs = null
    if (s) {
      try { s.close() } catch { /* ignore */ }
    }
  }
}
