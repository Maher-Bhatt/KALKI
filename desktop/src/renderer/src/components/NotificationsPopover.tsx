/**
 * Notifications bell + popover: pending action approvals (inline Approve / Deny) and
 * recent oversight alerts from /api/oversight/status.
 */
import { useEffect, useRef, useState } from 'react'
import { Bell, Check, ShieldAlert, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface ApprovalItem {
  id: string
  description: string
  expires?: number
}

interface OversightAlert {
  id?: string
  level?: string
  title?: string
  message?: string
  detail?: string
  ts?: number | string
}

export function NotificationsPopover() {
  const pendingCount = useStore((s) => s.status?.pendingApprovals ?? 0)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [open, setOpen] = useState(false)
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [alerts, setAlerts] = useState<OversightAlert[]>([])
  const [dismissedCount, setDismissedCount] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  const refresh = async () => {
    if (!ready) return
    const [appRes, ovRes] = await Promise.all([
      kalki().post<{ ok?: boolean; pending?: ApprovalItem[]; approvals?: ApprovalItem[] }>('/api/approvals/list', {}),
      kalki().get<{ ok?: boolean; alerts?: OversightAlert[] }>('/api/oversight/status'),
    ])
    const list = appRes.data?.pending ?? appRes.data?.approvals
    if (appRes.ok && Array.isArray(list)) setApprovals(list)
    if (ovRes.ok && Array.isArray(ovRes.data?.alerts)) setAlerts(ovRes.data.alerts)
  }

  useEffect(() => {
    if (!open) return
    void refresh()
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, ready])

  const decide = async (id: string, decision: 'approve' | 'deny') => {
    setBusyId(id)
    play('tick')
    await kalki().post('/api/approvals/decide', { id, decision })
    setBusyId(null)
    await refresh()
  }

  const dismissAllAlerts = async () => {
    play('tick')
    const current = [...alerts]
    setAlerts([])
    setDismissedCount(0)
    await Promise.all(
      current
        .filter((al) => al.id)
        .map((al) => kalki().post('/api/alerts/dismiss', { id: al.id }).catch(() => undefined)),
    )
    if (current.length > 0 && current.every((al) => !al.id)) {
      await kalki().post('/api/alerts/clear', {}).catch(() => undefined)
    }
  }

  const visibleAlerts = alerts.slice(dismissedCount)
  const badge = pendingCount + visibleAlerts.length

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

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="kl-popover-in surface-popover fixed left-[56px] top-[50px] z-40 w-[330px] overflow-hidden rounded-2xl"
        >
          <div className="rule-b flex items-center justify-between px-4 py-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-t2">Notifications</span>
            {(visibleAlerts.length > 0) && (
              <button
                type="button"
                onClick={() => void dismissAllAlerts()}
                className="text-[11.5px] text-mut hover:text-text"
              >
                Dismiss alerts
              </button>
            )}
          </div>

          <div className="scroll-quiet divide-subtle max-h-[340px] overflow-y-auto">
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

            {visibleAlerts.map((al, i) => (
              <div key={al.id ?? `al-${i}`} className="px-4 py-3">
                <div className="text-[12.5px] font-medium text-text">{al.title || 'System alert'}</div>
                <div className="mt-0.5 text-[12px] leading-5 text-mut">{al.message || al.detail || 'Background notice'}</div>
              </div>
            ))}

            {approvals.length === 0 && visibleAlerts.length === 0 && (
              <div className="px-4 py-8 text-center text-[12.5px] text-mut">
                You're all caught up. No pending approvals or alerts.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
