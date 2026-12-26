import { uiText } from '@/lib/uiText'
/**
 * Hardware Command Center & Security Center: live telemetry with SVG sparklines,
 * real Windows Master Volume + Display Brightness controls, top processes, real-time
 * Threat Shields, Microsoft Defender posture & scans, Quarantine Vault, Wi-Fi Security
 * Center, Website Uptime & SSL Watchdog, DPAPI Personal Vault, and Cyber Toolkit.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity, BatteryCharging, Bluetooth, Cpu, HardDrive, Lock, Monitor, Power,
  RefreshCw, Shield, Sun, Trash2, Volume2, VolumeX, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'
import {
  SHIELD_DEFS,
  fmtUptime,
  type ApprovalItem,
  type AvStatus,
  type Proc,
  type SiteCheckResult,
  type SystemCapabilities,
  type Telemetry,
  type VaultEntryMeta,
  type WatchedSite,
  type WifiOverview,
} from '@/components/system/systemHelpers'
import { Sparkline } from '@/components/system/SystemPrimitives'
import { CyberToolkitPanel } from '@/components/system/CyberToolkitPanel'
import { ProtectionPanel } from '@/components/system/ProtectionPanel'
import { WifiSecurityPanel } from '@/components/system/WifiSecurityPanel'
import { WatchdogPanel } from '@/components/system/WatchdogPanel'
import { PersonalVaultPanel } from '@/components/system/PersonalVaultPanel'

export function SystemPage() {
  const sidecar = useStore((s) => s.sidecar)
  const ready = sidecar.phase === 'ready'
  const [restarting, setRestarting] = useState(false)
  const [tab, setTab] = useState<'workbench' | 'security'>('workbench')
  const [secTab, setSecTab] = useState<'protection' | 'cyber' | 'wifi' | 'watchdog' | 'vault'>('protection')

  // Workbench telemetry & controls state
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null)
  const [cpuHist, setCpuHist] = useState<number[]>([])
  const [ramHist, setRamHist] = useState<number[]>([])
  const [procs, setProcs] = useState<Proc[]>([])
  const [vol, setVol] = useState<number | null>(null)
  const [muted, setMuted] = useState<boolean>(false)
  const [bright, setBright] = useState<number | null>(null)
  const [confirmKillPid, setConfirmKillPid] = useState<number | null>(null)
  const [killMsg, setKillMsg] = useState('')
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [caps, setCaps] = useState<SystemCapabilities | null>(null)
  const [btBusy, setBtBusy] = useState(false)
  const [sleepConfirm, setSleepConfirm] = useState(false)
  const [powerMsg, setPowerMsg] = useState('')
  const volDirtyUntilRef = useRef(0)
  const brightDirtyUntilRef = useRef(0)

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const copyText = (text: string, key: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800)
    })
  }

  // Shared Security Center state (subpanels own their transient inputs & handlers)
  const [avStatus, setAvStatus] = useState<AvStatus | null>(null)
  const [wifiOverview, setWifiOverview] = useState<WifiOverview | null>(null)
  const [watchedSites, setWatchedSites] = useState<WatchedSite[]>([])
  const [siteChecks, setSiteChecks] = useState<Record<string, SiteCheckResult>>({})
  const [vaultEntries, setVaultEntries] = useState<VaultEntryMeta[]>([])

  const refreshOversightAndVault = useCallback(async () => {
    if (!ready) return
    const [ovRes, vRes] = await Promise.all([
      kalki().get<{ ok?: boolean; watchedSites?: WatchedSite[] }>('/api/oversight/status'),
      kalki().get<{ ok?: boolean; entries?: VaultEntryMeta[] }>('/api/vault/list'),
    ])
    if (ovRes.ok && Array.isArray(ovRes.data?.watchedSites)) {
      setWatchedSites(ovRes.data.watchedSites)
    }
    if (vRes.ok && Array.isArray(vRes.data?.entries)) {
      setVaultEntries(vRes.data.entries)
    }
  }, [ready])

  const refreshing = useRef(false)
  const pollGeneration = useRef(0)
  const [unavailable,setUnavailable] = useState<string[]>([])
  const [checkedAt,setCheckedAt] = useState('')
  const load = useCallback(async () => {
    if (!ready || refreshing.current || document.hidden) return
    const generation = pollGeneration.current
    refreshing.current = true
    const failed: string[] = []
    // Each section shows as soon as its own data arrives: the slow ones (process list,
    // antivirus, Wi-Fi) no longer hold back telemetry and the hardware controls.
    const apply = async <T,>(label: string, p: Promise<{ ok: boolean; data: T }>, use: (data:T) => void, clear: () => void) => {
      const r = await p.catch(() => null)
      if (generation !== pollGeneration.current) return
      if (r?.ok && r.data && (r.data as {ok?:boolean}).ok !== false) use(r.data)
      else { failed.push(label); clear() }
    }
    try {
    await Promise.all([
      apply('PC', kalki().get<Telemetry>('/api/system/telemetry'), (tel) => {
        setTelemetry(tel)
        if (typeof tel.cpu_percent === 'number') setCpuHist((h) => [...h.slice(-23), tel.cpu_percent!])
        if (typeof tel.memory?.percent === 'number') setRamHist((h) => [...h.slice(-23), tel.memory!.percent])
        if (tel.volume && typeof tel.volume.level === 'number' && Date.now() > volDirtyUntilRef.current) {
          setVol(tel.volume.level!)
          setMuted(Boolean(tel.volume.muted))
        }
        if (typeof tel.brightness === 'number' && Date.now() > brightDirtyUntilRef.current) setBright(tel.brightness!)
      }, () => { setTelemetry(null); setVol(null); setBright(null) }),
      apply('Capabilities', kalki().get<SystemCapabilities>('/api/system/capabilities'), setCaps, () => { setCaps(null) }),
      apply('Processes', kalki().get<{ processes?: Proc[] }>('/api/system/processes'), (d) => { if (Array.isArray(d.processes)) setProcs(d.processes) }, () => { setProcs([]) }),
      apply('Protection', kalki().get<AvStatus>('/api/antivirus/status'), setAvStatus, () => { setAvStatus(null) }),
      apply('Approvals', kalki().post<{ pending?: ApprovalItem[]; approvals?: ApprovalItem[] }>('/api/approvals/list', {}), (d) => {
        const list = d.pending ?? d.approvals
        if (Array.isArray(list)) setApprovals(list)
      }, () => { setApprovals([]) }),
      apply('Wi-Fi', kalki().get<WifiOverview>('/api/wifi/overview'), setWifiOverview, () => { setWifiOverview(null) }),
      apply('Site watch', kalki().get<{ ok?: boolean; watchedSites?: WatchedSite[] }>('/api/oversight/status'), (d) => {
        if (Array.isArray(d.watchedSites)) setWatchedSites(d.watchedSites)
      }, () => { setWatchedSites([]) }),
      apply('Vault', kalki().get<{ ok?: boolean; entries?: VaultEntryMeta[] }>('/api/vault/list'), (d) => {
        if (Array.isArray(d.entries)) setVaultEntries(d.entries)
      }, () => { setVaultEntries([]) }),
    ])
      if (generation === pollGeneration.current) {
        setUnavailable(failed)
        setCheckedAt(new Date().toLocaleTimeString())
      }
    } finally { if (generation === pollGeneration.current) refreshing.current = false }
  }, [ready])

  useEffect(() => {
    if (!ready) { setAvStatus(null); setWifiOverview(null); setCheckedAt(''); setTelemetry(null) }
    void load()
    document.addEventListener('visibilitychange', load)
    const id = setInterval(load, 4000)
    return () => {
      pollGeneration.current++
      refreshing.current = false
      document.removeEventListener('visibilitychange', load)
      clearInterval(id)
    }
  }, [load])

  // Hardware Control handlers
  const changeVolume = async (nextVol: number) => {
    volDirtyUntilRef.current = Date.now() + 1800
    setVol(nextVol)
    const r = await kalki().post<{ ok?: boolean; level?: number; muted?: boolean }>('/api/system/volume', { level: nextVol })
    if (r.ok && typeof r.data?.muted === 'boolean') setMuted(r.data.muted)
  }

  const toggleSystemMute = async () => {
    volDirtyUntilRef.current = Date.now() + 1800
    const nextMute = !muted
    setMuted(nextMute)
    await kalki().post('/api/system/volume', { mute: nextMute, muted: nextMute })
  }

  const changeBrightness = async (nextB: number) => {
    brightDirtyUntilRef.current = Date.now() + 1800
    setBright(nextB)
    await kalki().post('/api/system/brightness', { level: nextB })
  }

  const toggleBluetooth = async () => {
    if (btBusy || caps?.radios?.bluetoothOn == null) return
    const target = !caps.radios.bluetoothOn
    setBtBusy(true)
    play('tick')
    const r = await kalki().post<{ ok?: boolean; bluetoothOn?: boolean | null; message?: string }>('/api/system/bluetooth', { enabled: target })
    setBtBusy(false)
    if (r.ok && r.data) {
      setCaps((prev) => prev ? { ...prev, radios: { ...(prev.radios ?? {}), bluetoothOn: r.data?.bluetoothOn ?? target } } : prev)
    }
    if (!r.ok || r.data?.ok === false) {
      setPowerMsg(r.data?.message || 'Bluetooth state change blocked or unsupported.')
      setTimeout(() => setPowerMsg(''), 3500)
    }
  }

  const runPower = async (action: 'lock' | 'sleep') => {
    play('tick')
    setSleepConfirm(false)
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/system/power', { action, confirmed: true })
    setPowerMsg(r.data?.message || r.data?.error || (action === 'lock' ? 'Workstation locked.' : 'Sleep requested.'))
    setTimeout(() => setPowerMsg(''), 3500)
  }

  const activeShieldsCount = SHIELD_DEFS.filter((s) => Boolean(avStatus?.shields?.[s.key])).length
  const quarantineCount = avStatus?.quarantined_items?.length ?? avStatus?.quarantined_count ?? 0
  const expiringSitesCount = Object.values(siteChecks).filter((s) => s.cert_days != null && s.cert_days < 14).length

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[960px] space-y-6">
        {sidecar.phase === 'failed' && (
          <div role="alert" className="flex items-center gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">
            <span className="flex-1">{sidecar.detail || "KALKI's service isn't running — hardware telemetry paused."}</span>
            {kalki().sidecarRestart && (
              <button type="button" disabled={restarting}
                onClick={async () => { setRestarting(true); await kalki().sidecarRestart?.(); setRestarting(false); void load() }}
                className="rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40">
                {restarting ? 'Restarting…' : 'Restart Service'}
              </button>
            )}
          </div>
        )}
        {ready && unavailable.length > 0 && <p role="status" className="rounded-lg border border-warn/30 p-3 text-xs text-warn">
          No current reading for {unavailable.join(', ')}. KALKI will retry automatically.
        </p>}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">System &amp; Protection</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">
              {checkedAt && <span className="font-mono text-xs">{checkedAt} · </span>}
              {telemetry?.hostname ? `${telemetry.hostname} · ` : ''}
              {telemetry?.hardware?.cpu || telemetry?.os || 'Hardware telemetry, OS controls, and defensive security'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="surface-pill inline-flex rounded-full p-0.5 text-[12.5px]">
              {(['workbench', 'security'] as const).map((t) => (
                <button key={t} type="button" onClick={() => { play('tick'); setTab(t) }}
                  className={`rounded-full px-3.5 py-1 transition-colors ${tab === t ? 'bg-fil font-medium text-on-fil' : 'text-mut hover:text-text'}`}>
                  {t === 'workbench' ? 'Hardware Control' : 'Security & Links'}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { play('tick'); void load() }} aria-label="Refresh telemetry"
              className="kl-btn-press surface-pill grid size-8 place-items-center rounded-full text-t2"><RefreshCw size={14} /></button>
          </div>
        </header>

        {tab === 'workbench' ? (
          <>
            {/* Live Telemetry Grid */}
            <div className="kl-card-grid grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="glass-card p-4">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-faint">
                  <span>CPU {telemetry?.cpu_cores ? `· ${telemetry.cpu_cores}T` : ''}</span>
                  <Cpu size={13} className="text-fil" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-[26px] font-semibold text-text">
                    {telemetry?.cpu_percent != null ? `${Math.round(telemetry.cpu_percent)}%` : '–'}
                  </span>
                  {telemetry?.cpu_freq_mhz && (
                    <span className="font-mono text-[11px] text-mut">{(telemetry.cpu_freq_mhz / 1000).toFixed(1)} GHz</span>
                  )}
                </div>
                <div className="mt-2"><Sparkline data={cpuHist} stroke="var(--color-honey)" /></div>
              </div>

              <div className="glass-card p-4">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-faint">
                  <span>Memory</span>
                  <Activity size={13} className="text-dusk" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-[26px] font-semibold text-text">
                    {telemetry?.memory ? `${Math.round(telemetry.memory.percent)}%` : '–'}
                  </span>
                  {Number.isFinite(telemetry?.memory?.used_mb) && Number.isFinite(telemetry?.memory?.total_mb) && (
                    <span className="font-mono text-[11px] text-mut">
                      {(telemetry!.memory!.used_mb / 1024).toFixed(1)} / {(telemetry!.memory!.total_mb / 1024).toFixed(0)} GB
                    </span>
                  )}
                </div>
                <div className="mt-2"><Sparkline data={ramHist} stroke="var(--color-dusk)" /></div>
              </div>

              <div className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-faint">
                    <span>Storage &amp; Network</span>
                    <HardDrive size={13} className="text-sage" />
                  </div>
                  <div className="mt-2 font-mono text-[22px] font-semibold text-text">
                    {Number.isFinite(telemetry?.disk?.used_gb) && Number.isFinite(telemetry?.disk?.total_gb)
                      ? `${telemetry!.disk!.used_gb} / ${telemetry!.disk!.total_gb} GB`
                      : '–'}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-mono text-mut">
                  <span>↓ {telemetry?.network?.down_kbps ?? 0} KB/s</span>
                  <span>↑ {telemetry?.network?.up_kbps ?? 0} KB/s</span>
                  {telemetry?.battery && (
                    <span className="inline-flex items-center gap-1 text-ok">
                      <BatteryCharging size={11} /> {telemetry.battery.percent}%{telemetry.battery.plugged ? '⚡' : ''}
                    </span>
                  )}
                  <span>Up {fmtUptime(telemetry?.uptime_sec)}</span>
                </div>
              </div>
            </div>

            {/* Direct Hardware Controls (Windows Master Volume, Brightness, Bluetooth & Power) */}
            <section className="glass-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Direct Hardware Controls</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {telemetry?.hardware?.gpu && (
                    <span className="rounded-full bg-overlay px-2.5 py-0.5 text-[11px] text-t2">GPU: {telemetry.hardware.gpu}</span>
                  )}
                  {telemetry?.hardware?.display && telemetry.hardware.display !== 'unknown' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-overlay px-2.5 py-0.5 text-[11px] text-t2">
                      <Monitor size={11} /> {telemetry.hardware.display}
                    </span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="surface-soft flex items-center gap-3 rounded-xl px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => void toggleSystemMute()}
                    aria-label={muted ? 'Unmute PC audio' : 'Mute PC audio'}
                    className={`grid size-8 shrink-0 place-items-center rounded-lg ${muted ? 'bg-dng/20 text-dng' : 'bg-overlay text-text'}`}
                  >
                    {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-[12px]">
                      <span className="font-medium text-text">Master Volume</span>
                      <span className="font-mono text-mut">{vol !== null ? `${vol}%` : 'Unavailable'}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={vol === null}
                      value={vol ?? 50}
                      onChange={(e) => void changeVolume(Number(e.target.value))}
                      aria-label="Windows Master Volume"
                      className="mt-1.5 w-full accent-[var(--color-fil)] disabled:opacity-40"
                    />
                  </div>
                </div>

                <div className="surface-soft flex items-center gap-3 rounded-xl px-3.5 py-3">
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-overlay text-fil">
                    <Sun size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-[12px]">
                      <span className="font-medium text-text">
                        Display Brightness
                        {caps?.brightness?.backend ? ` (${caps.brightness.backend.toUpperCase()})` : ''}
                      </span>
                      <span className="font-mono text-mut" title={caps?.brightness?.reason || ''}>
                        {bright !== null ? `${bright}%` : 'No DDC/CI'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      disabled={bright === null}
                      value={bright ?? 60}
                      onChange={(e) => void changeBrightness(Number(e.target.value))}
                      aria-label="Screen Brightness"
                      className="mt-1.5 w-full accent-[var(--color-fil)] disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              {/* Radios, Media Integration Readiness & Guarded Power */}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="surface-soft flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Bluetooth size={14} className={caps?.radios?.bluetoothOn ? 'text-sea' : 'text-mut'} />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-text">Bluetooth</div>
                      <div className="truncate font-mono text-[10.5px] text-mut">
                        {caps?.radios?.supported
                          ? caps.radios.bluetoothOn === null
                            ? 'No adapter'
                            : caps.radios.bluetoothOn
                              ? 'Connected / ON'
                              : 'Radio OFF'
                          : 'Unavailable'}
                      </div>
                    </div>
                  </div>
                  {caps?.radios?.supported && caps.radios.bluetoothOn !== null && (
                    <button
                      type="button"
                      disabled={btBusy}
                      onClick={() => void toggleBluetooth()}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                        caps.radios.bluetoothOn ? 'bg-ok/20 text-ok' : 'bg-overlay text-t2'
                      }`}
                    >
                      {btBusy ? '…' : caps.radios.bluetoothOn ? 'Turn Off' : 'Turn On'}
                    </button>
                  )}
                </div>

                <div className="surface-soft flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-text">Media Session Sensor</div>
                    <div className="truncate font-mono text-[10.5px] text-mut">
                      {(caps?.mediaSession?.winrtAvailable ?? caps?.mediaSession?.supported)
                        ? caps?.mediaSession?.activeTitle
                          ? `${caps.mediaSession.activeSource || 'Playing'}: ${caps.mediaSession.activeTitle}`
                          : `WinRT Ready · ${caps?.mediaSession?.activeCount ?? 0} active`
                        : caps?.mediaSession?.reason || 'WinRT unavailable'}
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] ${
                    (caps?.mediaSession?.winrtAvailable ?? caps?.mediaSession?.supported) ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn'
                  }`}>
                    {(caps?.mediaSession?.winrtAvailable ?? caps?.mediaSession?.supported) ? 'LIVE' : 'OFF'}
                  </span>
                </div>

                <div className="surface-soft flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-text">
                    <Power size={13} className="text-fil" /> Quick Power
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void runPower('lock')}
                      className="rounded-lg bg-overlay px-2.5 py-1 text-[11px] text-t2 hover:text-text"
                    >
                      Lock
                    </button>
                    {sleepConfirm ? (
                      <button
                        type="button"
                        onClick={() => void runPower('sleep')}
                        className="rounded-lg bg-warn px-2.5 py-1 text-[11px] font-semibold text-on-fil"
                      >
                        Confirm Sleep
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSleepConfirm(true)}
                        className="rounded-lg bg-overlay px-2.5 py-1 text-[11px] text-t2 hover:text-warn"
                      >
                        Sleep
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {powerMsg && <p className="mt-2 mb-0 text-[11.5px] text-t2">{powerMsg}</p>}
            </section>

            {/* Running Processes */}
            <section className="glass-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Top Active Processes</span>
                <span className="text-[11.5px] text-mut">{procs.length} tracked</span>
              </div>
              {procs.length === 0 ? (
                <p className="text-[13px] text-mut">Waiting for process telemetry…</p>
              ) : (
                <div className="divide-y divide-subtle">
                  {procs.slice(0, 10).map((p) => (
                    <div key={p.pid} className="flex items-center gap-3 py-2 text-[12.5px]">
                      <span className="min-w-0 flex-1 truncate font-medium text-text">{p.name}</span>
                      <span className="w-16 text-right font-mono text-[11.5px] text-mut">{p.cpu.toFixed(1)}%</span>
                      <span className="w-20 text-right font-mono text-[11.5px] text-mut">{Math.round(p.mem_mb)} MB</span>
                      {confirmKillPid === p.pid ? (
                        <div className="flex items-center gap-1">
                          <button type="button"
                            onClick={async () => {
                              play('tick')
                              setConfirmKillPid(null)
                              const res = await kalki().post<{ ok?: boolean; error?: string; message?: string }>('/api/system/process/kill', { pid: p.pid, confirmed: true })
                              setKillMsg(res.ok && res.data?.ok !== false ? (res.data?.message || `Ended ${p.name}`) : (res.data?.error || 'Could not terminate process'))
                              setTimeout(() => setKillMsg(''), 3000)
                              void load()
                            }}
                            className="rounded-md bg-dng px-2 py-0.5 text-[11px] font-medium text-white">End</button>
                          <button type="button" onClick={() => setConfirmKillPid(null)}
                            className="rounded-md px-1.5 py-0.5 text-[11px] text-mut hover:text-text">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" aria-label={`End ${p.name}`}
                          onClick={() => { play('tick'); setConfirmKillPid(p.pid) }}
                          className="rounded-md p-1 text-faint hover:bg-dng/15 hover:text-dng" title="End process">
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                  {killMsg && <p className="pt-2 text-[11.5px] text-t2">{killMsg}</p>}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="space-y-4">
            {/* Security Posture Strip & Sub-Navigation */}
            <div className="glass-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'protection', label: 'Shields & Defender', badge: quarantineCount + approvals.length },
                  { id: 'cyber', label: 'Cyber Toolkit', badge: 0 },
                  { id: 'wifi', label: 'Wi-Fi Security', badge: 0 },
                  { id: 'watchdog', label: 'Sites & Links', badge: expiringSitesCount },
                  { id: 'vault', label: 'Personal Vault', badge: 0 },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { play('tick'); setSecTab(item.id) }}
                    className={`kl-btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] transition-colors ${
                      secTab === item.id
                        ? 'bg-fil font-medium text-on-fil'
                        : 'surface-pill text-t2 hover:text-text'
                    }`}
                  >
                    <span>{uiText(item.label)}</span>
                    {item.badge > 0 && (
                      <span className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                        secTab === item.id ? 'bg-black/25 text-on-fil' : 'bg-warn/20 text-warn'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-mut">
                <span>{avStatus?.shields ? 'Shields ' + activeShieldsCount + '/' + SHIELD_DEFS.length : 'Shield status unavailable'}</span>
                <span>·</span>
                <span className={avStatus?.system_protected ? 'text-ok' : 'text-warn'}>
                  {avStatus?.system_protected ? 'Protection active' : avStatus?.protection_state || (checkedAt ? 'Unavailable' : 'Checking')}
                </span>
              </div>
            </div>

            {secTab === 'protection' && (
              <ProtectionPanel
                avStatus={avStatus}
                setAvStatus={setAvStatus}
                approvals={approvals}
                activeShieldsCount={activeShieldsCount}
                quarantineCount={quarantineCount}
                onReload={() => void load()}
              />
            )}

            {secTab === 'wifi' && (
              <WifiSecurityPanel
                wifiOverview={wifiOverview}
                setWifiOverview={setWifiOverview}
                copiedKey={copiedKey}
                copyText={copyText}
              />
            )}

            {secTab === 'watchdog' && (
              <WatchdogPanel
                watchedSites={watchedSites}
                setWatchedSites={setWatchedSites}
                siteChecks={siteChecks}
                setSiteChecks={setSiteChecks}
                refreshOversightAndVault={refreshOversightAndVault}
              />
            )}

            {secTab === 'cyber' && (
              <CyberToolkitPanel copiedKey={copiedKey} copyText={copyText} />
            )}

            {secTab === 'vault' && (
              <PersonalVaultPanel
                vaultEntries={vaultEntries}
                refreshOversightAndVault={refreshOversightAndVault}
                copiedKey={copiedKey}
                copyText={copyText}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
