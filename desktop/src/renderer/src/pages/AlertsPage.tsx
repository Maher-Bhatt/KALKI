/**
 * Alerts & Security Notification History:
 * - Real SQLite-backed feed of oversight alerts, security notices, reminders & approvals
 * - Acknowledge, Dismiss & Clear actions plus live WebSocket updates
 */
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Bell, Check, RefreshCw, Settings, Trash2, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface AlertItem {
  id: string
  ts: number
  kind: string
  severity: string
  title: string
  message: string
  acknowledged?: boolean
  dismissed?: boolean
}

export function AlertsPage({ onOpenAlertSettings }: { onOpenAlertSettings: () => void }) {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const setUnreadAlertsCount = useStore((s) => s.setUnreadAlertsCount)
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [filterKind, setFilterKind] = useState('')
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!ready) return
    setLoading(true)
    const r = await kalki().get<{ alerts?: AlertItem[] }>(
      `/api/alerts/list${filterKind ? `?kind=${encodeURIComponent(filterKind)}` : ''}`,
    )
    if (r.ok && r.data) {
      const list = r.data.alerts ?? []
      setAlerts(list)
      setUnreadAlertsCount(list.filter((a) => !a.acknowledged).length)
    }
    setLoading(false)
  }, [ready, filterKind, setUnreadAlertsCount])

  useEffect(() => {
    void refresh()
    return kalki().events.on((ev) => {
      if (ev.type === 'alert') void refresh()
    })
  }, [refresh])

  const ack = async (id: string) => {
    play('tick')
    await kalki().post('/api/alerts/ack', { id })
    void refresh()
  }

  const dismiss = async (id: string) => {
    play('tick')
    await kalki().post('/api/alerts/dismiss', { id })
    void refresh()
  }

  const clearAll = async () => {
    play('tick')
    await kalki().post('/api/alerts/clear', {})
    void refresh()
  }

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[880px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Alerts & Security Notices</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Review local protection warnings, resource spikes, calendar heads-ups, and triggered reminders.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onOpenAlertSettings}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <Settings size={13} /> Notification Rules
            </button>
            <button type="button" onClick={() => void refresh()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            {alerts.length > 0 && (
              <button type="button" onClick={() => void clearAll()}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-dng hover:bg-dng/15">
                <Trash2 size={12} /> Clear All
              </button>
            )}
          </div>
        </header>

        <div className="flex flex-wrap gap-1.5">
          {([['', 'All'], ['security', 'Security'], ['system', 'System'], ['reminder', 'Reminders'], ['calendar', 'Calendar']] as const).map(([k, lbl]) => (
            <button
              key={k || 'all'}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`rounded-full px-3 py-1 text-[12px] ${filterKind === k ? 'bg-fil font-semibold text-on-fil' : 'surface-pill text-t2'}`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {alerts.length === 0 ? (
          <div className="glass-card py-14 text-center text-[13px] text-mut">
            <Bell size={22} className="mx-auto mb-2 text-faint" />
            All quiet — no active or historical alerts in this view.
          </div>
        ) : (
          <div className="space-y-2.5">
            {alerts.map((al) => (
              <div key={al.id} className={`glass-card flex items-start justify-between gap-4 p-4 ${al.acknowledged ? 'opacity-70' : ''}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${
                    al.severity === 'critical' || al.severity === 'warning' ? 'bg-warn/15 text-warn' : 'bg-fil/15 text-fil'
                  }`}>
                    <AlertTriangle size={14} />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-text">{al.title || al.kind}</span>
                      <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] uppercase text-faint">{al.kind}</span>
                      {al.acknowledged && <span className="font-mono text-[10px] uppercase text-ok">Acknowledged</span>}
                    </div>
                    <p className="m-0 mt-1 text-[12.5px] leading-5 text-mut">{al.message}</p>
                    <span className="mt-1 block font-mono text-[10.5px] text-faint">
                      {new Date((al.ts || 0) * 1000).toLocaleString()}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {!al.acknowledged && (
                    <button type="button" onClick={() => void ack(al.id)} title="Acknowledge"
                      className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] text-text hover:bg-ok/15 hover:text-ok">
                      <Check size={12} /> Ack
                    </button>
                  )}
                  <button type="button" onClick={() => void dismiss(al.id)} title="Dismiss"
                    className="rounded-lg p-1.5 text-mut hover:bg-dng/15 hover:text-dng">
                    <X size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
