import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Check, Clipboard, FileSearch, FolderOpen, Globe, RefreshCw, Shield, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import {
  SHIELD_DEFS,
  fmtUnixDateTime,
  fmtUnixTime,
  riskBadgeClass,
  type ApprovalItem,
  type AvStatus,
  type ClipboardScanReport,
  type FileScanReport,
  type ShieldKey,
  type UrlScanReport,
} from './systemHelpers'

export function ProtectionPanel({
  avStatus,
  setAvStatus,
  approvals,
  activeShieldsCount,
  quarantineCount,
  onReload,
}: {
  avStatus: AvStatus | null
  setAvStatus: Dispatch<SetStateAction<AvStatus | null>>
  approvals: ApprovalItem[]
  activeShieldsCount: number
  quarantineCount: number
  onReload: () => void
}) {
  const [shieldBusy, setShieldBusy] = useState<ShieldKey | null>(null)
  const [shieldMsg, setShieldMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [sweepingShields, setSweepingShields] = useState(false)
  const [updatingDefs, setUpdatingDefs] = useState(false)
  const [scanResult, setScanResult] = useState('')
  const [scanning, setScanning] = useState(false)
  const [filePathInput, setFilePathInput] = useState('')
  const [fileScanning, setFileScanning] = useState(false)
  const [fileScanReport, setFileScanReport] = useState<FileScanReport | null>(null)
  const [urlScanInput, setUrlScanInput] = useState('')
  const [urlScanning, setUrlScanning] = useState(false)
  const [urlScanReport, setUrlScanReport] = useState<UrlScanReport | null>(null)
  const [clipInput, setClipInput] = useState('')
  const [clipScanning, setClipScanning] = useState(false)
  const [clipReport, setClipReport] = useState<ClipboardScanReport | null>(null)
  const [quarantinePathInput, setQuarantinePathInput] = useState('')
  const [quarantineReasonInput, setQuarantineReasonInput] = useState('')
  const [quarantineBusyId, setQuarantineBusyId] = useState<string | null>(null)
  const [quarantineMsg, setQuarantineMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const toggleShield = async (key: ShieldKey) => {
    if (shieldBusy || sweepingShields || typeof avStatus?.shields?.[key] !== 'boolean') return
    const nextVal = !avStatus.shields[key]
    play('tick')
    setShieldBusy(key)
    setShieldMsg(null)
    try {
      const r = await kalki().post<{ ok?: boolean; shields?: Partial<Record<ShieldKey, boolean>>; error?: string }>(
        '/api/antivirus/settings', { updates: { [key]: nextVal } },
      )
      if (!r.ok || r.data?.ok !== true || r.data.shields?.[key] !== nextVal) {
        setShieldMsg({ ok: false, text: r.data?.error || 'Shield change was not confirmed. Refresh and try again.' })
        return
      }
      setAvStatus(prev => prev ? { ...prev, shields: { ...prev.shields, [key]: nextVal } } : prev)
      const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
      if (fresh.ok && fresh.data?.shields?.[key] === nextVal) setAvStatus(fresh.data)
      else setShieldMsg({ ok: false, text: 'Setting saved. Refresh to check the monitor status.' })
    } catch {
      setShieldMsg({ ok: false, text: 'Shield status could not be verified. Refresh and try again.' })
    } finally {
      setShieldBusy(null)
    }
  }

  const sweepShieldsNow = async () => {
    if (sweepingShields || shieldBusy) return
    play('tick')
    setSweepingShields(true)
    setShieldMsg(null)
    try {
      const r = await kalki().post<{
        ok?: boolean
        checked?: string[]
        errors?: Record<string, string>
        monitors?: AvStatus['monitors']
        shield_events?: AvStatus['shield_events']
        error?: string
      }>('/api/antivirus/shields/sweep', {})
      const result = r.data
      if (!r.ok || result?.ok !== true || !Array.isArray(result.checked)) {
        setShieldMsg({ ok: false, text: result?.error || 'Could not verify active shields.' })
        return
      }
      const issues = Object.keys(result.errors ?? {}).length
      const enabled = SHIELD_DEFS.filter(s => avStatus?.shields?.[s.key] === true)
      const completed = enabled.filter(s => result.checked?.includes(s.key) && !result.errors?.[s.key])
      const ok = completed.length > 0 && completed.length === enabled.length && !issues
      setShieldMsg({
        ok,
        text: !enabled.length ? 'No shields enabled.' :
          `Checked ${completed.length} of ${enabled.length} enabled shields. ` +
          (ok ? 'Checks complete.' : 'Some checks were unavailable or failed. Review the monitors below.'),
      })
      setAvStatus(prev => prev ? {
        ...prev,
        ...(result.monitors ? { monitors: result.monitors } : {}),
        ...(result.shield_events ? { shield_events: result.shield_events } : {}),
      } : prev)
    } catch {
      setShieldMsg({ ok: false, text: 'Shield checks did not finish. Please retry.' })
    } finally {
      setSweepingShields(false)
    }
  }

  const updateDefinitions = async () => {
    if (updatingDefs || scanning) return
    play('tick')
    setUpdatingDefs(true)
    setScanResult('Updating Microsoft Defender threat definitions…')
    const r = await kalki().post<{ ok?: boolean; summary?: string; error?: string; defender?: AvStatus['defender'] }>(
      '/api/antivirus/defender/update',
      {},
    ).catch(() => null)
    setUpdatingDefs(false)
    if (!r?.ok || r.data?.ok !== true) {
      setScanResult(r?.data?.error || 'Could not update Microsoft Defender signatures.')
      return
    }
    setScanResult(r.data?.summary || 'Defender threat definitions updated.')
    const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
    if (fresh.ok && fresh.data) setAvStatus(fresh.data)
  }

  const browseFile = async (onPick: (path: string) => void) => {
    play('tick')
    const chosen = await kalki().dialog?.pickFile().catch(() => null)
    if (chosen) onPick(chosen)
  }

  const runScan = async (endpoint: '/api/antivirus/scan/quick' | '/api/antivirus/scan/processes', label: string) => {
    play('tick')
    setScanning(true)
    setScanResult(`Running ${label}…`)
    const r = await kalki().post<{ summary?: string; error?: string; ok?: boolean }>(endpoint, {}).catch(() => null)
    setScanning(false)
    if (!r?.ok || r.data?.ok !== true) {
      setScanResult(`Could not scan (${r?.data?.error || 'Microsoft Defender unavailable'}).`)
      return
    }
    setScanResult(r.data?.summary || `${label} complete.`)
    const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
    if (fresh.ok && fresh.data) setAvStatus(fresh.data)
  }

  const runFileScan = async (e: FormEvent) => {
    e.preventDefault()
    const path = filePathInput.trim()
    if (!path || fileScanning) return
    play('tick')
    setFileScanning(true)
    setFileScanReport(null)
    const r = await kalki().post<FileScanReport>('/api/antivirus/scan/file', { path }).catch(() => null)
    setFileScanning(false)
    setFileScanReport(r?.ok && r.data?.ok === true && typeof r.data.clean === 'boolean'
      ? r.data : { ok: false, error: r?.data?.error || 'The scan did not return a result.' })
  }

  const runUrlScan = async (e: FormEvent) => {
    e.preventDefault()
    const url = urlScanInput.trim()
    if (!url || urlScanning) return
    play('tick')
    setUrlScanning(true)
    setUrlScanReport(null)
    const r = await kalki().post<UrlScanReport>('/api/antivirus/scan/url', { url }).catch(() => null)
    setUrlScanning(false)
    setUrlScanReport(r?.ok && r.data?.ok === true && typeof r.data.clean === 'boolean'
      ? r.data : { ok: false, error: r?.data?.error || 'The scan did not return a result.' })
  }

  const runClipboardScan = async (overrideText?: string) => {
    const text = (overrideText ?? clipInput).trim()
    if (!text || clipScanning) return
    play('tick')
    setClipScanning(true)
    setClipReport(null)
    const r = await kalki().post<{ ok?: boolean; result?: ClipboardScanReport; error?: string }>('/api/antivirus/clipboard', { text }).catch(() => null)
    setClipScanning(false)
    if (!r?.ok || r.data?.ok !== true) {
      setClipReport({ error: r?.data?.error || 'Clipboard inspection failed.' })
      return
    }
    setClipReport(typeof r.data.result?.clean === 'boolean' ? r.data.result : { error: 'No clipboard inspection result was returned.' })
  }

  const readAndScanClipboard = async () => {
    try {
      const txt = await navigator.clipboard.readText()
      setClipInput(txt)
      if (txt.trim()) await runClipboardScan(txt)
      else setClipReport({ error: 'The clipboard contains no text to inspect.' })
    } catch {
      setClipReport({ error: 'Clipboard read blocked by browser/OS permissions. Paste text manually below.' })
    }
  }

  const quarantineFilePath = async (path: string, threat: string) => {
    const cleanPath = path.trim()
    if (!cleanPath || quarantineBusyId) return
    play('tick')
    setQuarantineBusyId('add')
    setQuarantineMsg(null)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/antivirus/quarantine', {
      path: cleanPath,
      threat: threat.trim() || 'Flagged in Security Center',
    })
    setQuarantineBusyId(null)
    if (!r.ok || r.data?.ok === false) {
      setQuarantineMsg({ ok: false, text: r.data?.error || 'Could not quarantine file.' })
      return
    }
    setQuarantinePathInput('')
    setQuarantineReasonInput('')
    setQuarantineMsg({ ok: true, text: `Quarantined ${cleanPath} (AES-256-GCM encrypted).` })
    const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
    if (fresh.ok && fresh.data) setAvStatus(fresh.data)
  }

  const resolveQuarantine = async (id: string, action: 'restore' | 'delete') => {
    if (quarantineBusyId) return
    play('tick')
    setQuarantineBusyId(id)
    setQuarantineMsg(null)
    const r = await kalki().post<{ ok?: boolean; action?: string; path?: string; error?: string }>(
      '/api/antivirus/threats/resolve',
      { id, action },
    )
    setQuarantineBusyId(null)
    if (!r.ok || r.data?.ok === false) {
      setQuarantineMsg({ ok: false, text: r.data?.error || `Failed to ${action} quarantined item.` })
      return
    }
    setQuarantineMsg({
      ok: true,
      text: action === 'restore' ? `Restored to ${r.data?.path || 'original location'}.` : 'Deleted permanently.',
    })
    const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
    if (fresh.ok && fresh.data) setAvStatus(fresh.data)
  }

  return (
    <div className="space-y-4">
      {/* 1. Real-Time Threat Shields */}
      <section className="glass-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-fil" />
            <span className="text-[14px] font-medium text-text">Real-Time Threat Shields</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] text-mut">{activeShieldsCount} of {SHIELD_DEFS.length} enabled</span>
            <button
              type="button"
              disabled={sweepingShields || !!shieldBusy || activeShieldsCount === 0}
              onClick={() => void sweepShieldsNow()}
              className="kl-btn-press inline-flex items-center gap-1 rounded-full border border-line bg-overlay px-2.5 py-1 text-[11px] font-medium text-t2 hover:text-text disabled:opacity-45"
            >
              <RefreshCw size={11} className={sweepingShields ? 'animate-spin' : ''} />
              <span>{sweepingShields ? 'Verifying…' : 'Verify Now'}</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SHIELD_DEFS.map((s) => {
            const enabled = Boolean(avStatus?.shields?.[s.key])
            const mon = avStatus?.monitors?.[s.key]
            const running = Boolean(mon?.running && mon.last_check && !mon.last_error)
            const healthLabel = shieldBusy === s.key ? 'Saving…' : typeof avStatus?.shields?.[s.key] !== 'boolean' ? 'Unknown' : !enabled
              ? 'Off'
              : mon?.available === false
                ? 'Unavailable'
                : mon?.last_error
                  ? 'Error'
                  : running
                    ? `Running${mon?.interval_seconds ? ` · ${mon.interval_seconds}s` : ''}`
                    : 'Starting…'
            const healthTone = !enabled
              ? 'bg-overlay text-mut'
              : mon?.last_error || mon?.available === false
                ? 'bg-dng/15 text-dng'
                : running
                  ? 'bg-ok/15 text-ok'
                  : 'bg-warn/15 text-warn'
            return (
              <div key={s.key} className="surface-soft flex flex-col justify-between gap-2.5 rounded-xl p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-text">{s.label}</div>
                    <p className="m-0 mt-0.5 text-[11.5px] leading-snug text-mut">{s.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${s.label}`}
                    disabled={!!shieldBusy || sweepingShields || typeof avStatus?.shields?.[s.key] !== 'boolean'}
                    onClick={() => void toggleShield(s.key)}
                    className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                      enabled ? 'bg-fil' : 'bg-overlay'
                    }`}
                  >
                    <span
                      className={`block size-3.5 rounded-full bg-white transition-transform ${
                        enabled ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] ${healthTone}`}>{healthLabel}</span>
                  <span className="font-mono text-faint">Last check: {fmtUnixTime(mon?.last_check)}</span>
                </div>
                {mon?.last_error && (
                  <p className="m-0 rounded-lg bg-dng/10 px-2.5 py-1 font-mono text-[10.5px] text-dng">
                    {mon.last_error}
                  </p>
                )}
              </div>
            )
          })}
        </div>
        {shieldMsg && (
          <p className={`mt-2.5 mb-0 text-[12px] ${shieldMsg.ok ? 'text-ok' : 'text-dng'}`}>{shieldMsg.text}</p>
        )}

        {/* Recent Shield Events */}
        <div className="mt-3 rounded-xl border border-subtle bg-inset/60 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">Live Shield Activity</span>
            <span className="font-mono text-[10.5px] text-mut">
              {(avStatus?.shield_events?.length ?? 0) > 0 ? `${avStatus!.shield_events!.length} recent` : 'Quiet'}
            </span>
          </div>
          {!(avStatus?.shield_events?.length) ? (
            <p className="m-0 text-[11.5px] text-mut">
              No suspicious downloads, Temp-folder droppers, crypto-clippers, or phishing tabs detected yet.
            </p>
          ) : (
            <div className="max-h-36 space-y-1.5 overflow-auto pr-1">
              {avStatus.shield_events.slice(0, 8).map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-2 rounded-lg bg-raised/70 px-2.5 py-1.5 text-[11.5px]">
                  <div className="min-w-0">
                    <span className={`mr-1.5 rounded px-1.5 py-0.2 font-mono text-[9.5px] uppercase ${riskBadgeClass(ev.severity)}`}>
                      {ev.severity}
                    </span>
                    <span className="font-medium text-text">{ev.title}: </span>
                    <span className="text-t2">{ev.message}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-faint">{fmtUnixTime(ev.ts)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 2. Defender Posture & On-Demand Scanning */}
      <section className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck
              size={16}
              className={
                avStatus?.protection_state === 'disabled'
                  ? 'text-dng'
                  : avStatus?.system_protected !== true
                    ? 'text-warn'
                    : 'text-ok'
              }
            />
            <span className="text-[14px] font-medium text-text">Microsoft Defender Posture &amp; On-Demand Scans</span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              avStatus?.protection_state === 'disabled'
                ? 'bg-dng/15 text-dng'
                : avStatus?.system_protected !== true
                  ? 'bg-warn/15 text-warn'
                  : 'bg-ok/15 text-ok'
            }`}
          >
            {!avStatus
              ? 'Checking…'
              : avStatus.protection_state === 'disabled'
                ? 'Protection Off'
                : avStatus.protection_state === 'unavailable'
                  ? 'Defender Unavailable'
                  : avStatus.system_protected !== true
                    ? 'Check Defender'
                    : 'Protected'}
          </span>
        </div>

        {typeof avStatus?.protection_reason === 'string' && avStatus.protection_reason && (
          <p className="m-0 text-[12px] text-mut">{avStatus.protection_reason}</p>
        )}

        {/* Defender Metrics */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="surface-soft rounded-xl px-3 py-2.5">
            <div className="text-[10.5px] font-mono uppercase tracking-wider text-faint">Real-Time</div>
            <div className={`mt-1 text-[13px] font-semibold ${
              avStatus?.defender?.realtime_enabled ? 'text-ok' : avStatus?.defender?.realtime_enabled === false ? 'text-dng' : 'text-mut'
            }`}>
              {avStatus?.defender?.realtime_enabled == null
                ? 'Unknown'
                : avStatus.defender.realtime_enabled ? 'Enabled' : 'Disabled'}
            </div>
          </div>
          <div className="surface-soft rounded-xl px-3 py-2.5">
            <div className="text-[10.5px] font-mono uppercase tracking-wider text-faint">Tamper Protect</div>
            <div className={`mt-1 text-[13px] font-semibold ${
              avStatus?.defender?.tamper_protected ? 'text-ok' : avStatus?.defender?.tamper_protected === false ? 'text-warn' : 'text-mut'
            }`}>
              {avStatus?.defender?.tamper_protected == null
                ? 'Unknown'
                : avStatus.defender.tamper_protected ? 'Protected' : 'Off'}
            </div>
          </div>
          <div className="surface-soft rounded-xl px-3 py-2.5">
            <div className="text-[10.5px] font-mono uppercase tracking-wider text-faint">Signature Age</div>
            <div className="mt-1 font-mono text-[13px] font-semibold text-text">
              {avStatus?.defender?.signature_age_days != null ? `${avStatus.defender.signature_age_days}d` : 'Unknown'}
            </div>
          </div>
          <div className="surface-soft rounded-xl px-3 py-2.5">
            <div className="text-[10.5px] font-mono uppercase tracking-wider text-faint">Quick Scan Age</div>
            <div className="mt-1 font-mono text-[13px] font-semibold text-text">
              {avStatus?.defender?.quick_scan_age_days != null ? `${avStatus.defender.quick_scan_age_days}d` : 'Unknown'}
            </div>
          </div>
        </div>

        {/* Quick / Process scan + Last scan findings */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={scanning || updatingDefs} onClick={() => void runScan('/api/antivirus/scan/processes', 'Process scan')}
            className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] text-text disabled:opacity-45">
            Scan Processes
          </button>
          <button type="button" disabled={scanning || updatingDefs} onClick={() => void runScan('/api/antivirus/scan/quick', 'Quick scan')}
            className="kl-btn-press rounded-full bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-45">
            {scanning ? 'Scanning…' : 'Quick Scan'}
          </button>
          <button type="button" disabled={scanning || updatingDefs} onClick={() => void updateDefinitions()}
            className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text disabled:opacity-45">
            {updatingDefs ? 'Updating…' : 'Update Definitions'}
          </button>
          {avStatus?.defender?.version && (
            <span className="ml-auto font-mono text-[11px] text-faint">Engine {avStatus.defender.version}</span>
          )}
        </div>

        {scanResult && (
          <pre className="m-0 max-h-36 overflow-auto whitespace-pre-wrap rounded-xl bg-inset/70 p-3 font-mono text-[11.5px] text-t2">
            {scanResult}
          </pre>
        )}

        {avStatus?.last_scan && (
          <div className="surface-soft rounded-xl p-3 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-text">Last Scan Report</span>
              <span className="font-mono text-[11px] text-faint">{fmtUnixDateTime(avStatus.last_scan.timestamp)}</span>
            </div>
            <p className="m-0 mt-1 text-t2">{avStatus.last_scan.summary || 'Scan recorded.'}</p>
            {!!avStatus.last_scan.threats?.length && (
              <div className="mt-2 space-y-1.5">
                {avStatus.last_scan.threats.slice(0, 5).map((t, i) => (
                  <div key={i} className="rounded-lg bg-dng/10 px-2.5 py-1.5 text-[11.5px]">
                    <div className="flex items-center justify-between gap-2 font-medium text-dng">
                      <span>{t.threat_name || 'Threat'} · {t.filename || t.path}</span>
                      {t.threat_level && <span className="font-mono text-[10px] uppercase">{t.threat_level}</span>}
                    </div>
                    {!!t.findings?.length && (
                      <p className="m-0 mt-0.5 text-t2">{t.findings.join(' ')}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* On-Demand File, URL, and Clipboard Scanners */}
        <div className="grid grid-cols-1 gap-3 pt-1 lg:grid-cols-3">
          <form onSubmit={(e) => void runFileScan(e)} className="surface-soft flex flex-col gap-2 rounded-xl p-3">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-text">
                <FileSearch size={13} className="text-fil" /> Scan File Path
              </div>
              <button
                type="button"
                onClick={() => void browseFile((p) => setFilePathInput(p))}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-fil hover:underline"
              >
                <FolderOpen size={11} /> Browse…
              </button>
            </div>
            <input
              value={filePathInput}
              onChange={(e) => setFilePathInput(e.target.value)}
              placeholder="C:\Users\...\Downloads\file.exe"
              className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 font-mono text-[11.5px] text-text outline-none focus:border-lst"
            />
            <button
              type="submit"
              disabled={!filePathInput.trim() || fileScanning}
              className="kl-btn-press rounded-lg bg-overlay px-3 py-1.5 text-[11.5px] font-medium text-text hover:bg-float disabled:opacity-40"
            >
              {fileScanning ? 'Scanning…' : 'Scan File'}
            </button>
            {fileScanReport && (
              <div className="rounded-lg bg-inset/70 p-2 text-[11px] space-y-1">
                {fileScanReport.error ? (
                  <span className="text-dng">{fileScanReport.error}</span>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${riskBadgeClass(fileScanReport.verdict)}`}>
                        {fileScanReport.verdict || (fileScanReport.clean ? 'clean' : 'flagged')}
                      </span>
                      <span className="truncate font-mono text-[10px] text-mut">{fileScanReport.threat_name}</span>
                    </div>
                    {!!fileScanReport.findings?.length && (
                      <ul className="m-0 list-disc pl-4 text-t2">
                        {fileScanReport.findings.map((f, idx) => <li key={idx}>{f}</li>)}
                      </ul>
                    )}
                    {fileScanReport.path && (fileScanReport.verdict === 'threat' || fileScanReport.verdict === 'suspicious') && (
                      <button
                        type="button"
                        onClick={() => void quarantineFilePath(fileScanReport.path!, fileScanReport.threat_name || 'Flagged file')}
                        className="mt-1 w-full rounded-md bg-dng/20 px-2 py-1 text-[11px] font-medium text-dng hover:bg-dng/30"
                      >
                        Move to Quarantine
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </form>

          <form onSubmit={(e) => void runUrlScan(e)} className="surface-soft flex flex-col gap-2 rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-text">
              <Globe size={13} className="text-dusk" /> Scan URL Reputation
            </div>
            <input
              value={urlScanInput}
              onChange={(e) => setUrlScanInput(e.target.value)}
              placeholder="https://suspicious-site.example"
              className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 font-mono text-[11.5px] text-text outline-none focus:border-lst"
            />
            <button
              type="submit"
              disabled={!urlScanInput.trim() || urlScanning}
              className="kl-btn-press rounded-lg bg-overlay px-3 py-1.5 text-[11.5px] font-medium text-text hover:bg-float disabled:opacity-40"
            >
              {urlScanning ? 'Checking…' : 'Scan URL'}
            </button>
            {urlScanReport && (
              <div className="rounded-lg bg-inset/70 p-2 text-[11px] space-y-1">
                {urlScanReport.error ? (
                  <span className="text-dng">{urlScanReport.error}</span>
                ) : (
                  <>
                    <span className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                      urlScanReport.clean ? 'bg-ok/15 text-ok' : 'bg-dng/15 text-dng'
                    }`}>
                      {urlScanReport.threat_level || (urlScanReport.clean ? 'Clean' : 'Flagged')}
                    </span>
                    {!!urlScanReport.findings?.length ? (
                      <ul className="m-0 list-disc pl-4 text-t2">
                        {urlScanReport.findings.map((f, idx) => <li key={idx}>{f}</li>)}
                      </ul>
                    ) : (
                      <p className="m-0 text-mut">No heuristic phishing or dropper patterns found.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </form>

          <div className="surface-soft flex flex-col gap-2 rounded-xl p-3">
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 text-[12px] font-medium text-text">
                <Clipboard size={13} className="text-sage" /> Inspect Clipboard
              </span>
              <button
                type="button"
                onClick={() => void readAndScanClipboard()}
                className="text-[10.5px] font-medium text-fil hover:underline"
              >
                Read Clipboard
              </button>
            </div>
            <input
              value={clipInput}
              onChange={(e) => setClipInput(e.target.value)}
              placeholder="Paste command or crypto address…"
              className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 font-mono text-[11.5px] text-text outline-none focus:border-lst"
            />
            <button
              type="button"
              disabled={!clipInput.trim() || clipScanning}
              onClick={() => void runClipboardScan()}
              className="kl-btn-press rounded-lg bg-overlay px-3 py-1.5 text-[11.5px] font-medium text-text hover:bg-float disabled:opacity-40"
            >
              {clipScanning ? 'Inspecting…' : 'Scan Clipboard Text'}
            </button>
            {clipReport && (
              <div className="rounded-lg bg-inset/70 p-2 text-[11px] space-y-1">
                {clipReport.error ? (
                  <span className="text-dng">{clipReport.error}</span>
                ) : (
                  <>
                    <span className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                      clipReport.clean ? 'bg-ok/15 text-ok' : 'bg-dng/15 text-dng'
                    }`}>
                      {clipReport.clean ? 'No flags found' : 'Review findings'}
                    </span>
                    {!!clipReport.findings?.length && (
                      <ul className="m-0 list-disc pl-4 text-dng">
                        {clipReport.findings.map((f, idx) => <li key={idx}>{f}</li>)}
                      </ul>
                    )}
                    {clipReport.crypto_detected && Object.keys(clipReport.crypto_detected).length > 0 && (
                      <div className="text-warn">
                        Crypto address detected: {Object.entries(clipReport.crypto_detected).map(([k, v]) => `${k} (${v.length})`).join(', ')}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Quarantine Vault */}
      <section className="glass-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} className={quarantineCount > 0 ? 'text-warn' : 'text-mut'} />
            <span className="text-[14px] font-medium text-text">Quarantine Vault ({quarantineCount})</span>
          </div>
          <span className="font-mono text-[11px] text-faint">AES-256-GCM · DPAPI key</span>
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); void quarantineFilePath(quarantinePathInput, quarantineReasonInput) }}
          className="flex flex-wrap gap-2"
        >
          <input
            value={quarantinePathInput}
            onChange={(e) => setQuarantinePathInput(e.target.value)}
            placeholder="File path to isolate in Quarantine Vault…"
            className="min-w-[200px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
          />
          <button
            type="button"
            onClick={() => void browseFile((p) => setQuarantinePathInput(p))}
            className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-overlay px-3 py-1.5 text-[12px] text-t2 hover:text-text"
          >
            <FolderOpen size={12} /> Browse…
          </button>
          <input
            value={quarantineReasonInput}
            onChange={(e) => setQuarantineReasonInput(e.target.value)}
            placeholder="Threat reason (optional)"
            className="w-48 rounded-xl border border-subtle bg-raised px-3 py-1.5 text-[12px] text-text outline-none focus:border-lst"
          />
          <button
            type="submit"
            disabled={!quarantinePathInput.trim() || quarantineBusyId !== null}
            className="kl-btn-press rounded-xl bg-overlay px-3.5 py-1.5 text-[12px] font-medium text-text hover:bg-float disabled:opacity-40"
          >
            {quarantineBusyId === 'add' ? 'Isolating…' : 'Quarantine File'}
          </button>
        </form>

        {quarantineMsg && (
          <div className={`rounded-xl px-3 py-2 text-[12px] ${quarantineMsg.ok ? 'bg-ok/15 text-ok' : 'bg-dng/15 text-dng'}`}>
            {quarantineMsg.text}
          </div>
        )}

        {!(avStatus?.quarantined_items?.length) ? (
          <p className="m-0 text-[12.5px] text-mut">Quarantine Vault is empty. Flagged files moved here are encrypted so they cannot execute.</p>
        ) : (
          <div className="space-y-2">
            {avStatus.quarantined_items.map((item) => (
              <div key={item.id} className="surface-soft flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-text">{item.filename}</span>
                    <span className="rounded-full bg-dng/15 px-2 py-0.5 text-[10.5px] font-medium text-dng">{item.threat_name}</span>
                    <span className="font-mono text-[10.5px] text-faint">{fmtUnixDateTime(item.timestamp)}</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-mut" title={item.original_path}>
                    {item.original_path}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={quarantineBusyId === item.id}
                    onClick={() => void resolveQuarantine(item.id, 'restore')}
                    className="kl-btn-press rounded-lg bg-overlay px-2.5 py-1 text-[11.5px] font-medium text-text hover:bg-float disabled:opacity-45"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    disabled={quarantineBusyId === item.id}
                    onClick={() => void resolveQuarantine(item.id, 'delete')}
                    className="kl-btn-press rounded-lg bg-dng/20 px-2.5 py-1 text-[11.5px] font-medium text-dng hover:bg-dng/30 disabled:opacity-45"
                  >
                    Delete Permanently
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Action Approvals */}
      <section className="glass-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Shield size={15} className="text-warn" />
          <span className="text-[14px] font-medium text-text">Action Approvals ({approvals.length})</span>
        </div>
        {approvals.length === 0 ? (
          <p className="m-0 text-[13px] text-mut">No pending approvals. High-risk OS actions pause here for your review.</p>
        ) : (
          <div className="space-y-2">
            {approvals.map((a) => (
              <div key={a.id} className="surface-soft flex items-center gap-3 rounded-xl px-3.5 py-2.5">
                <span className="min-w-0 flex-1 text-[13px] text-text">{a.description}</span>
                <button type="button" onClick={() => void kalki().post('/api/approvals/decide', { id: a.id, decision: 'approve' }).then(onReload)}
                  className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-ok/20 px-2.5 py-1 text-[12px] font-medium text-ok">
                  <Check size={12} /> Allow
                </button>
                <button type="button" onClick={() => void kalki().post('/api/approvals/decide', { id: a.id, decision: 'deny' }).then(onReload)}
                  className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-dng/20 px-2.5 py-1 text-[12px] font-medium text-dng">
                  <X size={12} /> Deny
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
