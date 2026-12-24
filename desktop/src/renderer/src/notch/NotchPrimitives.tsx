/**
 * Shared types, primitives, color tint sampler, waveform, and tile catalog for the Notch.
 */
import { useEffect, useState, type ReactNode } from 'react'
import type { GuideState, SidecarState, VoiceState } from '@/lib/bridge'
import type { Status } from '@/state/store'
import type { SceneId } from '../../../shared/theme'

export interface NowPlaying {
  status: string
  title: string
  artist: string
  thumbnail: string | null
  source: string
  appId?: string
  mediaKind?: 'audio' | 'video' | 'cinema' | 'unknown'
  confidence?: 'high' | 'medium' | 'low'
  position?: number
  duration?: number
}

export interface LyricRow {
  t: number
  line: string
}

export interface ApprovalItem {
  id: string
  description: string
}

export interface TaskItem {
  id: string
  text: string
  done?: boolean
}

export interface AlertItem {
  id: string
  ts?: number
  kind?: string
  severity?: string
  title?: string
  message?: string
  acknowledged?: boolean
  dismissed?: boolean
}

export interface QuickSys {
  volume?: { supported?: boolean; level?: number | null; muted?: boolean | null }
  brightness?: { supported?: boolean; level?: number | null; reason?: string }
  radios?: { bluetoothOn?: boolean | null }
  wifi?: { ssid?: string }
  battery?: { present?: boolean; percent?: number; plugged?: boolean }
}

export const DEFAULT_TILES = ['talk', 'music', 'focus', 'modes', 'next', 'pc']

export const NOTCH_TILE_CATALOG: Array<{ id: string; label: string; desc: string }> = [
  { id: 'chat', label: 'AI Chat', desc: 'Quick chat & last reply' },
  { id: 'talk', label: 'Voice Assistant', desc: 'Hold/tap to speak' },
  { id: 'music', label: 'Music', desc: 'Playback & track info' },
  { id: 'pc', label: 'System Performance', desc: 'CPU & RAM telemetry' },
  { id: 'screen', label: 'Screen Analysis', desc: 'Inspect active screen' },
  { id: 'clipboard', label: 'Clipboard', desc: 'Latest copied text' },
  { id: 'shelf', label: 'File Shelf', desc: 'Park files, drag them out' },
  { id: 'toggles', label: 'Quick Toggles', desc: 'Volume, brightness, Bluetooth, battery' },
  { id: 'notifications', label: 'Notifications', desc: 'Alerts & approvals' },
  { id: 'tasks', label: 'Tasks', desc: 'Open planner items' },
  { id: 'modes', label: 'Quick Actions', desc: 'Modes & routines' },
  { id: 'shortcuts', label: 'Custom Shortcuts', desc: 'Pinned routes & links' },
  { id: 'focus', label: 'Focus Timer', desc: '25m focus sprint' },
  { id: 'next', label: 'Next Up', desc: 'Upcoming calendar event' },
]

/** The live scene applyTheme set on this window ('' for none), kept current as it changes. */
export function useRootScene(): SceneId {
  const read = () => (document.documentElement.dataset.scene ?? '') as SceneId
  const [scene, setScene] = useState<SceneId>(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setScene(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-scene'] })
    setScene(read())
    return () => mo.disconnect()
  }, [])
  return scene
}

export function Waveform({
  level,
  phase = 'listening',
  bars = 10,
  live = true,
}: {
  level: number
  phase?: VoiceState['phase']
  bars?: number
  live?: boolean
}) {
  const phaseClass = phase === 'speaking'
    ? 'is-speaking'
    : phase === 'thinking' || phase === 'transcribing'
      ? 'is-thinking'
      : phase === 'error'
        ? 'is-error'
        : 'is-listening'
  const amp = live ? Math.min(1, Math.max(0.08, level)) : 0.15
  return (
    <div className={`notch-waveform ${phaseClass}`} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const arc = Math.sin(((i + 0.8) / (bars + 0.6)) * Math.PI)
        const ripple = i % 2 === 0 ? 1 : 0.68
        const scale = phase === 'error'
          ? 0.2
          : Math.min(1, Math.max(0.18, 0.2 + amp * arc * ripple * 0.85))
        return (
          <span
            key={i}
            className="notch-waveform-bar"
            style={{ '--bar-y': scale.toFixed(3), '--bar-delay': `${i * -85}ms` } as React.CSSProperties}
          />
        )
      })}
    </div>
  )
}

