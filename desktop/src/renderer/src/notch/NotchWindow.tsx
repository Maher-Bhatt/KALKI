/**
 * The notch: a small black tab at the top of the screen that morphs into a compact glass
 * panel on hover, like a dynamic island.
 *
 * At rest it's a 130×28 tab. While you talk it widens to show a live waveform and what was
 * heard or said. When the pet is docked, its head peeks up from inside the tab. Open, it has
 * KALKI's own tiles (talk, now playing, focus, next event, approvals, this PC, mail) and a
 * chat tab. Everything shown comes from the service or the voice engine.
 *
 * The window is click-through except the tab or panel (shapes reported to the main process),
 * and it never takes focus unless you click into the chat box.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AudioLines, Bell, CalendarDays, Cpu, Eye, EyeOff, LayoutGrid, Mail, MessageSquare, Mic, MicOff,
  Pause, Play, SkipBack, SkipForward, Square, Timer, AppWindow, Sparkles,
} from 'lucide-react'
import { IDLE_VOICE, kalki, trackOverlayHits, type Prefs, type VoiceState } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { ask, startVoiceEngine } from '@/audio/voiceEngine'
import { play, setSoundsEnabled } from '@/audio/sfx'
import { Mascot } from '@/pet/Mascot'
import './notch.css'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string }

const CLOSE_DELAY_MS = 380
const PANEL = { width: 540, height: 288 }

function Waveform({ level, bars = 14, live = true }: { level: number; bars?: number; live?: boolean }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setTick((t) => t + 1), 70)
    return () => clearInterval(id)
  }, [live])
  return (
    <div className="flex h-4 items-center gap-[2.5px]" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const wave = Math.abs(Math.sin(i * 0.9 + tick * 0.55))
        const h = live ? 2.5 + Math.min(1, level) * 13 * (0.35 + wave * 0.65) : 2.5
        return <span key={i} className="w-[2.5px] rounded-full bg-[#ffe3b8] transition-[height] duration-75" style={{ height: h }} />
      })}
    </div>
  )
}

/** A glass tile. `tone` colours its icon chip so the panel isn't a wall of grey. */
function Tile({ children, className = '', onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  const base = `notch-tile relative flex flex-col overflow-hidden rounded-[16px] p-3 text-left ${className}`
  return onClick
    ? <button type="button" aria-label={label} onClick={() => { play('tick'); onClick() }} className={`${base} notch-tile-press`}>{children}</button>
    : <div className={base}>{children}</div>
}

function Chip({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`grid size-6 place-items-center rounded-lg ${tone}`}>{children}</span>
}

function Label({ children }: { children: ReactNode }) {
  return <span className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-white/45">{children}</span>
}

function IconButton({ label, onClick, children, active = false }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={() => { play('tick'); onClick() }}
      className={`grid size-7 place-items-center rounded-full transition-colors ${active ? 'bg-white/16 text-white' : 'bg-white/6 text-white/65 hover:bg-white/12 hover:text-white'}`}>
      {children}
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
  const [tab, setTab] = useState<'grid' | 'chat'>('grid')
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [question, setQuestion] = useState('')
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const status = useStore((s) => s.status)
  const sidecar = useStore((s) => s.sidecar)

  useEffect(() => {
    document.documentElement.classList.add('overlay')
    startStore()
    startVoiceEngine()
    const k = kalki()
    k.prefs.get().then((p) => { setPrefs(p); setSoundsEnabled(p.sounds) })
    const offPrefs = k.prefs.onChange((p) => { setPrefs(p); setSoundsEnabled(p.sounds) })
    const offVoice = k.voice.onState(setVoice)
    const offHits = trackOverlayHits()
    const offPreview = k.notch.onPreview(({ open: wantOpen, tab: wantTab }) => {
      if (wantTab) setTab(wantTab)
      setOpen(wantOpen)
    })
    return () => { offPrefs(); offVoice(); offHits(); offPreview() }
  }, [])

  useEffect(() => {
    kalki().notch.open(open)
    if (!open) return
    return kalki().notch.onCursorOut(() => leave())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Media only while the panel is open: it's the one thing that costs a call.
  useEffect(() => {
    if (!open || sidecar.phase !== 'ready') return
    let stop = false
    const load = async () => {
      const r = await kalki().get<NowPlaying>('/api/media/now_json')
      if (!stop && r.ok) setMedia(r.data)
    }
    void load()
    const id = setInterval(load, 4000)
    return () => { stop = true; clearInterval(id) }
  }, [open, sidecar.phase])

  const enter = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = null
    if (!open) play('tick')
    setOpen(true)
  }
  const leave = () => {
    // Already closing: don't restart the countdown (cursor checks arrive every 200 ms).
    if (closeTimer.current) return
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      if (document.activeElement?.tagName === 'INPUT') return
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
  if (live && voice.phase !== 'error') badge = { text: voiceWords(voice), dot: 'bg-[#ffe3b8] animate-pulse', tone: 'text-[#ffe3b8]' }

  const micMuted = !!(status?.listenerPaused || status?.listenerMicMuted)
  const focus = status?.focus
  const nextEvent = status?.todayEvents?.[0]
  const playing = media && media.status !== 'NoMedia'

  const send = () => {
    const q = question.trim()
    if (!q) return
    setQuestion('')
    void ask(q)
  }

  // The tab's size at rest, while talking, or with the pet tucked in.
  const rest = live ? { width: 320, height: 32 } : docked ? { width: 150, height: 36 } : { width: 130, height: 28 }
  const size = open ? PANEL : rest
  if (prefs?.notchMode === 'off') return null

  return (
    <div className="fixed inset-x-0 top-0 flex select-none justify-center">
      <div data-hit onMouseEnter={enter}
        className={`notch-shell ${open ? 'is-open' : ''} ${hoverOnly && !open && !live ? 'is-ghost' : ''}`}
        style={{ width: size.width, height: size.height, borderBottomLeftRadius: open ? 26 : 14, borderBottomRightRadius: open ? 26 : 14 }}>

        {/* ── At rest ─────────────────────────────────────────────────── */}
        <div className={`notch-face absolute inset-0 flex items-center justify-center gap-2.5 px-4 ${open ? 'opacity-0' : 'opacity-100'}`}>
          {live ? (
            <>
              {voice.phase === 'listening' || voice.phase === 'speaking'
                ? <Waveform level={voice.level} />
                : <span className="size-1.5 animate-pulse rounded-full bg-[#ffe3b8]" aria-hidden="true" />}
              <span className="truncate text-[11.5px] text-white/80" role="status">
                {voice.phase === 'speaking' && voice.reply ? voice.reply : voice.heard || voiceWords(voice)}
              </span>
            </>
          ) : docked ? (
            <button type="button" onPointerDown={(e) => { if (e.button === 0) kalki().pet.pullOut() }}
              aria-label="Drag the pet out of the notch" className="absolute bottom-[-13px] left-1/2 -translate-x-1/2">
              <Mascot pose="sleep" size={48} headOnly />
            </button>
          ) : (
            <span className={`size-1.5 rounded-full ${badge.dot} opacity-80`} aria-label={badge.text} />
          )}
        </div>

        {/* ── Open ────────────────────────────────────────────────────── */}
        <div className={`notch-panel absolute inset-x-0 top-0 px-4 pt-3 ${open ? 'is-shown' : ''}`} style={{ width: PANEL.width }} onMouseLeave={leave}>
          <div className="mb-3 flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full bg-white/6 px-2.5 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider ${badge.tone}`}>
              <span className={`size-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />{badge.text}
            </span>
            <IconButton label="Open KALKI" onClick={() => kalki().showMain()}><AppWindow size={13} /></IconButton>
            {docked && (
              <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('pop'); kalki().pet.pullOut() } }}
                title="Drag the pet out" className="flex h-7 items-center gap-1 overflow-hidden rounded-full bg-white/6 pl-0.5 pr-2.5 text-[11px] text-white/70 hover:bg-white/12 hover:text-white">
                <span className="grid size-6 place-items-center overflow-hidden rounded-full bg-black/40"><Mascot pose="sleep" size={30} headOnly /></span>Wake up
              </button>
            )}
            <div className="ml-auto flex items-center gap-1.5">
              {(voice.phase === 'speaking' || status?.speaking) && (
                <IconButton label="Stop talking" onClick={() => void kalki().post('/api/stop', {})}><Square size={11} fill="currentColor" /></IconButton>
              )}
              {status?.listenerOnline && (
                <IconButton label={micMuted ? 'Turn the wake word back on' : 'Stop listening for "Hey KALKI"'} active={micMuted}
                  onClick={() => void kalki().post(micMuted ? '/api/listener/resume' : '/api/listener/pause', {})}>
                  {micMuted ? <MicOff size={13} /> : <Mic size={13} />}
                </IconButton>
              )}
              <IconButton label={prefs?.petVisible ? 'Hide the pet' : 'Show the pet'} onClick={() => void kalki().prefs.set({ petVisible: !prefs?.petVisible })}>
                {prefs?.petVisible ? <Eye size={13} /> : <EyeOff size={13} />}
              </IconButton>
              <div className="flex rounded-full bg-white/6 p-0.5" role="tablist" aria-label="Notch view">
                {([['grid', 'Tiles', LayoutGrid], ['chat', 'Chat', MessageSquare]] as const).map(([id, name, Icon]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} aria-label={name} onClick={() => setTab(id)}
                    className={`grid size-6 place-items-center rounded-full ${tab === id ? 'bg-white/16 text-white' : 'text-white/50 hover:text-white/80'}`}><Icon size={12} /></button>
                ))}
              </div>
            </div>
          </div>

          {tab === 'grid' ? (
            <div className="grid h-[212px] grid-cols-4 grid-rows-2 gap-2">
              {/* Talk. */}
              <Tile label="Talk to KALKI" onClick={() => kalki().voice.toggle()} className="notch-talk items-center justify-center gap-1.5 text-[#1a140d]">
                {live && (voice.phase === 'listening' || voice.phase === 'speaking') ? <Waveform level={voice.level} bars={10} /> : <AudioLines size={20} />}
                <span className="text-[13px] font-semibold">{live && voice.phase !== 'error' ? voiceWords(voice) : 'Talk'}</span>
                <span className="text-[10.5px] opacity-65">{talkLabel}</span>
              </Tile>

              {/* Now playing. */}
              <Tile className="col-span-2 justify-between">
                {media?.thumbnail && <img src={media.thumbnail} alt="" className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-25 blur-2xl" />}
                <div className="relative flex items-start gap-2.5">
                  {media?.thumbnail
                    ? <img src={media.thumbnail} alt="" className="size-11 rounded-lg object-cover shadow-lg" />
                    : <div className="grid size-11 place-items-center rounded-lg bg-gradient-to-br from-[#3b2a55] to-[#1b2a3f] text-white/60"><Play size={16} /></div>}
                  <div className="min-w-0 flex-1">
                    <Label>{media?.source || 'Now playing'}</Label>
                    <p className="m-0 truncate text-[13px] font-medium text-white">{playing ? media.title : 'Nothing playing'}</p>
                    <p className="m-0 truncate text-[11.5px] text-white/55">{playing ? media.artist : 'Play something anywhere'}</p>
                  </div>
                </div>
                <div className="relative flex items-center justify-center gap-1.5">
                  <IconButton label="Previous" onClick={() => void kalki().post('/api/media/prev', {})}><SkipBack size={12} /></IconButton>
                  <IconButton label={media?.status === 'Playing' ? 'Pause' : 'Play'} active
                    onClick={() => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : '/api/media/play', {})}>
                    {media?.status === 'Playing' ? <Pause size={12} /> : <Play size={12} />}
                  </IconButton>
                  <IconButton label="Next" onClick={() => void kalki().post('/api/media/next', {})}><SkipForward size={12} /></IconButton>
                </div>
              </Tile>

              {/* Focus. */}
              <Tile label={focus?.active ? 'Stop focus session' : 'Start a 25 minute focus session'}
                onClick={() => void kalki().post(focus?.active ? '/api/focus/stop' : '/api/focus/start', focus?.active ? {} : { minutes: 25 })}
                className="justify-between">
                <div className="flex items-center justify-between"><Label>focus</Label><Chip tone="bg-[#e2843a]/20 text-[#f3b47a]"><Timer size={12} /></Chip></div>
                <span className="font-mono text-[22px] font-semibold leading-none text-white">
                  {focus?.active ? formatSeconds(focus.remainingSec ?? 0) : '25:00'}
                </span>
                <span className="text-[10.5px] text-white/50">{focus?.active ? 'Tap to stop' : 'Tap to start'}</span>
              </Tile>

              {/* Next event. */}
              <Tile className="justify-between">
                <div className="flex items-center justify-between"><Label>next up</Label><Chip tone="bg-[#5b8def]/20 text-[#9dbcf7]"><CalendarDays size={12} /></Chip></div>
                {status?.gcalConfigured
                  ? nextEvent
                    ? <><p className="m-0 line-clamp-2 text-[12px] font-medium leading-4 text-white">{nextEvent.summary}</p><span className="text-[10.5px] text-white/50">{nextEvent.when}</span></>
                    : <p className="m-0 text-[12px] text-white/60">Nothing else today</p>
                  : <p className="m-0 text-[11.5px] leading-4 text-white/40">Calendar not connected</p>}
              </Tile>

              {/* Approvals. */}
              <Tile label="Review approvals" onClick={() => kalki().openClassic('oversight')} className="justify-between">
                <div className="flex items-center justify-between"><Label>approvals</Label><Chip tone="bg-[#e8a95a]/18 text-[#f0c58d]"><Bell size={12} /></Chip></div>
                <span className="font-mono text-[22px] font-semibold leading-none text-white">{status?.pendingApprovals ?? '–'}</span>
                <span className="text-[10.5px] text-white/50">{status?.pendingApprovals ? 'Waiting for you' : 'All clear'}</span>
              </Tile>

              {/* This PC. */}
              <Tile className="justify-between">
                <div className="flex items-center justify-between"><Label>this pc</Label><Chip tone="bg-[#3fbfae]/18 text-[#86ddd1]"><Cpu size={12} /></Chip></div>
                <div className="space-y-1.5">
                  {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([name, value]) => (
                    <div key={name}>
                      <div className="flex justify-between font-mono text-[10.5px] text-white/75"><span>{name}</span><span>{value != null ? `${Math.round(value)}%` : '–'}</span></div>
                      <div className="mt-0.5 h-1 rounded-full bg-white/10"><div className="h-1 rounded-full bg-gradient-to-r from-[#3fbfae] to-[#9be3b4]" style={{ width: `${Math.min(100, value ?? 0)}%` }} /></div>
                    </div>
                  ))}
                </div>
              </Tile>

              {/* Mail. */}
              <Tile className="justify-between">
                <div className="flex items-center justify-between"><Label>mail</Label><Chip tone="bg-[#d46fa0]/18 text-[#eaa3c6]"><Mail size={12} /></Chip></div>
                {status?.gcalConfigured
                  ? <><span className="font-mono text-[22px] font-semibold leading-none text-white">{status.unreadImportant ?? 0}</span><span className="text-[10.5px] text-white/50">important unread</span></>
                  : <p className="m-0 text-[11.5px] leading-4 text-white/40">Gmail not connected</p>}
              </Tile>
            </div>
          ) : (
            <div className="notch-tile flex h-[212px] flex-col rounded-[16px] p-3">
              <div className="scroll-quiet flex-1 space-y-2.5 overflow-y-auto text-[12.5px] leading-5">
                {voice.heard || voice.reply ? (
                  <>
                    {voice.heard && <p className="m-0 ml-auto w-fit max-w-[80%] rounded-2xl bg-white/10 px-3 py-1.5 text-white">{voice.heard}</p>}
                    {voice.reply && <p className="m-0 max-w-[92%] text-white/80">{voice.reply}</p>}
                  </>
                ) : (
                  <div className="grid h-full place-items-center text-center text-white/40">
                    <div><Sparkles size={18} className="mx-auto mb-1.5" />Ask something, or {talkLabel.toLowerCase()}.</div>
                  </div>
                )}
              </div>
              <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); send() }}>
                <label htmlFor="notch-ask" className="sr-only">Ask KALKI</label>
                <input id="notch-ask" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask KALKI anything"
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
