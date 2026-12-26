import { uiText } from '@/lib/uiText'
import { stopLiveAudioAndScreen } from '@/audio/liveEngine'
import { usePlan } from '@/lib/plan'
/**
 * Home: Obsidian workstation landing view inspired by the official KALKI v2 identity:
 * - Left-aligned BrandMark + personalized greeting + collapsible Voice Mode visualizer
 * - Unified multi-line Composer with mic, attachments, screen analysis & ember Send
 * - 5 quick action pills + 4-card Bento telemetry row (Focus, Now Playing, Next Event, This PC)
 * - Live Recent Conversations feed with snippet preview, relative time & 1-click thread launch
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  AudioLines, Bug, CalendarDays, Check, ChevronRight, Code2, Cpu, FileText, Hand,
  Maximize2, MessageSquare, Mic, MicOff, Monitor, MoreVertical, Music2, Palette, Pause, Play,
  Radio, RotateCw, Search, Send, Settings, SkipBack, SkipForward, Square, SquarePen,
  Target, Trash2, Volume2, VolumeX, X, Zap,
} from 'lucide-react'
import { IDLE_VOICE, kalki, type BugDashboardData, type LiveCopilotState, type Prefs, type VoiceState } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { computeFocusRemainingSec, useStore, type ThreadSummary } from '@/state/store'
import { voicePhase, phaseLine } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { BrandMark } from '@/components/BrandMark'
import { ExampleReview } from '@/components/ExampleReview'
import { SessionControls } from '@/components/SessionControls'
import { Composer, MessageList } from '@/components/Conversation'
import { BugReportModal } from '@/components/BugReportModal'
import type { Page } from '@/components/Shell'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string }

type TimeBucket = 'night' | 'morning' | 'afternoon' | 'evening'
type PersonaKey = 'buddy' | 'savage' | 'calm'

const HERO_GREETINGS: Record<string, Record<PersonaKey, Record<TimeBucket, string>>> = {
  en: {
    buddy: { night: 'Up late', morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening' },
    calm: { night: 'Quiet night', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' },
    savage: { night: 'Still awake', morning: 'Lock in', afternoon: 'Back at it', evening: 'Evening grind' },
  },
  'hi-Latn': {
    buddy: { night: 'Late night chal raha hai', morning: 'Suprabhat', afternoon: 'Kya scene hai', evening: 'Shubh sandhya' },
    calm: { night: 'Shaant raat', morning: 'Suprabhat', afternoon: 'Namaste', evening: 'Shubh sandhya' },
    savage: { night: 'Abhi bhi jaag rahe ho', morning: 'Utho aur phodo', afternoon: 'Kaam pe lago', evening: 'Shaam ka grind' },
  },
  'hi-IN': {
    buddy: { night: 'देर रात तक काम', morning: 'सुप्रभात', afternoon: 'नमस्ते', evening: 'शुभ संध्या' },
    calm: { night: 'शांत रात्रि', morning: 'सुप्रभात', afternoon: 'नमस्ते', evening: 'शुभ संध्या' },
    savage: { night: 'अभी भी जाग रहे हो', morning: 'उठो, कमाल करते हैं', afternoon: 'अब काम पर लगो', evening: 'शाम की रफ़्तार' },
  },
  'es-ES': {
    buddy: { night: 'Trasnochando', morning: 'Buenos días', afternoon: 'Buenas tardes', evening: 'Buenas noches' },
    calm: { night: 'Noche tranquila', morning: 'Buenos días', afternoon: 'Buenas tardes', evening: 'Buenas noches' },
    savage: { night: '¿Aún despierto?', morning: 'A por todas', afternoon: 'Sin excusas', evening: 'Turno nocturno' },
  },
  'fr-FR': {
    buddy: { night: 'Nuit tardive', morning: 'Bonjour', afternoon: 'Bon après-midi', evening: 'Bonsoir' },
    calm: { night: 'Nuit calme', morning: 'Bonjour', afternoon: 'Bon après-midi', evening: 'Bonsoir' },
    savage: { night: 'Toujours debout', morning: 'En piste', afternoon: 'On accélère', evening: 'Session du soir' },
  },
  'de-DE': {
    buddy: { night: 'Noch wach', morning: 'Guten Morgen', afternoon: 'Guten Tag', evening: 'Guten Abend' },
    calm: { night: 'Ruhige Nacht', morning: 'Guten Morgen', afternoon: 'Guten Tag', evening: 'Guten Abend' },
    savage: { night: 'Immer noch wach', morning: 'Vollgas', afternoon: 'Weiter geht’s', evening: 'Abend-Sprint' },
  },
  'ja-JP': {
    buddy: { night: '夜更かし中', morning: 'おはようございます', afternoon: 'こんにちは', evening: 'こんばんは' },
    calm: { night: '静かな夜', morning: 'おはようございます', afternoon: 'こんにちは', evening: 'こんばんは' },
    savage: { night: 'まだ起きてるの', morning: 'さあ行くぞ', afternoon: '集中タイム', evening: '夜のラストスパート' },
  },
}

function greeting(sttLanguage?: string, persona?: string): string {
  const h = new Date().getHours()
  const bucket: TimeBucket = h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
  const p: PersonaKey = persona === 'savage' ? 'savage' : persona === 'calm' ? 'calm' : 'buddy'
  const lang = sttLanguage && sttLanguage in HERO_GREETINGS ? sttLanguage : 'en'
  return HERO_GREETINGS[lang][p][bucket]
}

function relativeTime(ts?: number): string {
  if (!ts) return 'Recent'
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  const days = Math.floor(diffSec / 86400)
  return `${days}d ago`
}

function threadSnippet(th: ThreadSummary): string {
  const msgs = th.messages ?? []
  for (let i = msgs.length - 1; i >= 0; i--) {
    const c = (msgs[i].content || '').replace(/\s+/g, ' ').trim()
    if (c) return c
  }
  return 'Conversation saved in KALKI history'
}

function ThreadIcon({ title }: { title: string }) {
  const t = title.toLowerCase()
  if (t.includes('code') || t.includes('web') || t.includes('system') || t.includes('dev') || t.includes('fix')) {
    return <Code2 size={15} className="text-sea" />
  }
  if (t.includes('music') || t.includes('playlist') || t.includes('song')) {
    return <Music2 size={15} className="text-sage" />
  }
  if (t.includes('plan') || t.includes('study') || t.includes('day') || t.includes('morning')) {
    return <CalendarDays size={15} className="text-honey" />
  }
  return <FileText size={15} className="text-fil" />
}

function ServiceProblem() {
  const sidecar = useStore((s) => s.sidecar)
  const [restarting, setRestarting] = useState(false)
  if (sidecar.phase !== 'failed') return null
  return (
    <div role="alert" className="mx-auto mt-4 flex max-w-[680px] items-center gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">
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

function BentoCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`glass-card flex min-h-[128px] flex-col justify-between p-4 ${className}`.trim()}>
      {children}
    </div>
  )
}

function Cards({
  onConnectCalendar,
  onNavigate,
  labsEnabled,
}: {
  onConnectCalendar: () => void
  onNavigate: (page: Page) => void
  labsEnabled: boolean
}) {
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const focusServerOffsetSec = useStore((s) => s.focusServerOffsetSec)
  const startFocus = useStore((s) => s.startFocus)
  const pauseFocus = useStore((s) => s.pauseFocus)
  const resumeFocus = useStore((s) => s.resumeFocus)
  const stopFocus = useStore((s) => s.stopFocus)
  const [media, setMedia] = useState<NowPlaying | null>(null)

  const refreshMedia = async () => {
    const r = await kalki().get<NowPlaying>('/api/media/now_json')
    if (r.ok) setMedia(r.data)
  }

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
  const [liveRemaining, setLiveRemaining] = useState<number>(() =>
    computeFocusRemainingSec(focus, focusServerOffsetSec),
  )

  useEffect(() => {
    const syncRemaining = () => {
      setLiveRemaining(computeFocusRemainingSec(focus, focusServerOffsetSec))
    }
    syncRemaining()
    if (!focus?.active || focus?.paused) return
    const id = setInterval(syncRemaining, 500)
    return () => clearInterval(id)
  }, [
    focus,
    focus?.active,
    focus?.paused,
    focus?.endsAt,
    focus?.pauseRemainingSec,
    focus?.remainingSec,
    focusServerOffsetSec,
  ])

  const mins = (s = 0) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  const focusSubtitle = focus?.active
    ? focus.paused
      ? (focus.mode === 'pomodoro' ? `Paused · C${focus.cycle ?? 1}` : 'Paused')
      : focus.mode === 'pomodoro'
        ? `Cycle ${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}`
        : (focus.label || 'In focus')
    : 'Deep work session'

  return (
    <div className="kl-card-grid grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Focus Timer */}
      <BentoCard>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-t2">
            <Target size={14} className="text-fil" /> Focus
          </span>
          <button
            type="button"
            onClick={() => { play('tick'); onNavigate('planner') }}
            title="Open Focus & Tasks in Planner"
            aria-label="Open Planner"
            className="text-faint hover:text-text"
          >
            <Maximize2 size={12} />
          </button>
        </div>

        <div className="my-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[26px] font-semibold leading-none tracking-tight text-text tabular-nums">
              {focus?.active ? mins(liveRemaining) : '25:00'}
            </div>
            <div className="mt-1.5 truncate text-[11.5px] text-mut">
              {focusSubtitle}
            </div>
          </div>
          {focus?.active ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  play('tick')
                  void (focus.paused ? resumeFocus() : pauseFocus())
                }}
                aria-label={focus.paused ? 'Resume focus session' : 'Pause focus session'}
                title={focus.paused ? 'Resume' : 'Pause'}
                className="kl-btn-press grid size-8 place-items-center rounded-full border border-fil/45 bg-fil/15 text-fil hover:bg-fil/25"
              >
                {focus.paused ? <Play size={13} className="translate-x-[0.5px]" /> : <Pause size={13} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  play('tick')
                  void stopFocus()
                }}
                aria-label="Stop focus session"
                title="Stop focus"
                className="kl-btn-press grid size-8 place-items-center rounded-full border border-dng/35 bg-dng/12 text-dng hover:bg-dng/22"
              >
                <Square size={11} fill="currentColor" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                play('tick')
                void startFocus(25)
              }}
              aria-label="Start 25-minute focus session"
              className="kl-btn-press grid size-9 shrink-0 place-items-center rounded-full border border-fil/45 bg-fil/15 text-fil hover:bg-fil/25"
            >
              <Play size={14} className="translate-x-[0.5px]" />
            </button>
          )}
        </div>
      </BentoCard>

      {/* 2. Now Playing */}
      <BentoCard>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-t2">
            <Music2 size={14} className="text-sea" /> Now Playing
          </span>
          <span className={`size-2 rounded-full ${media?.status === 'Playing' ? 'bg-ok' : 'bg-ok/55'}`} title={media?.source || 'Music'} />
        </div>

        <button
          type="button"
          onClick={() => { play('tick'); onNavigate('music') }}
          className="my-1.5 flex items-center gap-2.5 text-left"
        >
          {media?.thumbnail
            ? <img src={media.thumbnail} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
            : <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-subtle bg-overlay text-mut"><Music2 size={14} /></span>}
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-[12.5px] font-medium text-text">{playing ? media.title : 'Nothing Playing'}</p>
            <p className="m-0 truncate text-[11px] text-mut">{playing ? media.artist : 'Open Music Studio'}</p>
          </div>
        </button>

        <div className="flex items-center justify-between border-t border-subtle pt-1.5">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => void kalki().post('/api/media/prev', {}).then(refreshMedia)} aria-label="Previous track" className="grid size-6 place-items-center rounded text-mut hover:bg-overlay hover:text-text">
              <SkipBack size={11} />
            </button>
            <button
              type="button"
              onClick={() => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : '/api/media/play', {}).then(refreshMedia)}
              aria-label={media?.status === 'Playing' ? 'Pause' : 'Play'}
              className="grid size-6 place-items-center rounded-full bg-overlay text-text hover:bg-float"
            >
              {media?.status === 'Playing' ? <Pause size={11} /> : <Play size={11} className="translate-x-[0.5px]" />}
            </button>
            <button type="button" onClick={() => void kalki().post('/api/media/next', {}).then(refreshMedia)} aria-label="Next track" className="grid size-6 place-items-center rounded text-mut hover:bg-overlay hover:text-text">
              <SkipForward size={11} />
            </button>
          </div>
          <span className="truncate font-mono text-[10px] text-ok">{media?.source || 'Music'}</span>
        </div>
      </BentoCard>

      {/* 3. Next Event */}
      <BentoCard>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-t2">
            <CalendarDays size={14} className="text-sea" /> Next Event
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            play('tick')
            if (status?.gcalConfigured) onNavigate('planner')
            else onConnectCalendar()
          }}
          className="group my-1 flex flex-1 items-center justify-between gap-2 text-left"
        >
          <div className="min-w-0 flex-1">
            {status?.gcalConfigured ? (
              next ? (
                <>
                  <p className="m-0 truncate text-[13.5px] font-medium text-text">{next.summary}</p>
                  <p className="m-0 mt-1 truncate text-[11.5px] text-mut">{next.when}</p>
                </>
              ) : (
                <>
                  <p className="m-0 text-[13px] font-medium text-text">Clear schedule</p>
                  <p className="m-0 mt-1 text-[11.5px] text-mut">No upcoming events today</p>
                </>
              )
            ) : (
              <>
                <p className="m-0 text-[13px] font-medium text-text">Calendar not linked</p>
                <p className="m-0 mt-1 text-[11.5px] text-fil group-hover:underline">Connect Calendar</p>
              </>
            )}
          </div>
          <ChevronRight size={14} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-text" />
        </button>
      </BentoCard>

      {/* 4. This PC */}
      <BentoCard>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-t2">
            <Cpu size={14} className="text-sage" /> This PC
          </span>
        </div>

        <div className="my-1.5 space-y-2">
          {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([label, val]) => (
            <div key={label}>
              <div className="flex justify-between font-mono text-[10.5px] text-t2">
                <span className="text-mut">{uiText(label)}</span>
                <span className="tabular-nums">{val != null ? `${Math.round(val)}%` : '–'}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-overlay">
                <div
                  className="h-1.5 rounded-full bg-gradient-to-r from-sun to-honey transition-[width] duration-300"
                  style={{ width: `${Math.min(100, val ?? 0)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {labsEnabled && <button
          type="button"
          onClick={() => { play('tick'); onNavigate('system') }}
          className="group flex items-center justify-between text-left text-[11px] text-mut hover:text-text"
        >
          <span className="truncate">
            {status?.osLabel || 'Windows'}{status?.ramTotalGb ? ` · ${status.ramTotalGb} GB` : ''}
          </span>
          <ChevronRight size={12} className="shrink-0 text-faint group-hover:translate-x-0.5 group-hover:text-text" />
        </button>}
      </BentoCard>
    </div>
  )
}

export function Home({
  onOpenIntegrations = () => undefined,
  onNavigate = () => undefined,
  forceChatView = false,
  onExitChatView,
}: {
  onOpenIntegrations?: () => void
  onNavigate?: (page: Page, subTab?: string) => void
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
  const focusNudge = useStore((s) => s.focusNudge)
  const dismissFocusNudge = useStore((s) => s.dismissFocusNudge)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [liveCopilot, setLiveCopilot] = useState<LiveCopilotState | null>(null)
  const { paid: liveAllowed } = usePlan()
  const [liveBusy, setLiveBusy] = useState(false)
  const [liveErr, setLiveErr] = useState('')
  const [liveDraft, setLiveDraft] = useState('')
  const [liveApprovals, setLiveApprovals] = useState<Array<{ id: string; description: string }>>([])
  const [liveApprovalBusyId, setLiveApprovalBusyId] = useState<string | null>(null)
  const [voiceDrawer, setVoiceDrawer] = useState(false)
  const [outputs, setOutputs] = useState<Array<{ deviceId: string; label: string }>>([])
  const [threadSearch, setThreadSearch] = useState('')
  const [bugOpen, setBugOpen] = useState(false)
  const [bugDashboard, setBugDashboard] = useState<BugDashboardData | null>(null)
  const [reviewPrompt, setReviewPrompt] = useState<{ shouldPrompt: boolean; isStore: boolean; actionLabel: string } | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const phase = voicePhase(status, streaming)
  const firstName = status?.owner?.trim().split(/\s+/)[0] ?? ''
  const name = !firstName || /^(yourname|user|owner)$/i.test(firstName) || firstName.includes('@') ? '' : firstName.slice(0,32)
  const today = status?.todayEvents?.[0]

  const liveIsActive = Boolean(liveCopilot?.active)
  const pendingCountHint = status?.pendingApprovals ?? 0
  useEffect(() => {
    if (!ready || (!liveIsActive && pendingCountHint === 0)) {
      setLiveApprovals([])
      return
    }
    let alive = true
    const loadLiveApprovals = () => {
      void kalki().post<{ pending?: Array<{ id: string; description: string }> }>('/api/approvals/list', {}).then((r) => {
        if (alive && r.ok && Array.isArray(r.data?.pending)) {
          setLiveApprovals(r.data.pending)
        }
      })
    }
    loadLiveApprovals()
    const offEv = kalki().events.on((ev) => {
      if (ev.type === 'approvals') loadLiveApprovals()
    })
    return () => { alive = false; offEv() }
  }, [ready, liveIsActive, pendingCountHint])

  const decideLiveApproval = async (id: string, decision: 'approve' | 'deny') => {
    setLiveApprovalBusyId(id)
    play('tick')
    await kalki().post('/api/approvals/decide', { id, decision })
    setLiveApprovals((cur) => cur.filter((a) => a.id !== id))
    setLiveApprovalBusyId(null)
  }

  useEffect(() => {
    kalki().prefs.get().then(setPrefs)
    const offPrefs = kalki().prefs.onChange(setPrefs)
    const offVoice = kalki().voice.onState(setVoice)
    const micFailure = () => setLiveErr('Microphone unavailable. Check Windows microphone permissions and try again.')
    window.addEventListener('kalki-live-mic-error', micFailure)
    let acceptInitialLive = true
    const offLive = kalki().live?.onState((st) => {
      acceptInitialLive = false
      setLiveCopilot(st)
      if (!st?.active) setLiveBusy(false)
      if (st?.lastError) setLiveErr(st.lastError)
    }) ?? (() => {})
    void kalki().live?.getState().then((r) => {
      if (acceptInitialLive && r?.ok && r.data) setLiveCopilot(r.data)
    }).catch(() => undefined)
    void navigator.mediaDevices?.enumerateDevices?.().then((devs) => {
      setOutputs(
        devs
          .filter((d) => d.kind === 'audiooutput' && d.deviceId)
          .map((d, idx) => ({ deviceId: d.deviceId, label: d.label || `Speaker ${idx + 1}` })),
      )
    }).catch(() => undefined)
    return () => { window.removeEventListener('kalki-live-mic-error', micFailure); acceptInitialLive = false; offPrefs(); offVoice(); offLive() }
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
    void kalki().review?.status?.().then(setReviewPrompt).catch(() => undefined)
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

  const toggleLiveCopilot = async (wantScreen?: boolean) => {
    if (liveBusy || !kalki().live) return
    if (!liveAllowed && !liveCopilot?.active) {
      setLiveErr('Vision and Live Copilot require Pro or Ultra. Push-to-talk still works on Free.')
      return
    }
    play('tick')
    setLiveErr('')
    setLiveBusy(true)
    try {
      if (liveCopilot?.active && wantScreen === undefined) {
        stopLiveAudioAndScreen()
        const res = await kalki().live!.stop()
        if (res.data) setLiveCopilot(res.data)
        if (!res.ok) setLiveErr('Could not confirm Live stopped. Check your connection and try again.')
      } else {
        const res = await kalki().live!.start({
          modality: 'AUDIO',
          screen: wantScreen ?? true,
          mic: true,
        })
        if (res.data) setLiveCopilot(res.data)
        if (!res.ok) setLiveErr(res.data?.lastError || res.error || 'Could not start Live Copilot.')
      }
    } catch {
      setLiveErr('Live Copilot is unavailable right now.')
    } finally {
      setLiveBusy(false)
    }
  }

  const sendLiveFollowup = async () => {
    const q = liveDraft.trim()
    if (!q || !liveCopilot?.active || !kalki().live) return
    setLiveDraft('')
    play('tick')
    await kalki().live!.sendText(q).catch(() => undefined)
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

  const deleteThreadById = async (id: string) => {
    if (!id) return
    play('tick')
    await kalki().post('/api/threads/delete', { id })
    await refreshThreads()
    if (id === threadId) newConversation()
    setOpenMenuId(null)
  }

  const inChat = Boolean(forceChatView)
  const voiceLive = voice.phase === 'listening' || voice.phase === 'transcribing' || voice.phase === 'thinking' || voice.phase === 'speaking'
  const showVoiceStage = voiceLive || voiceDrawer
  const wakeMuted = Boolean(status?.listenerPaused || status?.listenerMicMuted)
  const talkLabel = prefs?.talkKey?.label || 'Mic'

  const runPromptInChat = (prompt: string) => {
    play('tick')
    void send(prompt)
    if (!inChat) onNavigate('chat')
  }

  const quickActions = [
    { label: 'Brief me', icon: Zap, color: 'text-fil', onClick: () => runPromptInChat('Brief me') },
    { label: 'Plan my day', icon: CalendarDays, color: 'text-sea', onClick: () => runPromptInChat('Plan my day') },
    { label: 'Play music', icon: Music2, color: 'text-sage', onClick: () => runPromptInChat('Play upbeat music and dance') },
    { label: 'Analyse screen', icon: Search, color: 'text-sea', onClick: () => runPromptInChat("What's on my screen?") },
    ...(prefs?.labsEnabled ? [{ label: 'Create routine', icon: Settings, color: 'text-mut', onClick: () => { play('tick'); onNavigate('routines') } }] : []),
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col kl-content-in">
      <SessionControls voiceLive={voiceLive} streaming={streaming}/>
      {/* Sub-header Utility Strip */}
      <div className="flex flex-wrap items-center gap-2.5 px-6 pt-3 pb-2">
        <button
          type="button"
          onClick={() => setBugOpen(true)}
          className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] text-t2 hover:border-fil/50 hover:text-text"
          title="Report a bug and earn contributor points"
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
                onClick={() => void deleteThreadById(threadId)}
                className="kl-btn-press surface-pill grid size-8 place-items-center rounded-lg text-mut hover:text-dng"
                title="Delete current conversation"
                aria-label="Delete current conversation"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )}

        <div role="group" aria-label="Assistant controls" className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-panel/90 p-1.5 shadow-sm [&_button]:min-h-9 [&_button]:shrink-0 [&_button]:whitespace-nowrap [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-fil">
          <button
            type="button"
            aria-pressed={!!prefs?.speechMuted}
            onClick={toggleMute}
            aria-label={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'}
            title={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'}
            className={`kl-btn-press grid size-8 place-items-center rounded-full ${
              prefs?.speechMuted ? 'bg-dng/15 text-dng' : 'surface-pill text-t2'
            }`}
          >
            {prefs?.speechMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          {(!inChat || liveCopilot?.active) && (
            <>
              <button
                type="button"
                aria-pressed={!!liveCopilot?.active}
                aria-busy={liveBusy}
                disabled={(!ready && !liveCopilot?.active) || liveBusy}
                onClick={() => void toggleLiveCopilot()}
                title={liveCopilot?.active ? 'Stop Live Copilot (voice/screen)' : 'Start opt-in Live Copilot (Pro/Ultra)'}
                className={`kl-btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] ${
                  liveCopilot?.active
                    ? 'border border-sage/50 bg-sage/15 text-sage'
                    : 'surface-pill text-t2 hover:text-text'
                }`}
              >
                <Radio size={13} className={liveCopilot?.active ? 'animate-pulse' : ''} aria-hidden="true" />
                {liveBusy ? 'Connecting…' : liveCopilot?.active ? 'Stop Live' : liveAllowed ? 'Live Copilot' : 'Live · Pro / Ultra'}
              </button>
              {liveCopilot?.active && (
                <button
                  type="button"
                  disabled={liveBusy}
                  aria-pressed={!!liveCopilot.streamingScreen}
                  onClick={() => void toggleLiveCopilot(!liveCopilot.streamingScreen)}
                  title={liveCopilot.streamingScreen ? 'Stop screen sharing with Live Copilot' : 'Share screen with Live Copilot'}
                  className={`kl-btn-press inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] ${
                    liveCopilot.streamingScreen ? 'bg-fil/15 text-fil' : 'surface-pill text-t2 hover:text-text'
                  }`}
                >
                  <Monitor size={12} aria-hidden="true" />
                  {liveCopilot.streamingScreen ? 'Stop sharing' : 'Share primary screen'}
                </button>
              )}
              {!inChat && <>
              <button
                type="button"
                onClick={() => { play('tick'); onNavigate('settings', 'themes') }}
                title="Customize palettes, live scenes & wallpapers"
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text"
              >
                <Palette size={13} aria-hidden="true" /> Themes
              </button>
              <button
                type="button"
                aria-expanded={showVoiceStage}
                onClick={() => { play('tick'); setVoiceDrawer((v) => !v) }}
                className={`kl-btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] ${
                  showVoiceStage ? 'border border-fil/45 bg-fil/15 text-fil' : 'surface-pill text-t2 hover:text-text'
                }`}
              >
                <AudioLines size={13} aria-hidden="true" /> Voice console
              </button>
              </>}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              play('tick')
              if (inChat) {
                if (onExitChatView) onExitChatView()
                else onNavigate('home')
              } else {
                onNavigate('chat')
              }
            }}
            className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text"
          >
            {inChat
              ? <><AudioLines size={13} aria-hidden="true" /> Home</>
              : <><MessageSquare size={13} aria-hidden="true" /> Chat workspace</>}
          </button>
        </div>
      </div>

      <ServiceProblem />
      {liveCopilot?.active && (
        <section
          aria-label="Live Copilot controls"
          className="glass-card kl-popover-in mx-6 mt-2 border border-sage/35 bg-sage/[0.06] px-4 py-3 sm:mx-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="size-2 shrink-0 rounded-full bg-sage animate-pulse" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-sage">
                <span className="sr-only" role="status">{liveCopilot.streamingMic ? 'Microphone on' : 'Microphone off'} · {liveCopilot.streamingScreen ? 'Sharing primary screen' : 'Screen off'}</span>
                Live Copilot · {liveCopilot.phase === 'connecting'
                  ? 'Connecting…'
                  : liveCopilot.phase === 'speaking'
                    ? 'Speaking'
                    : liveCopilot.phase === 'thinking'
                      ? 'Acting…'
                      : 'Listening'}
              </span>
              {liveCopilot.streamingScreen && (
                <span className="inline-flex items-center gap-1 rounded-full bg-fil/15 px-2 py-0.5 font-mono text-[10px] text-fil">
                  <Monitor size={10} aria-hidden="true" /> Seeing screen
                </span>
              )}
              {prefs?.copilotKey?.label && (
                <kbd className="surface-pill rounded px-1.5 py-0.5 font-mono text-[10px] text-mut">
                  {prefs.copilotKey.label}
                </kbd>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {liveCopilot.phase === 'speaking' && (
                <button
                  type="button"
                  onClick={() => { play('tick'); void kalki().live?.bargeIn() }}
                  className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-text"
                >
                  <Hand size={11} aria-hidden="true" /> Interrupt
                </button>
              )}
              {!inChat && (
                <button
                  type="button"
                  onClick={() => { play('tick'); onNavigate('chat') }}
                  className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-t2 hover:text-text"
                >
                  <MessageSquare size={11} aria-hidden="true" /> Open Chat
                </button>
              )}
              <button
                type="button"
                disabled={liveBusy}
                onClick={() => void toggleLiveCopilot(!liveCopilot.streamingScreen)}
                className={`kl-btn-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ${
                  liveCopilot.streamingScreen ? 'bg-fil/15 text-fil' : 'surface-pill text-t2 hover:text-text'
                }`}
              >
                <Monitor size={11} aria-hidden="true" />
                {liveCopilot.streamingScreen ? 'Screen ON' : 'Share screen'}
              </button>
              <button
                type="button"
                onClick={() => void toggleLiveCopilot()}
                className="kl-btn-press inline-flex items-center gap-1 rounded-full bg-dng/15 px-2.5 py-1 text-[11px] font-medium text-dng hover:bg-dng/25"
              >
                <Square size={10} fill="currentColor" aria-hidden="true" /> Stop
              </button>
            </div>
          </div>
          {(liveCopilot.transcript || liveCopilot.replyText) && (
            <div className="mt-2 space-y-0.5 text-[12px]">
              {liveCopilot.transcript && (
                <p className="m-0 text-mut"><span className="font-mono text-[10px] uppercase text-faint">You: </span>{liveCopilot.transcript}</p>
              )}
              {liveCopilot.replyText && (
                <p className="m-0 text-text"><span className="font-mono text-[10px] uppercase text-sage">KALKI: </span>{liveCopilot.replyText}</p>
              )}
            </div>
          )}
          {liveApprovals.length > 0 && (
            <div className="mt-2 space-y-1.5 rounded-lg border border-warn/35 bg-warn/10 p-2.5" role="region" aria-label="Pending live approvals">
              {liveApprovals.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="min-w-0 flex-1 text-text">{a.description}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={liveApprovalBusyId === a.id}
                      onClick={() => void decideLiveApproval(a.id, 'approve')}
                      className="kl-btn-press inline-flex items-center gap-1 rounded-md bg-fil px-2.5 py-1 text-[11px] font-semibold text-on-fil disabled:opacity-50"
                    >
                      <Check size={11} aria-hidden="true" /> Allow
                    </button>
                    <button
                      type="button"
                      disabled={liveApprovalBusyId === a.id}
                      onClick={() => void decideLiveApproval(a.id, 'deny')}
                      className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] text-t2 hover:text-text disabled:opacity-50"
                    >
                      <X size={11} aria-hidden="true" /> Deny
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <form
            className="mt-2 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void sendLiveFollowup()
            }}
          >
            <input
              value={liveDraft}
              onChange={(e) => setLiveDraft(e.target.value)}
              placeholder="Talk naturally or type next instruction (say 'stop copilot' anytime)…"
              className="surface-pill min-w-0 flex-1 rounded-lg bg-inset px-3 py-1.5 text-[12px] text-text outline-none placeholder:text-faint"
            />
            <button
              type="submit"
              disabled={!liveDraft.trim()}
              aria-label="Send to Live Copilot"
              className="kl-btn-press grid size-7 shrink-0 place-items-center rounded-lg bg-fil text-on-fil disabled:opacity-40"
            >
              <Send size={12} />
            </button>
          </form>
        </section>
      )}
      {liveErr && (
        <div className="mx-6 mt-2 flex items-center justify-between gap-2 rounded-xl border border-warn/35 bg-warn/10 px-3.5 py-2 text-[12px] text-warn sm:mx-8">
          <span>{liveErr}</span>
          <button type="button" onClick={() => setLiveErr('')} className="text-t2 hover:text-text" aria-label="Dismiss Live Copilot notice">
            <X size={13} />
          </button>
        </div>
      )}

      {!inChat ? (
        <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-8 pt-4 sm:px-8">
          <div className="mx-auto w-full max-w-[920px] space-y-5">
            {/* Active Voice Mode Visualizer (shown when Voice Console opened or Voice turn live) */}
            {showVoiceStage && (
              <div className="glass-card kl-popover-in flex flex-wrap items-center gap-4 px-5 py-3.5">
                <div className="shrink-0">
                  <Orb phase={phase} level={voice.level || status?.micLevel || 0} size={84} />
                </div>
                <div className="min-w-[200px] flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-fil" role="status">
                      {phaseLine(phase, status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => { play('tick'); kalki().voice.toggle() }}
                      className={`kl-btn-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[12px] font-semibold ${
                        voice.phase === 'listening' ? 'bg-dng text-white' : 'bg-fil text-on-fil hover:brightness-110'
                      }`}
                    >
                      <Mic size={13} className={voice.phase === 'listening' ? 'animate-pulse' : ''} />
                      {voice.phase === 'listening' ? 'Finish speaking' : voice.phase === 'thinking' || voice.phase === 'transcribing' ? 'Processing…' : 'Push / Talk'}
                    </button>
                    {voiceLive && (
                      <button
                        type="button"
                        onClick={() => { play('tick'); void kalki().voice.stop() }}
                        className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] text-dng"
                      >
                        <Square size={11} fill="currentColor" /> Stop
                      </button>
                    )}
                    {status?.listenerOnline && (
                      <button
                        type="button"
                        onClick={toggleWakeMic}
                        className={`kl-btn-press inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] ${
                          wakeMuted ? 'bg-warn/15 text-warn' : 'surface-pill text-t2'
                        }`}
                      >
                        {wakeMuted ? <MicOff size={11} /> : <Mic size={11} />}
                        {wakeMuted ? 'Mic muted' : 'Mic active'}
                      </button>
                    )}
                    {lastAssistantReply && (
                      <button
                        type="button"
                        onClick={() => { play('tick'); kalki().voice.say?.(lastAssistantReply) }}
                        className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] text-t2 hover:text-text"
                      >
                        <Volume2 size={11} /> Replay
                      </button>
                    )}
                    {outputs.length > 0 && (
                      <select
                        value={prefs?.outputDeviceId || ''}
                        onChange={(e) => void kalki().prefs.set({ outputDeviceId: e.target.value }).then(setPrefs)}
                        aria-label="Audio output device"
                        className="surface-pill max-w-[165px] truncate rounded-full bg-raised px-2.5 py-1 text-[11px] text-t2 outline-none"
                      >
                        <option value="">System speaker</option>
                        {outputs.map((o) => <option key={o.deviceId} value={o.deviceId}>{o.label}</option>)}
                      </select>
                    )}
                  </div>
                  {(voice.heard || voice.reply || voice.error) && (
                    <div className="space-y-0.5 text-[12px]">
                      {voice.heard && <p className="m-0 text-mut"><span className="font-mono text-[10px] uppercase text-faint">You: </span>{voice.heard}</p>}
                      {voice.reply && <p className="m-0 text-text"><span className="font-mono text-[10px] uppercase text-fil">KALKI: </span>{voice.reply}</p>}
                      {voice.error && <p className="m-0 text-dng">{voice.error}</p>}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Left-Aligned BrandMark + Greeting */}
            <div className="flex items-center gap-4 pt-1">
              <div className="rounded-xl border border-line bg-inset p-0.5 shadow-sm">
                <BrandMark size={40} />
              </div>
              <div>
                <h1 className="m-0 font-display text-[28px] font-semibold tracking-tight text-text leading-tight">
                  {greeting(prefs?.uiLanguage ?? status?.sttLanguage, status?.persona || (status?.roastMode ? 'savage' : 'buddy'))}{name ? `, ${name}.` : '.'}
                </h1>
                <p className="m-0 mt-0.5 text-[14px] text-mut">
                  {status?.focus?.active
                    ? (status.focus.paused ? 'Your focus session is paused.' : status.focus.label || 'Your focus timer is running.')
                    : today?.summary ? [today.when, today.summary].filter(Boolean).join(' · ')
                    : greetingLine && !/^(good (morning|afternoon|evening)|hi\b|hello\b|hey\b)/i.test(greetingLine)
                      ? greetingLine : 'What are we working on today?'}
                </p>
              </div>
            </div>

            {focusNudge && (
              <div role="status" className="glass-card kl-popover-in flex items-center justify-between gap-3 border border-warn/35 bg-warn/10 px-4 py-2.5 text-[12.5px] text-t2">
                <div className="flex min-w-0 items-center gap-2">
                  <Target size={14} className="shrink-0 text-warn" aria-hidden="true" />
                  <span className="truncate">
                    {focusNudge.app ? <strong className="text-text">{focusNudge.app}: </strong> : null}
                    {focusNudge.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={dismissFocusNudge}
                  aria-label="Dismiss focus nudge"
                  className="grid size-6 shrink-0 place-items-center rounded-full text-mut hover:bg-overlay hover:text-text"
                >
                  <X size={12} />
                </button>
              </div>
            )}

            {/* Hero Command Composer */}
            <Composer hero talkLabel={talkLabel} listening={voice.phase === 'listening'} onSubmitted={() => onNavigate('chat')} />

            {/* 5 Quick-Action Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {quickActions.map(({ label, icon: Icon, color, onClick }) => (
                <button
                  key={label}
                  type="button"
                  disabled={!ready || streaming}
                  onClick={onClick}
                  className="kl-btn-press inline-flex items-center gap-2 rounded-xl border border-line bg-raised px-3.5 py-2 text-[12.5px] font-medium text-t2 transition-colors hover:border-fil/45 hover:bg-overlay hover:text-text disabled:opacity-40"
                >
                  <Icon size={14} className={color} aria-hidden="true" />
                  <span>{uiText(label)}</span>
                </button>
              ))}
            </div>

            {/* 4-Card Bento Telemetry Row */}
            <Cards onConnectCalendar={onOpenIntegrations} onNavigate={onNavigate} labsEnabled={prefs?.labsEnabled === true} />

            {reviewPrompt?.shouldPrompt && (
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 border border-fil/30 bg-fil/[0.06] px-4 py-3 text-[12.5px]">
                <div className="min-w-0 flex-1">
                  <p className="m-0 font-medium text-text">How is KALKI working on your PC?</p>
                  <p className="m-0 mt-0.5 text-[11.5px] text-mut">
                    You have used KALKI across multiple days — an honest rating or note helps other Windows users find it.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      play('tick')
                      void kalki().review?.open?.().then(() => setReviewPrompt(null))
                    }}
                    className="kl-btn-press rounded-lg bg-fil px-3 py-1.5 text-[11.5px] font-semibold text-on-fil hover:brightness-110"
                  >
                    {reviewPrompt.actionLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      play('tick')
                      void kalki().review?.dismiss?.().then(() => setReviewPrompt(null))
                    }}
                    className="kl-btn-press rounded-lg border border-line px-2.5 py-1.5 text-[11.5px] text-mut hover:text-text"
                  >
                    Not now
                  </button>
                </div>
              </div>
            )}

            {/* Recent Conversations */}
            <section aria-label="Recent conversations" className="pt-1">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="m-0 text-[14.5px] font-medium text-text">Recent conversations</h2>
                <button
                  type="button"
                  onClick={() => { play('tick'); onNavigate('chat') }}
                  className="inline-flex items-center gap-1 text-[12px] text-mut transition-colors hover:text-text"
                >
                  <span>View all</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              {recentThreads.length === 0 ? (
                <div className="glass-card px-5 py-6 text-center text-[13px] text-mut">
                  No conversations yet — ask KALKI anything above to start your first thread.
                </div>
              ) : (
                <div className="glass-card divide-subtle overflow-visible">
                  {recentThreads.slice(0, 4).map((th) => (
                    <div
                      key={th.id}
                      className="group relative flex items-center gap-3.5 px-4 py-3 transition-colors first:rounded-t-[14px] last:rounded-b-[14px] hover:bg-white/[0.025]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          play('tick')
                          void loadThread(th.id)
                          onNavigate('chat')
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-subtle bg-overlay">
                          <ThreadIcon title={th.title || ''} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-text group-hover:text-fil">
                            {th.title || 'Conversation'}
                          </span>
                          <span className="block truncate text-[11.5px] text-mut">
                            {threadSnippet(th)}
                          </span>
                        </span>
                      </button>

                      <span className="shrink-0 font-mono text-[11px] text-faint">
                        {relativeTime(th.updatedAt)}
                      </span>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenMenuId((cur) => (cur === th.id ? null : th.id))
                          }}
                          aria-label="Thread options"
                          className="grid size-7 place-items-center rounded-lg text-faint hover:bg-overlay hover:text-text"
                        >
                          <MoreVertical size={14} />
                        </button>
                        {openMenuId === th.id && (
                          <div className="surface-popover kl-popover-in absolute right-0 top-8 z-20 w-36 rounded-xl p-1 text-[12px]">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                void loadThread(th.id)
                                onNavigate('chat')
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-t2 hover:bg-overlay hover:text-text"
                            >
                              <MessageSquare size={12} /> Open thread
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteThreadById(th.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-dng hover:bg-dng/15"
                            >
                              <Trash2 size={12} /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        <>
          {hasMessages ? <MessageList /> : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
              <div className="mb-2 rounded-xl border border-line bg-inset p-1">
                <BrandMark size={38} />
              </div>
              <p className="m-0 font-display text-[22px] text-text">What can I help with{name ? `, ${name}` : ''}?</p>
              <p className="m-0 text-[13px] text-mut">Ask a question, attach a file, inspect your screen, or run a routine.</p>
            </div>
          )}
          {!streaming && !voiceLive && <ExampleReview messages={messages}/>}
          <Composer autoFocus talkLabel={talkLabel} listening={voice.phase === 'listening'} />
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
