/**
 * The notch: a small black tab at the top of the screen that opens into a panel on hover.
 *
 * Collapsed it shows KALKI's state; while you talk it grows to show a live waveform and
 * what was heard. Open, it has KALKI's own tiles: talk, now playing, focus timer, next
 * event, approvals, this PC, mail, and the pet. A chat tab shows the last exchange and
 * takes a typed question. Everything shown comes from the service or the voice engine.
 *
 * The window is click-through except the tab or panel itself, and never takes focus
 * unless you click into the chat box.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AudioLines, Bell, Brain, CalendarDays, Cpu, Eye, EyeOff, LayoutGrid, Mail, MessageSquare, Mic, MicOff,
  Pause, Play, SkipBack, SkipForward, Square, Timer, ExternalLink,
} from 'lucide-react'
import { IDLE_VOICE, kalki, trackOverlayHits, type Prefs, type VoiceState } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { ask, startVoiceEngine } from '@/audio/voiceEngine'
import { play, setSoundsEnabled } from '@/audio/sfx'
import { Mascot } from '@/pet/Mascot'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string }

const CLOSE_DELAY_MS = 380

function Waveform({ level, bars = 18, live = true }: { level: number; bars?: number; live?: boolean }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setTick((t) => t + 1), 70)
    return () => clearInterval(id)
  }, [live])
  return (
    <div className="flex h-5 items-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const wave = Math.abs(Math.sin(i * 0.9 + tick * 0.55))
        const h = live ? 3 + Math.min(1, level) * 17 * (0.35 + wave * 0.65) : 3
        return <span key={i} className="w-[3px] rounded-full bg-[#efe3cf] transition-[height] duration-75" style={{ height: h }} />
      })}
    </div>
  )
}

function Tile({ children, className = '', onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  const base = `relative flex flex-col overflow-hidden rounded-[18px] bg-[#141414] p-3.5 text-left ${className}`
  return onClick
    ? <button type="button" aria-label={label} onClick={() => { play('tick'); onClick() }} className={`${base} transition-colors hover:bg-[#1b1b1b]`}>{children}</button>
    : <div className={base}>{children}</div>
}

function Caption({ children }: { children: ReactNode }) {
  return <span className="text-[12px] text-[#8a8a8a]">{children}</span>
}

function IconButton({ label, onClick, children, active = false }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={() => { play('tick'); onClick() }}
      className={`grid size-9 place-items-center rounded-full ${active ? 'bg-[#2a2a2a] text-white' : 'bg-[#161616] text-[#bdbdbd] hover:bg-[#222] hover:text-white'}`}>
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
    return () => { offPrefs(); offVoice(); offHits() }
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

  let badge = { text: 'Offline', dot: 'bg-[#e06a5f]', tone: 'text-[#f19a90] bg-[#e06a5f]/14' }
  if (ready) badge = { text: 'Ready', dot: 'bg-[#5fb87a]', tone: 'text-[#8fd3a1] bg-[#5fb87a]/12' }
  if (ready && status.pendingApprovals) badge = { text: `${status.pendingApprovals} waiting`, dot: 'bg-[#d99a4e]', tone: 'text-[#e8b878] bg-[#d99a4e]/14' }
  if (live && voice.phase !== 'error') badge = { text: voiceWords(voice), dot: 'bg-[#efe3cf] animate-pulse', tone: 'text-[#efe3cf] bg-white/8' }

  const micMuted = !!(status?.listenerPaused || status?.listenerMicMuted)
  const focus = status?.focus
  const nextEvent = status?.todayEvents?.[0]

  const send = () => {
    const q = question.trim()
    if (!q) return
    setQuestion('')
    void ask(q)
  }

  // ── Collapsed ───────────────────────────────────────────────────────────
  const collapsed = (
    <div data-hit onMouseEnter={enter}
      className={`mx-auto flex h-[34px] items-center justify-center gap-2.5 rounded-b-[16px] bg-black px-4 shadow-[0_6px_20px_rgba(0,0,0,0.35)] transition-all duration-300 ${
        live ? 'w-[380px]' : docked ? 'w-[150px]' : 'w-[200px]'} ${hoverOnly && !live ? 'opacity-0 hover:opacity-100' : ''}`}>
      {live ? (
        <>
          {voice.phase === 'listening' || voice.phase === 'speaking'
            ? <Waveform level={voice.level} />
            : <span className="size-2 animate-pulse rounded-full bg-[#efe3cf]" aria-hidden="true" />}
          <span className="truncate text-[12px] text-[#d4d4d4]" role="status">
            {voice.phase === 'speaking' && voice.reply ? voice.reply : voice.heard || voiceWords(voice)}
          </span>
        </>
      ) : docked ? (
        <button type="button" onPointerDown={(e) => { if (e.button === 0) kalki().pet.pullOut() }} title="Drag the pet out" aria-label="Drag the pet out of the notch"
          className="-mb-3 h-[44px] overflow-hidden">
          <div className="translate-y-[2px]"><Mascot pose="sleep" size={48} /></div>
        </button>
      ) : (
        <span className={`size-1.5 rounded-full ${badge.dot}`} aria-label={badge.text} />
      )}
    </div>
  )

  // ── Open ────────────────────────────────────────────────────────────────
  const panel = (
    <div data-hit onMouseEnter={enter} onMouseLeave={leave}
      className="mx-auto w-[720px] rounded-b-[30px] bg-black px-5 pb-5 pt-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
      <div className="mb-4 flex items-center gap-2">
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-wider ${badge.tone}`}>
          <span className={`size-2 rounded-full ${badge.dot}`} aria-hidden="true" />{badge.text}
        </span>
        <IconButton label="Open KALKI" onClick={() => kalki().showMain()}><ExternalLink size={15} /></IconButton>
        {docked && (
          <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('pop'); kalki().pet.pullOut() } }} title="Drag the pet out, or click to wake it"
            className="flex h-9 items-center gap-1.5 overflow-hidden rounded-full bg-[#161616] pl-1 pr-3 text-[12px] text-[#bdbdbd] hover:bg-[#222] hover:text-white">
            <span className="-mb-2"><Mascot pose="sleep" size={34} /></span>Wake up
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {(voice.phase === 'speaking' || status?.speaking) && (
            <IconButton label="Stop talking" onClick={() => void kalki().post('/api/stop', {})}><Square size={13} fill="currentColor" /></IconButton>
          )}
          {status?.listenerOnline && (
            <IconButton label={micMuted ? 'Turn the wake word back on' : 'Stop listening for "Hey KALKI"'} active={micMuted}
              onClick={() => void kalki().post(micMuted ? '/api/listener/resume' : '/api/listener/pause', {})}>
              {micMuted ? <MicOff size={15} /> : <Mic size={15} />}
            </IconButton>
          )}
          <IconButton label={prefs?.petVisible ? 'Hide the pet' : 'Show the pet'} onClick={() => void kalki().prefs.set({ petVisible: !prefs?.petVisible })}>
            {prefs?.petVisible ? <Eye size={15} /> : <EyeOff size={15} />}
          </IconButton>
          <div className="flex rounded-full bg-[#161616] p-0.5" role="tablist" aria-label="Notch view">
            <button type="button" role="tab" aria-selected={tab === 'grid'} aria-label="Tiles" onClick={() => setTab('grid')}
              className={`grid size-8 place-items-center rounded-full ${tab === 'grid' ? 'bg-[#2a2a2a] text-white' : 'text-[#8a8a8a]'}`}><LayoutGrid size={15} /></button>
            <button type="button" role="tab" aria-selected={tab === 'chat'} aria-label="Chat" onClick={() => setTab('chat')}
              className={`grid size-8 place-items-center rounded-full ${tab === 'chat' ? 'bg-[#2a2a2a] text-white' : 'text-[#8a8a8a]'}`}><MessageSquare size={15} /></button>
          </div>
        </div>
      </div>

      {tab === 'grid' ? (
        <div className="grid h-[300px] grid-cols-4 grid-rows-2 gap-3">
          {/* Talk. */}
          <Tile label="Talk to KALKI" onClick={() => kalki().voice.toggle()}
            className={`items-center justify-center gap-2 ${live ? 'bg-[#efe3cf]! text-[#141210]' : 'bg-[#efe3cf]/92! text-[#141210] hover:bg-[#efe3cf]!'}`}>
            {live && (voice.phase === 'listening' || voice.phase === 'speaking') ? <Waveform level={voice.level} bars={12} /> : <AudioLines size={26} />}
            <span className="text-[15px] font-semibold">{live && voice.phase !== 'error' ? voiceWords(voice) : 'Talk'}</span>
            <span className="text-[11.5px] opacity-70">{talkLabel}</span>
          </Tile>

          {/* Now playing. */}
          <Tile className="col-span-2 justify-between">
            <div className="flex items-start gap-3">
              {media?.thumbnail
                ? <img src={media.thumbnail} alt="" className="size-14 rounded-xl object-cover" />
                : <div className="grid size-14 place-items-center rounded-xl bg-[#1f1f1f] text-[#6b6b6b]"><Play size={20} /></div>}
              <div className="min-w-0 flex-1">
                <Caption>{media?.source || 'Now playing'}</Caption>
                <p className="m-0 truncate text-[15px] font-medium text-white">{media && media.status !== 'NoMedia' ? media.title : 'Nothing playing'}</p>
                <p className="m-0 truncate text-[12.5px] text-[#a3a3a3]">{media?.artist}</p>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2">
              <IconButton label="Previous" onClick={() => void kalki().post('/api/media/prev', {})}><SkipBack size={15} /></IconButton>
              <IconButton label={media?.status === 'Playing' ? 'Pause' : 'Play'}
                onClick={() => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : '/api/media/play', {})}>
                {media?.status === 'Playing' ? <Pause size={15} /> : <Play size={15} />}
              </IconButton>
              <IconButton label="Next" onClick={() => void kalki().post('/api/media/next', {})}><SkipForward size={15} /></IconButton>
            </div>
          </Tile>

          {/* Focus. */}
          <Tile label={focus?.active ? 'Stop focus session' : 'Start a 25 minute focus session'}
            onClick={() => void kalki().post(focus?.active ? '/api/focus/stop' : '/api/focus/start', focus?.active ? {} : { minutes: 25 })}
            className="justify-between">
            <Caption>focus</Caption>
            <span className="font-mono text-[30px] font-semibold leading-none text-white">
              {focus?.active ? formatSeconds(focus.remainingSec ?? 0) : '25:00'}
            </span>
            <span className="flex items-center gap-1.5 text-[12px] text-[#a3a3a3]"><Timer size={13} />{focus?.active ? 'Tap to stop' : 'Tap to start'}</span>
          </Tile>

          {/* Next event. */}
          <Tile className="justify-between">
            <Caption>next up</Caption>
            {status?.gcalConfigured
              ? nextEvent
                ? <><p className="m-0 line-clamp-2 text-[14px] font-medium text-white">{nextEvent.summary}</p><span className="text-[12px] text-[#a3a3a3]">{nextEvent.when}</span></>
                : <p className="m-0 text-[14px] text-[#a3a3a3]">Nothing else today</p>
              : <p className="m-0 text-[13px] text-[#6b6b6b]">Calendar isn't connected</p>}
            <CalendarDays size={16} className="text-[#6b6b6b]" />
          </Tile>

          {/* Approvals. */}
          <Tile label="Review approvals" onClick={() => kalki().openClassic('oversight')} className="justify-between">
            <Caption>approvals</Caption>
            <span className="font-mono text-[30px] font-semibold leading-none text-white">{status?.pendingApprovals ?? '–'}</span>
            <span className="flex items-center gap-1.5 text-[12px] text-[#a3a3a3]"><Bell size={13} />{status?.pendingApprovals ? 'Waiting for you' : 'All clear'}</span>
          </Tile>

          {/* This PC. */}
          <Tile className="justify-between">
            <Caption>this pc</Caption>
            <div className="space-y-1.5">
              {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([name, value]) => (
                <div key={name}>
                  <div className="flex justify-between font-mono text-[12px] text-[#d4d4d4]"><span>{name}</span><span>{value != null ? `${Math.round(value)}%` : '–'}</span></div>
                  <div className="mt-1 h-1 rounded-full bg-[#262626]"><div className="h-1 rounded-full bg-[#efe3cf]" style={{ width: `${Math.min(100, value ?? 0)}%` }} /></div>
                </div>
              ))}
            </div>
            <Cpu size={16} className="text-[#6b6b6b]" />
          </Tile>

          {/* Mail. */}
          <Tile className="justify-between">
            <Caption>important mail</Caption>
            {status?.gcalConfigured
              ? <span className="font-mono text-[30px] font-semibold leading-none text-white">{status.unreadImportant ?? 0}</span>
              : <p className="m-0 text-[13px] text-[#6b6b6b]">Gmail isn't connected</p>}
            <Mail size={16} className="text-[#6b6b6b]" />
          </Tile>
        </div>
      ) : (
        <div className="flex h-[300px] flex-col rounded-[18px] bg-[#0f0f0f] p-4">
          <div className="scroll-quiet flex-1 space-y-3 overflow-y-auto text-[13.5px] leading-6">
            {voice.heard || voice.reply ? (
              <>
                {voice.heard && <p className="m-0 ml-auto max-w-[80%] w-fit rounded-2xl bg-[#1f1f1f] px-3.5 py-2 text-white">{voice.heard}</p>}
                {voice.reply && <p className="m-0 max-w-[90%] text-[#d4d4d4]">{voice.reply}</p>}
              </>
            ) : (
              <div className="grid h-full place-items-center text-center text-[#6b6b6b]">
                <div><Brain size={22} className="mx-auto mb-2" />Ask something here, or {talkLabel.toLowerCase()}.</div>
              </div>
            )}
          </div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
            <label htmlFor="notch-ask" className="sr-only">Ask KALKI</label>
            <input id="notch-ask" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask KALKI anything"
              onMouseDown={() => kalki().overlay.focus(true)} onBlur={() => kalki().overlay.focus(false)}
              className="min-w-0 flex-1 rounded-xl border border-[#262626] bg-black px-3 py-2 text-[13.5px] text-white outline-none placeholder:text-[#5c5c5c] focus:border-[#efe3cf]/50" />
            <button type="submit" disabled={!question.trim() || !ready} className="rounded-xl bg-[#efe3cf] px-4 text-[13px] font-semibold text-[#141210] disabled:opacity-40">Ask</button>
          </form>
        </div>
      )}
    </div>
  )

  if (prefs?.notchMode === 'off') return null
  return <div className="fixed inset-x-0 top-0 select-none">{open ? panel : collapsed}</div>
}
