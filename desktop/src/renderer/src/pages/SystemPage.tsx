/**
 * Hardware Command Center & Security Center: live telemetry with SVG sparklines,
 * real Windows Master Volume + Display Brightness controls, top processes, Defender
 * quick/process scans, Wi-Fi audit, passive Link Safety scanner, and approvals.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity, AlertTriangle, BatteryCharging, Bluetooth, Check, Cpu, Globe, HardDrive,
  Lock, Monitor, Power, RefreshCw, Shield, ShieldCheck, Sun, Trash2, Volume2, VolumeX, Wifi, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

interface Telemetry {
  cpu_percent?: number
  cpu_cores?: number
  cpu_freq_mhz?: number | null
  memory?: { used_mb: number; total_mb: number; percent: number }
  disk?: { used_gb: number; total_gb: number; percent: number }
  network?: { up_kbps: number; down_kbps: number }
  battery?: { percent: number; plugged: boolean } | null
  uptime_sec?: number
  volume?: { level: number | null; muted: boolean | null }
  brightness?: number | null
  hardware?: { cpu?: string; gpu?: string; display?: string; ram_gb?: number; brightness_method?: string }
  hostname?: string
  os?: string
}

interface SystemCapabilities {
  hardware?: { cpu?: string; gpu?: string; display?: string; ram_gb?: number }
  volume?: { supported?: boolean; level?: number | null; muted?: boolean | null; backend?: string }
  brightness?: { supported?: boolean; level?: number | null; backend?: string; reason?: string }
  mediaSession?: {
    supported?: boolean
    winrtAvailable?: boolean
    activeCount?: number
    activeTitle?: string
    activeSource?: string
    reason?: string
  }
  radios?: { supported?: boolean; bluetoothOn?: boolean | null; wifiOn?: boolean | null; reason?: string }
  wifi?: { available?: boolean; ssid?: string; error?: string }
}

interface Proc { pid: number; name: string; mem_mb: number; cpu: number }
interface ApprovalItem { id: string; description: string }

function Sparkline({ data, stroke }: { data: number[]; stroke: string }) {
  const pts = data.length >= 2 ? data : [0, 0]
  const coords = pts.map((v, i) => {
    const x = (i / Math.max(1, pts.length - 1)) * 120
    const y = 30 - (Math.max(0, Math.min(100, v)) / 100) * 26
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <svg viewBox="0 0 120 32" className="h-8 w-full overflow-visible" aria-hidden="true">
      <polyline fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
    </svg>
  )
}

function fmtUptime(sec?: number): string {
  if (!sec || sec <= 0) return '–'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export function SystemPage() {
  const sidecar = useStore((s) => s.sidecar)
  const ready = sidecar.phase === 'ready'
  const [restarting, setRestarting] = useState(false)
  const [tab, setTab] = useState<'workbench' | 'security'>('workbench')
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null)
  const [cpuHist, setCpuHist] = useState<number[]>([])
  const [ramHist, setRamHist] = useState<number[]>([])
  const [procs, setProcs] = useState<Proc[]>([])
  const [vol, setVol] = useState<number | null>(null)
  const [muted, setMuted] = useState<boolean>(false)
  const [bright, setBright] = useState<number | null>(null)
  const [avStatus, setAvStatus] = useState<Record<string, unknown> | null>(null)
  const [scanResult, setScanResult] = useState('')
  const [scanning, setScanning] = useState(false)
  const [confirmKillPid, setConfirmKillPid] = useState<number | null>(null)
  const [killMsg, setKillMsg] = useState('')
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [caps, setCaps] = useState<SystemCapabilities | null>(null)
  const [btBusy, setBtBusy] = useState(false)
  const [sleepConfirm, setSleepConfirm] = useState(false)
  const [powerMsg, setPowerMsg] = useState('')
  const volDirtyUntilRef = useRef(0)
  const brightDirtyUntilRef = useRef(0)
  const [wifiInfo, setWifiInfo] = useState<{ ssid?: string; auth?: string; security?: string; error?: string } | null>(null)
  const [linkInput, setLinkInput] = useState('')
  const [linkChecking, setLinkChecking] = useState(false)
  const [linkReport, setLinkReport] = useState<{
    risk?: string
    summary?: string
    findings?: Array<{ severity: string; title: string; detail: string }>
    error?: string
  } | null>(null)

  const load = useCallback(async () => {
    if (!ready) return
    const [telRes, procRes, avRes, apRes, wfRes, capRes] = await Promise.all([
      kalki().get<Telemetry>('/api/system/telemetry'),
      kalki().get<{ processes?: Proc[] }>('/api/system/processes'),
      kalki().get<Record<string, unknown>>('/api/antivirus/status'),
      kalki().post<{ pending?: ApprovalItem[]; approvals?: ApprovalItem[] }>('/api/approvals/list', {}),
      kalki().get<{
        connection?: { ssid?: string; authentication?: string; cipher?: string }
        current?: { ssid?: string; authentication?: string; cipher?: string }
        summary?: { overall?: string }
        counts?: { risk?: number }
        error?: string
      }>('/api/wifi/overview'),
      kalki().get<SystemCapabilities>('/api/system/capabilities'),
    ])
    if (telRes.ok && telRes.data) {
      setTelemetry(telRes.data)
      if (typeof telRes.data.cpu_percent === 'number') {
        setCpuHist((h) => [...h.slice(-23), telRes.data.cpu_percent!])
      }
      if (typeof telRes.data.memory?.percent === 'number') {
        setRamHist((h) => [...h.slice(-23), telRes.data.memory!.percent])
      }
      if (telRes.data.volume && typeof telRes.data.volume.level === 'number' && Date.now() > volDirtyUntilRef.current) {
        setVol(telRes.data.volume.level!)
        setMuted(Boolean(telRes.data.volume.muted))
      }
      if (typeof telRes.data.brightness === 'number' && Date.now() > brightDirtyUntilRef.current) {
        setBright(telRes.data.brightness!)
      }
    }
    if (procRes.ok && Array.isArray(procRes.data?.processes)) setProcs(procRes.data.processes)
    if (avRes.ok) setAvStatus(avRes.data)
    const appList = apRes.data?.pending ?? apRes.data?.approvals
    if (apRes.ok && Array.isArray(appList)) setApprovals(appList)
    if (wfRes.ok) {
      const conn = wfRes.data?.connection ?? wfRes.data?.current
      const riskN = wfRes.data?.counts?.risk ?? 0
      setWifiInfo({
        ssid: conn?.ssid,
        auth: [conn?.authentication, conn?.cipher].filter(Boolean).join(' · '),
        security: wfRes.data?.summary?.overall || (conn?.ssid ? (riskN > 0 ? `${riskN} saved profile note(s)` : 'Encrypted connection') : undefined),
        error: wfRes.data?.error,
      })
    }
    if (capRes.ok && capRes.data) {
      setCaps(capRes.data)
    }
  }, [ready])

  useEffect(() => {
    void load()
    const id = setInterval(load, 4000)
    return () => clearInterval(id)
  }, [load])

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

  const runScan = async (endpoint: '/api/antivirus/scan/quick' | '/api/antivirus/scan/processes', label: string) => {
    setScanning(true)
    setScanResult(`Running ${label}…`)
    const r = await kalki().post<{ summary?: string; error?: string; ok?: boolean }>(endpoint, {})
    setScanning(false)
    if (!r.ok || r.data?.ok === false) {
      setScanResult(`Could not scan (${r.data?.error || 'Microsoft Defender unavailable'}).`)
      return
    }
    setScanResult(r.data?.summary || `${label} complete.`)
  }

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[920px] space-y-6">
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
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">System & Protection</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">
              {telemetry?.hostname ? `${telemetry.hostname} · ` : ''}
              {telemetry?.hardware?.cpu || telemetry?.os || 'Hardware telemetry, OS controls, and defensive security'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="surface-pill inline-flex rounded-full p-0.5 text-[12.5px]">
              {(['workbench', 'security'] as const).map((t) => (
                <button key={t} type="button" onClick={() => { play('tick'); setTab(t) }}
                  className={`rounded-full px-3.5 py-1 capitalize transition-colors ${tab === t ? 'bg-fil font-medium text-on-fil' : 'text-mut hover:text-text'}`}>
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
                <div className="mt-2"><Sparkline data={cpuHist} stroke="#f59e0b" /></div>
              </div>

              <div className="glass-card p-4">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-faint">
                  <span>Memory</span>
                  <Activity size={13} className="text-[#a78bfa]" />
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
                <div className="mt-2"><Sparkline data={ramHist} stroke="#a78bfa" /></div>
              </div>

              <div className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-faint">
                    <span>Storage & Network</span>
                    <HardDrive size={13} className="text-[#34d399]" />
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
                  <div className="flex items-center gap-2 min-w-0">
                    <Bluetooth size={14} className={caps?.radios?.bluetoothOn ? 'text-[#38bdf8]' : 'text-mut'} />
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
                        className="rounded-lg bg-warn px-2.5 py-1 text-[11px] font-semibold text-[#09090b]"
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
                              setKillMsg(res.ok ? (res.data?.message || `Ended ${p.name}`) : (res.data?.error || 'Could not terminate process'))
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="glass-card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      size={16}
                      className={
                        avStatus?.protection_state === 'disabled'
                          ? 'text-dng'
                          : avStatus?.protection_state === 'unavailable' || avStatus?.system_protected === false
                            ? 'text-warn'
                            : 'text-ok'
                      }
                    />
                    <span className="text-[14px] font-medium text-text">Microsoft Defender &amp; Processes</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      avStatus?.protection_state === 'disabled'
                        ? 'bg-dng/15 text-dng'
                        : avStatus?.protection_state === 'unavailable' || avStatus?.system_protected === false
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
                          : avStatus.system_protected === false
                            ? 'Check Defender'
                            : 'Protected'}
                  </span>
                </div>
                {typeof avStatus?.protection_reason === 'string' && avStatus.protection_reason && (
                  <p className="mb-3 text-[12px] text-mut">{avStatus.protection_reason}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={scanning} onClick={() => void runScan('/api/antivirus/scan/processes', 'Process scan')}
                    className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] text-text disabled:opacity-45">Scan Processes</button>
                  <button type="button" disabled={scanning} onClick={() => void runScan('/api/antivirus/scan/quick', 'Quick scan')}
                    className="kl-btn-press rounded-full bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-45">
                    {scanning ? 'Scanning…' : 'Quick Scan'}
                  </button>
                </div>
                {scanResult && <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-inset/70 p-3 font-mono text-[11.5px] text-t2">{scanResult}</pre>}
              </section>

              <section className="glass-card p-5">
                <div className="mb-2 flex items-center gap-2">
                  <Wifi size={15} className="text-fil" />
                  <span className="text-[14px] font-medium text-text">Wi-Fi & Network Posture</span>
                </div>
                {wifiInfo?.error ? (
                  <p className="text-[12.5px] text-mut">{wifiInfo.error}</p>
                ) : (
                  <div className="space-y-1 text-[12.5px]">
                    <div className="text-text font-medium">{wifiInfo?.ssid || 'Ethernet / Connected'}</div>
                    {wifiInfo?.auth && <div className="font-mono text-[11.5px] text-mut">{wifiInfo.auth}</div>}
                    {wifiInfo?.security && <div className="text-[12px] text-ok">{wifiInfo.security}</div>}
                  </div>
                )}
              </section>
            </div>

            <section className="glass-card p-5">
              <div className="mb-2 flex items-center gap-2">
                <Globe size={15} className="text-[#a78bfa]" />
                <span className="text-[14px] font-medium text-text">Passive Link Safety Inspector</span>
                <span className="ml-auto font-mono text-[10.5px] text-faint">DNS · TLS · headers</span>
              </div>
              <p className="mb-3 text-[12.5px] text-mut">
                Check any URL for phishing, missing HTTPS/HSTS, dangerous redirects, or risky domain signals without opening a browser.
              </p>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const u = linkInput.trim()
                  if (!u || linkChecking) return
                  play('tick')
                  setLinkChecking(true)
                  setLinkReport(null)
                  void kalki().post<{ ok?: boolean; risk?: string; summary?: string; error?: string; findings?: Array<{ severity: string; title: string; detail: string }> }>('/api/security/check_link', { url: u })
                    .then((r) => {
                      setLinkChecking(false)
                      setLinkReport(r.data ?? { error: 'Could not reach inspector.' })
                    })
                }}
              >
                <input
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="https://example.com or suspicious-link.org"
                  className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst"
                />
                <button
                  type="submit"
                  disabled={!linkInput.trim() || linkChecking}
                  className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40"
                >
                  {linkChecking ? 'Checking…' : 'Check Link'}
                </button>
              </form>
              {linkReport && (
                <div className="mt-3 rounded-xl border border-subtle bg-inset/70 p-3">
                  {linkReport.error ? (
                    <p className="m-0 text-[12.5px] text-dng">{linkReport.error}</p>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-[12.5px] font-medium text-text">
                        {linkReport.risk === 'high' || linkReport.risk === 'critical'
                          ? <AlertTriangle size={14} className="text-dng" />
                          : <Lock size={14} className="text-ok" />}
                        <span className="uppercase font-mono text-[11px]">Risk: {linkReport.risk || 'checked'}</span>
                        <span className="text-t2">· {linkReport.summary}</span>
                      </div>
                      {!!linkReport.findings?.length && (
                        <ul className="mt-2 space-y-1 pl-4 text-[12px] text-mut">
                          {linkReport.findings.slice(0, 6).map((f, idx) => (
                            <li key={idx}>
                              <span className="font-medium text-t2">[{f.severity}] {f.title}:</span> {f.detail}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}
            </section>

            <section className="glass-card p-5">
              <div className="mb-3 flex items-center gap-2">
                <Shield size={15} className="text-warn" />
                <span className="text-[14px] font-medium text-text">Action Approvals ({approvals.length})</span>
              </div>
              {approvals.length === 0 ? (
                <p className="text-[13px] text-mut">No pending approvals. High-risk OS actions pause here for your review.</p>
              ) : (
                <div className="space-y-2">
                  {approvals.map((a) => (
                    <div key={a.id} className="surface-soft flex items-center gap-3 rounded-xl px-3.5 py-2.5">
                      <span className="min-w-0 flex-1 text-[13px] text-text">{a.description}</span>
                      <button type="button" onClick={() => void kalki().post('/api/approvals/decide', { id: a.id, decision: 'approve' }).then(load)}
                        className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-ok/20 px-2.5 py-1 text-[12px] font-medium text-ok">
                        <Check size={12} /> Allow
                      </button>
                      <button type="button" onClick={() => void kalki().post('/api/approvals/decide', { id: a.id, decision: 'deny' }).then(load)}
                        className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-dng/20 px-2.5 py-1 text-[12px] font-medium text-dng">
                        <X size={12} /> Deny
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
