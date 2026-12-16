import { attempt, requestSequence } from '../../../shared/deskRequests'
/**
 * Productivity Analytics Workspace:
 * - Real telemetry aggregated from /api/analytics, /api/screentime, and /api/focus/history
 * - Screen Time & App Activity with 1-click enable, Pause 1h / Resume, Category Breakdown & Forget app
 * - Focus Depth & History, AI Tokens/Cost/Latency, Voice & Speech Telemetry, Top Routines & Multi-Series Daily Chart
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity, Ban, BarChart3, CheckCircle2, Clock, Download, Flame, Gauge, Mic,
  Monitor, Pause, Play, RefreshCw, Shield, Sparkles, Terminal, Trash2, Workflow,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface DailyFocusPoint {
  date: string
  minutes: number
  sessions: number
  completed: number
}

interface ScreenTimeStatus {
  available?: boolean
  active?: boolean
  enabled?: boolean
  pausedUntil?: number
  running?: boolean
  retentionDays?: number
  excluded?: string[]
}

interface ScreenTimeDay {
  date: string
  total: number
  categories: Record<string, number>
  idleSeconds?: number
  switches?: number
}

interface ScreenTimeHour {
  hour: string
  seconds: number
}

interface ScreenTimeTopApp {
  app: string
  /** Display name from the sidecar ("msedge" -> "Microsoft Edge"). */
  name?: string
  category: string
  seconds: number
}

interface ScreenTimePayload {
  ok?: boolean
  status?: ScreenTimeStatus
  week?: {
    days?: ScreenTimeDay[]
    total?: number
    idleTotal?: number
    contextSwitches?: number
    hourly?: ScreenTimeHour[]
    topApps?: ScreenTimeTopApp[]
  }
  error?: string
}

interface FocusHistoryPayload {
  ok?: boolean
  todayMinutes?: number
  periodMinutes?: number
  completed?: number
  stopped?: number
  days?: number
  error?: string
}

interface TokenDayUsage {
  cost?: number
  tokens?: number
  calls?: number
  avg_latency?: number
}

interface AnalyticsSummary {
  ok?: boolean
  period?: string
  error?: string
  ai?: {
    conversations?: number
    messages?: number
    tasksExecuted?: number
    tasksCompleted?: number
    tasksFailed?: number
    avgExecutionMs?: number
  }
  automation?: {
    totalRoutines?: number
    runsTotal?: number
    runsSucceeded?: number
    runsFailed?: number
    topRoutines?: Array<{ name: string; runs: number }>
  }
  integrations?: {
    connectedCount?: number
    totalCount?: number
    mostUsed?: Array<{ name: string; count: number }>
    failedConnections?: number
  }
  productivity?: {
    focusMinutes?: number
    todaySessions?: number
    completedSessions?: number
    stoppedSessions?: number
    completionRate?: number
    dailyFocusSeries?: DailyFocusPoint[]
  }
  screenTime?: ScreenTimePayload
  voice?: {
    turns?: number
    sttProviderCounts?: Record<string, number>
    ttsProviderCounts?: Record<string, number>
    avgTtsLatencyMs?: number
  }
  tokenUsage?: {
    total_calls?: number
    avg_latency_ms?: number
    messagesToday?: number
  }
  capabilityMix?: Array<{ category: string; count: number; avgMs: number }>
  security?: { alertsCount?: number; quarantinedCount?: number; shieldsEnabled?: number; shieldsTotal?: number; available?: boolean }
  dailySeries?: Array<{ date: string; messages: number; actions: number; routines: number }>
}

const CORE_CATEGORIES = [
  'Coding',
  'AI assistants',
  'Terminal / DevOps',
  'Office / Docs',
  'Design / Media Creation',
  'Communication',
  'Browsing',
  'Media',
  'Gaming',
  'File Management',
  'Other',
] as const

const CATEGORY_COLORS: Record<string, string> = {
  Coding: 'bg-fil',
  'AI assistants': 'bg-sea',
  'Terminal / DevOps': 'bg-ok',
  'Office / Docs': 'bg-sage',
  'Design / Media Creation': 'bg-dusk',
  Communication: 'bg-honey',
  Browsing: 'bg-sun',
  Media: 'bg-dusk',
  Gaming: 'bg-dng',
  'File Management': 'bg-t2',
  Other: 'bg-mut',
}

const CATEGORY_FILL: Record<string, string> = {
  Coding: 'var(--color-fil)',
  'AI assistants': 'var(--color-sea)',
  'Terminal / DevOps': 'var(--color-ok)',
  'Office / Docs': 'var(--color-sage)',
  'Design / Media Creation': 'var(--color-dusk)',
  Communication: 'var(--color-honey)',
  Browsing: 'var(--color-sun)',
  Media: 'var(--color-dusk)',
  Gaming: 'var(--color-dng)',
  'File Management': 'var(--color-t2)',
  Other: 'var(--color-mut)',
}

const PRODUCTIVE_CATEGORIES = new Set([
  'Coding',
  'AI assistants',
  'Terminal / DevOps',
  'Office / Docs',
  'Design / Media Creation',
])

const DISTRACTING_CATEGORIES = new Set(['Gaming', 'Media', 'Browsing'])

function formatDurationSec(secs: number): string {
  const s = Math.max(0, Math.round(secs))
  if (s === 0) return '0m'
  if (s < 60) return `${s}s`
  const mins = Math.floor(s / 60)
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return hrs > 0 ? `${hrs}h ${rem}m` : `${mins}m`
}

const CAPABILITY_LABELS: Record<string, string> = {
  ai_action: 'AI & System Actions',
  voice_stt: 'Speech Recognition (STT)',
  voice_tts: 'Voice Replies (TTS)',
  routine: 'Routine Executions',
  integration: 'App Integrations',
  focus: 'Focus Timer',
  security: 'Shield & Security',
}

function localTodayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function computeFocusStreak(series: DailyFocusPoint[]): number {
  if (series.length === 0) return 0
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date))
  let idx = sorted.length - 1
  if (idx >= 0 && sorted[idx].sessions === 0 && sorted[idx].minutes === 0) {
    idx -= 1
  }
  let streak = 0
  while (idx >= 0 && (sorted[idx].sessions > 0 || sorted[idx].minutes > 0)) {
    streak += 1
    idx -= 1
  }
  return streak
}

function aggregateCategories(days: ScreenTimeDay[]): Array<{ name: string; seconds: number }> {
  const totals: Record<string, number> = {}
  for (const cat of CORE_CATEGORIES) totals[cat] = 0
  for (const d of days) {
    for (const [rawCat, rawSecs] of Object.entries(d.categories ?? {})) {
      const norm = rawCat === 'Media / Music' ? 'Media' : rawCat
      totals[norm] = (totals[norm] ?? 0) + Math.max(0, Number(rawSecs) || 0)
    }
  }
  const coreSet = new Set<string>(CORE_CATEGORIES)
  const extras = Object.entries(totals)
    .filter(([name, secs]) => !coreSet.has(name) && secs > 0)
    .sort((a, b) => b[1] - a[1])
  const coreRows = CORE_CATEGORIES.map((name) => [name, totals[name] ?? 0] as const)
    .sort((a, b) => b[1] - a[1])
  return [...coreRows, ...extras].map(([name, seconds]) => ({ name, seconds }))
}

