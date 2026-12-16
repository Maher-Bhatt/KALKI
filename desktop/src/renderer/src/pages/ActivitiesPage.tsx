/**
 * Activities Timeline & Execution Log:
 * - Shows recent KALKI assistant actions, automated tasks, tool executions & statuses
 * - Supports source/status/search filters and real Undo where supported
 */
import { attempt, requestSequence } from '../../../shared/deskRequests'
import { useCallback, useEffect, useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Clock, RefreshCw, RotateCcw, Search } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface ActivityEntry {
  id: number
  ts?: string
  kind?: string
  summary?: string
  detail?: string
  source?: string
  status?: string
  undoable?: boolean
}

interface ActionExec {
  id: string
  tool: string
  description: string
  status: string
  resultSummary?: string
  error?: string
  durationMs?: number
  createdAt: number
}

export function ActivitiesPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [items, setItems] = useState<ActivityEntry[]>([])
  const [actions, setActions] = useState<ActionExec[]>([])
  const [query, setQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [kindFilter, setKindFilter] = useState('')
  const [notice, setNotice] = useState('')
  const [requests] = useState(requestSequence)
  const [revision, setRevision] = useState(0)
  const [undoing, setUndoing] = useState<number | null>(null)
  const [warning, setWarning] = useState('')
  const [loading, setLoading] = useState(true)

  const flash = (m: string) => {
    setNotice(m)
    setTimeout(() => setNotice((cur) => (cur === m ? '' : cur)), 2400)
  }

  const refresh = useCallback(async () => {
    if (!ready) return
    const latest = requests.begin()
    setLoading(true)
    const [actRes, execRes] = await Promise.all([
      attempt(kalki().post<{ items?: ActivityEntry[] }>('/api/activity/list', {
        n: 60,
        q: query.trim() || undefined,
        source: sourceFilter || undefined,
        status: statusFilter || undefined,
        kind: kindFilter || undefined,
      })),
      attempt(kalki().get<{ executions?: ActionExec[] }>(`/api/actions/history?limit=40${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}`)),
    ])
    if (!latest()) return
    if (actRes.ok && Array.isArray(actRes.data?.items)) setItems(actRes.data.items)
    if (execRes.ok && Array.isArray(execRes.data?.executions)) setActions(execRes.data.executions)
    else setActions([])
    if (!actRes.ok || !Array.isArray(actRes.data?.items)) setItems([])
    setWarning(!actRes.ok || !execRes.ok || !actRes.data?.items || !execRes.data?.executions
      ? 'Some activity could not be loaded. Refresh to try again.' : '')
    setLoading(false)
  }, [ready, query, sourceFilter, statusFilter, kindFilter, requests])

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 160)
    return () => { window.clearTimeout(timer); requests.cancel() }
  }, [refresh, requests, revision])

  const undo = async (id: number) => {
    if (undoing !== null) return
    setUndoing(id)
    play('tick')
    const r = await attempt(kalki().post<{ ok?: boolean; detail?: string; error?: string }>('/api/activity/undo', { id }))
    setUndoing(null)
    if (r.ok && r.data?.ok) {
      flash(r.data.detail || 'Action undone')
      setRevision(value => value + 1)
    } else {
      flash(r.data?.error || r.data?.detail || 'Could not undo action')
    }
  }

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[960px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Activities & Audit Log</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Filter every executed task, tool action, workflow run, and undoable change.</p>
          </div>
          <div className="flex items-center gap-2">
            {warning && <span role="alert" className="text-xs text-warn">{warning}</span>}
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{notice}</span>}
            <button type="button" onClick={() => void refresh()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </header>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="surface-pill flex min-w-[220px] flex-1 items-center gap-2 rounded-xl px-3 py-2 text-[13px]">
            <Search size={14} className="text-faint" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search activity log…"
              className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-faint" />
          </div>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} aria-label="Source filter"
            className="surface-pill rounded-xl bg-raised px-3 py-2 text-[12.5px] text-t2 outline-none">
            <option value="">All sources</option>
            <option value="tool">Tools</option>
            <option value="workflow">Routines</option>
            <option value="system">System</option>
            <option value="user">User</option>
          </select>
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} aria-label="Kind filter"
            className="surface-pill rounded-xl bg-raised px-3 py-2 text-[12.5px] text-t2 outline-none">
            <option value="">Everything</option>
            <option value="screen">Screen captures</option>
            <option value="undoable">Changes you can undo</option>
            <option value="security">Security</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status filter"
            className="surface-pill rounded-xl bg-raised px-3 py-2 text-[12.5px] text-t2 outline-none">
            <option value="">All statuses</option>
            <option value="completed">Completed / OK</option>
            <option value="failed">Failed</option>
            <option value="waiting">Waiting approval</option>
          </select>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Timeline */}
          <section className="glass-card p-5 lg:col-span-7 space-y-3">
            <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <Activity size={13} className="text-fil" /> Activity Feed ({items.length})
            </h2>
            {items.length === 0 ? (
              <p className="m-0 py-10 text-center text-[13px] text-mut">No recorded activities match your current filters.</p>
            ) : (
              <div className="space-y-2">
                {items.map((it) => (
                  <div key={it.id} className="flex items-start justify-between gap-3 rounded-xl bg-overlay/50 px-3.5 py-2.5 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] uppercase text-fil">{it.kind || 'event'}</span>
                        {it.source && <span className="font-mono text-[10px] uppercase text-faint">{it.source}</span>}
                        <span className="font-medium text-text">{it.summary || it.detail}</span>
                      </div>
                      {it.detail && it.detail !== it.summary && (
                        <p className="m-0 mt-1 text-[12px] text-mut">{it.detail}</p>
                      )}
                      {it.ts && <span className="mt-1 block font-mono text-[10.5px] text-faint">{it.ts}</span>}
                    </div>
                    {it.undoable && (
                      <button type="button" disabled={undoing !== null || loading} onClick={() => void undo(it.id)}
                        className="kl-btn-press surface-pill inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text">
                        <RotateCcw size={11} /> {undoing===it.id?'Undoing…':'Undo'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Multi-step Tool Executions */}
          <section className="glass-card p-5 lg:col-span-5 space-y-3">
            <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <Clock size={13} className="text-fil" /> Tool Executions ({actions.length})
            </h2>
            {actions.length === 0 ? (
              <p className="m-0 py-10 text-center text-[13px] text-mut">Executed tools and automations will appear here automatically.</p>
            ) : (
              <div className="space-y-2">
                {actions.map((a) => (
                  <div key={a.id} className="rounded-xl bg-overlay/50 p-3 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-text">{a.description || a.tool}</span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                        a.status === 'failed' || a.status === 'cancelled'
                          ? 'bg-dng/15 text-dng'
                          : a.status === 'waiting'
                            ? 'bg-warn/15 text-warn'
                            : 'bg-ok/15 text-ok'
                      }`}>
                        {a.status === 'failed' ? <AlertTriangle size={10} /> : <CheckCircle2 size={10} />}
                        {a.status}
                      </span>
                    </div>
                    {(a.error || a.resultSummary) && (
                      <p className={`m-0 mt-1 text-[11.5px] ${a.error ? 'text-dng' : 'text-mut'}`}>{a.error || a.resultSummary}</p>
                    )}
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-faint">
                      <span>{a.tool}</span>
                      {typeof a.durationMs === 'number' && <span>{a.durationMs}ms</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