export function Tile({ children, className = '', onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  const base = `notch-tile relative flex min-h-0 flex-col overflow-hidden rounded-[12px] p-2 text-left ${className}`
  return onClick
    ? <button type="button" aria-label={label} onClick={onClick} className={`${base} notch-tile-press`}>{children}</button>
    : <div className={base}>{children}</div>
}

export function Chip({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`grid size-4.5 shrink-0 place-items-center rounded-md ${tone}`}>{children}</span>
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="n-faint text-[9.5px] font-medium uppercase tracking-[0.11em]">{children}</span>
}

export function IconButton({ label, onClick, children, active = false, badge = 0 }: { label: string; onClick: () => void; children: ReactNode; active?: boolean; badge?: number }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`notch-icon relative grid size-6.5 place-items-center rounded-full ${active ? 'n-pill-active' : 'n-pill'}`}>
      {children}
      {badge > 0 && (
        <span key={badge} className="notch-badge n-dot-accent absolute -right-0.5 -top-0.5 grid size-3.5 place-items-center rounded-full text-[8.5px] font-bold text-[var(--n-on-accent)]">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  )
}

export function voiceWords(v: VoiceState): string {
  switch (v.phase) {
    case 'listening': return 'Listening'
    case 'transcribing': return 'Hearing you'
    case 'thinking': return 'Thinking'
    case 'speaking': return 'Speaking'
    case 'error': return v.error
    default: return ''
  }
}

export function computeNotchBadge(p: {
  sidecarPhase: SidecarState['phase']
  ready: boolean
  pendingApprovals?: number
  watchingScreen: string | null
  live: boolean
  voice: VoiceState
}): { text: string; dot: string; tone: string } {
  let badge = {
    text: p.sidecarPhase === 'starting' ? 'Starting' : 'Offline',
    dot: p.sidecarPhase === 'starting' ? 'n-dot-accent is-live' : 'n-dot-dng',
    tone: p.sidecarPhase === 'starting' ? 'n-accent-text' : 'text-[var(--n-dng)]',
  }
  if (p.ready) badge = { text: 'Ready', dot: 'n-dot-ok', tone: 'text-[var(--n-ok)]' }
  if (p.ready && p.pendingApprovals) badge = { text: `${p.pendingApprovals} waiting`, dot: 'n-dot-accent is-live', tone: 'n-accent-text' }
  if (p.watchingScreen) badge = { text: 'Watching screen', dot: 'n-dot-dusk is-live', tone: 'text-[var(--n-dusk)]' }
  if (p.live && p.voice.phase !== 'error') badge = { text: voiceWords(p.voice), dot: 'n-dot-accent-soft is-live', tone: 'n-accent-text' }
  return badge
}

export function computeRestSize(p: {
  showRibbon: boolean
  guideActive: boolean
  hasUndo: boolean
  hasBurst: boolean
  sceneOn: boolean
  focusActive: boolean
  hasTimer: boolean
  showMediaPill: boolean
  docked: boolean
  isHoverGhost: boolean
}): { width: number; height: number } {
  if (p.showRibbon) return { width: 312, height: 26 }
  if (p.guideActive) return { width: 256, height: 24 }
  if (p.hasUndo) return { width: 260, height: 26 }
  if (p.hasBurst) return { width: 248, height: 24 }
  if (p.sceneOn) return { width: 256, height: 28 }
  if (p.focusActive) return { width: 236, height: 28 }
  if (p.hasTimer && !p.showMediaPill) return { width: 200, height: 28 }
  if (p.docked) return { width: 156, height: 24 }
  if (p.isHoverGhost) return { width: 112, height: 6 }
  if (p.showMediaPill) return { width: 274, height: 30 }
  return { width: 84, height: 12 }
}

export function computeVoicePhaseClass(voice: VoiceState, showRibbon: boolean): string {
  if (voice.phase === 'listening') return 'is-listening'
  if (voice.phase === 'thinking' || voice.phase === 'transcribing') return 'is-thinking'
  if (voice.phase === 'error') return 'is-error'
  return showRibbon ? 'is-speaking' : ''
}

export function isNotchCinemaQuiet(
  cinemaQuietEnabled: boolean | undefined,
  status: Status | null,
  media: NowPlaying | null,
): boolean {
  return Boolean(
    cinemaQuietEnabled !== false &&
      (status?.quietActive || (media?.status === 'Playing' && media?.mediaKind === 'cinema' && media?.confidence !== 'low')),
  )
}

export type { GuideState }

const SOURCE_TINT: Array<[string, string]> = [
  ['spotify', '132 205 150'],
  ['apple', '240 128 140'],
  ['youtube', '236 112 98'],
]
const artTintCache = new Map<string, string>()

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    const a = s * Math.min(l, 1 - l)
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return [f(0), f(8), f(4)]
}

/** A legible accent ("r g b") sampled from the album art, kept warm-bright for a dark shell. */
function sampleArtTint(src: string): Promise<string | null> {
  const cached = artTintCache.get(src)
  if (cached) return Promise.resolve(cached)
  return new Promise((resolve) => {
    const img = new Image()
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = 20
        c.height = 20
        const ctx = c.getContext('2d', { willReadFrequently: true })
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, 20, 20)
        const px = ctx.getImageData(0, 0, 20, 20).data
        let r = 0, g = 0, b = 0, wsum = 0
        for (let i = 0; i < px.length; i += 4) {
          const max = Math.max(px[i], px[i + 1], px[i + 2])
          const min = Math.min(px[i], px[i + 1], px[i + 2])
          const w = 0.15 + (max - min) / 255
          r += px[i] * w; g += px[i + 1] * w; b += px[i + 2] * w; wsum += w
        }
        if (!wsum) return resolve(null)
        const [h, s] = rgbToHsl(r / wsum, g / wsum, b / wsum)
        const tint = hslToRgb(h, Math.min(0.78, Math.max(0.42, s * 1.25)), 0.66).join(' ')
        artTintCache.set(src, tint)
        resolve(tint)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export function useArtTint(thumbnail: string | null | undefined, source: string): string | null {
  const fallback = SOURCE_TINT.find(([key]) => source.includes(key))?.[1] ?? null
  const [tint, setTint] = useState<string | null>(null)
  useEffect(() => {
    setTint(thumbnail ? artTintCache.get(thumbnail) ?? null : null)
    if (!thumbnail) return
    let alive = true
    void sampleArtTint(thumbnail).then((t) => { if (alive) setTint(t) })
    return () => { alive = false }
  }, [thumbnail])
  return tint ?? fallback
}

export function formatSeconds(s: number): string {
  const sec = String(Math.floor(s % 60)).padStart(2, '0')
  if (s >= 3600) return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${sec}`
  return `${Math.floor(s / 60)}:${sec}`
}
