/**
 * Productivity Analytics Workspace:
 * - Real telemetry aggregated from SQLite action_executions, threads, routine_runs & usage logs
 * - Date range selector (Today / 7d / 30d / Custom)
 * - Clean daily activity trend bars + tool/integration breakdown (zero invented metrics)
 */
import { useCallback, useEffect, useState } from 'react'
import { BarChart3, CheckCircle2, Clock, RefreshCw, Sparkles, Terminal } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'

interface AnalyticsSummary {
  ok?: boolean
  period?: string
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
  productivity?: { focusMinutes?: number }
  tokenUsage?: Record<string, number>
  dailySeries?: Array<{ date: string; messages: number; actions: number; routines: number }>
}

export function AnalyticsPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'custom'>('7d')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [data, setData] = useState<AnalyticsSummary | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!ready) return
    setLoading(true)
    const qs = new URLSearchParams({ period })
    if (period === 'custom' && startDate) qs.set('startDate', startDate)
    if (period === 'custom' && endDate) qs.set('endDate', endDate)
    const r = await kalki().get<AnalyticsSummary>(`/api/analytics?${qs.toString()}`)
    if (r.ok && r.data) setData(r.data)
    setLoading(false)
  }, [ready, period, startDate, endDate])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const ai = data?.ai ?? {}
  const auto = data?.automation ?? {}
  const integ = data?.integrations ?? {}
  const daily = data?.dailySeries ?? []
  const maxDaily = Math.max(1, ...daily.map((d) => d.messages + d.actions + d.routines))
  const totalExec = ai.tasksExecuted ?? 0
  const successRate = totalExec > 0 ? Math.round(((ai.tasksCompleted ?? 0) / totalExec) * 100) : null

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[960px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Analytics & Usage</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Measured directly from local conversations, actions, routines &amp; focus sessions.</p>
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
            <button type="button" onClick={() => void refresh()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </header>

        {period === 'custom' && (
          <div className="glass-card flex flex-wrap items-center gap-3 p-4 text-[12.5px]">
            <label className="text-mut">From <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
              className="ml-1 rounded-lg border border-line bg-inset px-2.5 py-1 text-text" /></label>
            <label className="text-mut">To <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)}
              className="ml-1 rounded-lg border border-line bg-inset px-2.5 py-1 text-text" /></label>
            <button type="button" onClick={() => void refresh()} className="rounded-lg bg-fil px-3 py-1 font-semibold text-on-fil">Apply</button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card p-4">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-faint">
              <span>AI Messages</span><Sparkles size={13} className="text-fil" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-text tabular-nums">{ai.messages ?? 0}</div>
            <span className="text-[12px] text-mut">{ai.conversations ?? 0} threads · {data?.tokenUsage?.messagesToday ?? 0} today</span>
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
              <span>Focus & Routines</span><BarChart3 size={13} className="text-fil" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-text tabular-nums">{data?.productivity?.focusMinutes ?? 0}m</div>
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

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-card p-5 lg:col-span-7 space-y-4">
            <h2 className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Daily Activity Trend</h2>
            {daily.length === 0 ? (
              <p className="m-0 py-10 text-center text-[13px] text-mut">No daily events logged in this range yet.</p>
            ) : (
              <div className="flex h-44 items-end gap-2 pt-4">
                {daily.map((d) => {
                  const total = d.messages + d.actions + d.routines
                  const pct = Math.max(4, Math.round((total / maxDaily) * 100))
                  return (
                    <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5" title={`${d.date}: ${total} events`}>
                      <span className="font-mono text-[10px] text-faint">{total}</span>
                      <div className="flex h-28 w-full max-w-[34px] items-end overflow-hidden rounded-t-md bg-overlay/50">
                        <div className="w-full rounded-t-md bg-fil transition-all" style={{ height: `${pct}%` }} />
                      </div>
                      <span className="font-mono text-[10px] text-faint">{d.date.slice(5)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="glass-card p-5 lg:col-span-5 space-y-3">
            <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <Terminal size={13} className="text-fil" /> Top Tools & Integrations
            </h2>
            {(integ.mostUsed ?? []).length === 0 ? (
              <p className="m-0 py-10 text-center text-[13px] text-mut">No tool executions recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {integ.mostUsed!.map((tb) => (
                  <div key={tb.name} className="flex items-center justify-between rounded-xl bg-overlay/50 px-3 py-2 text-[12.5px]">
                    <span className="font-medium text-text">{tb.name}</span>
                    <span className="font-mono text-[11px] text-mut">{tb.count}x</span>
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
