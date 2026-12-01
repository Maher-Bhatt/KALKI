/**
 * The notch: a sleek compact pill at rest that expands cleanly on hover into an
 * unclipped command deck & live voice/greeting caption surface.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AppWindow, ArrowLeft, AudioLines, Bell, CalendarDays, Check, Cpu, Eye, EyeOff,
  Flame, Gamepad2, GraduationCap, LayoutGrid, Mail, MessageSquare, Mic, MicOff,
  MonitorOff, MousePointerClick, Pause, Play, SkipBack, SkipForward, SlidersHorizontal,
  Sparkles, Square, Sun, Timer, Volume2, VolumeX, X, Zap,
} from 'lucide-react'
import { IDLE_VOICE, kalki, trackOverlayHits, type GuideState, type Prefs, type VoiceState } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { ask, startVoiceEngine } from '@/audio/voiceEngine'
import { play, setQuietMode, setSoundsEnabled } from '@/audio/sfx'
import { Mascot } from '@/pet/Mascot'
import './notch.css'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string }
interface ApprovalItem { id: string; description: string }

const CLOSE_DELAY_MS = 320
const POST_REPLY_HOLD_MS = 3500
const PANEL = { width: 584, height: 274 }

const TILE_META: Array<{ id: string; label: string }> = [
  { id: 'talk', label: 'Talk' },
  { id: 'music', label: 'Now playing' },
  { id: 'focus', label: 'Focus timer' },
  { id: 'modes', label: 'Quick modes' },
  { id: 'next', label: 'Next up' },
  { id: 'pc', label: 'This PC' },
  { id: 'mail', label: 'Inbox & Alerts' },
]

function Waveform({ level, bars = 12, live = true }: { level: number; bars?: number; live?: boolean }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setTick((t) => t + 1), 70)
    return () => clearInterval(id)
  }, [live])
  return (
    <div className="flex h-3.5 items-center gap-[2px]" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const wave = Math.abs(Math.sin(i * 0.9 + tick * 0.55))
        const h = live ? 2.5 + Math.min(1, level) * 11 * (0.35 + wave * 0.65) : 2.5
        return <span key={i} className="w-[2px] rounded-full bg-[#ffe3b8] transition-[height] duration-75" style={{ height: h }} />
      })}
    </div>
  )
}

function Tile({ children, className = '', onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  const base = `notch-tile relative flex min-h-0 flex-col overflow-hidden rounded-[13px] p-2.5 text-left ${className}`
  return onClick
    ? <button type="button" aria-label={label} onClick={() => { play('tick'); onClick() }} className={`${base} notch-tile-press`}>{children}</button>
    : <div className={base}>{children}</div>
}

function Chip({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`grid size-5 shrink-0 place-items-center rounded-md ${tone}`}>{children}</span>
}

function Label({ children }: { children: ReactNode }) {
  return <span className="text-[10px] font-medium uppercase tracking-[0.11em] text-white/45">{children}</span>
}

function IconButton({ label, onClick, children, active = false, badge = 0 }: { label: string; onClick: () => void; children: ReactNode; active?: boolean; badge?: number }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={() => { play('tick'); onClick() }}
      className={`relative grid size-7 place-items-center rounded-full transition-colors ${active ? 'bg-white/16 text-white' : 'bg-white/6 text-white/65 hover:bg-white/12 hover:text-white'}`}>
      {children}
      {badge > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid size-3.5 place-items-center rounded-full bg-[#f59e0b] text-[8.5px] font-bold text-[#140f08]">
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

function formatSeconds(s: number): string {
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

export function NotchWindow() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'grid' | 'chat' | 'approvals'>('grid')
  const [customizing, setCustomizing] = useState(false)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [question, setQuestion] = useState('')
  const [burst, setBurst] = useState<{ text: string; count: number } | null>(null)
  const [watchingScreen, setWatchingScreen] = useState<string | null>(null)
  const [guide, setGuide] = useState<GuideState>({ active: false })
  const [replyRibbon, setReplyRibbon] = useState('')
  const [activeMode, setActiveMode] = useState<string | null>(null)
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastBurstAt = useRef(0)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const normalizeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceWasActive = useRef(false)
  const hoveringRef = useRef(false)
  const status = useStore((s) => s.status)
  const sidecar = useStore((s) => s.sidecar)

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

  // Sync ribbon with active voice conversation and cleanly auto-normalize after 3.5s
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

  useEffect(() => {
    setQuietMode(Boolean(status?.quietActive))
  }, [status?.quietActive])

  useEffect(() => {
    document.documentElement.classList.add('overlay')
    startStore()
    startVoiceEngine()
    const k = kalki()
    const applyLowEnd = (p: Prefs) => {
      document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false'
    }
    k.prefs.get().then((p) => { setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offPrefs = k.prefs.onChange((p) => { setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offVoice = k.voice.onState(setVoice)
    const offHits = trackOverlayHits()
    const offGuide = k.guide?.onState(setGuide) ?? (() => {})
    void k.guide?.getState().then((g) => { if (g) setGuide(g) })
    const offPreview = k.notch.onPreview(({ open: wantOpen, tab: wantTab }) => {
      if (wantTab) setTab(wantTab)
      setOpen(wantOpen)
    })
    const offEvents = k.events.on((ev) => {
      // Greeting spoken on boot/reopen renders in exact sync on the Dynamic Island ribbon
      if (ev.type === 'greeting' && ev.data && typeof ev.data === 'object') {
        const g = ev.data as { text?: string }
        if (g.text) scheduleNormalize(g.text)
        return
      }
      if (ev.type === 'screen_watch' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { active?: boolean; window?: string }
        setWatchingScreen(d.active ? (d.window || 'Screen') : null)
        return
      }
      if (ev.type === 'music' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { action?: string; status?: string; title?: string; artist?: string; thumbnail?: string | null; source?: string }
        const st = d.action === 'pause' || d.action === 'stop' ? 'Paused' : d.action === 'play' ? 'Playing' : (d.status || 'NoMedia')
        setMedia((prev) => ({
          status: st,
          title: d.title || prev?.title || '',
          artist: d.artist || prev?.artist || '',
          thumbnail: d.thumbnail ?? prev?.thumbnail ?? null,
          source: d.source || prev?.source || 'KALKI Music',
        }))
        return
      }
      let msg = ''
      if (ev.type === 'approvals' && ev.data && typeof ev.data === 'object') {
        const cnt = Number((ev.data as { count?: unknown }).count ?? 0)
        if (cnt > 0) msg = cnt === 1 ? '1 action awaiting approval' : `${cnt} actions awaiting approval`
      } else if ((ev.type === 'alert' || ev.type === 'reminder') && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { title?: unknown; text?: unknown; message?: unknown }
        msg = String(d.title || d.text || d.message || 'New notification')
      }
      if (!msg) return
      const now = Date.now()
      const within6s = now - lastBurstAt.current < 6000
      lastBurstAt.current = now
      setBurst((prev) => within6s && prev ? { text: msg, count: prev.count + 1 } : { text: msg, count: 1 })
      if (burstTimer.current) clearTimeout(burstTimer.current)
      burstTimer.current = setTimeout(() => setBurst(null), 5000)
    })
    return () => { offPrefs(); offVoice(); offHits(); offGuide(); offPreview(); offEvents() }
  }, [])

  useEffect(() => {
    kalki().notch.open(open)
    if (!open) {
      setCustomizing(false)
      return
    }
    return kalki().notch.onCursorOut(() => leave())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (sidecar.phase !== 'ready') return
    let stop = false
    const load = async () => {
      const [mRes, aRes] = await Promise.all([
        kalki().get<NowPlaying>('/api/media/now_json'),
        open ? kalki().post<{ pending?: ApprovalItem[] }>('/api/approvals/list', {}) : Promise.resolve({ ok: false, data: {} as { pending?: ApprovalItem[] } }),
      ])
      if (!stop && mRes.ok) setMedia(mRes.data)
      if (!stop && aRes.ok && Array.isArray(aRes.data?.pending)) setApprovals(aRes.data.pending)
    }
    void load()
    const id = setInterval(load, open ? 3200 : 8000)
    return () => { stop = true; clearInterval(id) }
  }, [open, sidecar.phase, status?.pendingApprovals])

  const enter = () => {
    hoveringRef.current = true
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = null
    if (!open) play('tick')
    setOpen(true)
  }
  const leave = () => {
    hoveringRef.current = false
    if (closeTimer.current) return
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      if (hoveringRef.current || document.activeElement?.tagName === 'INPUT') return
      setOpen(false)
    }, CLOSE_DELAY_MS)
  }

  const live = voice.phase !== 'idle'
  const ready = sidecar.phase === 'ready' && !!status
  const docked = !!prefs?.petDocked
  const hoverOnly = prefs?.notchMode === 'hover'
  const talkLabel = prefs?.talkKey ? `Hold ${prefs.talkKey.label}` : 'Click to talk'

  let badge = { text: 'Offline', dot: 'bg-[#e06a5f]', tone: 'text-[#f6a59c]' }
  if (ready) badge = { text: 'Ready', dot: 'bg-[#5fd38a]', tone: 'text-[#9be3b4]' }
  if (ready && status.pendingApprovals) badge = { text: `${status.pendingApprovals} waiting`, dot: 'bg-[#e8a95a]', tone: 'text-[#f0c58d]' }
  if (watchingScreen) badge = { text: 'Watching screen', dot: 'bg-[#5b8def] animate-pulse', tone: 'text-[#9dbcf7]' }
  if (live && voice.phase !== 'error') badge = { text: voiceWords(voice), dot: 'bg-[#ffe3b8] animate-pulse', tone: 'text-[#ffe3b8]' }

  const micMuted = !!(status?.listenerPaused || status?.listenerMicMuted)
  const focus = status?.focus
  const nextEvent = status?.todayEvents?.[0]
  const playing = media && media.status !== 'NoMedia' && !!media.title && media.title !== 'Nothing playing'
  const visibleTiles = prefs?.notchDeckTiles?.length ? prefs.notchDeckTiles : TILE_META.map((t) => t.id)
  const pendingCount = approvals.length || status?.pendingApprovals || 0

  const toggleDeckTile = (id: string) => {
    const next = visibleTiles.includes(id) ? visibleTiles.filter((t) => t !== id) : [...visibleTiles, id]
    if (next.length === 0) return
    void kalki().prefs.set({ notchDeckTiles: next }).then(setPrefs)
  }

  const decideApproval = async (id: string, decision: 'approve' | 'deny') => {
    play('tick')
    await kalki().post('/api/approvals/decide', { id, decision })
    setApprovals((cur) => cur.filter((a) => a.id !== id))
  }

  const triggerMode = async (mode: string) => {
    play('tick')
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

  const refreshMedia = () => void kalki().get<NowPlaying>('/api/media/now_json').then((r) => { if (r.ok) setMedia(r.data) })

  const isMusicPlaying = media?.status === 'Playing' && !!media.title && media.title !== 'Nothing playing'
  const showRibbon = live || !!replyRibbon
  const rest = showRibbon
    ? { width: 356, height: 30 }
    : guide.active
      ? { width: 292, height: 26 }
      : burst
        ? { width: 272, height: 26 }
        : docked
          ? { width: 144, height: 24 }
          : isMusicPlaying
            ? { width: 212, height: 22 }
            : { width: 102, height: 16 }
  const openHeight = guide.active ? 306 : PANEL.height
  const size = open ? { width: PANEL.width, height: openHeight } : rest
  if (prefs?.notchMode === 'off') return null

  const renderTile = (id: string) => {
    switch (id) {
      case 'talk':
        return (
          <Tile key="talk" label="Talk to KALKI" onClick={() => kalki().voice.toggle()} className="notch-talk col-span-3 items-center justify-center gap-1 text-[#1a140d]">
            {live && (voice.phase === 'listening' || voice.phase === 'speaking') ? <Waveform level={voice.level} bars={10} /> : <AudioLines size={18} />}
            <span className="text-[12.5px] font-semibold leading-tight">{live && voice.phase !== 'error' ? voiceWords(voice) : 'Talk'}</span>
            <span className="truncate text-[10px] opacity-70">{talkLabel}</span>
          </Tile>
        )
      case 'music':
        return (
          <Tile key="music" className="col-span-6 justify-between">
            {media?.thumbnail && <img src={media.thumbnail} alt="" className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-20 blur-xl" />}
            <div className="relative flex items-center gap-2.5">
              {media?.thumbnail
                ? <img src={media.thumbnail} alt="" className="size-9 shrink-0 rounded-lg object-cover shadow" />
                : <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#3b2a55] to-[#1b2a3f] text-white/65"><Play size={14} /></div>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <Label>{media?.source || 'Now playing'}</Label>
                  {isMusicPlaying && (
                    <span className="notch-eq" aria-hidden="true">
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                    </span>
                  )}
                </div>
                <p className="m-0 truncate text-[12.5px] font-semibold leading-tight text-white">{playing ? media.title : 'Nothing playing'}</p>
                <p className="m-0 truncate text-[11px] leading-tight text-white/55">{playing ? (media.artist || 'Ready') : 'Open Music or hit Play'}</p>
              </div>
              <div className="relative flex shrink-0 items-center gap-1">
                <IconButton label="Previous" onClick={() => void kalki().post('/api/media/prev', {}).then(refreshMedia)}><SkipBack size={11} /></IconButton>
                <IconButton label={media?.status === 'Playing' ? 'Pause' : 'Play'} active
                  onClick={() => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : (playing ? '/api/media/play' : '/api/music/play'), playing ? {} : { query: 'upbeat music' }).then(refreshMedia)}>
                  {media?.status === 'Playing' ? <Pause size={11} /> : <Play size={11} />}
                </IconButton>
                <IconButton label="Next" onClick={() => void kalki().post('/api/media/next', {}).then(refreshMedia)}><SkipForward size={11} /></IconButton>
              </div>
            </div>
          </Tile>
        )
      case 'focus':
        return (
          <Tile key="focus" className="col-span-3 justify-between">
            <div className="flex items-center justify-between">
              <Label>focus</Label>
              <Chip tone="bg-[#e2843a]/20 text-[#f3b47a]"><Timer size={11} /></Chip>
            </div>
            <button type="button" onClick={() => { play('tick'); void kalki().post(focus?.active ? '/api/focus/stop' : '/api/focus/start', focus?.active ? {} : { minutes: 25 }) }}
              className="text-left font-mono text-[17px] font-semibold leading-none tabular-nums text-white hover:text-[#ffe3b8]">
              {focus?.active ? formatSeconds(focus.remainingSec ?? 0) : '25:00'}
            </button>
            <div className="flex items-center gap-1">
              {[15, 25, 45].map((m) => (
                <button key={m} type="button" onClick={() => { play('tick'); void kalki().post('/api/focus/start', { minutes: m }) }}
                  className="rounded bg-white/8 px-1.5 py-0.5 text-[9.5px] font-medium text-white/75 hover:bg-white/16 hover:text-white">
                  {m}m
                </button>
              ))}
              {focus?.active && (
                <button type="button" onClick={() => { play('tick'); void kalki().post('/api/focus/stop', {}) }}
                  className="ml-auto rounded bg-[#e06a5f]/25 px-1.5 py-0.5 text-[9.5px] font-medium text-[#f6a59c]">
                  Stop
                </button>
              )}
            </div>
          </Tile>
        )
      case 'modes':
        return (
          <Tile key="modes" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>quick modes</Label>
              <Chip tone="bg-[#f59e0b]/20 text-[#f8d48b]"><Zap size={11} /></Chip>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {[
                { id: 'study mode', name: 'Study', Icon: GraduationCap },
                { id: 'gaming mode', name: 'Gaming', Icon: Gamepad2 },
                { id: 'focus mode', name: 'Focus', Icon: Flame },
                { id: 'morning routine', name: 'Morning', Icon: Sun },
              ].map(({ id: modeId, name, Icon }) => (
                <button key={modeId} type="button" onClick={() => void triggerMode(modeId)}
                  className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] font-medium transition-colors ${
                    activeMode === modeId ? 'bg-[#ffe3b8] text-[#1a140d]' : 'bg-white/7 text-white/80 hover:bg-white/14'
                  }`}>
                  <Icon size={11} className="shrink-0" />
                  <span className="truncate">{name}</span>
                </button>
              ))}
            </div>
          </Tile>
        )
      case 'next':
        return (
          <Tile key="next" label="Open Planner" onClick={() => kalki().showMain('planner')} className="col-span-3 justify-between">
            <div className="flex items-center justify-between"><Label>next up</Label><Chip tone="bg-[#5b8def]/20 text-[#9dbcf7]"><CalendarDays size={11} /></Chip></div>
            {status?.gcalConfigured
              ? nextEvent
                ? <><p className="m-0 line-clamp-2 text-[11.5px] font-medium leading-3.5 text-white">{nextEvent.summary}</p><span className="truncate text-[10px] text-white/55">{nextEvent.when}</span></>
                : <p className="m-0 text-[11.5px] text-white/60">Clear schedule today</p>
              : <p className="m-0 text-[11px] leading-4 text-white/50">Connect calendar →</p>}
          </Tile>
        )
      case 'pc':
        return (
          <Tile key="pc" label="Open System & Security" onClick={() => kalki().showMain('system')} className="col-span-3 justify-between">
            <div className="flex items-center justify-between"><Label>this pc</Label><Chip tone="bg-[#3fbfae]/18 text-[#86ddd1]"><Cpu size={11} /></Chip></div>
            <div className="space-y-1.5">
              {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([name, value]) => (
                <div key={name}>
                  <div className="flex justify-between font-mono text-[10px] leading-none text-white/80 tabular-nums">
                    <span>{name}</span>
                    <span>{value != null ? `${Math.round(value)}%` : '–'}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-white/10">
                    <div className="h-1.5 rounded-full bg-gradient-to-r from-[#3fbfae] to-[#9be3b4]" style={{ width: `${Math.min(100, value ?? 0)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Tile>
        )
      case 'mail':
      case 'approvals':
        return (
          <Tile key="mail" label={pendingCount > 0 ? 'Review approvals' : 'Open Inbox'}
            onClick={() => (pendingCount > 0 ? setTab('approvals') : kalki().showMain('home'))}
            className="col-span-2 justify-between">
            <div className="flex items-center justify-between">
              <Label>{pendingCount > 0 ? 'queue' : 'mail'}</Label>
              <Chip tone={pendingCount > 0 ? 'bg-[#e8a95a]/25 text-[#f0c58d]' : 'bg-[#d46fa0]/18 text-[#eaa3c6]'}>
                {pendingCount > 0 ? <Bell size={11} /> : <Mail size={11} />}
              </Chip>
            </div>
            {pendingCount > 0 ? (
              <>
                <span className="font-mono text-[18px] font-semibold leading-none text-[#ffe3b8] tabular-nums">{pendingCount}</span>
                <span className="truncate text-[10px] text-[#f0c58d]">Review →</span>
              </>
            ) : status?.mailConfigured ? (
              <>
                <span className="font-mono text-[18px] font-semibold leading-none text-white tabular-nums">{status.unreadImportant ?? 0}</span>
                <span className="truncate text-[10px] text-white/55">Unread</span>
              </>
            ) : (
              <p className="m-0 text-[10.5px] leading-tight text-white/45">All clear</p>
            )}
          </Tile>
        )
      default:
        return null
    }
  }

  return (
    <div className="fixed inset-x-0 top-0 flex select-none justify-center">
      <div data-hit onMouseEnter={enter} onMouseLeave={leave}
        className={`notch-shell ${open ? 'is-open' : ''} ${guide.active ? 'is-guiding' : ''} ${showRibbon ? 'is-speaking' : ''} ${hoverOnly && !open && !showRibbon && !guide.active ? 'is-ghost' : ''}`}
        style={{ width: size.width, height: size.height, borderBottomLeftRadius: open ? 20 : 11, borderBottomRightRadius: open ? 20 : 11 }}>

        {/* At rest: tiny sleek pill or synced whisper ribbon */}
        <div className={`notch-face absolute inset-0 flex items-center justify-center gap-2 px-3 ${open ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          {showRibbon ? (
            <>
              {live && (voice.phase === 'listening' || voice.phase === 'speaking')
                ? <Waveform level={voice.level} bars={10} />
                : <span className={`size-1.5 shrink-0 rounded-full bg-[#f59e0b] ${live ? 'animate-pulse' : ''}`} aria-hidden="true" />}
              <span className="truncate text-[11px] font-medium text-white/90" role="status">
                {replyRibbon || (voice.phase === 'speaking' && voice.reply ? voice.reply : voice.heard || voiceWords(voice))}
              </span>
            </>
          ) : guide.active ? (
            <div className="flex min-w-0 items-center gap-2">
              <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-[#f2bd66]" aria-hidden="true" />
              <span className="truncate text-[11px] font-medium text-[#ffe3b8]" role="status">
                Step {guide.stepIndex ?? 1}{guide.targetLabel ? ` · ${guide.targetLabel}` : ' · Scanning screen…'}
              </span>
            </div>
          ) : burst ? (
            <>
              <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-[#e8a95a]" aria-hidden="true" />
              <span className="truncate text-[11px] text-[#f0c58d]" role="status">
                {burst.count > 1 ? `${burst.count} notices · ${burst.text}` : burst.text}
              </span>
            </>
          ) : docked ? (
            <button type="button" onPointerDown={(e) => { if (e.button === 0) kalki().pet.pullOut() }}
              aria-label="Drag the pet out of the notch" className="notch-dock-pet absolute bottom-[-9px] left-1/2 -translate-x-1/2">
              <Mascot pose="sleep" size={34} headOnly />
            </button>
          ) : isMusicPlaying ? (
            <div className="flex min-w-0 items-center gap-2">
              <span className="notch-eq" aria-hidden="true">
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
              </span>
              <span className="truncate text-[10.5px] font-medium text-white/85">{media.title}</span>
            </div>
          ) : (
            <span className={`size-1.5 rounded-full ${badge.dot} opacity-90`} aria-label={badge.text} />
          )}
        </div>

        {/* Open command deck */}
        <div className={`notch-panel absolute inset-x-0 top-0 px-3.5 pt-3 pb-3 ${open ? 'is-shown' : ''}`} style={{ width: PANEL.width }} onMouseLeave={leave}>
          <div className="mb-2.5 flex items-center gap-1.5">
            <span className={`inline-flex items-center gap-1.5 rounded-full bg-white/6 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${badge.tone}`}>
              <span className={`size-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />{badge.text}
            </span>
            <IconButton label="Open KALKI" onClick={() => kalki().showMain()}><AppWindow size={12} /></IconButton>
            {tab === 'grid' && (
              <IconButton label="Customize deck tiles" active={customizing} onClick={() => setCustomizing((c) => !c)}>
                <SlidersHorizontal size={12} />
              </IconButton>
            )}
            {docked && (
              <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('pop'); kalki().pet.pullOut() } }}
                title="Drag companion out" className="flex h-7 items-center gap-1 overflow-hidden rounded-full bg-white/6 pl-0.5 pr-2.5 text-[11px] text-white/75 hover:bg-white/12 hover:text-white">
                <span className="grid size-6 place-items-center overflow-hidden rounded-full bg-black/40"><Mascot pose="sleep" size={28} headOnly /></span>Wake cat
              </button>
            )}
            <div className="ml-auto flex items-center gap-1.5">
              {(voice.phase === 'speaking' || status?.speaking) && (
                <IconButton label="Stop talking" onClick={() => void kalki().post('/api/stop', {})}><Square size={10} fill="currentColor" /></IconButton>
              )}
              <IconButton label={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'} active={!!prefs?.speechMuted}
                onClick={() => void kalki().prefs.set({ speechMuted: !prefs?.speechMuted }).then(setPrefs)}>
                {prefs?.speechMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              </IconButton>
              <IconButton label={prefs?.notchContentProtected ? 'Hidden from screen share (click to show)' : 'Hide notch from screen share'}
                active={!!prefs?.notchContentProtected}
                onClick={() => void kalki().prefs.set({ notchContentProtected: !prefs?.notchContentProtected }).then(setPrefs)}>
                <MonitorOff size={12} />
              </IconButton>
              {status?.listenerOnline && (
                <IconButton label={micMuted ? 'Resume wake listener' : 'Pause wake listener'} active={micMuted}
                  onClick={() => void kalki().post(micMuted ? '/api/listener/resume' : '/api/listener/pause', {})}>
                  {micMuted ? <MicOff size={12} /> : <Mic size={12} />}
                </IconButton>
              )}
              <IconButton label={prefs?.petVisible ? 'Hide companion' : 'Show companion'} onClick={() => void kalki().prefs.set({ petVisible: !prefs?.petVisible })}>
                {prefs?.petVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              </IconButton>
              <IconButton label="Pending approvals" badge={pendingCount} active={tab === 'approvals'}
                onClick={() => { setCustomizing(false); setTab((t) => (t === 'approvals' ? 'grid' : 'approvals')) }}>
                <Bell size={12} />
              </IconButton>
              <div className="flex rounded-full bg-white/6 p-0.5" role="tablist" aria-label="Notch view">
                {([['grid', 'Tiles', LayoutGrid], ['chat', 'Chat', MessageSquare]] as const).map(([id, name, Icon]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} aria-label={name}
                    onClick={() => { setCustomizing(false); setTab(id) }}
                    className={`grid size-6 place-items-center rounded-full ${tab === id ? 'bg-white/16 text-white' : 'text-white/50 hover:text-white/80'}`}><Icon size={12} /></button>
                ))}
              </div>
            </div>
          </div>

          {guide.active && (
            <div className="notch-tile notch-tab-in mb-2 flex items-center gap-2 rounded-xl px-3 py-1.5">
              <MousePointerClick size={14} className="shrink-0 text-[#f2bd66]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#f2bd66]">
                  Guide · Step {guide.stepIndex ?? 1}{guide.targetLabel ? ` — ${guide.targetLabel}` : ''}
                </div>
                <p className="m-0 truncate text-[11.5px] text-white/90">{guide.instruction || 'Highlighting target…'}</p>
              </div>
              {guide.status === 'pointing' && (
                <button type="button" onClick={() => { play('tick'); void kalki().guide?.clickStep?.() }}
                  className="rounded-lg bg-[#ffe3b8] px-2.5 py-1 text-[10.5px] font-semibold text-[#1a140d] hover:opacity-90">Auto-Click</button>
              )}
              <button type="button" onClick={() => { play('tick'); void kalki().guide?.next() }}
                className="rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-white/18">Next</button>
              <button type="button" onClick={() => { play('tick'); void kalki().guide?.stop() }}
                className="rounded-lg bg-[#e06a5f]/20 px-2 py-1 text-[10.5px] font-medium text-[#f6a59c] hover:bg-[#e06a5f]/30">Stop</button>
            </div>
          )}

          {tab === 'approvals' ? (
            <div className="notch-tile notch-tab-in flex h-[206px] flex-col rounded-[14px] p-3">
              <div className="mb-2 flex items-center justify-between">
                <button type="button" onClick={() => setTab('grid')} className="inline-flex items-center gap-1.5 text-[12px] text-white/75 hover:text-white">
                  <ArrowLeft size={13} /> Back to tiles
                </button>
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-white/50">Pending approvals</span>
              </div>
              <div className="scroll-quiet flex-1 space-y-2 overflow-y-auto">
                {approvals.length === 0 ? (
                  <div className="grid h-full place-items-center text-[12.5px] text-white/45">No actions waiting right now.</div>
                ) : approvals.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/6 p-2.5">
                    <span className="min-w-0 flex-1 text-[12px] leading-4 text-white">{a.description}</span>
                    <div className="flex shrink-0 gap-1.5">
                      <button type="button" onClick={() => void decideApproval(a.id, 'approve')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#ffe3b8] px-2.5 py-1 text-[11px] font-semibold text-[#1a140d]">
                        <Check size={11} /> Approve
                      </button>
                      <button type="button" onClick={() => void decideApproval(a.id, 'deny')}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] text-white/80 hover:bg-white/15">
                        <X size={11} /> Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'grid' ? (
            customizing ? (
              <div className="notch-tile notch-tab-in flex h-[206px] flex-col justify-between rounded-[14px] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-white/70">Customize Deck Tiles</span>
                  <button type="button" onClick={() => setCustomizing(false)}
                    className="rounded-lg bg-[#ffe3b8] px-3 py-1 text-[11.5px] font-semibold text-[#1a140d]">Done</button>
                </div>
                <div className="grid grid-cols-3 gap-2 py-2">
                  {TILE_META.map((t) => {
                    const active = visibleTiles.includes(t.id)
                    return (
                      <button key={t.id} type="button" onClick={() => toggleDeckTile(t.id)}
                        className={`flex items-center justify-between rounded-xl px-3 py-2 text-[11.5px] transition-colors ${
                          active ? 'bg-white/14 text-white shadow-[inset_0_0_0_1px_rgba(255,227,184,0.45)]' : 'bg-white/5 text-white/45 hover:bg-white/8'
                        }`}>
                        <span>{t.label}</span>
                        <span className={`size-2 rounded-full ${active ? 'bg-[#ffe3b8]' : 'bg-white/20'}`} />
                      </button>
                    )
                  })}
                </div>
                <p className="m-0 text-[11px] text-white/45">Pick up to 7 tiles shown in the expanded Dynamic Island.</p>
              </div>
            ) : (
              <div className="grid h-[206px] grid-cols-12 grid-rows-2 gap-2">
                {visibleTiles.slice(0, 7).map((id) => renderTile(id))}
              </div>
            )
          ) : (
            <div className="notch-tile notch-tab-in flex h-[206px] flex-col rounded-[14px] p-3">
              <div className="scroll-quiet flex-1 space-y-2.5 overflow-y-auto text-[12.5px] leading-5">
                {voice.heard || voice.reply || replyRibbon ? (
                  <>
                    {voice.heard && <p className="m-0 ml-auto w-fit max-w-[80%] rounded-2xl bg-white/10 px-3 py-1.5 text-white">{voice.heard}</p>}
                    {(voice.reply || replyRibbon) && <p className="m-0 max-w-[92%] text-white/85">{voice.reply || replyRibbon}</p>}
                  </>
                ) : (
                  <div className="grid h-full place-items-center text-center text-white/40">
                    <div><Sparkles size={18} className="mx-auto mb-1.5" />Ask anything, or {talkLabel.toLowerCase()}.</div>
                  </div>
                )}
              </div>
              <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); send() }}>
                <label htmlFor="notch-ask" className="sr-only">Ask KALKI</label>
                <input id="notch-ask" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask KALKI anything…"
                  onMouseDown={() => kalki().overlay.focus(true)} onBlur={() => kalki().overlay.focus(false)}
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-[12.5px] text-white outline-none placeholder:text-white/35 focus:border-[#ffe3b8]/50" />
                <button type="submit" disabled={!question.trim() || !ready} className="rounded-xl bg-[#ffe3b8] px-3.5 text-[12px] font-semibold text-[#1a140d] disabled:opacity-40">Ask</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
