/**
 * Home: a greeting, KALKI's orb with one line saying what it's doing, quick things to ask,
 * and live glass cards (focus, now playing, next up, this PC). Switch to chat to read and
 * type; sending anything switches to chat so the answer is visible. Every card shows real
 * service state, and says so when something isn't connected.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  AudioLines, Bug, CalendarDays, Cpu, MessageSquare, Mic, MicOff, Music2, Pause,
  Play, RotateCw, Search, Sparkles, Square, SquarePen, Timer, Trash2, Volume2, VolumeX,
} from 'lucide-react'
import { IDLE_VOICE, kalki, type BugDashboardData, type Prefs, type VoiceState } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'
import { voicePhase, phaseLine } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { Composer, MessageList } from '@/components/Conversation'
import { BugReportModal } from '@/components/BugReportModal'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string }

const QUICK = ['Brief me', "What's on my screen?", 'Play upbeat music and dance', "What's on today?"]

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Up late'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function ServiceProblem() {
  const sidecar = useStore((s) => s.sidecar)
  const [restarting, setRestarting] = useState(false)
  if (sidecar.phase !== 'failed') return null
  return (
    <div role="alert" className="mx-auto mt-4 flex max-w-[560px] items-center gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">
      <span className="flex-1">{sidecar.detail || "KALKI's service stopped."}</span>
      {kalki().sidecarRestart && (
        <button type="button" disabled={restarting}
          onClick={async () => { setRestarting(true); await kalki().sidecarRestart?.(); setRestarting(false) }}
          className="rounded-lg bg-fil px-3 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40">
          {restarting ? 'Restarting…' : 'Restart service'}
        </button>
      )}
      <button type="button" onClick={() => location.reload()} className="surface-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-text">
        <RotateCw size={13} aria-hidden="true" /> Reload
      </button>
    </div>
  )
}

function Card({ icon, tone, label, children, onClick }: {
  icon: ReactNode; tone: string; label: string; children: ReactNode; onClick?: () => void
}) {
  const body = (
    <>
      <div className="mb-3 flex items-center gap-2">
        <span className={`grid size-7 place-items-center rounded-lg ${tone}`}>{icon}</span>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{label}</span>
      </div>
      {children}
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className="glass-card glass-card-press flex min-h-[118px] flex-col p-4 text-left">{body}</button>
    : <div className="glass-card flex min-h-[118px] flex-col p-4">{body}</div>
}

function Cards({ onConnectCalendar }: { onConnectCalendar: () => void }) {
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [media, setMedia] = useState<NowPlaying | null>(null)

  useEffect(() => {
    if (!ready) return
    let stop = false
    const load = async () => {
      const r = await kalki().get<NowPlaying>('/api/media/now_json')
      if (!stop && r.ok) setMedia(r.data)
    }
    void load()
    const id = setInterval(load, 5000)
    return () => { stop = true; clearInterval(id) }
  }, [ready])

  const focus = status?.focus
  const next = status?.todayEvents?.[0]
  const playing = media && media.status !== 'NoMedia'
  const [liveRemaining, setLiveRemaining] = useState<number>(focus?.remainingSec ?? 0)

  useEffect(() => {
    setLiveRemaining(focus?.remainingSec ?? 0)
    if (!focus?.active) return
    const id = setInterval(() => {
      setLiveRemaining((s) => Math.max(0, s - 1))
    }, 1000)
    return () => clearInterval(id)
  }, [focus?.active, focus?.remainingSec])

  const mins = (s = 0) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  return (
    <div className="kl-card-grid grid w-full max-w-[860px] grid-cols-4 gap-3">
      <Card icon={<Timer size={14} />} tone="tone-amber" label="focus"
        onClick={() => void kalki().post(focus?.active ? '/api/focus/stop' : '/api/focus/start', focus?.active ? {} : { minutes: 25 })}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[24px] font-semibold leading-none text-text tabular-nums">
            {focus?.active ? mins(liveRemaining) : '25:00'}
          </span>
          <span className="grid size-7 shrink-0 place-items-center rounded-full border border-[#f7c873]/30 bg-[#f7c873]/10 text-[#fbe0a6]">
            {focus?.active ? <Pause size={12} /> : <Play size={12} className="translate-x-[0.5px]" />}
          </span>
        </div>
        <span className="mt-auto pt-2 text-[12px] text-mut">{focus?.active ? 'In focus. Tap to stop.' : 'Deep work session'}</span>
      </Card>
      <Card icon={<Music2 size={14} />} tone="tone-violet" label={media?.source || 'now playing'}
        onClick={playing ? () => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : '/api/media/play', {}) : undefined}>
        <div className="flex items-center gap-2.5">
          {media?.thumbnail
            ? <img src={media.thumbnail} alt="" className="size-10 rounded-lg object-cover" />
            : <span className="surface-pill grid size-10 place-items-center rounded-lg text-faint"><Play size={14} /></span>}
          <div className="min-w-0">
            <p className="m-0 truncate text-[13.5px] text-text">{playing ? media.title : 'Nothing playing'}</p>
            <p className="m-0 truncate text-[12px] text-mut">{playing ? media.artist : 'Music from any app shows here'}</p>
          </div>
        </div>
      </Card>
      <Card icon={<CalendarDays size={14} />} tone="tone-blue" label="next up">
        {status?.gcalConfigured
          ? next
            ? <><p className="m-0 line-clamp-2 text-[13.5px] text-text">{next.summary}</p><span className="mt-auto pt-2 text-[12px] text-mut">{next.when}</span></>
            : <p className="m-0 text-[13px] text-mut">Nothing else today</p>
          : <><p className="m-0 text-[13px] text-mut">Calendar isn't connected</p>
              <button type="button" onClick={onConnectCalendar} className="mt-auto w-fit pt-2 text-[12px] text-fil hover:underline">Connect</button></>}
      </Card>
      <Card icon={<Cpu size={14} />} tone="tone-teal" label="this pc">
        <div className="space-y-2">
          {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([name, value]) => (
            <div key={name}>
              <div className="flex justify-between font-mono text-[11px] text-t2"><span>{name}</span><span>{value != null ? `${Math.round(value)}%` : '–'}</span></div>
              <div className="mt-1 h-1 rounded-full bg-overlay"><div className="h-1 rounded-full bg-gradient-to-r from-[#3fbfae] to-[#9be3b4]" style={{ width: `${Math.min(100, value ?? 0)}%` }} /></div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

export function Home({
  onOpenIntegrations = () => undefined,
  forceChatView = false,
  onExitChatView,
}: {
  onOpenIntegrations?: () => void
  forceChatView?: boolean
  onExitChatView?: () => void
}) {
  const mode = useStore((s) => s.homeMode)
  const setMode = useStore((s) => s.setHomeMode)
  const send = useStore((s) => s.send)
  const messages = useStore((s) => s.messages)
  const recentThreads = useStore((s) => s.recentThreads)
  const threadId = useStore((s) => s.threadId)
  const newConversation = useStore((s) => s.newConversation)
  const loadThread = useStore((s) => s.loadThread)
  const refreshThreads = useStore((s) => s.refreshThreads)
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const streaming = useStore((s) => !!s.streamingId)
  const hasMessages = messages.length > 0
  const greetingLine = useStore((s) => s.startupGreeting)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [outputs, setOutputs] = useState<Array<{ deviceId: string; label: string }>>([])
  const [threadSearch, setThreadSearch] = useState('')
  const [bugOpen, setBugOpen] = useState(false)
  const [bugDashboard, setBugDashboard] = useState<BugDashboardData | null>(null)
  const phase = voicePhase(status, streaming)
  const name = status?.owner && status.owner !== 'YourName' ? status.owner.split(' ')[0] : ''
  const now = new Date()

  useEffect(() => {
    kalki().prefs.get().then(setPrefs)
    const offPrefs = kalki().prefs.onChange(setPrefs)
    const offVoice = kalki().voice.onState(setVoice)
    void navigator.mediaDevices?.enumerateDevices?.().then((devs) => {
      setOutputs(
        devs
          .filter((d) => d.kind === 'audiooutput' && d.deviceId)
          .map((d, idx) => ({ deviceId: d.deviceId, label: d.label || `Speaker ${idx + 1}` })),
      )
    }).catch(() => undefined)
    return () => { offPrefs(); offVoice() }
  }, [])

  useEffect(() => {
    let stop = false
    const fetchBugs = () => {
      void kalki().bugs?.summary?.().then((res) => {
        if (!stop && res) setBugDashboard({ signedIn: res.signedIn, account: res.account, recentReports: res.recentReports, error: res.error })
      }).catch(() => undefined)
    }
    fetchBugs()
    const offAcc = kalki().account.onChange(() => fetchBugs())
    return () => { stop = true; offAcc() }
  }, [])

  const toggleMute = () => {
    play('tick')
    void kalki().prefs.set({ speechMuted: !(prefs?.speechMuted ?? false) }).then(setPrefs)
  }

  const toggleWakeMic = () => {
    play('tick')
    const micMuted = Boolean(status?.listenerPaused || status?.listenerMicMuted)
    void kalki().post(micMuted ? '/api/listener/resume' : '/api/listener/pause', {})
  }

  const lastAssistantReply = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant' && messages[i].content.trim()) return messages[i].content.trim()
    }
    return voice.reply || greetingLine || ''
  }, [messages, voice.reply, greetingLine])

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase()
    if (!q) return recentThreads
    return recentThreads.filter((t) => (t.title || '').toLowerCase().includes(q))
  }, [recentThreads, threadSearch])

  const deleteCurrentThread = async () => {
    if (!threadId) return
    play('tick')
    await kalki().post('/api/threads/delete', { id: threadId })
    await refreshThreads()
    newConversation()
  }

  const inChat = forceChatView || mode === 'chat'
  const voiceLive = voice.phase === 'listening' || voice.phase === 'transcribing' || voice.phase === 'thinking' || voice.phase === 'speaking'
  const wakeMuted = Boolean(status?.listenerPaused || status?.listenerMicMuted)

  return (
    <div className="flex min-h-0 flex-1 flex-col kl-content-in">
      <div className="flex flex-wrap items-center gap-2.5 px-6 py-3">
        <button
          type="button"
          onClick={() => setBugOpen(true)}
          className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:border-fil/50 hover:text-text"
          title="Report a Closed Beta bug and earn reward points"
        >
          <Bug size={13} className="text-fil" aria-hidden="true" />
          <span>Report bug</span>
          <span className="rounded-full bg-fil/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-fil">
            {bugDashboard?.account ? `${bugDashboard.account.totalPoints} pts` : '+pts'}
          </span>
        </button>

        {inChat && (
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="surface-pill flex h-8 max-w-[230px] flex-1 items-center gap-1.5 rounded-lg px-2.5 text-[12px]">
              <Search size={12} className="shrink-0 text-faint" />
              <input
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Filter threads…"
                className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-faint"
              />
            </div>
            {filteredThreads.length > 0 && (
              <select
                value={threadId}
                onChange={(e) => {
                  const chosen = e.target.value
                  if (chosen) void loadThread(chosen)
                }}
                aria-label="Conversation history"
                className="surface-pill h-8 max-w-[200px] rounded-lg bg-raised px-2.5 text-[12px] text-t2 outline-none"
              >
                {!filteredThreads.some((t) => t.id === threadId) && <option value={threadId}>Current chat</option>}
                {filteredThreads.map((t) => (
                  <option key={t.id} value={t.id}>{(t.title || 'Untitled').slice(0, 36)}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => { play('tick'); newConversation() }}
              className="kl-btn-press surface-pill inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] text-t2 hover:text-text"
            >
              <SquarePen size={12} className="text-fil" /> New
            </button>
            {hasMessages && (
              <button
                type="button"
                onClick={() => void deleteCurrentThread()}
                className="kl-btn-press surface-pill grid size-8 place-items-center rounded-lg text-mut hover:text-dng"
                title="Delete current conversation"
                aria-label="Delete current conversation"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )}

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'}
            title={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'}
            className={`kl-btn-press grid size-8 place-items-center rounded-full ${
              prefs?.speechMuted ? 'bg-dng/15 text-dng' : 'surface-pill text-t2'
            }`}
          >
            {prefs?.speechMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              play('tick')
              if (forceChatView && onExitChatView) {
                setMode('voice')
                onExitChatView()
              } else {
                setMode(mode === 'voice' ? 'chat' : 'voice')
              }
            }}
            className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] text-t2"
          >
            {inChat
              ? <><AudioLines size={13} aria-hidden="true" /> Voice mode</>
              : <><MessageSquare size={13} aria-hidden="true" /> Chat mode</>}
          </button>
        </div>
      </div>
      <ServiceProblem />

      {!inChat ? (
        <div className="scroll-quiet flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 pb-8">
          <div className="mt-4 text-center">
            <p className="m-0 font-mono text-[11px] uppercase tracking-[0.2em] text-faint">
              {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="m-0 mt-1.5 font-display text-[30px] font-semibold tracking-tight text-text">
              {greeting()}{name ? `, ${name}` : ''}
            </h1>
            {greetingLine && (
              <p className="mx-auto mt-1.5 max-w-[560px] text-[13.5px] text-t2">{greetingLine}</p>
            )}
          </div>
          <div className="my-1 flex w-full justify-center"><Orb phase={phase} level={voice.level || status?.micLevel || 0} size={172} wide /></div>
          <p className="m-0 mb-2 text-[13.5px] text-mut" role="status" aria-live="polite">{phaseLine(phase, status)}</p>

          {/* Voice conversation controls & live transcript */}
          <div className="mb-4 flex w-full max-w-[660px] flex-col items-center gap-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={!ready}
                onClick={() => { play('tick'); kalki().voice.toggle() }}
                className={`kl-btn-press inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition ${
                  voice.phase === 'listening'
                    ? 'bg-dng text-white'
                    : 'bg-fil text-on-fil hover:opacity-90 disabled:opacity-40'
                }`}
              >
                <Mic size={14} className={voice.phase === 'listening' ? 'animate-pulse' : ''} />
                {voice.phase === 'listening' ? 'Finish speaking' : voice.phase === 'thinking' || voice.phase === 'transcribing' ? 'Processing…' : 'Push / Talk'}
              </button>

              {voiceLive && (
                <button
                  type="button"
                  onClick={() => { play('tick'); void kalki().voice.stop() }}
                  className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-dng hover:bg-dng/15"
                >
                  <Square size={12} fill="currentColor" /> Stop
                </button>
              )}

              {status?.listenerOnline && (
                <button
                  type="button"
                  onClick={toggleWakeMic}
                  className={`kl-btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] ${
                    wakeMuted ? 'bg-warn/15 text-warn' : 'surface-pill text-t2'
                  }`}
                >
                  {wakeMuted ? <MicOff size={12} /> : <Mic size={12} />}
                  {wakeMuted ? 'Mic muted' : 'Mic active'}
                </button>
              )}

              {lastAssistantReply && (
                <button
                  type="button"
                  onClick={() => { play('tick'); kalki().voice.say?.(lastAssistantReply) }}
                  className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text"
                >
                  <Volume2 size={12} /> Replay reply
                </button>
              )}

              {outputs.length > 0 && (
                <select
                  value={prefs?.outputDeviceId || ''}
                  onChange={(e) => void kalki().prefs.set({ outputDeviceId: e.target.value }).then(setPrefs)}
                  aria-label="Audio output device"
                  className="surface-pill max-w-[170px] truncate rounded-full bg-raised px-3 py-1.5 text-[11.5px] text-t2 outline-none"
                >
                  <option value="">System default speaker</option>
                  {outputs.map((o) => <option key={o.deviceId} value={o.deviceId}>{o.label}</option>)}
                </select>
              )}
            </div>

            {(voice.heard || voice.reply || voice.error) && (
              <div className="glass-card w-full space-y-1 px-4 py-2.5 text-[12.5px]">
                {voice.heard && <p className="m-0 text-mut"><span className="font-mono text-[10px] uppercase tracking-wider text-faint">You: </span>{voice.heard}</p>}
                {voice.reply && <p className="m-0 text-text"><span className="font-mono text-[10px] uppercase tracking-wider text-fil">KALKI: </span>{voice.reply}</p>}
                {voice.error && <p className="m-0 text-dng">{voice.error}</p>}
              </div>
            )}
          </div>

          <div className="mb-4 w-full max-w-[660px]"><Composer compact /></div>
          <div className="mb-6 flex flex-wrap justify-center gap-2">
            {QUICK.map((q) => (
              <button key={q} type="button" disabled={!ready || streaming} onClick={() => void send(q)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] text-t2 disabled:opacity-40">
                <Sparkles size={12} className="text-fil" aria-hidden="true" />{q}
              </button>
            ))}
          </div>
          <Cards onConnectCalendar={onOpenIntegrations} />
          {hasMessages && (
            <button type="button" onClick={() => setMode('chat')} className="mt-5 text-[12.5px] text-faint underline decoration-line underline-offset-4 hover:text-mut">
              Show the conversation ({messages.length})
            </button>
          )}
        </div>
      ) : (
        <>
          {hasMessages ? <MessageList /> : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <p className="m-0 font-display text-[22px] text-text">What can I do for you{name ? `, ${name}` : ''}?</p>
              <p className="m-0 text-[13px] text-mut">Ask a question, give a task, or say “brief me”.</p>
            </div>
          )}
          <Composer autoFocus />
        </>
      )}
      <BugReportModal
        open={bugOpen}
        onClose={() => setBugOpen(false)}
        dashboard={bugDashboard}
        onDashboardUpdate={setBugDashboard}
      />
    </div>
  )
}
