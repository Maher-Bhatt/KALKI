/**
 * Notifications bell + popover: pending action approvals (inline Approve / Deny) and
 * recent alerts from /api/alerts/list with inline Ack, Dismiss, and "All alerts ->" link.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, ArrowRight, Bell, Check, Mail, ShieldAlert, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface ApprovalItem {
  id: string
  description: string
  expires?: number
}

interface PopoverAlert {
  id: string
  ts?: number | string
  kind?: string
  severity?: string
  title?: string
  message?: string
  detail?: string
  acknowledged?: boolean
  dismissed?: boolean
}

function formatAlertTime(ts?: number | string): string {
  if (!ts) return ''
  const num = typeof ts === 'number' ? ts : Number(ts)
  if (!Number.isFinite(num) || num <= 0) return ''
  const ms = num > 1e12 ? num : num * 1000
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function NotificationsPopover() {
  const pendingCount = useStore((s) => s.status?.pendingApprovals ?? 0)
  const unreadAlertsCount = useStore((s) => s.unreadAlertsCount)
  const setUnreadAlertsCount = useStore((s) => s.setUnreadAlertsCount)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [open, setOpen] = useState(false)
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [alerts, setAlerts] = useState<PopoverAlert[]>([])
  const [totalActiveAlerts, setTotalActiveAlerts] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const [error, setError] = useState('')
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    if (!ready) return
    setError('')
    const [appRes, alRes] = await Promise.all([
      kalki().post<{ ok?: boolean; pending?: ApprovalItem[]; approvals?: ApprovalItem[]; error?: string }>('/api/approvals/list', {}),
      kalki().get<{ ok?: boolean; alerts?: PopoverAlert[]; unreadCount?: number; totalCount?: number; error?: string }>('/api/alerts/list?limit=30'),
    ])
    const list = appRes.data?.pending ?? appRes.data?.approvals
    if (appRes.ok && Array.isArray(list)) {
      setApprovals(list)
    }
    if (alRes.ok && Array.isArray(alRes.data?.alerts)) {
      const active = alRes.data.alerts.filter((a) => !a.dismissed)
      setAlerts(active)
      setTotalActiveAlerts(typeof alRes.data.totalCount === 'number' ? alRes.data.totalCount : active.length)
      const nextUnread = typeof alRes.data.unreadCount === 'number'
        ? alRes.data.unreadCount
        : active.filter((a) => !a.acknowledged).length
      setUnreadAlertsCount(nextUnread)
    } else if (!appRes.ok || !alRes.ok) {
      setError(alRes.data?.error || appRes.data?.error || 'Could not load notifications.')
    }
  }, [ready, setUnreadAlertsCount])

  useEffect(() => {
    if (!open) return
    void refresh()
    const offEvents = kalki().events.on((ev) => {
      if (ev.type === 'alert' || ev.type === 'alerts_changed' || ev.type === 'approvals') void refresh()
    })
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (wrapRef.current && !wrapRef.current.contains(t) && !panelRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onKey)
    return () => {
      offEvents()
      document.removeEventListener('mousedown', onDoc)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, refresh])

  const decide = async (id: string, decision: 'approve' | 'deny') => {
    setBusyId(id)
    play('tick')
    await kalki().post('/api/approvals/decide', { id, decision })
    setBusyId(null)
    await refresh()
  }

  const ackAlert = async (id: string) => {
    play('tick')
    await kalki().post('/api/alerts/ack', { id })
    await refresh()
  }

  const dismissAlert = async (id: string) => {
    play('tick')
    await kalki().post('/api/alerts/dismiss', { id })
    await refresh()
  }

  const ackAllAlerts = async () => {
    play('tick')
    setClearing(true)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/alerts/ack_all', {})
    setClearing(false)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || 'Could not mark alerts read.')
      return
    }
    setUnreadAlertsCount(0)
    await refresh()
  }

  const dismissAllAlerts = async () => {
    play('tick')
    setClearing(true)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/alerts/clear', {})
    setClearing(false)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || 'Could not clear alerts.')
      return
    }
    setAlerts([])
    setTotalActiveAlerts(0)
    setUnreadAlertsCount(0)
    await refresh()
  }

  const openAllAlerts = () => {
    play('tick')
    setOpen(false)
    void kalki().showMain('alerts')
  }

  const openAlertRow = async (al: PopoverAlert) => {
    play('tick')
    if (al.id && !al.acknowledged) {
      await kalki().post('/api/alerts/ack', { id: al.id }).catch(() => undefined)
    }
    setOpen(false)
    void kalki().showMain('alerts')
  }

  const unackedCount = open ? alerts.filter((a) => !a.acknowledged).length : unreadAlertsCount
  const badge = pendingCount + unackedCount

  return (
    <div ref={wrapRef} className="relative no-drag">
      <button
        type="button"
        onClick={() => { play('tick'); setOpen((v) => !v) }}
        aria-label="Notifications"
        aria-expanded={open}
        title="Notifications & approvals"
        className={`relative grid size-7 place-items-center rounded-lg transition-colors ${
          open ? 'surface-pill-active text-text' : 'text-mut hover:bg-overlay hover:text-t2'
        }`}
      >
        <Bell size={15} />
        {badge > 0 && (
          <span className="absolute right-1 top-1 size-1.5 rounded-full bg-warn shadow-[0_0_6px_rgba(217,154,78,0.9)]" aria-hidden="true" />
        )}
      </button>

      {/* Rendered on <body>: inside the sidebar, its frosted glass made this panel position and
          clip against the sidebar, so it was cut off and the chat header drew over it. */}
      {open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          className="kl-popover-in surface-popover no-drag fixed left-[56px] top-[50px] z-[80] w-[350px] max-w-[calc(100vw-72px)] overflow-hidden rounded-2xl"
        >
          <div className="rule-b flex items-center justify-between gap-2 px-4 py-2.5">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-t2">
              Approvals ({approvals.length}) · Alerts ({totalActiveAlerts || alerts.length})
            </span>
            <div className="flex items-center gap-2">
              {unackedCount > 0 && (
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void ackAllAlerts()}
                  className="text-[11px] text-t2 hover:text-text disabled:opacity-50"
                >
                  Read all
                </button>
              )}
              {(alerts.length > 0 || totalActiveAlerts > 0) && (
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void dismissAllAlerts()}
                  className="text-[11px] font-medium text-dng hover:underline disabled:opacity-50"
                >
                  Clear all
                </button>
              )}
              <button
                type="button"
                onClick={openAllAlerts}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-fil hover:underline"
              >
                All <ArrowRight size={11} />
              </button>
            </div>
          </div>

          <div className="scroll-quiet divide-subtle max-h-[360px] overflow-y-auto">
            {error && (
              <div className="flex items-center justify-between gap-2 bg-dng/10 px-4 py-2 text-[11.5px] text-dng">
                <span className="truncate">{error}</span>
                <button type="button" onClick={() => void refresh()} className="shrink-0 underline">Retry</button>
              </div>
            )}

            {approvals.map((a) => (
              <div key={a.id} className="p-3.5">
                <div className="flex items-start gap-2">
                  <ShieldAlert size={14} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-warn">Approval required</div>
                    <p className="mt-1 text-[12.5px] leading-5 text-text">{a.description}</p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => void decide(a.id, 'approve')}
                        className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-2.5 py-1 text-[12px] font-medium text-on-fil disabled:opacity-50"
                      >
                        <Check size={12} /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => void decide(a.id, 'deny')}
                        className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] text-t2 disabled:opacity-50"
                      >
                        <X size={12} /> Deny
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {alerts.map((al, i) => {
              const isEmail = al.kind === 'email' || al.kind === 'gmail'
              const isWarn = al.severity === 'critical' || al.severity === 'warning'
              return (
                <div
                  key={al.id ?? `al-${i}`}
                  onClick={() => void openAlertRow(al)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void openAlertRow(al) } }}
                  className={`flex cursor-pointer items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-overlay/60 ${
                    al.acknowledged ? 'opacity-65' : ''
                  }`}
                >
                  <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-md ${
                    isWarn ? 'bg-warn/15 text-warn' : isEmail ? 'bg-fil/15 text-fil' : 'bg-overlay text-t2'
                  }`}>
                    {isEmail ? <Mail size={12} /> : <AlertTriangle size={12} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {!al.acknowledged && <span className="size-1.5 shrink-0 rounded-full bg-fil" aria-hidden="true" />}
                      <span className="truncate text-[12.5px] font-medium text-text">{al.title || al.kind || 'System alert'}</span>
                      {al.kind && (
                        <span className="surface-pill rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-faint">{al.kind}</span>
                      )}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[12px] leading-4 text-mut">
                      {al.message || al.detail || 'Background notice'}
                    </div>
                    {formatAlertTime(al.ts) && (
                      <div className="mt-1 font-mono text-[10px] text-faint">{formatAlertTime(al.ts)}</div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {!al.acknowledged && al.id && (
                      <button
                        type="button"
                        title="Mark read"
                        aria-label="Mark read"
                        onClick={() => void ackAlert(al.id)}
                        className="rounded-md p-1 text-mut hover:bg-ok/15 hover:text-ok"
                      >
                        <Check size={12} />
                      </button>
                    )}
                    {al.id && (
                      <button
                        type="button"
                        title="Dismiss alert"
                        aria-label="Dismiss alert"
                        onClick={() => void dismissAlert(al.id)}
                        className="rounded-md p-1 text-mut hover:bg-dng/15 hover:text-dng"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}

            {!error && approvals.length === 0 && alerts.length === 0 && (
              <div className="px-4 py-8 text-center text-[12.5px] text-mut">
                You're all caught up. No pending approvals or alerts.
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
