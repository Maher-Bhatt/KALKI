/**
 * The Dynamic Island Notch & Quick Access Command Centre:
 * - Slim floating pill at rest with synced voice ribbon, music status & sleeping pet dock
 * - Expanded Bento command panel supporting 12 customizable tiles + Focus & Next Up
 * - Add/remove/reorder tiles, edit custom shortcuts, switch Notch vs Desktop mode & restore defaults
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AppSceneArt, SCENE_MS, type AppSceneData } from './AppScenes'
import {
  AppWindow, ArrowLeft, BatteryCharging, BatteryMedium, Bluetooth, BluetoothOff, Wifi, WifiOff, AudioLines, Bell, CalendarDays, Check, CheckSquare, Clipboard,
  Cpu, Eye, EyeOff, File as FileIcon, Film, Folder, Flame, Gamepad2, GraduationCap, LayoutGrid, Link2, MessageSquare,
  Mic, MicOff, MonitorOff, MousePointerClick, MoveLeft, MoveRight, Pause, Play, Plus,
  RotateCcw, RotateCw, Undo2, ScanEye, SkipBack, SkipForward, SlidersHorizontal, Sparkles,
  Square, Sun, Timer, Trash2, Volume2, VolumeX, X, Zap,
} from 'lucide-react'
import { FixButton } from '@/components/FixButton'
import { IDLE_VOICE, kalki, trackOverlayHits, type ClipEntry, type GuideState, type Prefs, type ShelfItem, type VoiceState } from '@/lib/bridge'
import { computeFocusRemainingSec, startStore, useStore } from '@/state/store'
import { ask, startVoiceEngine } from '@/audio/voiceEngine'
import { play, setQuietMode, setSoundsEnabled } from '@/audio/sfx'
import { Bolt } from '@/pet/Bolt'
import './notch.css'

interface NowPlaying {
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
interface LyricRow { t: number; line: string }
interface ApprovalItem { id: string; description: string }
interface TaskItem { id: string; text: string; done?: boolean }
interface AlertItem {
  id: string
  ts?: number
  kind?: string
  severity?: string
  title?: string
  message?: string
  acknowledged?: boolean
}

const CLOSE_DELAY_MS = 320
const POST_REPLY_HOLD_MS = 3400
const PANEL = { width: 556, height: 424 }
const DEFAULT_TILES = ['talk', 'music', 'focus', 'modes', 'next', 'pc']

const TILE_SPANS: Record<string, number> = {
  music: 6,
  shortcuts: 6,
  modes: 4,
  screen: 4,
  clipboard: 4,
  shelf: 4,
  toggles: 4,
  pc: 4,
}

function computeDeckHeight(tiles: string[]): number {
  let rows = 1
  let usedCols = 0
  for (const id of tiles) {
    const span = TILE_SPANS[id] ?? 3
    if (usedCols + span > 12) {
      rows++
      usedCols = span
    } else {
      usedCols += span
    }
  }
  // Must match the deck: rows are 88px (70px past six tiles) with 6px gaps, under a ~56px header.
  // The old 78px-per-row guess was short, so a third row (the Clipboard tile) got cut off.
  const rowH = tiles.length > 6 ? 70 : 88
  return Math.min(PANEL.height, Math.max(228, 64 + rows * rowH + (rows - 1) * 6))
}

interface QuickSys {
  volume?: { supported?: boolean; level?: number | null; muted?: boolean | null }
  brightness?: { supported?: boolean; level?: number | null; reason?: string }
  radios?: { bluetoothOn?: boolean | null }
  wifi?: { ssid?: string }
  battery?: { present?: boolean; percent?: number; plugged?: boolean }
}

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

function Waveform({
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

function Tile({ children, className = '', onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  const base = `notch-tile relative flex min-h-0 flex-col overflow-hidden rounded-[12px] p-2 text-left ${className}`
  return onClick
    ? <button type="button" aria-label={label} onClick={onClick} className={`${base} notch-tile-press`}>{children}</button>
    : <div className={base}>{children}</div>
}

function Chip({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`grid size-4.5 shrink-0 place-items-center rounded-md ${tone}`}>{children}</span>
}

function Label({ children }: { children: ReactNode }) {
  return <span className="text-[9.5px] font-medium uppercase tracking-[0.11em] text-white/45">{children}</span>
}

function IconButton({ label, onClick, children, active = false, badge = 0 }: { label: string; onClick: () => void; children: ReactNode; active?: boolean; badge?: number }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`notch-icon relative grid size-6.5 place-items-center rounded-full ${active ? 'bg-white/16 text-white' : 'bg-white/6 text-white/65 hover:bg-white/12 hover:text-white'}`}>
      {children}
      {badge > 0 && (
        <span key={badge} className="notch-badge absolute -right-0.5 -top-0.5 grid size-3.5 place-items-center rounded-full bg-[#f3b968] text-[8.5px] font-bold text-[#140f08]">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  )
}

function voiceWords(v: VoiceState): string {
  switch (v.phase) {
    case 'listening': return 'Listening'
    case 'transcribing': return 'Hearing you'
    case 'thinking': return 'Thinking'
    case 'speaking': return 'Speaking'
    case 'error': return v.error
    default: return ''
  }
}

/** Golden-hour gold, used when there's no artwork to borrow a colour from. */
const GOLD_RGB = '243 185 104'
const SOURCE_TINT: Array<[string, string]> = [
  ['spotify', '132 205 150'],
  ['apple', '240 128 140'],
  ['youtube', '236 112 98'],
]
const artTintCache = new Map<string, string>()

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
          const w = 0.15 + (max - min) / 255 // favour colourful pixels over greys
          r += px[i] * w; g += px[i + 1] * w; b += px[i + 2] * w; wsum += w
        }
        if (!wsum) return resolve(null)
        const [h, s] = rgbToHsl(r / wsum, g / wsum, b / wsum)
        const tint = hslToRgb(h, Math.min(0.78, Math.max(0.42, s * 1.25)), 0.66).join(' ')
        artTintCache.set(src, tint)
        resolve(tint)
      } catch {
        resolve(null) // cross-origin artwork can't be read; fall back to gold
      }
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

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

