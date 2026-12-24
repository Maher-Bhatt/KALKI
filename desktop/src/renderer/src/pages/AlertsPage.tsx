/**
 * Alerts & Security Notification History:
 * - Real SQLite-backed feed of oversight alerts, email VIP/urgent notices, security notices, reminders & calendar heads-ups
 * - Filter pills (All, Email, Security, System, Reminders, Calendar), clear empty/error states, Acknowledge/Dismiss/Clear
 */
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Bell, Check, Mail, RefreshCw, Settings, Star, Trash2, X } from 'lucide-react'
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
  source?: string
  sender?: string
  subject?: string
  vip?: boolean
  meta?: {
    from?: string
    sender?: string
    subject?: string
    vip?: boolean
    urgent?: boolean
  }
  acknowledged?: boolean
  dismissed?: boolean
}

const FILTER_TABS = [
  ['', 'All'],
  ['email', 'Email'],
  ['security', 'Security'],
  ['system', 'System'],
  ['reminder', 'Reminders'],
  ['calendar', 'Calendar'],
] as const

interface EmailMeta {
  isEmail: boolean
  sender: string
  subject: string
  isVip: boolean
  isUrgent: boolean
}

function parseEmailMeta(al: AlertItem): EmailMeta {
  const kind = String(al.kind || '').toLowerCase()
  const isEmail = kind === 'email' || kind === 'gmail'
  if (!isEmail) {
    return { isEmail: false, sender: '', subject: '', isVip: false, isUrgent: false }
  }
  const msg = String(al.message || '')
  const title = String(al.title || '')
  let sender = String(al.sender || al.meta?.sender || al.meta?.from || '').trim()
  if (!sender) {
    const m = msg.match(/(?:vip\s+email|important\s+email|new\s+email|email)\s+from\s+(.+?)(?:\s+about\s+|\s*[:—-]\s*|$)/i)
    if (m?.[1]) sender = m[1].trim()
  }
  let subject = String(al.subject || al.meta?.subject || '').trim()
  if (!subject) {
    const aboutMatch = msg.match(/\s+about\s+(.+)$/i)
    if (aboutMatch?.[1]) {
      subject = aboutMatch[1].trim()
    } else if (title && !/^(?:email|gmail|important email)$/i.test(title.trim())) {
      subject = title.trim()
    }
  }
  const combined = `${title} ${msg} ${al.source || ''}`
  const isVip = Boolean(al.vip || al.meta?.vip || /\bvip\b/i.test(combined))
  const isUrgent = Boolean(
    al.meta?.urgent ||
    al.severity === 'critical' ||
    al.severity === 'warning' ||
    /\b(urgent|important|asap|action required|security|verify)\b/i.test(combined),
  )
  return { isEmail: true, sender, subject, isVip, isUrgent }
}