export function AnalyticsPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'custom'>('7d')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [data, setData] = useState<AnalyticsSummary | null>(null)
  const [screenTime, setScreenTime] = useState<ScreenTimePayload | null>(null)
  const [focusHistory, setFocusHistory] = useState<FocusHistoryPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [stBusy, setStBusy] = useState(false)
  const [selectedCat, setSelectedCat] = useState<string>('ALL')
  const [hoveredDay, setHoveredDay] = useState<ScreenTimeDay | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const requests = useRef(requestSequence())
  const [updated, setUpdated] = useState('')
  const refresh = useCallback(async () => {
    const current = requests.current.begin()
    if (!ready) { setLoading(false); setError('Waiting for the KALKI service.'); return }
    if (period === 'custom' && (!startDate || !endDate || startDate > endDate)) {
      setData(null); setScreenTime(null); setFocusHistory(null); setLoading(false); setUpdated('')
      setError('Choose a start and end date in chronological order.')
      return
    }
    setLoading(true)
    setError('')
    const qs = new URLSearchParams({ period })
    if (period === 'custom' && startDate) qs.set('startDate', startDate)
    if (period === 'custom' && endDate) qs.set('endDate', endDate)
    const focusDays = period === 'today' ? 1 : period === '30d' ? 30 : 7

    const [anRes, stRes, fhRes] = await Promise.all([
      attempt(kalki().get<AnalyticsSummary>(`/api/analytics?${qs.toString()}`)),
      attempt(kalki().get<ScreenTimePayload>(`/api/screentime?${qs.toString()}`)),
      period === 'custom' ? null : attempt(kalki().post<FocusHistoryPayload>('/api/focus/history', { days: focusDays })),
    ])

    if (!current()) return
    setData(null)
    setScreenTime(null)
    setFocusHistory(null)
    const errs: string[] = []
    if (anRes.ok && anRes.data && anRes.data.ok !== false) {
      setData(anRes.data)
      if ((!stRes.ok || stRes.data?.ok === false) && anRes.data.screenTime) setScreenTime(anRes.data.screenTime)
    } else {
      errs.push(anRes.data?.error || `Analytics failed (${anRes.status || 'network'})`)
    }

    if (stRes.ok && stRes.data && stRes.data.ok !== false) {
      setScreenTime(stRes.data)
    } else if (!anRes.ok || anRes.data?.ok === false || !anRes.data?.screenTime) {
      errs.push(stRes.data?.error || `Screen time failed (${stRes.status || 'network'})`)
    }

    if (fhRes?.ok && fhRes.data && fhRes.data.ok !== false) {
      // The history endpoint accepts trailing days, not a calendar range.
      if (period !== 'custom') setFocusHistory(fhRes.data)
    } else if (period !== 'custom') {
      errs.push(fhRes?.data?.error || `Focus history failed (${fhRes?.status || 'network'})`)
    }

    setUpdated(errs.length ? '' : new Date().toLocaleTimeString())
    if (errs.length > 0) setError(errs.join(' · '))
    setLoading(false)
  }, [ready, period, startDate, endDate])

  useEffect(() => {
    setData(null); setScreenTime(null); setFocusHistory(null); setHoveredDay(null); setUpdated('')
    void refresh()
    return () => requests.current.cancel()
  }, [refresh])

  const runScreenTimeAction = async (
    fn: () => Promise<{ ok: boolean; status: number; data: { ok?: boolean; error?: string } }>,
    fallbackMsg: string,
  ) => {
    play('tick')
    setStBusy(true)
    setError('')
    const r = await attempt(fn())
    setStBusy(false)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || fallbackMsg)
      return
    }
    await refresh()
  }

  const enableScreenTime = () =>
    runScreenTimeAction(
      () => kalki().post('/api/settings/save', { SCREEN_TIME_ENABLED: true }),
      'Could not enable Screen Time tracking.',
    )

  const disableScreenTime = () =>
    runScreenTimeAction(
      () => kalki().post('/api/settings/save', { SCREEN_TIME_ENABLED: false }),
      'Could not pause/disable Screen Time tracking.',
    )

  const pauseScreenTime = () =>
    runScreenTimeAction(
      () => kalki().post('/api/screentime/pause', { minutes: 60 }),
      'Could not pause Screen Time tracking.',
    )

  const resumeScreenTime = () =>
    runScreenTimeAction(
      () => kalki().post('/api/screentime/resume', {}),
      'Could not resume Screen Time tracking.',
    )

  const clearAllScreenTime = () =>
    runScreenTimeAction(async () => {
      setConfirmClear(false)
      return await kalki().post('/api/screentime/clear', {})
    }, 'Could not clear Screen Time history.')

  const forgetApp = (app: string) =>
    runScreenTimeAction(
      () => kalki().post('/api/screentime/forget', { app }),
      `Could not forget ${app}.`,
    )

  const excludeApp = (app: string) =>
    runScreenTimeAction(async () => {
      const existing = stStatus.excluded ?? []
      const clean = app.trim().toLowerCase()
      const next = existing.includes(clean) ? existing : [...existing, clean]
      const r = await kalki().post('/api/settings/save', { SCREEN_TIME_EXCLUDED: next })
      if (r.ok && r.data?.ok !== false) {
        const erased = await kalki().post('/api/screentime/forget', { app })
        if (!erased.ok || erased.data?.ok === false) {
          await refresh()
          return {ok:false, status:erased.status, data:{error:'Tracking excluded. Previous activity could not be cleared.'}}
        }
      }
      return r
    }, `Could not exclude ${app}.`)

  const includeExcludedApp = (app: string) =>
    runScreenTimeAction(async () => {
      const clean = app.trim().toLowerCase()
      const next = (stStatus.excluded ?? []).filter((x) => x.toLowerCase() !== clean)
      return await kalki().post('/api/settings/save', { SCREEN_TIME_EXCLUDED: next })
    }, `Could not re-include ${app}.`)

  const ai = data?.ai ?? {}
  const auto = data?.automation ?? {}
  const integ = data?.integrations ?? {}
  const prod = data?.productivity ?? {}
  const voice = data?.voice ?? {}
  const tokens = data?.tokenUsage ?? {}
  const capMix = data?.capabilityMix ?? []
  const securitySummary = data?.security ?? {}
  const daily = data?.dailySeries ?? []

  // Activity multi-series stats
  const totalMessagesSeries = daily.reduce((s, d) => s + (d.messages || 0), 0)
  const totalActionsSeries = daily.reduce((s, d) => s + (d.actions || 0), 0)
  const totalRoutinesSeries = daily.reduce((s, d) => s + (d.routines || 0), 0)
  const maxDaily = Math.max(1, ...daily.map((d) => d.messages + d.actions + d.routines))

  const totalExec = ai.tasksExecuted ?? 0
  const successRate = totalExec > 0 ? Math.round(((ai.tasksCompleted ?? 0) / totalExec) * 100) : null

  // Screen time derived stats
  const st = screenTime ?? data?.screenTime ?? {}
  const stStatus = st.status ?? {}
  const stWeek = st.week ?? {}
  const stDays = stWeek.days ?? []
  const chartKeys = Array.from(new Set(stDays.flatMap(day=>Object.keys(day.categories ?? {})))).sort()
  const selectedDay = stDays.find(day=>day.date===hoveredDay?.date)
  const todayStr = localTodayIso()
  const todayStDay = stDays.find((d) => d.date === todayStr) ?? stDays[stDays.length - 1]
  const todayActiveSec = todayStDay?.total ?? 0
  const weekActiveSec = stWeek.total ?? stDays.reduce((sum, d) => sum + (d.total || 0), 0)
  const categoryBreakdown = aggregateCategories(stDays)
  const maxCategorySec = Math.max(1, ...categoryBreakdown.map((c) => c.seconds))
  const topApps = stWeek.topApps ?? []
  const stPaused = Boolean(stStatus.pausedUntil && stStatus.pausedUntil > Date.now() / 1000)
  const stHourly = stWeek.hourly ?? []
  const maxHourSec = Math.max(1, ...stHourly.map((h) => h.seconds || 0))
  const idleTotalSec = stWeek.idleTotal ?? 0
  const contextSwitches = stWeek.contextSwitches ?? 0
  const productiveSec = categoryBreakdown
    .filter((c) => PRODUCTIVE_CATEGORIES.has(c.name))
    .reduce((acc, c) => acc + c.seconds, 0)
  const distractingSec = categoryBreakdown
    .filter((c) => DISTRACTING_CATEGORIES.has(c.name))
    .reduce((acc, c) => acc + c.seconds, 0)
  const commsSec = categoryBreakdown
    .filter((c) => c.name === 'Communication')
    .reduce((acc, c) => acc + c.seconds, 0)
  const otherTimeSec = Math.max(0, weekActiveSec - productiveSec - distractingSec - commsSec)
  const scoredTotal = productiveSec + distractingSec
  const productivityScore = scoredTotal > 0 ? Math.round((productiveSec / scoredTotal) * 100) : null
  const avgStretchSec = contextSwitches > 0 ? Math.round(weekActiveSec / contextSwitches) : weekActiveSec
  const activeDayCount = Math.max(1, stDays.filter((d) => d.total > 0).length)
  const avgDailyScreenSec = Math.round(weekActiveSec / activeDayCount)
  const peakHourEntry = stHourly.reduce<ScreenTimeHour | null>(
    (best, h) => (!best || (h.seconds || 0) > (best.seconds || 0) ? h : best),
    null,
  )
  const periodLabel = period === 'today' ? 'Today' : period === '30d' ? '30 Days' : period === 'custom' ? 'Selected Range' : '7 Days'
  const filteredTopApps = selectedCat === 'ALL'
    ? topApps
    : topApps.filter((a) => (a.category === 'Media / Music' ? 'Media' : a.category) === selectedCat)
  const maxDayTotalSec = Math.max(1, ...stDays.map((d) => d.total || 0))

  const downloadExport = (format: 'json' | 'csv') => {
    play('tick')
    let content = ''
    let mime = 'application/json'
    if (format === 'json') {
      content = JSON.stringify({ exportedAt: new Date().toISOString(), period, analytics: data, screenTime: st }, null, 2)
    } else {
      mime = 'text/csv;charset=utf-8'
      const rows = ['date,total_seconds,idle_seconds,context_switches,categories_json']
      for (const d of stDays) {
        rows.push(`${d.date},${d.total},${d.idleSeconds ?? 0},${d.switches ?? 0},"${JSON.stringify(d.categories).replaceAll('"', '""')}"`)
      }
      content = rows.join('\n')
    }
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kalki-analytics-${period}-${localTodayIso()}.${format}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Focus derived stats
  const focusMinutes = prod.focusMinutes ?? focusHistory?.periodMinutes ?? 0
  const focusCompleted = prod.completedSessions ?? focusHistory?.completed ?? 0
  const focusStopped = prod.stoppedSessions ?? focusHistory?.stopped ?? 0
  const focusFinished = focusCompleted + focusStopped
  const focusRate = typeof prod.completionRate === 'number' && focusFinished > 0
    ? prod.completionRate
    : focusFinished > 0
      ? Math.round((focusCompleted / focusFinished) * 100)
      : null
  const focusSeries = prod.dailyFocusSeries ?? []
  const maxFocusMin = Math.max(1, ...focusSeries.map((f) => f.minutes || 0))
  const focusStreak = computeFocusStreak(focusSeries)
  const todayFocusSessions = prod.todaySessions ?? 0

  // Assistant capability breakdown
  const maxCapCount = Math.max(1, ...capMix.map((c) => c.count || 0))
  const routineRate = (auto.runsTotal ?? 0) > 0
    ? Math.round(((auto.runsSucceeded ?? 0) / (auto.runsTotal ?? 1)) * 100)
    : null

  // Voice derived stats
  const sttEntries = Object.entries(voice.sttProviderCounts ?? {}).sort((a, b) => b[1] - a[1])
  const ttsEntries = Object.entries(voice.ttsProviderCounts ?? {}).sort((a, b) => b[1] - a[1])
  const maxStt = Math.max(1, ...sttEntries.map(([, c]) => c))
  const maxTts = Math.max(1, ...ttsEntries.map(([, c]) => c))

  // Top routines derived stats
  const topRoutines = auto.topRoutines ?? []
  const maxRoutineRuns = Math.max(1, ...topRoutines.map((r) => r.runs || 0))

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[1020px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Analytics &amp; Usage</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">
              Measured directly from local screen time, focus sessions, conversations, actions, voice &amp; routines.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-raised p-0.5">
              {([['today', 'Today'], ['7d', '7 Days'], ['30d', '30 Days'], ['custom', 'Custom']] as const).map(([p, label]) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`rounded-md px-3 py-1.5 text-[12px] ${period === p ? 'bg-float font-medium text-text' : 'text-mut hover:text-t2'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" disabled={loading || !ready || !updated} onClick={() => downloadExport('csv')}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text">
              <Download size={12} /> CSV
            </button>
            <button type="button" disabled={loading || !ready || !updated} onClick={() => downloadExport('json')}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text">
              <Download size={12} /> JSON
            </button>
            <button type="button" onClick={() => void refresh()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </header>

        {updated && !error && !loading && <p role="status" className="mb-3 text-xs text-mut">Updated at {updated}</p>}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[12.5px] text-dng">
            <span>{error}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => void refresh()}
                className="rounded-lg bg-dng/15 px-2.5 py-1 text-[11.5px] font-medium hover:bg-dng/25">
                Retry
              </button>
              <button type="button" onClick={() => setError('')} className="text-[11.5px] underline">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {period === 'custom' && (
          <div className="glass-card flex flex-wrap items-center gap-3 p-4 text-[12.5px]">
            <label className="text-mut">From <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
              className="ml-1 rounded-lg border border-line bg-inset px-2.5 py-1 text-text" /></label>
            <label className="text-mut">To <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)}
              className="ml-1 rounded-lg border border-line bg-inset px-2.5 py-1 text-text" /></label>
            <button type="button" onClick={() => void refresh()} className="rounded-lg bg-fil px-3 py-1 font-semibold text-on-fil">Apply</button>
          </div>
        )}

        {/* Top KPI Row */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card p-4">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-faint">
              <span>AI Messages</span><Sparkles size={13} className="text-fil" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-text tabular-nums">{ai.messages ?? 0}</div>
            <span className="text-[12px] text-mut">{ai.conversations ?? 0} threads · {tokens.messagesToday ?? 0} calls today</span>
          </div>
          <div className="glass-card p-4">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-faint">
              <span>Action Success</span><CheckCircle2 size={13} className="text-ok" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-text tabular-nums">
              {successRate != null ? `${successRate}%` : '–'}
            </div>
            <span className="text-[12px] text-mut">{ai.tasksCompleted ?? 0} ok · {ai.tasksFailed ?? 0} failed</span>
          </div>
          <div className="glass-card p-4">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-faint">
              <span>Focus &amp; Routines</span><BarChart3 size={13} className="text-fil" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-text tabular-nums">{focusMinutes}m</div>
            <span className="text-[12px] text-mut">{auto.runsTotal ?? 0} routine runs · {integ.connectedCount ?? 0}/{integ.totalCount ?? 0} linked</span>
          </div>
          <div className="glass-card p-4">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-faint">
              <span>Avg Action Speed</span><Clock size={13} className="text-fil" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-text tabular-nums">
              {ai.avgExecutionMs ? `${ai.avgExecutionMs}ms` : '–'}
            </div>
            <span className="text-[12px] text-mut">Recorded latency</span>
          </div>
        </div>

        {/* Screen Time & App Activity */}
        <section className="glass-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Monitor size={15} className="text-fil" />
              <h2 className="m-0 font-mono text-[11.5px] uppercase tracking-[0.14em] text-text">Screen Time &amp; App Activity</h2>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                !stStatus.enabled
                  ? 'surface-pill text-mut'
                  : stPaused
                    ? 'bg-warn/15 text-warn'
                    : 'bg-ok/15 text-ok'
              }`}>
                <span className={`size-1.5 rounded-full ${
                  !stStatus.enabled ? 'bg-lst' : stPaused ? 'bg-warn' : 'bg-ok'
                }`} />
                {!stStatus.enabled ? 'Disabled' : stPaused ? 'Paused' : 'Tracking'}
              </span>
              {stPaused && stStatus.pausedUntil && (
                <span className="font-mono text-[11px] text-mut">
                  until {new Date(stStatus.pausedUntil * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            {stStatus.enabled && (
              <div className="flex flex-wrap items-center gap-2">
                {stPaused ? (
                  <button type="button" disabled={stBusy} onClick={() => void resumeScreenTime()}
                    className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-3 py-1.5 text-[12px] font-semibold text-on-fil disabled:opacity-50">
                    <Play size={12} /> Resume
                  </button>
                ) : (
                  <button type="button" disabled={stBusy} onClick={() => void pauseScreenTime()}
                    className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] text-t2 hover:text-text disabled:opacity-50">
                    <Pause size={12} /> Pause 1h
                  </button>
                )}
                {confirmClear ? (
                  <div className="flex items-center gap-1.5 rounded-xl border border-dng/40 bg-dng/10 px-2.5 py-1 text-[11.5px]">
                    <span className="text-dng">Clear all data?</span>
                    <button type="button" disabled={stBusy} onClick={() => void clearAllScreenTime()}
                      className="font-semibold text-dng underline">Yes</button>
                    <button type="button" onClick={() => setConfirmClear(false)}
                      className="text-mut hover:text-text">Cancel</button>
                  </div>
                ) : (
                  <button type="button" disabled={stBusy} onClick={() => setConfirmClear(true)}
                    className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] text-mut hover:text-dng disabled:opacity-50">
                    <Trash2 size={12} /> Clear
                  </button>
                )}
                <button type="button" disabled={stBusy} onClick={() => void disableScreenTime()}
                  className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] text-faint hover:text-text disabled:opacity-50">
                  Turn off
                </button>
              </div>
            )}
          </div>

          {!stStatus.enabled ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-subtle bg-inset/70 p-4">
              <div className="max-w-[580px] space-y-1">
                <div className="text-[14px] font-medium text-text">Screen Time Tracking is turned off</div>
                <p className="m-0 text-[12.5px] leading-5 text-mut">
                  Local-only activity tracking measures foreground apps across Coding, AI, DevOps, Office, Design, Browsing, and Media — window titles are never saved. Re-enable anytime.
                </p>
              </div>
              <button
                type="button"
                disabled={stBusy}
                onClick={() => void enableScreenTime()}
                className="kl-btn-press shrink-0 rounded-xl bg-fil px-4 py-2 text-[12.5px] font-semibold text-on-fil disabled:opacity-50"
              >
                {stBusy ? 'Enabling…' : 'Resume Auto-Tracking'}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Screen Time KPIs */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl bg-inset/80 px-3.5 py-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-faint">Today Active</div>
                  <div className="mt-1 font-mono text-[22px] font-semibold text-text tabular-nums">
                    {formatDurationSec(todayActiveSec)}
                  </div>
                  <div className="text-[10.5px] text-mut">Avg {formatDurationSec(avgDailyScreenSec)}/day</div>
                </div>
                <div className="rounded-xl bg-inset/80 px-3.5 py-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{periodLabel} Active</div>
                  <div className="mt-1 font-mono text-[22px] font-semibold text-text tabular-nums">
                    {formatDurationSec(weekActiveSec)}
                  </div>
                  <div className="text-[10.5px] text-mut">
                    {peakHourEntry && peakHourEntry.seconds > 0 ? `Peak around ${peakHourEntry.hour}:00` : 'Collecting hourly peak'}
                  </div>
                </div>
                <div className="rounded-xl bg-inset/80 px-3.5 py-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-faint">Focus Share</div>
                  <div className="mt-1 font-mono text-[22px] font-semibold text-fil tabular-nums">
                    {productivityScore != null ? `${productivityScore}%` : '–'}
                  </div>
                  <div className="text-[10.5px] text-mut">{formatDurationSec(productiveSec)} deep work</div>
                </div>
                <div className="rounded-xl bg-inset/80 px-3.5 py-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-faint">Avg Attention Stretch</div>
                  <div className="mt-1 font-mono text-[22px] font-semibold text-text tabular-nums">
                    {weekActiveSec > 0 ? formatDurationSec(avgStretchSec) : '–'}
                  </div>
                  <div className="text-[10.5px] text-mut">{contextSwitches} switches · {formatDurationSec(idleTotalSec)} idle</div>
                </div>
              </div>

              {/* Work vs Comms vs Leisure Balance Bar */}
              {weekActiveSec > 0 && (
                <div className="rounded-xl bg-inset/60 px-3.5 py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono uppercase tracking-wider text-faint">Work Balance</span>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-t2">
                      <span><span className="inline-block size-2 rounded-full bg-fil mr-1" />Deep Work {Math.round((productiveSec / weekActiveSec) * 100)}%</span>
                      <span><span className="inline-block size-2 rounded-full bg-honey mr-1" />Comms {Math.round((commsSec / weekActiveSec) * 100)}%</span>
                      <span><span className="inline-block size-2 rounded-full bg-sun mr-1" />Browsing &amp; Media {Math.round((distractingSec / weekActiveSec) * 100)}%</span>
                      {otherTimeSec > 0 && <span><span className="inline-block size-2 rounded-full bg-mut mr-1" />System {Math.round((otherTimeSec / weekActiveSec) * 100)}%</span>}
                    </div>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-overlay/70">
                    {productiveSec > 0 && <div className="bg-fil" style={{ width: `${(productiveSec / weekActiveSec) * 100}%` }} />}
                    {commsSec > 0 && <div className="bg-honey" style={{ width: `${(commsSec / weekActiveSec) * 100}%` }} />}
                    {distractingSec > 0 && <div className="bg-sun" style={{ width: `${(distractingSec / weekActiveSec) * 100}%` }} />}
                    {otherTimeSec > 0 && <div className="bg-mut" style={{ width: `${(otherTimeSec / weekActiveSec) * 100}%` }} />}
                  </div>
                </div>
              )}

              {!!stStatus.excluded?.length && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-mono uppercase tracking-wider text-faint mr-1">Excluded apps:</span>
                  {stStatus.excluded.map((exApp) => (
                    <button
                      key={exApp}
                      type="button"
                      disabled={stBusy}
                      onClick={() => void includeExcludedApp(exApp)}
                      title={`Re-include ${exApp} in Screen Time tracking`}
                      className="rounded-full border border-line bg-inset px-2.5 py-0.5 font-mono text-mut hover:border-fil/50 hover:text-text"
                    >
                      {exApp} ×
                    </button>
                  ))}
                </div>
              )}

              {/* Interactive SVG Stacked Daily Chart + 24h Heatmap */}
              {stDays.length > 0 && (
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="rounded-xl bg-inset/70 p-3.5 lg:col-span-7 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">Daily Active Trend ({periodLabel})</span>
                      {selectedDay ? (
                        <span className="font-mono text-[11px] text-fil">
                          {selectedDay.date} · {formatDurationSec(selectedDay.total)}
                        </span>
                      ) : (
                        <span className="font-mono text-[10.5px] text-mut">Select a day for details</span>
                      )}
                    </div>
                    <svg viewBox={`0 0 ${Math.max(120, stDays.length * 26)} 110`} className="h-28 w-full overflow-visible" role="group" aria-label="Daily screen time by category">
                      {stDays.map((d, idx) => {
                        const barW = 16
                        const x = idx * 26 + 5
                        const entries = chartKeys.filter(key=>d.categories?.[key]>0)
                        let cumulative = 0
                        return (
                          <g
                            key={d.date}
                            onMouseEnter={() => setHoveredDay(d)}
                            role="button" tabIndex={0} aria-label={d.date+' '+formatDurationSec(d.total)}
                            aria-pressed={selectedDay?.date===d.date}
                            onFocus={()=>setHoveredDay(d)} onClick={()=>setHoveredDay(d)}
                            onKeyDown={e=>{
                              if(e.key==='Enter'||e.key===' '){e.preventDefault();setHoveredDay(d)}
                              if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
                                e.preventDefault()
                                const el=e.key==='ArrowRight'?e.currentTarget.nextElementSibling:e.currentTarget.previousElementSibling
                                if(el instanceof SVGElement) el.focus()
                              }
                            }}
                            className="cursor-pointer"
                          >
                            <rect x={x} y={6} width={barW} height={86} rx={4} fill="var(--color-overlay)" opacity={0.45} />
                            {entries.map(rawCat => {
                              const norm = rawCat === 'Media / Music' ? 'Media' : rawCat
                              const bottom = 92 - 84*cumulative/maxDayTotalSec
                              cumulative = Math.min(d.total,cumulative+d.categories[rawCat])
                              const yCursor = 92 - 84*cumulative/maxDayTotalSec
                              const h = bottom-yCursor
                              return (
                                <rect
                                  key={rawCat}
                                  x={x}
                                  y={yCursor}
                                  width={barW}
                                  height={h}
                                  rx={Math.min(h/4,1)}
                                  fill={CATEGORY_FILL[norm] ?? 'var(--color-fil)'}
                                />
                              )
                            })}
                            {(stDays.length <= 10 || idx % Math.ceil(stDays.length / 8) === 0) && (
                              <text x={x + barW / 2} y={106} textAnchor="middle" fill="var(--color-faint)" fontSize="8" fontFamily="monospace">
                                {d.date.slice(5)}
                              </text>
                            )}
                          </g>
                        )
                      })}
                    </svg>
                    <div aria-live="polite" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-t2">
                      {chartKeys.map(key=><span key={key} className="inline-flex items-center gap-1.5">
                        <i className="size-2 rounded-sm" style={{background:CATEGORY_FILL[key==='Media / Music'?'Media':key]??'var(--color-fil)'}}/>
                        {key} {selectedDay && formatDurationSec(selectedDay.categories?.[key]??0)}
                      </span>)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-inset/70 p-3.5 lg:col-span-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">24-Hour Peak Rhythm</span>
                      <span className="font-mono text-[10.5px] text-mut">00h – 23h</span>
                    </div>
                    <div className="grid grid-cols-12 gap-1.5 pt-1">
                      {Array.from({ length: 24 }, (_, h) => {
                        const hh = String(h).padStart(2, '0')
                        const record = stHourly.find((item) => item.hour === hh)
                        const sec = record?.seconds ?? 0
                        const intensity = sec > 0 ? Math.max(0.22, Math.min(1, sec / maxHourSec)) : 0.08
                        return (
                          <div
                            key={hh}
                            tabIndex={0} role="img" aria-label={hh+':00 '+(record?formatDurationSec(sec):'Unavailable')}
                            title={hh+':00 '+(record?formatDurationSec(sec):'Unavailable')}
                            className="flex flex-col items-center gap-1"
                          >
                            <div
                              className="h-7 w-full rounded-md border border-subtle/50 transition-opacity"
                              style={{
                                backgroundColor: sec > 0 ? 'var(--color-fil)' : 'var(--color-overlay)',
                                opacity: record ? intensity : .4, borderStyle:record?'solid':'dashed',
                              }}
                            />
                            {h % 3 === 0 && (
                              <span className="font-mono text-[8.5px] text-faint">{hh}</span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid gap-5 lg:grid-cols-12">
                {/* Category Breakdown */}
                <div className="space-y-2 lg:col-span-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">Category Breakdown ({periodLabel})</span>
                    {selectedCat !== 'ALL' && (
                      <button type="button" onClick={() => setSelectedCat('ALL')} className="text-[11px] text-fil hover:underline">
                        Show all apps
                      </button>
                    )}
                  </div>
                  {categoryBreakdown.map((cat) => {
                    const pct = weekActiveSec > 0 ? Math.round((cat.seconds / maxCategorySec) * 100) : 0
                    const share = weekActiveSec > 0 ? Math.round((cat.seconds / weekActiveSec) * 100) : 0
                    const barColor = CATEGORY_COLORS[cat.name] ?? 'bg-fil'
                    const activeCat = selectedCat === cat.name
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => setSelectedCat((cur) => (cur === cat.name ? 'ALL' : cat.name))}
                        className={`block w-full space-y-1 rounded-lg px-2 py-1 text-left transition-colors ${
                          activeCat ? 'bg-fil/12 ring-1 ring-fil/40' : 'hover:bg-overlay/35'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-t2">{cat.name}</span>
                          <span className="font-mono text-[11px] text-mut tabular-nums">
                            {formatDurationSec(cat.seconds)}{share > 0 ? ` (${share}%)` : ''}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-overlay/70">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${cat.seconds > 0 ? Math.max(3, pct) : 0}%` }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>

                {/* Top Apps */}
                <div className="space-y-2.5 lg:col-span-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">
                      Top Apps ({selectedCat === 'ALL' ? periodLabel : selectedCat})
                    </span>
                    <span className="font-mono text-[10.5px] text-faint">{filteredTopApps.length} tracked</span>
                  </div>
                  {filteredTopApps.length === 0 ? (
                    <div className="rounded-xl bg-inset/60 py-10 text-center text-[12.5px] text-mut">
                      No foreground app activity recorded in this filter yet. Keep working and check back shortly.
                    </div>
                  ) : (
                    <div className="max-h-[340px] space-y-1.5 overflow-y-auto scroll-quiet pr-1">
                      {filteredTopApps.map((item) => (
                        <div key={`${item.app}-${item.category}`} className="flex items-center justify-between gap-2 rounded-xl bg-overlay/50 px-3 py-2 text-[12.5px]">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-text">{item.name || item.app.replace(/\.exe$/i, '')}</div>
                            <div className="text-[11px] text-mut">{item.category === 'Media / Music' ? 'Media' : item.category}</div>
                          </div>
                          <span className="shrink-0 font-mono text-[11.5px] text-t2 tabular-nums">
                            {formatDurationSec(item.seconds)}
                          </span>
                          <button
                            type="button"
                            disabled={stBusy}
                            onClick={() => void excludeApp(item.app)}
                            title={`Exclude ${item.app} from future tracking`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-faint hover:bg-overlay hover:text-text disabled:opacity-50"
                          >
                            <Ban size={11} /> Exclude
                          </button>
                          <button
                            type="button"
                            disabled={stBusy}
                            onClick={() => void forgetApp(item.app)}
                            title={`Forget ${item.name || item.app}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-mut hover:bg-dng/15 hover:text-dng disabled:opacity-50"
                          >
                            <Trash2 size={11} /> Forget
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Multi-Series Daily Activity & Focus Depth */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-card p-5 lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Daily Activity Breakdown</h2>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-t2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-fil" /> Messages ({totalMessagesSeries})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-sea" /> Actions ({totalActionsSeries})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-ok" /> Routines ({totalRoutinesSeries})
                </span>
              </div>
            </div>
            {daily.length === 0 ? (
              <p className="m-0 py-10 text-center text-[13px] text-mut">No daily events logged in this range yet.</p>
            ) : (
              <div className="flex h-44 items-end gap-1.5 pt-4">
                {daily.map((d) => {
                  const total = d.messages + d.actions + d.routines
                  const msgH = Math.round((d.messages / maxDaily) * 100)
                  const actH = Math.round((d.actions / maxDaily) * 100)
                  const rtnH = Math.round((d.routines / maxDaily) * 100)
                  return (
                    <div
                      key={d.date}
                      className="flex flex-1 flex-col items-center gap-1.5"
                      title={`${d.date}: ${d.messages} messages, ${d.actions} actions, ${d.routines} routine runs`}
                    >
                      <span className="font-mono text-[10px] text-faint tabular-nums">{total}</span>
                      <div className="flex h-28 w-full max-w-[34px] flex-col justify-end overflow-hidden rounded-t-md bg-overlay/50">
                        {d.routines > 0 && (
                          <div className="w-full bg-ok transition-all" style={{ height: `${Math.max(3, rtnH)}%` }} />
                        )}
                        {d.actions > 0 && (
                          <div className="w-full bg-sea transition-all" style={{ height: `${Math.max(3, actH)}%` }} />
                        )}
                        {d.messages > 0 && (
                          <div className="w-full bg-fil transition-all" style={{ height: `${Math.max(3, msgH)}%` }} />
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-faint">{d.date.slice(5)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Focus Depth & History */}
          <div className="glass-card p-5 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Flame size={13} className="text-fil" /> Focus Depth &amp; History
              </h2>
              <span className="font-mono text-[11px] text-t2">{focusStreak}d streak</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Total Focus</div>
                <div className="mt-0.5 font-mono text-[18px] font-semibold text-text tabular-nums">{focusMinutes}m</div>
                <div className="text-[10.5px] text-mut">{focusHistory?.todayMinutes != null ? `${focusHistory.todayMinutes}m today` : period === 'custom' ? 'Selected range' : 'Today unavailable'}</div>
              </div>
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Completion</div>
                <div className="mt-0.5 font-mono text-[18px] font-semibold text-text tabular-nums">
                  {focusRate != null ? `${focusRate}%` : '–'}
                </div>
                <div className="text-[10.5px] text-mut">{focusCompleted} ok · {focusStopped} stop</div>
              </div>
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Today</div>
                <div className="mt-0.5 font-mono text-[18px] font-semibold text-text tabular-nums">{todayFocusSessions}</div>
                <div className="text-[10.5px] text-mut">sessions</div>
              </div>
            </div>

            {focusSeries.length === 0 ? (
              <p className="m-0 py-6 text-center text-[12.5px] text-mut">No focus sessions recorded in this range.</p>
            ) : (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-faint">Daily Focus Minutes</div>
                <div className="flex h-24 items-end gap-1.5 pt-2">
                  {focusSeries.map((f) => {
                    const pct = f.minutes > 0 ? Math.max(8, Math.round((f.minutes / maxFocusMin) * 100)) : 0
                    return (
                      <div
                        key={f.date}
                        className="flex flex-1 flex-col items-center gap-1"
                        title={`${f.date}: ${f.minutes}m (${f.completed}/${f.sessions} completed)`}
                      >
                        <span className="font-mono text-[9.5px] text-faint tabular-nums">{f.minutes > 0 ? `${f.minutes}m` : ''}</span>
                        <div className="flex h-14 w-full max-w-[26px] items-end overflow-hidden rounded-t bg-overlay/50">
                          {f.minutes > 0 && (
                            <div className="w-full rounded-t bg-fil transition-all" style={{ height: `${pct}%` }} />
                          )}
                        </div>
                        <span className="font-mono text-[9.5px] text-faint">{f.date.slice(5)}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Assistant Performance & Shield Telemetry + Voice Telemetry */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-card p-5 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Gauge size={13} className="text-fil" /> Assistant Performance &amp; Capabilities
              </h2>
              <span className="font-mono text-[11px] text-mut">{tokens.total_calls ?? 0} interactions logged</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Avg Speed</div>
                <div className="mt-0.5 font-mono text-[16px] font-semibold text-text tabular-nums">
                  {tokens.avg_latency_ms ? `${Math.round(tokens.avg_latency_ms)}ms` : (ai.avgExecutionMs ? `${ai.avgExecutionMs}ms` : '–')}
                </div>
              </div>
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Action Reliability</div>
                <div className="mt-0.5 font-mono text-[16px] font-semibold text-ok tabular-nums">
                  {successRate != null ? `${successRate}%` : '–'}
                </div>
              </div>
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Routine Health</div>
                <div className="mt-0.5 font-mono text-[16px] font-semibold text-text tabular-nums">
                  {routineRate != null ? `${routineRate}%` : '–'}
                </div>
              </div>
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Shields enabled</div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-[16px] font-semibold text-text tabular-nums">
                  <Shield size={13} className="text-fil" /> {securitySummary.available ? String(securitySummary.shieldsEnabled)+'/'+securitySummary.shieldsTotal : 'Unavailable'}
                </div>
              </div>
            </div>

            {capMix.length === 0 ? (
              <p className="m-0 py-4 text-center text-[12.5px] text-mut">No capability breakdown recorded in this period yet.</p>
            ) : (
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-faint">Most Used Capabilities ({periodLabel})</div>
                {capMix.map((c) => (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-t2">{CAPABILITY_LABELS[c.category] ?? c.category}</span>
                      <span className="font-mono text-[11px] text-mut tabular-nums">
                        {c.count} runs{c.avgMs > 0 ? ` · ${c.avgMs}ms avg` : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-overlay/70">
                      <div
                        className="h-full rounded-full bg-fil"
                        style={{ width: `${Math.max(5, Math.round((c.count / maxCapCount) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Voice & Speech Telemetry */}
          <div className="glass-card p-5 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Mic size={13} className="text-fil" /> Voice &amp; Speech Telemetry
              </h2>
              <Activity size={13} className="text-faint" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Voice Turns</div>
                <div className="mt-0.5 font-mono text-[20px] font-semibold text-text tabular-nums">{voice.turns ?? 0}</div>
              </div>
              <div className="rounded-xl bg-inset/80 px-3 py-2.5">
                <div className="font-mono text-[9.5px] uppercase text-faint">Avg TTS Latency</div>
                <div className="mt-0.5 font-mono text-[20px] font-semibold text-text tabular-nums">
                  {voice.avgTtsLatencyMs ? `${voice.avgTtsLatencyMs}ms` : '–'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-faint">STT Engines</div>
              {sttEntries.length === 0 ? (
                <div className="text-[12px] text-mut">No STT turns recorded in this window.</div>
              ) : (
                sttEntries.map(([eng, cnt]) => (
                  <div key={eng} className="space-y-1">
                    <div className="flex justify-between text-[12px]">
                      <span className="text-t2">{eng}</span>
                      <span className="font-mono text-[11px] text-mut tabular-nums">{cnt}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-overlay/70">
                      <div className="h-full rounded-full bg-sea" style={{ width: `${Math.max(6, Math.round((cnt / maxStt) * 100))}%` }} />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-faint">TTS Engines</div>
              {ttsEntries.length === 0 ? (
                <div className="text-[12px] text-mut">No TTS syntheses recorded in this window.</div>
              ) : (
                ttsEntries.map(([eng, cnt]) => (
                  <div key={eng} className="space-y-1">
                    <div className="flex justify-between text-[12px]">
                      <span className="text-t2">{eng}</span>
                      <span className="font-mono text-[11px] text-mut tabular-nums">{cnt}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-overlay/70">
                      <div className="h-full rounded-full bg-fil" style={{ width: `${Math.max(6, Math.round((cnt / maxTts) * 100))}%` }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Top Routines & Top Tools / Integrations */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-card p-5 lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Workflow size={13} className="text-fil" /> Top Routines
              </h2>
              <span className="font-mono text-[11px] text-mut">
                {auto.runsSucceeded ?? 0} ok · {auto.runsFailed ?? 0} failed · {auto.totalRoutines ?? 0} total
              </span>
            </div>
            {topRoutines.length === 0 ? (
              <p className="m-0 py-8 text-center text-[13px] text-mut">No routine runs recorded in this window yet.</p>
            ) : (
              <div className="space-y-2.5">
                {topRoutines.map((rt) => (
                  <div key={rt.name} className="space-y-1">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-text">{rt.name}</span>
                      <span className="font-mono text-[11px] text-mut tabular-nums">{rt.runs}x</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-overlay/70">
                      <div
                        className="h-full rounded-full bg-ok"
                        style={{ width: `${Math.max(6, Math.round((rt.runs / maxRoutineRuns) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-5 lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Terminal size={13} className="text-fil" /> Top Tools &amp; Integrations
              </h2>
              <span className="font-mono text-[11px] text-mut">
                {integ.connectedCount ?? 0}/{integ.totalCount ?? 0} connected
                {(integ.failedConnections ?? 0) > 0 ? ` · ${integ.failedConnections} err` : ''}
              </span>
            </div>
            {(integ.mostUsed ?? []).length === 0 ? (
              <p className="m-0 py-8 text-center text-[13px] text-mut">No tool executions recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {integ.mostUsed!.map((tb) => (
                  <div key={tb.name} className="flex items-center justify-between rounded-xl bg-overlay/50 px-3 py-2 text-[12.5px]">
                    <span className="font-medium text-text">{tb.name}</span>
                    <span className="font-mono text-[11px] text-mut tabular-nums">{tb.count}x</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
