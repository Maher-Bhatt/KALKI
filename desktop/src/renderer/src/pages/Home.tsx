/**
 * Home: a greeting, KALKI's orb with one line saying what it's doing, quick things to ask,
 * and live glass cards (focus, now playing, next up, this PC). Switch to chat to read and
 * type; sending anything switches to chat so the answer is visible. Every card shows real
 * service state, and says so when something isn't connected.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AudioLines, CalendarDays, Cpu, Flame, HeartHandshake, Leaf, MessageSquare, Music2, Play, RotateCw, Sparkles, Timer, Volume2, VolumeX } from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { useStore } from '@/state/store'
import { voicePhase, phaseLine } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { Composer, MessageList } from '@/components/Conversation'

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
  if (sidecar.phase !== 'failed') return null
  return (
    <div role="alert" className="mx-auto mt-4 flex max-w-[560px] items-center gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">
      <span className="flex-1">{sidecar.detail || "KALKI's service stopped."}</span>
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
        <span className="font-mono text-[24px] font-semibold leading-none text-text">{focus?.active ? mins(liveRemaining) : '25:00'}</span>
        <span className="mt-auto pt-2 text-[12px] text-mut">{focus?.active ? 'In focus. Tap to stop.' : 'Tap to start a session'}</span>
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

export function Home({ onOpenIntegrations = () => undefined }: { onOpenIntegrations?: () => void }) {
  const mode = useStore((s) => s.homeMode)
  const setMode = useStore((s) => s.setHomeMode)
  const send = useStore((s) => s.send)
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const streaming = useStore((s) => !!s.streamingId)
  const hasMessages = useStore((s) => s.messages.length > 0)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [moodOverride, setMoodOverride] = useState<'buddy' | 'savage' | 'calm' | null>(null)
  const [greetingLine, setGreetingLine] = useState<string>('')
  const coldGreetedRef = useRef(false)
  const lastGreetAtRef = useRef(0)
  const phase = voicePhase(status, streaming)
  const name = status?.owner && status.owner !== 'YourName' ? status.owner.split(' ')[0] : ''
  const serverMood = (['buddy', 'savage', 'calm'].includes(String(status?.persona || ''))
    ? String(status?.persona)
    : status?.roastMode ? 'savage' : 'buddy') as 'buddy' | 'savage' | 'calm'
  const activeMood = moodOverride || serverMood
  const now = new Date()

  useEffect(() => {
    if (moodOverride && serverMood === moodOverride) setMoodOverride(null)
  }, [serverMood, moodOverride])

  useEffect(() => {
    kalki().prefs.get().then(setPrefs)
    return kalki().prefs.onChange(setPrefs)
  }, [])

  const triggerGreeting = async (reason: 'boot' | 'reopen', hiddenDurationSec = 0) => {
    const t = Date.now()
    if (t - lastGreetAtRef.current < 10_000) return
    lastGreetAtRef.current = t
    const r = await kalki().post<{ ok?: boolean; text?: string; mood?: string; shouldSpeak?: boolean; enabled?: boolean }>(
      '/api/greeting/startup',
      { reason, hiddenSec: hiddenDurationSec, speak: true },
    )
    if (!r.ok || !r.data?.enabled || !r.data.text) return
    setGreetingLine(r.data.text)
    kalki().pet.cue({ pose: reason === 'reopen' ? 'wave' : 'happy', text: r.data.text })
    if (r.data.shouldSpeak && !prefs?.speechMuted) {
      void say(r.data.text)
    }
  }

  useEffect(() => {
    if (!ready || coldGreetedRef.current) return
    coldGreetedRef.current = true
    void triggerGreeting('boot', 0)
  }, [ready])

  useEffect(() => {
    if (!kalki().onAppOpened) return
    return kalki().onAppOpened?.((info) => {
      if (!ready) return
      void triggerGreeting(info.reason || 'reopen', info.hiddenDurationSec || 0)
    })
  }, [ready, prefs?.speechMuted])

  const switchMood = async (m: 'buddy' | 'savage' | 'calm') => {
    play('tick')
    setMoodOverride(m)
    await kalki().post('/api/settings/save', { PERSONA: m, ROAST_MODE: m === 'savage' })
    const cueMap = { buddy: 'happy', savage: 'smirk', calm: 'idle' } as const
    kalki().pet.cue({ pose: cueMap[m], text: m === 'savage' ? 'Savage mode armed.' : m === 'calm' ? 'Calm focus mode.' : 'Buddy mode ready.' })
  }

  const toggleMute = () => {
    play('tick')
    void kalki().prefs.set({ speechMuted: !(prefs?.speechMuted ?? false) }).then(setPrefs)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col kl-content-in">
      <div className="flex items-center gap-2.5 px-6 py-3.5">
        <div
          role="group"
          aria-label="KALKI Mood"
          className="surface-pill inline-flex items-center gap-0.5 rounded-full p-0.5 text-[11.5px]"
        >
          {([
            { id: 'buddy', label: 'Buddy', icon: HeartHandshake },
            { id: 'savage', label: 'Savage', icon: Flame },
            { id: 'calm', label: 'Calm', icon: Leaf },
          ] as const).map(({ id, label, icon: Icon }) => {
            const on = activeMood === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => void switchMood(id)}
                aria-pressed={on}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                  on
                    ? id === 'savage'
                      ? 'bg-accent/20 text-accent shadow-xs'
                      : 'bg-panel-2 text-text shadow-xs'
                    : 'text-mut hover:text-text'
                }`}
              >
                <Icon size={11.5} aria-hidden="true" />
                {label}
              </button>
            )
          })}
        </div>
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
          <button type="button" onClick={() => { play('tick'); setMode(mode === 'voice' ? 'chat' : 'voice') }}
            className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] text-t2">
            {mode === 'voice' ? <><MessageSquare size={13} aria-hidden="true" /> Switch to chat mode</> : <><AudioLines size={13} aria-hidden="true" /> Switch to voice mode</>}
          </button>
        </div>
      </div>
      <ServiceProblem />

      {mode === 'voice' ? (
        <div className="scroll-quiet flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 pb-8">
          <div className="mt-6 text-center">
            <p className="m-0 font-mono text-[11px] uppercase tracking-[0.2em] text-faint">
              {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="m-0 mt-2 font-display text-[30px] font-semibold tracking-tight text-text">
              {greeting()}{name ? `, ${name}` : ''}
            </h1>
            {greetingLine && (
              <p className="mx-auto mt-1.5 max-w-[560px] text-[13.5px] text-t2">{greetingLine}</p>
            )}
          </div>
          <div className="my-2"><Orb phase={phase} level={status?.micLevel ?? 0} size={220} /></div>
          <p className="m-0 mb-5 text-[13.5px] text-mut" role="status" aria-live="polite">{phaseLine(phase, status)}</p>
          <div className="mb-4 w-full max-w-[640px]"><Composer /></div>
          <div className="mb-7 flex flex-wrap justify-center gap-2">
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
              Show the conversation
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
    </div>
  )
}