function useArtTint(thumbnail: string | null | undefined, source: string): string {
  const fallback = SOURCE_TINT.find(([key]) => source.includes(key))?.[1] ?? GOLD_RGB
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

function formatSeconds(s: number): string {
  const sec = String(Math.floor(s % 60)).padStart(2, '0')
  if (s >= 3600) return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${sec}`
  return `${Math.floor(s / 60)}:${sec}`
}

export function NotchWindow() {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const wasOpen = useRef(false)
  const [tab, setTab] = useState<'grid' | 'chat' | 'approvals'>('grid')
  const [customizing, setCustomizing] = useState(false)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [clipText, setClipText] = useState('')
  const [clips, setClips] = useState<ClipEntry[]>([])
  const [copiedId, setCopiedId] = useState('')
  useEffect(() => {
    const api = kalki().clipHistory
    if (!api) return
    void api.list().then(setClips).catch(() => undefined)
    return api.onChange(setClips)
  }, [])
  const copyClip = (id: string) => {
    void kalki().clipHistory?.copy(id).then((ok) => {
      if (!ok) return
      setCopiedId(id)
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? '' : cur)), 1200)
    })
  }
  // Undo chip: right after KALKI changes something (volume, an app it closed, a setting...).
  const [undoOffer, setUndoOffer] = useState<{ id: string; action: string; until: number } | null>(null)
  useEffect(() => {
    if (!undoOffer) return
    const t = setTimeout(() => setUndoOffer(null), Math.max(0, undoOffer.until - Date.now()))
    return () => clearTimeout(t)
  }, [undoOffer])
  const [undoNote, setUndoNote] = useState('')
  const undoNow = async (id: string) => {
    setUndoOffer(null)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/undo', { id }).catch(() => null)
    setUndoNote(r?.ok && r.data?.ok !== false ? 'Undone' : (r?.data?.error || "Couldn't undo that"))
    window.setTimeout(() => setUndoNote(''), 2200)
  }
  // First-minute tour: captions in the pill, and the panel opens once to show the real tiles.
  // While it runs, greetings don't take over the pill and the open panel isn't auto-closed.
  const touringRef = useRef(false)
  const tourOpenRef = useRef(false)
  useEffect(() => {
    return kalki().tour?.onStep(({ step, text }) => {
      touringRef.current = step !== 'done'
      if (normalizeTimer.current) { clearTimeout(normalizeTimer.current); normalizeTimer.current = null }
      if (step === 'notch-open') {
        setTab('grid')
        tourOpenRef.current = true
        setOpen(true)
        window.setTimeout(() => {
          tourOpenRef.current = false
          if (!hoveringRef.current) setOpen(false)
        }, 3600)
        return
      }
      if (step === 'done') { setReplyRibbon(''); return }
      if (text) { setOpen(false); setReplyRibbon(text) }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // File shelf: drop files on the notch to park them, drag them back out into any app.
  const [shelf, setShelf] = useState<ShelfItem[]>([])
  const [fileDrag, setFileDrag] = useState(false)
  useEffect(() => {
    void kalki().shelf?.list().then(setShelf).catch(() => undefined)
  }, [open])
  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
    let depth = 0
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setFileDrag(true)
      setOpen(true)
    }
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setFileDrag(false)
    }
    // Never let a stray drop navigate the notch window to the file.
    const onOver = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const onDrop = (e: DragEvent) => { e.preventDefault(); depth = 0; setFileDrag(false) }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])
  const dropOnShelf = (e: React.DragEvent) => {
    e.preventDefault()
    setFileDrag(false)
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length) void kalki().shelf?.add(files).then(setShelf).catch(() => undefined)
  }
  // Quick toggles: read once each time the panel opens (only if the tile is shown), and after a change.
  const [sys, setSys] = useState<QuickSys | null>(null)
  const [sysBusy, setSysBusy] = useState('')
  const loadSys = () => {
    void kalki().get<QuickSys>('/api/system/capabilities').then((r) => { if (r.ok && r.data) setSys(r.data) }).catch(() => undefined)
  }
  const sysAction = async (key: string, path: string, body: Record<string, unknown>) => {
    if (sysBusy) return
    setSysBusy(key)
    try { await kalki().post(path, body) } catch { /* the reload shows the real state */ }
    setSysBusy('')
    loadSys()
  }
  const [question, setQuestion] = useState('')
  const [newShortLabel, setNewShortLabel] = useState('')
  const [newShortTarget, setNewShortTarget] = useState('')
  const [burst, setBurst] = useState<{ text: string; count: number } | null>(null)
  // A short intro when you switch to a known app (main/appScene.ts picks it).
  const [scene, setScene] = useState<AppSceneData | null>(null)
  const [beat, setBeat] = useState<{ period: number; delay: number; at: number } | null>(null)
  useEffect(() => {
    if (!beat) return
    const t = window.setTimeout(() => setBeat(null), 6000) // tempo reports stop when the music does
    return () => window.clearTimeout(t)
  }, [beat])
  // A scene that arrives while the pill is busy (a caption, Undo, the open panel) is dropped, not queued.
  const sceneBlockedRef = useRef(false)
  useEffect(() => kalki().onAppScene?.((s) => { if (!touringRef.current && !sceneBlockedRef.current) setScene(s) }), [])
  useEffect(() => {
    if (!scene) return
    const t = window.setTimeout(() => setScene(null), SCENE_MS)
    return () => window.clearTimeout(t)
  }, [scene])
  const [watchingScreen, setWatchingScreen] = useState<string | null>(null)
  const [guide, setGuide] = useState<GuideState>({ active: false })
  const [replyRibbon, setReplyRibbon] = useState('')
  const [activeMode, setActiveMode] = useState<string | null>(null)
  const [restarting, setRestarting] = useState(false)
  const [focusSec, setFocusSec] = useState(0)
  const [clock, setClock] = useState(() => Date.now())
  const [lyricRows, setLyricRows] = useState<LyricRow[]>([])
  const [seekDraft, setSeekDraft] = useState<number | null>(null)
  // Scroll on the music pill changes only the playing app's volume; shown briefly in the pill.
  const [appVol, setAppVol] = useState<{ text: string; until: number } | null>(null)
  const wheelSteps = useRef(0)
  const wheelTimer = useRef<number | null>(null)
  const mediaAt = useRef(Date.now())
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastBurstAt = useRef(0)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const normalizeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceWasActive = useRef(false)
  const hoveringRef = useRef(false)
  const cinemaQuietRef = useRef(false)
  const prefsRef = useRef<Prefs | null>(null)
  const status = useStore((s) => s.status)
  const sidecar = useStore((s) => s.sidecar)
  const focusServerOffsetSec = useStore((s) => s.focusServerOffsetSec)
  const startFocus = useStore((s) => s.startFocus)
  const pauseFocus = useStore((s) => s.pauseFocus)
  const resumeFocus = useStore((s) => s.resumeFocus)
  const extendFocus = useStore((s) => s.extendFocus)
  const stopFocus = useStore((s) => s.stopFocus)
  const refreshUnreadAlerts = useStore((s) => s.refreshUnreadAlerts)
  const unreadAlertsCount = useStore((s) => s.unreadAlertsCount)

  const scheduleNormalize = (textToHold: string) => {
    setReplyRibbon(textToHold)
    if (normalizeTimer.current) clearTimeout(normalizeTimer.current)
    normalizeTimer.current = setTimeout(() => {
      normalizeTimer.current = null
      setReplyRibbon('')
      if (!hoveringRef.current && document.activeElement?.tagName !== 'INPUT') {
        setOpen(false)
      }
    }, POST_REPLY_HOLD_MS)
  }

  useEffect(() => {
    const activeVoice = voice.phase !== 'idle' && voice.phase !== 'error'
    if (activeVoice) {
      voiceWasActive.current = true
      if (normalizeTimer.current) {
        clearTimeout(normalizeTimer.current)
        normalizeTimer.current = null
      }
      if (voice.reply) setReplyRibbon(voice.reply)
      return
    }
    if (!voiceWasActive.current && voice.phase !== 'error') return
    voiceWasActive.current = false
    const finalLine = voice.phase === 'error' ? (voice.error || 'Voice error') : (voice.reply || replyRibbon)
    scheduleNormalize(finalLine)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.phase, voice.reply, voice.error])

  useEffect(() => () => {
    if (normalizeTimer.current) clearTimeout(normalizeTimer.current)
  }, [])

  const cinemaQuiet = Boolean(
    prefs?.cinemaQuietEnabled !== false &&
      (status?.quietActive ||
        (media?.status === 'Playing' && media?.mediaKind === 'cinema' && media?.confidence !== 'low')),
  )
  cinemaQuietRef.current = cinemaQuiet

  useEffect(() => {
    setQuietMode(cinemaQuiet || Boolean(status?.quietActive))
  }, [cinemaQuiet, status?.quietActive])

  const focusObj = status?.focus
  useEffect(() => {
    const syncRemaining = () => {
      setFocusSec(computeFocusRemainingSec(focusObj, focusServerOffsetSec))
    }
    syncRemaining()
    if (!focusObj?.active || focusObj?.paused) return
    const id = setInterval(syncRemaining, 500)
    return () => clearInterval(id)
  }, [
    focusObj,
    focusObj?.active,
    focusObj?.paused,
    focusObj?.endsAt,
    focusObj?.pauseRemainingSec,
    focusObj?.remainingSec,
    focusServerOffsetSec,
  ])

  useEffect(() => {
    document.documentElement.classList.add('overlay')
    startStore()
    startVoiceEngine()
    const k = kalki()
    const applyLowEnd = (p: Prefs) => {
      document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false'
    }
    k.prefs.get().then((p) => { prefsRef.current = p; setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offPrefs = k.prefs.onChange((p) => { prefsRef.current = p; setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offVoice = k.voice.onState(setVoice)
    const offHits = trackOverlayHits()
    const offGuide = k.guide?.onState(setGuide) ?? (() => {})
    void k.guide?.getState().then((g) => { if (g) setGuide(g) })
    const offPreview = k.notch.onPreview(({ open: wantOpen, tab: wantTab }) => {
      if (wantTab) setTab(wantTab)
      setOpen(wantOpen)
    })
    const offEvents = k.events.on((ev) => {
      if (ev.type === 'greeting' && ev.data && typeof ev.data === 'object') {
        const g = ev.data as { text?: string }
        if (g.text && !touringRef.current) scheduleNormalize(g.text)
        return
      }
      if (ev.type === 'screen_watch' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { active?: boolean; window?: string }
        setWatchingScreen(d.active ? (d.window || 'Screen') : null)
        return
      }
      if (ev.type === 'beat' && ev.data && typeof ev.data === 'object') {
        // Live tempo from the sidecar (beat.py): the equalizer hits on the real beat.
        const d = ev.data as { bpm?: number; beatAt?: number }
        const bpm = Number(d.bpm) || 0
        if (bpm >= 50 && bpm <= 220) {
          const period = 60 / bpm
          const since = Math.max(0, (Date.now() - (Number(d.beatAt) || Date.now())) / 1000)
          setBeat({ period, delay: -(since % period), at: Date.now() })
        } else {
          setBeat(null)
        }
        return
      }
      if (ev.type === 'music' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as {
          action?: string
          status?: string
          title?: string
          artist?: string
          thumbnail?: string | null
          source?: string
          appId?: string
          mediaKind?: 'audio' | 'video' | 'cinema' | 'unknown'
          confidence?: 'high' | 'medium' | 'low'
          position?: number
          duration?: number
        }
        const st =
          d.action === 'pause' || d.action === 'stop'
            ? 'Paused'
            : d.action === 'play'
              ? 'Playing'
              : (d.status || 'NoMedia')
        setMedia((prev) => ({
          status: st,
          title: d.title !== undefined ? d.title : (prev?.title || ''),
          artist: d.artist !== undefined ? d.artist : (prev?.artist || ''),
          thumbnail: d.thumbnail !== undefined ? d.thumbnail : (prev?.thumbnail ?? null),
          source: d.source !== undefined ? d.source : (prev?.source || ''),
          appId: d.appId !== undefined ? d.appId : prev?.appId,
          mediaKind: d.mediaKind !== undefined ? d.mediaKind : prev?.mediaKind,
          confidence: d.confidence !== undefined ? d.confidence : prev?.confidence,
          // Pushed updates carry the timeline too, so the seek bar and lyrics stay in step without polling.
          position: d.position !== undefined ? d.position : (d.title === undefined || d.title === prev?.title ? prev?.position : 0),
          duration: d.duration !== undefined ? d.duration : (d.title === undefined || d.title === prev?.title ? prev?.duration : 0),
        }))
        mediaAt.current = Date.now()
        return
      }
      let msg = ''
      if (ev.type === 'undo_offer' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { id?: string; action?: string; until?: number }
        if (d.id && d.action) setUndoOffer({ id: String(d.id), action: String(d.action), until: Number(d.until) || Date.now() + 15000 })
      } else if (ev.type === 'undo_done' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { id?: string }
        setUndoOffer((cur) => (cur && cur.id === d.id ? null : cur))
      }
      if (ev.type === 'approvals' && ev.data && typeof ev.data === 'object') {
        const cnt = Number((ev.data as { count?: unknown }).count ?? 0)
        if (cnt > 0) msg = cnt === 1 ? '1 approval waiting' : `${cnt} approvals waiting`
      } else if (ev.type === 'focus_nudge' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { app?: unknown; message?: unknown; text?: unknown; title?: unknown }
        msg = String(d.message || d.text || d.title || (d.app ? `Focus nudge · ${d.app}` : 'Stay locked in'))
      } else if ((ev.type === 'alert' || ev.type === 'reminder') && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { title?: unknown; text?: unknown; message?: unknown }
        msg = String(d.title || d.text || d.message || 'New notice')
        if (ev.type === 'alert' && prefsRef.current?.sounds !== false && !cinemaQuietRef.current) {
          play('tick')
        }
      }
      // Every screen capture shows, even in cinema quiet: you should always see when KALKI looks.
      const screenShot = ev.type === 'screen_capture' && !!ev.data && typeof ev.data === 'object'
      if (screenShot) msg = `Screen captured · ${String((ev.data as { reason?: unknown }).reason || 'on request')}`
      if (!msg || (cinemaQuietRef.current && !screenShot)) return
      const now = Date.now()
      const within6s = now - lastBurstAt.current < 6000
      lastBurstAt.current = now
      setBurst((prev) => within6s && prev ? { text: msg, count: prev.count + 1 } : { text: msg, count: 1 })
      if (burstTimer.current) clearTimeout(burstTimer.current)
      burstTimer.current = setTimeout(() => setBurst(null), 4500)
    })
    return () => { offPrefs(); offVoice(); offHits(); offGuide(); offPreview(); offEvents() }
  }, [])

  useEffect(() => {
    // Folding back up uses a no-bounce curve so the pill never dips below its resting size.
    if (open) {
      wasOpen.current = true
      setClosing(false)
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    setClosing(true)
    const t = setTimeout(() => setClosing(false), 420)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) {
      setCustomizing(false)
      return
    }
    void kalki().clipboard?.read().then((txt) => setClipText(String(txt || '').trim())).catch(() => undefined)
    return kalki().notch.onCursorOut(() => leave())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (sidecar.phase !== 'ready') return
    let stop = false
    const load = async () => {
      const [mRes, aRes, tRes, alRes] = await Promise.all([
        kalki().get<NowPlaying>('/api/media/now_json'),
        open ? kalki().post<{ pending?: ApprovalItem[] }>('/api/approvals/list', {}) : Promise.resolve({ ok: false, data: {} as { pending?: ApprovalItem[] } }),
        open ? kalki().post<{ tasks?: TaskItem[] }>('/api/tasks/list', {}) : Promise.resolve({ ok: false, data: {} as { tasks?: TaskItem[] } }),
        open ? kalki().get<{ alerts?: AlertItem[] }>('/api/alerts/list?limit=50') : Promise.resolve({ ok: false, data: null as { alerts?: AlertItem[] } | null }),
      ])
      if (!stop && mRes.ok) { mediaAt.current = Date.now(); setMedia(mRes.data) }
      if (!stop && aRes.ok && Array.isArray(aRes.data?.pending)) setApprovals(aRes.data.pending)
      if (!stop && tRes.ok && Array.isArray(tRes.data?.tasks)) setTasks(tRes.data.tasks.filter((t) => !t.done))
      if (!stop && alRes.ok && Array.isArray(alRes.data?.alerts)) {
        setAlerts(alRes.data.alerts)
        useStore.getState().setUnreadAlertsCount(alRes.data.alerts.filter((a) => !a.acknowledged).length)
      }
    }
    void load()
    // Closed, now-playing arrives as pushed 'music' events; this slow poll is only a safety net.
    const id = setInterval(load, open ? 2200 : 30_000)
    return () => { stop = true; clearInterval(id) }
  }, [open, sidecar.phase, status?.pendingApprovals])

  const enter = () => {
    hoveringRef.current = true
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = null
    setOpen(true)
  }
  const leave = () => {
    hoveringRef.current = false
    if (closeTimer.current) return
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      if (hoveringRef.current || tourOpenRef.current || document.activeElement?.tagName === 'INPUT') return
      setOpen(false)
    }, CLOSE_DELAY_MS)
  }

  const live = voice.phase !== 'idle' && voice.phase !== 'error'
  useEffect(() => {
    if (!replyRibbon || live) return
    const failsafe = setTimeout(() => {
      setReplyRibbon('')
      if (!hoveringRef.current && document.activeElement?.tagName !== 'INPUT') setOpen(false)
    }, 4500)
    return () => clearTimeout(failsafe)
  }, [replyRibbon, live])

  const ready = sidecar.phase === 'ready' && !!status
  const docked = !!prefs?.petDocked
  const hoverOnly = prefs?.notchMode === 'hover'
  const talkLabel = prefs?.talkKey ? `Hold ${prefs.talkKey.label}` : 'Click to talk'

  // Status colours come from the golden-hour set: sage = fine, gold = waiting, dusk = watching, coral = down.
  let badge = { text: sidecar.phase === 'starting' ? 'Starting' : 'Offline', dot: sidecar.phase === 'starting' ? 'bg-[#f3b968] text-[#f3b968] is-live' : 'bg-[#e5735f]', tone: sidecar.phase === 'starting' ? 'text-[#f6cf96]' : 'text-[#f2a596]' }
  if (ready) badge = { text: 'Ready', dot: 'bg-[#94d3a8]', tone: 'text-[#b5e2c2]' }
  if (ready && status.pendingApprovals) badge = { text: `${status.pendingApprovals} waiting`, dot: 'bg-[#f3b968] text-[#f3b968] is-live', tone: 'text-[#f6cf96]' }
  if (watchingScreen) badge = { text: 'Watching screen', dot: 'bg-[#b9a5e8] text-[#b9a5e8] is-live', tone: 'text-[#d2c5f2]' }
  if (live && voice.phase !== 'error') badge = { text: voiceWords(voice), dot: 'bg-[#ffe6bf] text-[#ffe6bf] is-live', tone: 'text-[#ffe6bf]' }

  const micMuted = !!(status?.listenerPaused || status?.listenerMicMuted)
  const focus = status?.focus
  const nextEvent = status?.todayEvents?.[0]
  const playing = media && media.status !== 'NoMedia' && !!media.title && media.title !== 'Nothing playing'

  const allowedSet = new Set(NOTCH_TILE_CATALOG.map((t) => t.id))
  const savedTiles = Array.from(new Set((prefs?.notchDeckTiles ?? []).filter((id) => allowedSet.has(id))))
  const baseTiles = savedTiles.length ? savedTiles : [...DEFAULT_TILES]
  // The shelf shows up by itself while files are dragged in or parked, even if it isn't pinned.
  const visibleTiles = (fileDrag || shelf.length > 0) && !baseTiles.includes('shelf') ? [...baseTiles, 'shelf'].slice(-12) : baseTiles
  const togglesShown = visibleTiles.includes('toggles')
  useEffect(() => {
    if (open && togglesShown && sidecar.phase === 'ready') loadSys()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, togglesShown, sidecar.phase])
  const pendingCount = approvals.length || status?.pendingApprovals || 0
  const unackedAlerts = open && alerts.length > 0 ? alerts.filter((a) => !a.acknowledged).length : unreadAlertsCount
  const customShortcuts = prefs?.notchCustomShortcuts ?? []

  const toggleDeckTile = (id: string) => {
    const next = visibleTiles.includes(id) ? visibleTiles.filter((t) => t !== id) : [...visibleTiles, id].slice(0, 12)
    if (next.length === 0) return
    void kalki().prefs.set({ notchDeckTiles: next }).then(setPrefs)
  }

  const moveTile = (id: string, dir: -1 | 1) => {
    const idx = visibleTiles.indexOf(id)
    if (idx < 0) return
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= visibleTiles.length) return
    const copy = [...visibleTiles]
    ;[copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]]
    void kalki().prefs.set({ notchDeckTiles: copy }).then(setPrefs)
  }

  const restoreDefaultLayout = () => {
    play('tick')
    void kalki().prefs.set({ notchDeckTiles: [...DEFAULT_TILES] }).then(setPrefs)
  }

  const addShortcut = () => {
    const label = newShortLabel.trim()
    const target = newShortTarget.trim()
    if (!label || !target) return
    const next = [...customShortcuts, { label, target }].slice(0, 8)
    setNewShortLabel('')
    setNewShortTarget('')
    void kalki().prefs.set({ notchCustomShortcuts: next }).then(setPrefs)
  }

  const removeShortcut = (idx: number) => {
    const next = customShortcuts.filter((_, i) => i !== idx)
    void kalki().prefs.set({ notchCustomShortcuts: next }).then(setPrefs)
  }

  const triggerShortcut = (target: string) => {
    play('tick')
    if (target.startsWith('route:')) {
      void kalki().showMain(target.slice('route:'.length))
    } else if (/^https?:\/\//i.test(target)) {
      void kalki().openExternal?.(target)
    } else {
      void ask(target)
      setTab('chat')
    }
  }

  const decideApproval = async (id: string, decision: 'approve' | 'deny') => {
    await kalki().post('/api/approvals/decide', { id, decision })
    setApprovals((cur) => cur.filter((a) => a.id !== id))
  }

  const ackAlert = async (id: string) => {
    if (prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
    await kalki().post('/api/alerts/ack', { id })
    setAlerts((cur) => cur.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)))
    void refreshUnreadAlerts()
  }

  const dismissAlert = async (id: string) => {
    if (prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
    await kalki().post('/api/alerts/dismiss', { id })
    setAlerts((cur) => cur.filter((a) => a.id !== id))
    void refreshUnreadAlerts()
  }

  const triggerMode = async (mode: string) => {
    setActiveMode(mode)
    const r = await kalki().post<{ ok?: boolean }>('/api/workflow', { mode })
    if (r.ok) scheduleNormalize(`Activated ${mode}`)
    setTimeout(() => setActiveMode(null), 1600)
  }

  const send = () => {
    const q = question.trim()
    if (!q) return
    setQuestion('')
    void ask(q)
  }

  const handleRestartService = async () => {
    if (restarting || !kalki().sidecarRestart) return
    setRestarting(true)
    await kalki().sidecarRestart?.().catch(() => undefined)
    setRestarting(false)
  }

  const refreshMedia = () => void kalki().get<NowPlaying>('/api/media/now_json').then((r) => { if (r.ok) { mediaAt.current = Date.now(); setMedia(r.data) } })
  const commitSeek = (to: number) => {
    setSeekDraft(null)
    void kalki().post<{ ok?: boolean; error?: string }>('/api/media/seek', { position: Math.round(to) }).then((r) => {
      if (r.ok && r.data?.ok) refreshMedia()
      else scheduleNormalize(r.data?.error || "This player doesn't allow seeking.")
    })
  }

  const onMusicWheel = (e: React.WheelEvent) => {
    if (!isMusicPlaying || e.deltaY === 0) return
    wheelSteps.current += e.deltaY < 0 ? 4 : -4
    if (wheelTimer.current) return
    wheelTimer.current = window.setTimeout(() => {
      const step = Math.max(-40, Math.min(40, wheelSteps.current))
      wheelSteps.current = 0
      wheelTimer.current = null
      void kalki().post<{ ok?: boolean; app?: string; volume?: number; error?: string }>('/api/media/app_volume', { step }).then((r) => {
        const d = r.data
        const text = r.ok && d?.ok ? `${media?.source || d.app || 'Volume'} · ${d.volume}%` : (d?.error || "Couldn't change the volume")
        setAppVol({ text, until: Date.now() + 1400 })
      })
    }, 120)
  }
  useEffect(() => () => { if (wheelTimer.current) window.clearTimeout(wheelTimer.current) }, [])
  useEffect(() => {
    if (!appVol) return
    const t = window.setTimeout(() => setAppVol(null), Math.max(0, appVol.until - Date.now()))
    return () => window.clearTimeout(t)
  }, [appVol])

  const isMusicPlaying = media?.status === 'Playing' && !!media.title && media.title !== 'Nothing playing'
  const duration = Math.max(0, Number(media?.duration) || 0)
  const elapsed = media?.status === 'Playing' ? (clock - mediaAt.current) / 1000 : 0
  const position = Math.min(duration || Infinity, Math.max(0, (Number(media?.position) || 0) + elapsed))
  const canSeek = isMusicPlaying && duration > 1 && media?.mediaKind !== 'cinema'
  let lyricLine = ''
  for (const row of lyricRows) { if (row.t <= position + 0.25) lyricLine = row.line; else break }
  const showRibbon = live || !!replyRibbon
  const hasTimer = !!status?.timers?.length
  const sceneBlocked = open || showRibbon || guide.active || !!undoOffer || !!undoNote || !!burst
  sceneBlockedRef.current = sceneBlocked
  const sceneOn = !!scene && !sceneBlocked
  const isHoverGhost = hoverOnly && !open && !showRibbon && !guide.active && !docked && !status?.focus?.active && !hasTimer && !sceneOn
  const rest = showRibbon
    ? { width: 312, height: 26 }
    : guide.active
      ? { width: 256, height: 24 }
      : undoOffer || undoNote
        ? { width: 260, height: 26 }
      : burst
        ? { width: 248, height: 24 }
      : sceneOn
        ? { width: 256, height: 28 }
        : status?.focus?.active
          ? { width: 236, height: 28 }
          : hasTimer && !isMusicPlaying
            ? { width: 200, height: 28 }
          : docked
            ? { width: 156, height: 24 }
            : isHoverGhost
              ? { width: 112, height: 6 }
              : isMusicPlaying
                ? { width: 274, height: 30 }
                : playing
                  ? { width: 204, height: 24 }
                  : { width: 84, height: 12 }
  const openHeight =
    tab === 'chat' || tab === 'approvals' || customizing
      ? (guide.active ? 326 : 272)
      : guide.active
        ? Math.min(PANEL.height, computeDeckHeight(visibleTiles) + 52)
        : computeDeckHeight(visibleTiles)
  const size = open ? { width: PANEL.width, height: openHeight } : rest

  // The position ticks locally between polls so the bar and lyrics move smoothly; timers tick each second.
  const nextTimer = status?.timers?.[0]
  useEffect(() => {
    if (!isMusicPlaying && !nextTimer) return
    const id = setInterval(() => setClock(Date.now()), isMusicPlaying ? (open ? 250 : 500) : 1000)
    return () => clearInterval(id)
  }, [isMusicPlaying, open, nextTimer])
  const timerLeft = nextTimer ? Math.max(0, Math.ceil((nextTimer.endsAt - clock) / 1000)) : 0
  const timerText = nextTimer ? `${formatSeconds(timerLeft)}${nextTimer.label ? ` · ${nextTimer.label}` : ''}` : ''

  const lyricsOn = prefs?.lyrics !== false
  const lyricKey = isMusicPlaying && lyricsOn && media?.mediaKind !== 'cinema' && media?.mediaKind !== 'video'
    ? `${media?.title}\u0000${media?.artist}` : ''
  useEffect(() => {
    setLyricRows([])
    if (!lyricKey || !media) return
    let alive = true
    const q = new URLSearchParams({ title: media.title, artist: media.artist || '', duration: String(Math.round(Number(media.duration) || 0)) })
    void kalki().get<{ synced?: LyricRow[] }>(`/api/media/lyrics?${q}`).then((r) => {
      if (alive && r.ok && Array.isArray(r.data?.synced)) setLyricRows(r.data.synced)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lyricKey])

  useEffect(() => {
    kalki().notch.open(open ? { open: true, width: PANEL.width, height: openHeight } : { open: false })
  }, [open, openHeight])
  const mediaSrcLow = (media?.source || '').toLowerCase()
  const artTint = useArtTint(media?.thumbnail, mediaSrcLow)
  const mediaSrcClass = isMusicPlaying && !open && media?.mediaKind === 'cinema' ? 'is-cinema' : ''
  if (prefs?.notchMode === 'off') return null

  const renderTile = (id: string) => {
    switch (id) {
      case 'talk':
        return (
          <Tile key="talk" label="Talk to KALKI" onClick={() => kalki().voice.toggle()} className="notch-talk col-span-3 items-center justify-center gap-0.5 text-[#1a120a]">
            {live ? <Waveform level={voice.level} phase={voice.phase} bars={10} /> : <AudioLines size={16} />}
            <span className="text-[12px] font-semibold leading-tight">{live && voice.phase !== 'error' ? voiceWords(voice) : 'Talk'}</span>
            <span className="truncate text-[9.5px] opacity-75">{talkLabel}</span>
          </Tile>
        )
      case 'chat':
        return (
          <Tile key="chat" label="Open AI Chat" onClick={() => setTab('chat')} className="col-span-3 justify-between">
            <div className="flex items-center justify-between">
              <Label>AI Chat</Label>
              <Chip tone="bg-[#f3b968]/16 text-[#f6cf96]"><MessageSquare size={10} /></Chip>
            </div>
            <p className="m-0 line-clamp-2 text-[10.5px] leading-3.5 text-white/80">
              {voice.reply || replyRibbon || 'Ask a question or run an action…'}
            </p>
          </Tile>
        )
      case 'music':
        return (
          <Tile key="music" className="col-span-6 justify-center">
            {media?.thumbnail && <img src={media.thumbnail} alt="" className={`notch-ambient-art pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-20 blur-xl ${isMusicPlaying ? 'notch-art-ambient' : ''}`} />}
            <div className="relative flex items-center gap-2" onWheel={onMusicWheel} title={isMusicPlaying ? "Scroll to change this app's volume" : undefined}>
              {media?.thumbnail
                ? (
                  <div className={`notch-disc size-8 shrink-0 ${media?.mediaKind !== 'cinema' ? `notch-art-spin ${isMusicPlaying ? '' : 'is-paused'}` : 'rounded-lg'}`}>
                    <img src={media.thumbnail} alt="" className="size-full object-cover" />
                  </div>
                )
                : <div className={`grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#3a2a1e] to-[#1d1511] text-white/75 ring-1 ring-white/15 ${isMusicPlaying && media?.mediaKind !== 'cinema' ? 'notch-art-spin' : ''}`}><Play size={12} /></div>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <Label>{media?.source || 'Now playing'}</Label>
                  {isMusicPlaying && media?.mediaKind !== 'cinema' && (
                    <span
                      className="notch-eq notch-eq-5"
                      aria-hidden="true"
                    >
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                    </span>
                  )}
                </div>
                <p key={media?.title || 'none'} className="notch-track-enter m-0 truncate text-[12px] font-semibold leading-tight text-white">{playing ? media.title : 'Nothing playing'}</p>
                {appVol
                  ? <p role="status" className="m-0 truncate font-mono text-[10.5px] leading-tight text-[#ffe6bf]">{appVol.text}</p>
                  : lyricLine
                  ? <p key={lyricLine} className="notch-lyric m-0 truncate text-[10.5px] italic leading-tight text-[#ffe6bf]/90">{lyricLine}</p>
                  : <p className="m-0 truncate text-[10.5px] leading-tight text-white/55">{playing ? (media.artist || 'Ready') : 'Open Music or hit Play'}</p>}
              </div>
              <div className="relative flex shrink-0 items-center gap-0.5">
                <IconButton label="Previous" onClick={() => void kalki().post('/api/media/prev', {}).then(refreshMedia)}><SkipBack size={10} /></IconButton>
                <IconButton label={media?.status === 'Playing' ? 'Pause' : 'Play'} active
                  onClick={() => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : (playing ? '/api/media/play' : '/api/music/play'), playing ? {} : { query: 'upbeat music' }).then(refreshMedia)}>
                  {media?.status === 'Playing' ? <Pause size={10} /> : <Play size={10} />}
                </IconButton>
                <IconButton label="Next" onClick={() => void kalki().post('/api/media/next', {}).then(refreshMedia)}><SkipForward size={10} /></IconButton>
              </div>
            </div>
            {canSeek ? (
              <div className="relative mt-1.5 flex items-center gap-1.5 font-mono text-[8.5px] tabular-nums text-white/50">
                <span className="w-7 text-right">{formatSeconds(seekDraft ?? position)}</span>
                <input
                  type="range"
                  aria-label="Seek"
                  className="notch-seek min-w-0 flex-1"
                  min={0}
                  max={Math.round(duration)}
                  step={1}
                  value={Math.round(seekDraft ?? position)}
                  style={{ '--fill': `${((seekDraft ?? position) / duration) * 100}%` } as React.CSSProperties}
                  onChange={(e) => setSeekDraft(Number(e.target.value))}
                  onPointerUp={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
                  onKeyUp={(e) => { if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') commitSeek(Number((e.target as HTMLInputElement).value)) }}
                />
                <span className="w-7">{formatSeconds(duration)}</span>
              </div>
            ) : isMusicPlaying && media?.mediaKind !== 'cinema' && (
              <div className="notch-wave-line mt-1.5" aria-hidden="true" />
            )}
          </Tile>
        )
      case 'focus':
        return (
          <Tile key="focus" className="col-span-3 justify-between">
            <div className="flex items-center justify-between gap-1">
              <Label>
                {focus?.active
                  ? focus.paused
                    ? 'Paused'
                    : focus.mode === 'pomodoro'
                      ? `C${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}`
                      : 'Focus'
                  : 'focus'}
              </Label>
              <Chip tone="bg-[#ec9651]/18 text-[#f4b783]"><Timer size={10} /></Chip>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!focus?.active) void startFocus(25)
                else if (focus.paused) void resumeFocus()
                else void pauseFocus()
              }}
              title={focus?.active ? (focus.paused ? 'Resume focus' : 'Pause focus') : 'Start 25m focus'}
              className="text-left font-mono text-[15px] font-semibold leading-none tabular-nums text-white hover:text-[#ffe6bf]"
            >
              {focus?.active ? formatSeconds(focusSec) : '25:00'}
            </button>
            <div className="flex items-center gap-1">
              {focus?.active ? (
                <>
                  <button
                    type="button"
                    onClick={() => void (focus.paused ? resumeFocus() : pauseFocus())}
                    className="rounded bg-white/12 px-1.5 py-0.5 text-[9px] font-medium text-white hover:bg-white/20"
                  >
                    {focus.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void extendFocus(5)}
                    className="rounded bg-white/8 px-1.5 py-0.5 text-[9px] font-medium text-white/80 hover:bg-white/16 hover:text-white"
                  >
                    +5m
                  </button>
                  <button
                    type="button"
                    onClick={() => void stopFocus()}
                    className="ml-auto rounded bg-[#e5735f]/22 px-1.5 py-0.5 text-[9px] font-medium text-[#f2a596] hover:bg-[#e5735f]/32"
                  >
                    Stop
                  </button>
                </>
              ) : (
                [15, 25, 45].map((m) => (
                  <button key={m} type="button" onClick={() => void startFocus(m)}
                    className="rounded bg-white/8 px-1.5 py-0.5 text-[9px] font-medium text-white/75 hover:bg-white/16 hover:text-white">
                    {m}m
                  </button>
                ))
              )}
            </div>
          </Tile>
        )
      case 'modes':
        return (
          <Tile key="modes" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Quick Actions</Label>
              <Chip tone="bg-[#f3b968]/16 text-[#f6cf96]"><Zap size={10} /></Chip>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {[
                { id: 'study mode', name: 'Study', Icon: GraduationCap },
                { id: 'gaming mode', name: 'Gaming', Icon: Gamepad2 },
                { id: 'focus mode', name: 'Focus', Icon: Flame },
                { id: 'morning routine', name: 'Morning', Icon: Sun },
              ].map(({ id: modeId, name, Icon }) => (
                <button key={modeId} type="button" onClick={() => void triggerMode(modeId)}
                  className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    activeMode === modeId ? 'bg-[#ffe6bf] text-[#1a120a]' : 'bg-white/7 text-white/80 hover:bg-white/14'
                  }`}>
                  <Icon size={10} className="shrink-0" />
                  <span className="truncate">{name}</span>
                </button>
              ))}
            </div>
          </Tile>
        )
      case 'screen':
        return (
          <Tile key="screen" label="Analyze screen" onClick={() => { setTab('chat'); void ask("What's on my screen right now?") }} className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Screen</Label>
              <Chip tone="bg-[#b9a5e8]/16 text-[#d2c5f2]"><ScanEye size={10} /></Chip>
            </div>
            <p className="m-0 truncate text-[11px] font-medium text-white">{watchingScreen || 'Screen ready'}</p>
            <span className="text-[9.5px] text-white/55">Tap to analyze active window</span>
          </Tile>
        )
      case 'clipboard': {
        const latest = clips[0]?.text || clipText
        return (
          <Tile key="clipboard" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>{clips.length > 1 ? `Clipboard · ${clips.length}` : 'Clipboard'}</Label>
              <button type="button" disabled={!latest} title="Ask KALKI about the latest copy" aria-label="Ask KALKI about the latest copy"
                onClick={() => { setTab('chat'); void ask(`Summarize or help with this clipboard text:\n\n${latest.slice(0, 600)}`) }}
                className="rounded bg-white/10 p-1 text-white/80 hover:bg-white/18 disabled:opacity-40"><Sparkles size={10} /></button>
            </div>
            {clips.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Recent copies, newest first. Click one to copy it again.">
                {clips.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => copyClip(c.id)} title={c.text.slice(0, 300)}
                      className="flex w-full items-center gap-1 rounded px-1 py-px text-left text-[10px] text-white/80 hover:bg-white/10">
                      <span className="min-w-0 flex-1 truncate">{c.text.replace(/\s+/g, ' ')}</span>
                      {copiedId === c.id && <span className="shrink-0 text-[9px] text-[#ffe6bf]/85" role="status">Copied</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 line-clamp-2 text-[10.5px] text-white/60">{clipText || 'Copy some text and it shows up here.'}</p>
            )}
          </Tile>
        )
      }
      case 'shelf':
        return (
          <Tile key="shelf" className={`col-span-4 justify-between ${fileDrag ? 'ring-1 ring-[#ffe6bf]/60' : ''}`}>
            <div className="flex h-full min-h-0 flex-col justify-between" onDragOver={(e) => e.preventDefault()} onDrop={dropOnShelf}>
              <div className="flex items-center justify-between">
                <Label>{shelf.length ? `Shelf · ${shelf.length}` : 'Shelf'}</Label>
                {shelf.length > 0 && (
                  <button type="button" title="Clear the shelf (files stay where they are)" aria-label="Clear the shelf"
                    onClick={() => void kalki().shelf?.clear().then(setShelf)}
                    className="rounded bg-white/10 p-1 text-white/80 hover:bg-white/18"><Trash2 size={10} /></button>
                )}
              </div>
              {shelf.length > 0 && !fileDrag ? (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Parked files. Drag one into any app; double-click to show it in Explorer.">
                  {shelf.slice(0, 3).map((f) => (
                    <li key={f.path} className="group flex items-center gap-1 rounded px-1 py-px hover:bg-white/10">
                      <span draggable title={f.path}
                        onDragStart={(e) => { e.preventDefault(); kalki().shelf?.drag(f.path) }}
                        onDoubleClick={() => void kalki().shelf?.reveal(f.path)}
                        className="flex min-w-0 flex-1 cursor-grab items-center gap-1 text-[10px] text-white/80">
                        {f.isDir ? <Folder size={10} className="shrink-0 text-[#f6cf96]" /> : <FileIcon size={10} className="shrink-0 text-white/55" />}
                        <span className="min-w-0 truncate">{f.name}</span>
                      </span>
                      <button type="button" aria-label={`Remove ${f.name} from the shelf`}
                        onClick={() => void kalki().shelf?.remove(f.path).then(setShelf)}
                        className="shrink-0 rounded p-px text-white/40 opacity-0 hover:text-white/80 group-hover:opacity-100 focus:opacity-100"><X size={9} /></button>
                    </li>
                  ))}
                  {shelf.length > 3 && <li className="px-1 text-[9px] text-white/45">+{shelf.length - 3} more</li>}
                </ul>
              ) : (
                <p className="m-0 text-[10.5px] text-white/60">{fileDrag ? 'Drop to park it here' : 'Drop files here, drag them out later.'}</p>
              )}
            </div>
          </Tile>
        )
      case 'toggles': {
        const vol = sys?.volume
        const bri = sys?.brightness
        const bt = sys?.radios?.bluetoothOn
        const bat = sys?.battery
        const btn = 'flex h-7 items-center justify-center rounded-lg text-white/85 transition-colors disabled:opacity-35'
        const on = 'bg-[#ffe6bf]/20 text-[#ffe6bf] hover:bg-[#ffe6bf]/28'
        const off = 'bg-white/8 hover:bg-white/14'
        return (
          <Tile key="toggles" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Quick toggles</Label>
              {bat?.present ? (
                <span className="flex items-center gap-0.5 font-mono text-[9.5px] text-white/70 tabular-nums" title={bat.plugged ? 'Plugged in' : 'On battery'}>
                  {bat.plugged ? <BatteryCharging size={11} className="text-[#94d3a8]" /> : <BatteryMedium size={11} />}{bat.percent}%
                </span>
              ) : sys?.wifi?.ssid ? (
                <span className="flex min-w-0 items-center gap-0.5 text-[9.5px] text-white/60" title={`Wi-Fi: ${sys.wifi.ssid}`}><Wifi size={10} /><span className="max-w-[70px] truncate">{sys.wifi.ssid}</span></span>
              ) : sys ? <WifiOff size={10} className="text-white/40" aria-label="No Wi-Fi connection" /> : null}
            </div>
            <div className="flex flex-col gap-1 py-0.5">
              {([
                ['Volume', vol?.muted ? 0 : vol?.level, vol?.muted ? 'Muted' : vol?.level != null ? `${vol.level}%` : '—'],
                ['Brightness', bri?.level, bri?.level != null ? `${bri.level}%` : bri?.supported === false ? 'n/a' : '—'],
              ] as const).map(([name, level, text]) => (
                <div key={name} className="flex items-center gap-1.5 text-[9.5px] text-white/65" title={`${name} ${text}`}>
                  <span className="w-[54px] shrink-0">{name}</span>
                  <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                    <span className="block h-full rounded-full bg-[#ffe6bf]/70 transition-[width] duration-300"
                      style={{ width: `${Math.max(0, Math.min(100, Number(level ?? 0)))}%` }} />
                  </span>
                  <span className="w-[30px] shrink-0 text-right font-mono tabular-nums text-white/75">{text}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              <button type="button" className={`${btn} ${vol?.muted ? on : off}`} disabled={!vol?.supported || !!sysBusy}
                aria-label={vol?.muted ? 'Unmute the PC' : 'Mute the PC'} aria-pressed={!!vol?.muted}
                title={vol?.level != null ? `Volume ${vol.level}%${vol.muted ? ' (muted)' : ''}` : 'Volume'}
                onClick={() => void sysAction('mute', '/api/system/volume', { muted: !vol?.muted })}>
                {vol?.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              </button>
              <button type="button" className={`${btn} ${off}`} disabled={!bri?.supported || !!sysBusy}
                aria-label="Brightness down" title={bri?.level != null ? `Brightness ${bri.level}%` : (bri?.reason || 'Brightness')}
                onClick={() => void sysAction('bri', '/api/system/brightness', { level: Math.max(0, (bri?.level ?? 50) - 10) })}>
                <Sun size={10} className="opacity-60" />
              </button>
              <button type="button" className={`${btn} ${off}`} disabled={!bri?.supported || !!sysBusy}
                aria-label="Brightness up" title={bri?.level != null ? `Brightness ${bri.level}%` : (bri?.reason || 'Brightness')}
                onClick={() => void sysAction('bri', '/api/system/brightness', { level: Math.min(100, (bri?.level ?? 50) + 10) })}>
                <Sun size={13} />
              </button>
              <button type="button" className={`${btn} ${bt ? on : off}`} disabled={bt == null || !!sysBusy}
                aria-label={bt ? 'Turn Bluetooth off' : 'Turn Bluetooth on'} aria-pressed={!!bt}
                title={bt == null ? 'Bluetooth not available' : `Bluetooth ${bt ? 'on' : 'off'}`}
                onClick={() => void sysAction('bt', '/api/system/bluetooth', { enabled: !bt })}>
                {bt === false ? <BluetoothOff size={12} /> : <Bluetooth size={12} />}
              </button>
            </div>
          </Tile>
        )
      }
      case 'notifications':
        return (
          <Tile key="notifications" label="Notifications" onClick={() => setTab('approvals')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Notifications</Label>
              <Chip tone={pendingCount + unackedAlerts > 0 ? 'bg-[#f3b968]/22 text-[#ffe6bf]' : 'bg-white/10 text-white/60'}><Bell size={10} /></Chip>
            </div>
            <p className="m-0 text-[11px] font-medium text-white">
              {pendingCount} approvals · {unackedAlerts} alerts
            </p>
            <span className="text-[9.5px] text-white/55">Tap to review queue</span>
          </Tile>
        )
      case 'tasks':
        return (
          <Tile key="tasks" label="Open Tasks" onClick={() => kalki().showMain('planner')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Tasks ({tasks.length})</Label>
              <Chip tone="bg-[#94d3a8]/16 text-[#b5e2c2]"><CheckSquare size={10} /></Chip>
            </div>
            <p className="m-0 line-clamp-2 text-[10.5px] leading-3.5 text-white/85">
              {tasks[0]?.text || 'No open tasks'}
            </p>
          </Tile>
        )
      case 'shortcuts':
        return (
          <Tile key="shortcuts" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Shortcuts</Label>
              <Chip tone="bg-white/12 text-white/80"><Link2 size={10} /></Chip>
            </div>
            <div className="flex flex-wrap gap-1">
              {customShortcuts.slice(0, 3).map((s, idx) => (
                <button key={`${s.label}-${idx}`} type="button" onClick={() => triggerShortcut(s.target)}
                  className="max-w-[95px] truncate rounded bg-white/9 px-1.5 py-0.5 text-[9.5px] text-white/85 hover:bg-white/18">
                  {s.label}
                </button>
              ))}
              {customShortcuts.length === 0 && <span className="text-[9.5px] text-white/45">Add in Customize</span>}
            </div>
          </Tile>
        )
      case 'next':
        return (
          <Tile key="next" label="Open Planner" onClick={() => kalki().showMain('planner')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between"><Label>next up</Label><Chip tone="bg-[#b9a5e8]/16 text-[#d2c5f2]"><CalendarDays size={10} /></Chip></div>
            {status?.gcalConfigured
              ? nextEvent
                ? <><p className="m-0 line-clamp-2 text-[11px] font-medium leading-3.5 text-white">{nextEvent.summary}</p><span className="truncate text-[9.5px] text-white/55">{nextEvent.when}</span></>
                : <p className="m-0 text-[11px] text-white/60">Clear schedule today</p>
              : <p className="m-0 text-[10.5px] leading-3.5 text-white/50">Connect calendar →</p>}
          </Tile>
        )
      case 'pc':
        return (
          <Tile key="pc" label="Open System & Security" onClick={() => kalki().showMain('system')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between"><Label>this pc</Label><Chip tone="bg-[#ec9651]/18 text-[#f4b783]"><Cpu size={10} /></Chip></div>
            <div className="space-y-1">
              {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([name, value]) => (
                <div key={name}>
                  <div className="flex justify-between font-mono text-[9.5px] leading-none text-white/80 tabular-nums">
                    <span>{name}</span>
                    <span>{value != null ? `${Math.round(value)}%` : '–'}</span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-white/10">
                    <div className="h-1 rounded-full bg-gradient-to-r from-[#ec9651] to-[#ffe6bf]" style={{ width: `${Math.min(100, value ?? 0)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Tile>
        )
      default:
        return null
    }
  }

  const focusActive = Boolean(focus?.active)
  const focusTotalSec = Math.max(1, (focus?.minutes || 25) * 60)
  const focusProgress = focusActive ? Math.min(1, Math.max(0, (focusTotalSec - focusSec) / focusTotalSec)) : 0
  const focusRingR = 6
  const focusRingCirc = 2 * Math.PI * focusRingR
  const voicePhaseClass =
    voice.phase === 'listening'
      ? 'is-listening'
      : voice.phase === 'thinking' || voice.phase === 'transcribing'
        ? 'is-thinking'
        : voice.phase === 'error'
          ? 'is-error'
          : showRibbon
            ? 'is-speaking'
            : ''
  const restKind = showRibbon ? 'ribbon' : guide.active ? 'guide' : undoOffer || undoNote ? 'undo' : burst ? 'burst' : sceneOn ? `scene:${scene?.name}` : focusActive ? 'focus'
    : nextTimer && !isMusicPlaying ? 'timer' : docked ? 'docked' : isMusicPlaying ? 'music' : playing ? 'paused' : 'idle'
  const focusPillClass = focusActive && !open && !showRibbon && !guide.active && !burst
    ? `is-focus ${focus?.paused ? 'is-paused' : ''}`
    : ''

  return (
    <div className={`notch-stage fixed inset-x-0 top-0 flex select-none ${prefs?.notchPositionMode === 'desktop' ? 'notch-stage-end justify-end pr-2' : 'justify-center'}`}>
      <div data-hit onMouseEnter={enter} onMouseLeave={leave} onWheel={open ? undefined : onMusicWheel} onClick={() => { if (!open) enter() }}
        className={`notch-shell ${open ? 'is-open' : ''} ${closing ? 'is-closing' : ''} ${guide.active ? 'is-guiding' : ''} ${voicePhaseClass} ${focusPillClass} ${isMusicPlaying && !open && !focusActive ? 'is-music' : ''} ${isMusicPlaying && beat ? 'is-beat-synced' : ''} ${mediaSrcClass} ${docked && !open && !focusActive ? 'is-docked' : ''} ${isHoverGhost ? 'is-ghost' : ''}`}
        style={{ '--art': artTint, '--beat': beat ? beat.period.toFixed(3) : '0.5', '--beat-delay': beat ? `${beat.delay.toFixed(3)}s` : '0s', '--voice-level': live ? Math.min(1, Math.max(0, voice.level)).toFixed(2) : '0', width: size.width, height: size.height, borderBottomLeftRadius: open ? 22 : (isMusicPlaying || focusActive ? 14 : 10), borderBottomRightRadius: open ? 22 : (isMusicPlaying || focusActive ? 14 : 10) } as React.CSSProperties}>
        <div className="notch-clip">
          <span className="notch-light" aria-hidden="true" />
          {/* At rest */}
          <div aria-hidden={open} className={`notch-face absolute inset-0 flex items-center justify-center gap-1.5 px-2.5 ${open ? 'is-hidden' : ''}`}>
            {/* Keyed by state so each change re-runs the blur-morph entrance. */}
            <div key={restKind} className="notch-morph flex w-full min-w-0 items-center justify-center gap-1.5">
            {showRibbon ? (
              <>
                {live
                  ? <Waveform level={voice.level} phase={voice.phase} bars={8} />
                  : <span className={`size-1.5 shrink-0 rounded-full ${voice.phase === 'error' ? 'bg-[#e5735f]' : 'bg-[#f3b968]'}`} aria-hidden="true" />}
                <span className="truncate text-[10.5px] font-medium text-white/90" role="status">
                  {replyRibbon || (voice.phase === 'speaking' && voice.reply ? voice.reply : voice.heard || voiceWords(voice))}
                </span>
              </>
            ) : guide.active ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="notch-guide-dot size-1.5 shrink-0 rounded-full bg-[#f3b968]" aria-hidden="true" />
                <span className="truncate text-[10.5px] font-medium text-[#ffe6bf]" role="status">
                  Step {guide.stepIndex ?? 1}{guide.targetLabel ? ` · ${guide.targetLabel}` : ' · Scanning…'}
                </span>
              </div>
            ) : undoOffer || undoNote ? (
              <div className="flex w-full min-w-0 items-center justify-between gap-2 px-0.5">
                <span className="flex min-w-0 items-center gap-1.5 truncate text-[10.5px] text-white/85" role="status">
                  <span className="size-1.5 shrink-0 rounded-full bg-[#94d3a8]" aria-hidden="true" />
                  <span className="truncate">{undoNote || undoOffer?.action}</span>
                </span>
                {undoOffer && !undoNote && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); void undoNow(undoOffer.id) }}
                    aria-label={`Undo: ${undoOffer.action}`}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-[#ffe6bf]/18 px-2 py-0.5 text-[10px] font-semibold text-[#ffe6bf] hover:bg-[#ffe6bf]/28">
                    <Undo2 size={10} /> Undo
                  </button>
                )}
              </div>
            ) : burst ? (
              <div key={`${burst.count}:${burst.text}`} className="notch-notice flex min-w-0 items-center gap-1.5">
                <span className="size-1.5 shrink-0 rounded-full bg-[#f3b968]" aria-hidden="true" />
                <span className="truncate text-[10.5px] text-[#f6cf96]" role="status">
                  {burst.count > 1 ? `${burst.count} notices · ${burst.text}` : burst.text}
                </span>
              </div>
            ) : sceneOn && scene ? (
              <AppSceneArt scene={scene} still={Boolean(prefs?.lowEndMode)} />
            ) : focusActive ? (
              <div className="flex w-full min-w-0 items-center justify-between gap-2 px-0.5" role="status">
                <div className="flex min-w-0 items-center gap-1.5">
                  <svg className="size-4 shrink-0 -rotate-90" viewBox="0 0 16 16" aria-hidden="true">
                    <circle cx="8" cy="8" r={focusRingR} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
                    <circle
                      className="notch-focus-progress"
                      cx="8"
                      cy="8"
                      r={focusRingR}
                      fill="none"
                      stroke={focus?.paused ? 'rgba(255,255,255,0.45)' : focus?.phase === 'break' ? '#94d3a8' : '#f3b968'}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={focusRingCirc}
                      strokeDashoffset={focusRingCirc * (1 - focusProgress)}
                    />
                  </svg>
                  <span className="truncate text-[10px] font-medium text-white/80">
                    {focus?.paused
                      ? 'Paused'
                      : focus?.mode === 'pomodoro'
                        ? `C${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}`
                        : focus?.label || 'Focus'}
                  </span>
                </div>
                <span className={`font-mono text-[11px] font-semibold tabular-nums ${focus?.paused ? 'text-white/60' : 'text-[#ffe6bf]'}`}>
                  {formatSeconds(focusSec)}
                </span>
              </div>
            ) : nextTimer && !isMusicPlaying ? (
              <div className="flex w-full min-w-0 items-center justify-between gap-2 px-0.5" role="timer" aria-label={`${nextTimer.label ? `${nextTimer.label} timer` : 'Timer'}, ${formatSeconds(timerLeft)} left`}>
                <div className="flex min-w-0 items-center gap-1.5">
                  <Timer size={12} className="shrink-0 text-[#f3b968]" aria-hidden="true" />
                  <span className="truncate text-[10px] font-medium text-white/80">{nextTimer.label || 'Timer'}</span>
                </div>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#ffe6bf]">{formatSeconds(timerLeft)}</span>
              </div>
            ) : docked ? (
              <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('petPop'); kalki().pet.pullOut() } }}
                title="Drag companion out"
                aria-label="Drag companion out of the notch"
                className="notch-dock-pet flex items-center gap-1.5 px-2">
                {!open && <Bolt pose="sleep" size={24} headOnly paused />}
                <span className="font-mono text-[9.5px] tracking-wider text-[#ffe6bf]/85">{prefs?.petName || 'Bolt'} · drag out</span>
              </button>
            ) : isMusicPlaying ? (
              <div className="flex w-full min-w-0 items-center gap-2 px-0.5">
                {media?.thumbnail
                  ? (
                    <div className={`notch-disc size-5 shrink-0 ${media?.mediaKind !== 'cinema' ? 'notch-art-spin' : ''}`}>
                      <img src={media.thumbnail} alt="" className="size-full object-cover" />
                    </div>
                  )
                  : <span className={`grid size-5 shrink-0 place-items-center rounded-full ring-1 ring-white/20 ${
                      media?.mediaKind === 'cinema' ? 'bg-[#211a15] text-[#f3b968]' : 'notch-art-spin text-[#1a120a]'
                    }`} style={media?.mediaKind === 'cinema' ? undefined : { background: `rgb(${artTint})` }} aria-hidden="true">
                      {media?.mediaKind === 'cinema' ? <Film size={9} /> : <Play size={8} fill="currentColor" />}
                    </span>}
                <div key={`${media.title}|${media.artist}`} className="notch-track-enter min-w-0 flex-1 leading-tight">
                  <p className="m-0 truncate text-[10.5px] font-medium text-[#f8efe2]">{media.title}</p>
                  <p className="m-0 truncate text-[8.5px] text-[#b3a796]">
                    {cinemaQuiet && media?.mediaKind === 'cinema'
                      ? `${media?.source || 'Cinema'} · Quiet`
                      : appVol?.text || (nextTimer ? `Timer ${timerText}` : '') || lyricLine || media.artist || media.source || 'Media'}
                  </p>
                </div>
                {media?.mediaKind !== 'cinema' && (
                  <span className="notch-eq-5" aria-hidden="true">
                    <span className="notch-eq-bar" />
                    <span className="notch-eq-bar" />
                    <span className="notch-eq-bar" />
                    <span className="notch-eq-bar" />
                    <span className="notch-eq-bar" />
                    <span className="notch-eq-bar" />
                  </span>
                )}
              </div>
            ) : playing ? (
              <div className="flex w-full min-w-0 items-center justify-center gap-1.5 px-1">
                <Pause size={9} className="shrink-0 text-white/50" aria-hidden="true" />
                <span className="truncate text-[10px] font-medium text-white/65">{media.title}</span>
              </div>
            ) : (
              <span className={`notch-status-dot size-1.5 rounded-full ${badge.dot}`} aria-label={badge.text} />
            )}
            </div>
          </div>

          {/* Open command deck */}
          <div
            aria-hidden={!open}
            inert={!open ? true : undefined}
            className={`notch-panel absolute top-0 flex flex-col px-3 pt-2.5 pb-2.5 ${open ? 'is-shown' : ''}`}
            style={{ width: PANEL.width, height: openHeight }}
          >
            <div className="mb-2 flex items-center gap-1">
              <span className={`inline-flex items-center gap-1 rounded-full bg-white/6 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${badge.tone}`}>
                <span className={`notch-status-dot size-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />{badge.text}
              </span>
              {sidecar.phase === 'failed' && (
                <button type="button" onClick={() => void handleRestartService()} disabled={restarting}
                  className="inline-flex items-center gap-1 rounded-full bg-[#e5735f]/20 px-2 py-0.5 text-[9.5px] font-medium text-[#f2a596] hover:bg-[#e5735f]/30">
                  <RotateCw size={9} className={restarting ? 'animate-spin' : ''} /> {restarting ? 'Restarting…' : 'Restart'}
                </button>
              )}
              <IconButton label="Open KALKI" onClick={() => kalki().showMain()}><AppWindow size={11} /></IconButton>
              {tab === 'grid' && (
                <IconButton label="Customize deck tiles" active={customizing} onClick={() => setCustomizing((c) => !c)}>
                  <SlidersHorizontal size={11} />
                </IconButton>
              )}
              {docked && open && (
                <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('petPop'); kalki().pet.pullOut() } }}
                  title="Drag companion out" className="flex h-6 items-center gap-1 overflow-hidden rounded-full bg-[#f3b968]/16 pl-1 pr-2 text-[10px] font-medium text-[#ffe6bf] hover:bg-[#f3b968]/26">
                  <Bolt pose="sleep" size={20} headOnly paused />Pop out
                </button>
              )}
              <div className="ml-auto flex items-center gap-1">
                {(voice.phase === 'speaking' || status?.speaking) && (
                  <IconButton label="Stop talking" onClick={() => void kalki().voice.stop()}><Square size={9} fill="currentColor" /></IconButton>
                )}
                <IconButton label={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'} active={!!prefs?.speechMuted}
                  onClick={() => void kalki().prefs.set({ speechMuted: !prefs?.speechMuted }).then(setPrefs)}>
                  {prefs?.speechMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                </IconButton>
                <IconButton label={prefs?.notchContentProtected ? 'Hidden from screen share (click to show)' : 'Hide notch from screen share'}
                  active={!!prefs?.notchContentProtected}
                  onClick={() => void kalki().prefs.set({ notchContentProtected: !prefs?.notchContentProtected }).then(setPrefs)}>
                  <MonitorOff size={11} />
                </IconButton>
                {status?.listenerOnline && (
                  <IconButton label={micMuted ? 'Resume wake listener' : 'Pause wake listener'} active={micMuted}
                    onClick={() => void kalki().post(micMuted ? '/api/listener/resume' : '/api/listener/pause', {})}>
                    {micMuted ? <MicOff size={11} /> : <Mic size={11} />}
                  </IconButton>
                )}
                <IconButton label={prefs?.petVisible ? 'Hide companion' : 'Show companion'} onClick={() => void kalki().prefs.set({ petVisible: !prefs?.petVisible, companionVisibility: prefs?.petVisible ? 'hidden' : 'always' })}>
                  {prefs?.petVisible ? <Eye size={11} /> : <EyeOff size={11} />}
                </IconButton>
                <IconButton label="Approvals & Alerts" badge={pendingCount + unackedAlerts} active={tab === 'approvals'}
                  onClick={() => { setCustomizing(false); setTab((t) => (t === 'approvals' ? 'grid' : 'approvals')) }}>
                  <Bell size={11} />
                </IconButton>
                <div className="flex rounded-full bg-white/6 p-0.5" role="tablist" aria-label="Notch view"
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault()
                      setCustomizing(false)
                      setTab((prev) => (prev === 'grid' ? 'chat' : 'grid'))
                    }
                  }}>
                  {([['grid', 'Tiles', LayoutGrid], ['chat', 'Chat', MessageSquare]] as const).map(([id, name, Icon]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} aria-label={name}
                      tabIndex={tab === id ? 0 : -1}
                      onClick={() => { setCustomizing(false); setTab(id) }}
                      className={`grid size-5.5 place-items-center rounded-full ${tab === id ? 'bg-white/16 text-white' : 'text-white/50 hover:text-white/80'}`}><Icon size={11} /></button>
                  ))}
                </div>
              </div>
            </div>

            {guide.active && (
              <div className="notch-tile notch-tab-in mb-1.5 flex items-center gap-1.5 rounded-xl px-2.5 py-1">
                <MousePointerClick size={12} className="shrink-0 text-[#f3b968]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#f3b968]">
                    Step {guide.stepIndex ?? 1}{guide.targetLabel ? ` · ${guide.targetLabel}` : ''}
                  </span>
                  <p className="m-0 truncate text-[10.5px] text-white/90">{guide.instruction || 'Scanning…'}</p>
                </div>
                {guide.status === 'pointing' && (
                  <button type="button" onClick={() => void kalki().guide?.clickStep?.()}
                    className="rounded-md bg-[#ffe6bf] px-2 py-0.5 text-[9.5px] font-semibold text-[#1a120a] hover:opacity-90">Click</button>
                )}
                <button type="button" onClick={() => void kalki().guide?.setAutoRun?.(!guide.autoRun)}
                  className={`rounded-md px-2 py-0.5 text-[9.5px] font-medium ${guide.autoRun ? 'bg-[#94d3a8]/22 text-[#b5e2c2]' : 'bg-white/10 text-white/80'}`}>
                  {guide.autoRun ? 'Auto ON' : 'Auto'}
                </button>
                <button type="button" onClick={() => void kalki().guide?.next()}
                  className="rounded-md bg-white/10 px-1.5 py-0.5 text-[9.5px] font-medium text-white hover:bg-white/18">Next</button>
                <button type="button" onClick={() => void kalki().guide?.stop()}
                  className="rounded-md bg-[#e5735f]/20 px-1.5 py-0.5 text-[9.5px] font-medium text-[#f2a596] hover:bg-[#e5735f]/30">Stop</button>
              </div>
            )}

            {tab === 'approvals' ? (
              <div className="notch-tile notch-tab-in flex min-h-0 flex-1 flex-col rounded-[12px] p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <button type="button" onClick={() => setTab('grid')} className="inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-white">
                    <ArrowLeft size={12} /> Back
                  </button>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-white/50">
                    Approvals ({approvals.length}) · Alerts ({unackedAlerts})
                  </span>
                  <button type="button" onClick={() => void kalki().showMain('alerts')} className="text-[10px] text-[#ffe6bf] hover:underline">
                    All alerts →
                  </button>
                </div>
                <div className="scroll-quiet flex-1 space-y-1.5 overflow-y-auto">
                  {approvals.length === 0 && alerts.length === 0 ? (
                    <div className="grid h-full place-items-center text-[11.5px] text-white/45">No pending approvals or alerts right now.</div>
                  ) : (
                    <>
                      {approvals.map((a) => (
                        <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/6 p-2">
                          <span className="min-w-0 flex-1 text-[11px] leading-4 text-white">{a.description}</span>
                          <div className="flex shrink-0 gap-1">
                            <button type="button" onClick={() => void decideApproval(a.id, 'approve')}
                              className="inline-flex items-center gap-1 rounded-md bg-[#ffe6bf] px-2 py-0.5 text-[10px] font-semibold text-[#1a120a]">
                              <Check size={10} /> Allow
                            </button>
                            <button type="button" onClick={() => void decideApproval(a.id, 'deny')}
                              className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[10px] text-white/80">
                              <X size={10} /> Deny
                            </button>
                          </div>
                        </div>
                      ))}
                      {alerts.map((al) => (
                        <div key={al.id} className={`flex items-center justify-between gap-2 rounded-lg p-2 ${al.acknowledged ? 'bg-white/4 opacity-70' : 'bg-white/7'}`}>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px] font-medium text-white">{al.title || 'System notice'}</div>
                            {al.message && <div className="line-clamp-2 text-[10px] leading-3.5 text-white/60">{al.message}</div>}
                          </div>
                          <div className="flex shrink-0 gap-1">
                            {!al.acknowledged && (
                              <button type="button" onClick={() => void ackAlert(al.id)} title="Acknowledge"
                                className="inline-flex items-center gap-1 rounded-md bg-[#ffe6bf] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1a120a]">
                                <Check size={9} /> Ack
                              </button>
                            )}
                            <button type="button" onClick={() => void dismissAlert(al.id)} title="Dismiss"
                              className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[9.5px] text-white/80 hover:bg-white/16">
                              <X size={9} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            ) : tab === 'grid' ? (
              customizing ? (
                <div className="notch-tile notch-tab-in flex min-h-0 flex-1 flex-col gap-2 rounded-[12px] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-white/70">Customize Deck ({visibleTiles.length}/12)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void kalki().prefs.set({ notchPositionMode: prefs?.notchPositionMode === 'desktop' ? 'notch' : 'desktop' }).then(setPrefs)}
                        className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/16"
                      >
                        Mode: {prefs?.notchPositionMode === 'desktop' ? 'Desktop' : 'Notch'}
                      </button>
                      <button
                        type="button"
                        onClick={restoreDefaultLayout}
                        className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/16"
                      >
                        <RotateCcw size={9} /> Reset
                      </button>
                      <button type="button" onClick={() => setCustomizing(false)}
                        className="rounded-md bg-[#ffe6bf] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#1a120a]">Done</button>
                    </div>
                  </div>
                  <div className="scroll-quiet flex-1 space-y-2 overflow-y-auto pr-1">
                    <div className="grid grid-cols-3 gap-1">
                      {NOTCH_TILE_CATALOG.map((t) => {
                        const idx = visibleTiles.indexOf(t.id)
                        const active = idx >= 0
                        return (
                          <div key={t.id} className={`flex items-center justify-between rounded-lg px-2 py-1 text-[10px] transition-colors ${
                            active ? 'bg-white/14 text-white shadow-[inset_0_0_0_1px_rgba(255,227,184,0.45)]' : 'bg-white/5 text-white/45'
                          }`}>
                            <button type="button" onClick={() => toggleDeckTile(t.id)} className="flex-1 truncate text-left">
                              {t.label}
                            </button>
                            {active && (
                              <div className="ml-1 flex items-center gap-0.5">
                                <button type="button" aria-label={`Move ${t.label} earlier`} onClick={() => moveTile(t.id, -1)} className="rounded p-0.5 hover:bg-white/15">
                                  <MoveLeft size={9} />
                                </button>
                                <button type="button" aria-label={`Move ${t.label} later`} onClick={() => moveTile(t.id, 1)} className="rounded p-0.5 hover:bg-white/15">
                                  <MoveRight size={9} />
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    <div className="border-t border-white/10 pt-1.5">
                      <div className="mb-1 flex items-center justify-between text-[9.5px] uppercase tracking-wider text-white/55">
                        <span>Custom Shortcuts</span>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-1">
                        {customShortcuts.map((s, i) => (
                          <span key={`${s.label}-${i}`} className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] text-white/80">
                            {s.label}
                            <button type="button" onClick={() => removeShortcut(i)} aria-label="Remove shortcut" className="text-white/50 hover:text-white"><Trash2 size={8} /></button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-1">
                        <input value={newShortLabel} onChange={(e) => setNewShortLabel(e.target.value)}
                          onMouseDown={() => kalki().overlay.focus(true)} onFocus={() => kalki().overlay.focus(true)} onBlur={() => kalki().overlay.focus(false)}
                          placeholder="Label" className="w-24 rounded border border-white/10 bg-black/35 px-1.5 py-0.5 text-[10px] text-white outline-none" />
                        <input value={newShortTarget} onChange={(e) => setNewShortTarget(e.target.value)}
                          onMouseDown={() => kalki().overlay.focus(true)} onFocus={() => kalki().overlay.focus(true)} onBlur={() => kalki().overlay.focus(false)}
                          placeholder="route:planner or https://..." className="min-w-0 flex-1 rounded border border-white/10 bg-black/35 px-1.5 py-0.5 text-[10px] text-white outline-none" />
                        <button type="button" onClick={addShortcut} className="inline-flex items-center gap-0.5 rounded bg-white/15 px-2 py-0.5 text-[10px] text-white hover:bg-white/25">
                          <Plus size={9} /> Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={`notch-deck scroll-quiet grid min-h-0 flex-1 ${visibleTiles.length > 6 ? 'auto-rows-[70px]' : 'auto-rows-[88px]'} grid-cols-12 gap-1.5 overflow-y-auto pr-0.5`}>
                  {visibleTiles.slice(0, 12).map((id) => renderTile(id))}
                </div>
              )
            ) : (
              <div className="notch-tile notch-tab-in flex min-h-0 flex-1 flex-col rounded-[12px] p-2.5">
                <div className="scroll-quiet flex-1 space-y-2 overflow-y-auto text-[11.5px] leading-4.5">
                  {voice.heard || voice.reply || replyRibbon ? (
                    <>
                      {voice.heard && <p className="m-0 ml-auto w-fit max-w-[82%] rounded-xl bg-white/10 px-2.5 py-1 text-white">{voice.heard}</p>}
                      {(voice.reply || replyRibbon) && <p className="m-0 max-w-[92%] text-white/85">{voice.reply || replyRibbon}</p>}
                      {!live && <FixButton text={voice.reply || replyRibbon} onRetry={voice.heard ? () => void ask(voice.heard || '') : undefined} className="!px-2 !py-0.5 !text-[10.5px]" />}
                    </>
                  ) : (
                    <div className="grid h-full place-items-center text-center text-white/40">
                      <div><Sparkles size={16} className="mx-auto mb-1" />Ask anything, or {talkLabel.toLowerCase()}.</div>
                    </div>
                  )}
                </div>
                <form className="mt-1.5 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); send() }}>
                  <label htmlFor="notch-ask" className="sr-only">Ask KALKI</label>
                  <input id="notch-ask" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask KALKI anything…"
                    onMouseDown={() => kalki().overlay.focus(true)} onFocus={() => kalki().overlay.focus(true)} onBlur={() => kalki().overlay.focus(false)}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11.5px] text-white outline-none placeholder:text-white/35 focus:border-[#ffe6bf]/50" />
                  <button type="submit" disabled={!question.trim() || !ready} className="rounded-lg bg-[#ffe6bf] px-3 text-[11px] font-semibold text-[#1a120a] disabled:opacity-40">Ask</button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
