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

export interface ChatFrame {
  id: string
  payload: { token?: string; done?: boolean; model?: string; tool?: ToolCard }
}

export interface ChatEnd {
  id: string
  error?: string
  stopped?: boolean
}

export interface ToolCard {
  tool: string
  label: string
  status: 'done' | 'waiting' | 'refused' | 'failed'
  detail: string
}

interface KalkiBridge {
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
  platform: string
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
