/** Types for what the preload script exposes, and small helpers over it. */

export interface SidecarState {
  phase: 'starting' | 'ready' | 'failed' | 'stopped'
  port: number
  owned: boolean
  detail: string
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  data: T
}

export interface ToolCard {
  tool: string
  label: string
  status: 'done' | 'waiting' | 'refused' | 'failed'
  detail: string
}

export interface ChatFrame {
  id: string
  payload: { token?: string; done?: boolean; model?: string; tool?: ToolCard }
}

export interface ChatEnd {
  id: string
  error?: string
  stopped?: boolean
}

export interface TalkKey {
  kind: 'mouse' | 'key'
  code: number
  label: string
}

export interface Prefs {
  onboarded: boolean
  talkKey: TalkKey | null
  petVisible: boolean
  petDocked: boolean
  petPosition: { x: number; y: number } | null
  notchMode: 'always' | 'hover' | 'off'
  launchAtLogin: boolean
  sounds: boolean
  hotkeyAvailable?: boolean
}

/** What the voice engine (in the notch page) is doing. Shared with every window. */
export interface VoiceState {
  phase: 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error'
  level: number
  heard: string
  reply: string
  error: string
}

export interface Rect { x: number; y: number; width: number; height: number }

interface KalkiBridge {
  platform: string
  sidecar(): Promise<SidecarState>
  onSidecar(fn: (s: SidecarState) => void): () => void
  get<T = Record<string, unknown>>(path: string): Promise<ApiResult<T>>
  post<T = Record<string, unknown>>(path: string, body?: unknown): Promise<ApiResult<T>>
  chat: {
    start(id: string, body: unknown): Promise<boolean>
    stop(id: string): Promise<boolean>
    onFrame(fn: (f: ChatFrame) => void): () => void
    onEnd(fn: (e: ChatEnd) => void): () => void
  }
  openClassic(route?: string): Promise<boolean>
  showMain(route?: string): Promise<boolean>
  onRoute(fn: (route: string) => void): () => void
  prefs: {
    get(): Promise<Prefs>
    set(patch: Partial<Prefs>): Promise<Prefs>
    onChange(fn: (p: Prefs) => void): () => void
    captureKey(): Promise<TalkKey | null>
    cancelCapture(): Promise<boolean>
  }
  onIdle(fn: (seconds: number) => void): () => void
  overlay: { hit(hit: boolean): void; focus(want: boolean): void }
  notch: { open(open: boolean): void; onCursorOut(fn: () => void): () => void }
  pet: {
    moveTo(x: number, y: number): void
    position(): Promise<{ x: number; y: number; area: Rect } | null>
    savePosition(): void
    menu(): void
    onboarded(): void
    dock(): void
    undock(): void
    pullOut(): void
    onCarry(fn: (c: { carrying: boolean; vx: number }) => void): () => void
    onUndocked(fn: () => void): () => void
  }
  voice: {
    report(state: VoiceState): void
    toggle(): void
    onState(fn: (s: VoiceState) => void): () => void
    onPttDown(fn: () => void): () => void
    onPttUp(fn: () => void): () => void
    onToggle(fn: () => void): () => void
  }
}

declare global {
  interface Window {
    kalki: KalkiBridge
  }
}

export const kalki = (): KalkiBridge => window.kalki

export function uid(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export const IDLE_VOICE: VoiceState = { phase: 'idle', level: 0, heard: '', reply: '', error: '' }

let hitLocked = false

/** While dragging, the window must keep the mouse even if the cursor leaves the pet. */
export function lockOverlayHit(on: boolean): void {
  hitLocked = on
  if (on) kalki().overlay.hit(true)
}

/** Keep an overlay window click-through except over elements marked data-hit. */
export function trackOverlayHits(): () => void {
  let last = false
  const onMove = (e: MouseEvent): void => {
    if (hitLocked) { last = true; return }
    const el = document.elementFromPoint(e.clientX, e.clientY)
    const hit = !!el?.closest('[data-hit]')
    if (hit !== last) {
      last = hit
      kalki().overlay.hit(hit)
    }
  }
  const onLeave = (): void => {
    if (last && !hitLocked) {
      last = false
      kalki().overlay.hit(false)
    }
  }
  window.addEventListener('mousemove', onMove)
  document.addEventListener('mouseleave', onLeave)
  return () => {
    window.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseleave', onLeave)
  }
}