export function AlertsPage({ onOpenAlertSettings }: { onOpenAlertSettings: () => void }) {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const setUnreadAlertsCount = useStore((s) => s.setUnreadAlertsCount)
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [filterKind, setFilterKind] = useState('')
  const [showDismissed, setShowDismissed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)

  const syncGlobalUnread = useCallback(async () => {
    const allRes = await kalki().get<{ unreadCount?: number; alerts?: AlertItem[] }>('/api/alerts/list?limit=150')
    if (allRes.ok && allRes.data) {
      if (typeof allRes.data.unreadCount === 'number') {
        setUnreadAlertsCount(allRes.data.unreadCount)
      } else if (Array.isArray(allRes.data.alerts)) {
        setUnreadAlertsCount(allRes.data.alerts.filter((a) => !a.acknowledged && !a.dismissed).length)
      }
    }
  }, [setUnreadAlertsCount])

  const refresh = useCallback(async () => {
    if (!ready) return
    setLoading(true)
    setError('')
    const qs = new URLSearchParams()
    if (filterKind) qs.set('kind', filterKind)
    if (showDismissed) qs.set('all', 'true')
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    const r = await kalki().get<{ ok?: boolean; alerts?: AlertItem[]; unreadCount?: number; error?: string }>(
      `/api/alerts/list${suffix}`,
    )
    if (r.ok && r.data && Array.isArray(r.data.alerts)) {
      const list = r.data.alerts
      setAlerts(list)
      if (typeof r.data.unreadCount === 'number') {
        setUnreadAlertsCount(r.data.unreadCount)
      } else if (!filterKind && !showDismissed) {
        setUnreadAlertsCount(list.filter((a) => !a.acknowledged && !a.dismissed).length)
      } else {
        void syncGlobalUnread()
      }
    } else {
      setError(r.data?.error || `Could not load alerts (${r.status || 'network error'}).`)
    }
    setLoading(false)
  }, [ready, filterKind, showDismissed, setUnreadAlertsCount, syncGlobalUnread])

  useEffect(() => {
    void refresh()
    return kalki().events.on((ev) => {
      if (ev.type === 'alert' || ev.type === 'alerts_changed') void refresh()
    })
  }, [refresh])

  const ack = async (id: string) => {
    play('tick')
    setBusyId(id)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/alerts/ack', { id })
    setBusyId(null)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || 'Could not acknowledge alert.')
      return
    }
    void refresh()
  }

  const dismiss = async (id: string) => {
    play('tick')
    setBusyId(id)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/alerts/dismiss', { id })
    setBusyId(null)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || 'Could not dismiss alert.')
      return
    }
    void refresh()
  }

  const ackAll = async () => {
    play('tick')
    setBulkBusy(true)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/alerts/ack_all', filterKind ? { kind: filterKind } : {})
    setBulkBusy(false)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || 'Could not mark alerts read.')
      return
    }
    void refresh()
  }

  const clearScoped = async (allCategories: boolean) => {
    play('tick')
    setBulkBusy(true)
    const payload = allCategories
      ? (showDismissed ? { purge: true } : {})
      : (filterKind ? { kind: filterKind, ...(showDismissed ? { purge: true } : {}) } : (showDismissed ? { purge: true } : {}))
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/alerts/clear', payload)
    setBulkBusy(false)
    if (!r.ok || r.data?.ok === false) {
      setError(r.data?.error || 'Could not clear alerts.')
      return
    }
    void refresh()
  }

  const emptyMessage = filterKind === 'email'
    ? 'No email alerts right now — VIP senders and urgent inbox alerts will show up here.'
    : filterKind
      ? `All quiet — no ${filterKind} alerts in this view.`
      : 'All quiet — no active or historical alerts in this view.'

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[880px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Alerts &amp; Security Notices</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Review local protection warnings, VIP &amp; urgent email alerts, resource spikes, calendar heads-ups, and triggered reminders.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onOpenAlertSettings}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <Settings size={13} /> Notification Rules
            </button>
            <button
              type="button"
              onClick={() => { play('tick'); setShowDismissed((v) => !v) }}
              className={`kl-btn-press rounded-full px-3 py-1.5 text-[12px] ${showDismissed ? 'bg-fil font-semibold text-on-fil' : 'surface-pill text-t2 hover:text-text'}`}
            >
              {showDismissed ? 'Hide dismissed' : 'History'}
            </button>
            <button type="button" onClick={() => void refresh()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-t2 hover:text-text">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            {alerts.some((a) => !a.acknowledged && !a.dismissed) && (
              <button type="button" disabled={bulkBusy} onClick={() => void ackAll()}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-text hover:bg-ok/15 hover:text-ok disabled:opacity-50">
                <Check size={12} /> Mark all read
              </button>
            )}
            {filterKind && alerts.length > 0 && (
              <button type="button" disabled={bulkBusy} onClick={() => void clearScoped(false)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-warn hover:bg-warn/15 disabled:opacity-50">
                <Trash2 size={12} /> Clear {FILTER_TABS.find(([k]) => k === filterKind)?.[1] || filterKind}
              </button>
            )}
            {(alerts.length > 0 || showDismissed) && (
              <button type="button" disabled={bulkBusy} onClick={() => void clearScoped(true)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-dng hover:bg-dng/15 disabled:opacity-50">
                <Trash2 size={12} /> {showDismissed ? 'Purge history' : 'Clear all'}
              </button>
            )}
          </div>
        </header>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Alert categories">
          {FILTER_TABS.map(([k, lbl]) => (
            <button
              key={k || 'all'}
              type="button"
              role="tab"
              aria-selected={filterKind === k}
              onClick={() => { play('tick'); setFilterKind(k) }}
              className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                filterKind === k ? 'bg-fil font-semibold text-on-fil' : 'surface-pill text-t2 hover:text-text'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[12.5px] text-dng">
            <span>{error}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => void refresh()} className="rounded-lg bg-dng/15 px-2.5 py-1 text-[11.5px] font-medium hover:bg-dng/25">
                Retry
              </button>
              <button type="button" onClick={() => setError('')} className="text-[11.5px] underline">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {loading && alerts.length === 0 ? (
          <div className="glass-card py-14 text-center text-[13px] text-mut">
            <RefreshCw size={20} className="mx-auto mb-2 animate-spin text-faint" />
            Loading alerts…
          </div>
        ) : alerts.length === 0 ? (
          <div className="glass-card py-14 text-center text-[13px] text-mut">
            {filterKind === 'email'
              ? <Mail size={22} className="mx-auto mb-2 text-faint" />
              : <Bell size={22} className="mx-auto mb-2 text-faint" />}
            {emptyMessage}
          </div>
        ) : (
          <div className="space-y-2.5">
            {alerts.map((al) => {
              const email = parseEmailMeta(al)
              const isWarn = al.severity === 'critical' || al.severity === 'warning'
              const cardBorder = email.isVip
                ? 'border border-warn/40 bg-warn/[0.04]'
                : email.isUrgent
                  ? 'border border-fil/35 bg-fil/[0.03]'
                  : ''
              return (
                <div
                  key={al.id}
                  className={`glass-card flex items-start justify-between gap-4 p-4 ${cardBorder} ${al.acknowledged ? 'opacity-70' : ''}`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${
                      email.isVip || isWarn
                        ? 'bg-warn/15 text-warn'
                        : email.isEmail
                          ? 'bg-fil/15 text-fil'
                          : 'bg-fil/15 text-fil'
                    }`}>
                      {email.isEmail ? <Mail size={14} /> : <AlertTriangle size={14} />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-medium text-text">{al.title || al.kind}</span>
                        <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] uppercase text-faint">{al.kind}</span>
                        {email.isVip && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warn/20 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-warn">
                            <Star size={10} /> VIP
                          </span>
                        )}
                        {email.isUrgent && (
                          <span className="rounded-full bg-dng/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-dng">
                            Urgent
                          </span>
                        )}
                        {email.subject && (
                          <span className="max-w-[320px] truncate rounded-md border border-subtle bg-raised px-2 py-0.5 text-[11px] text-t2">
                            Subject: {email.subject}
                          </span>
                        )}
                        {al.acknowledged && <span className="font-mono text-[10px] uppercase text-ok">Acknowledged</span>}
                      </div>
                      {email.sender && (
                        <div className="mt-1 font-mono text-[11.5px] text-t2">
                          From: <span className="text-text">{email.sender}</span>
                        </div>
                      )}
                      <p className="m-0 mt-1 text-[12.5px] leading-5 text-mut">{al.message}</p>
                      <span className="mt-1 block font-mono text-[10.5px] text-faint">
                        {new Date((al.ts || 0) * 1000).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!al.acknowledged && (
                      <button
                        type="button"
                        disabled={busyId === al.id}
                        onClick={() => void ack(al.id)}
                        title="Acknowledge"
                        className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] text-text hover:bg-ok/15 hover:text-ok disabled:opacity-50"
                      >
                        <Check size={12} /> Ack
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === al.id}
                      onClick={() => void dismiss(al.id)}
                      title="Dismiss"
                      aria-label="Dismiss alert"
                      className="rounded-lg p-1.5 text-mut hover:bg-dng/15 hover:text-dng disabled:opacity-50"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
