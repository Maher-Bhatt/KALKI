/**
 * Hardware Command Center & Security Center: live telemetry with SVG sparklines,
 * real Windows Master Volume + Display Brightness controls, top processes, real-time
 * Threat Shields, Microsoft Defender posture & scans, Quarantine Vault, Wi-Fi Security
 * Center, Website Uptime & SSL Watchdog, DPAPI Personal Vault, and Cyber Toolkit.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity, AlertTriangle, BatteryCharging, Bluetooth, Check, ChevronDown, ChevronUp,
  Clipboard, Copy, Cpu, Eye, EyeOff, FileSearch, Globe, HardDrive, Hash, KeyRound,
  Lock, Monitor, Plus, Power, Radar, RefreshCw, Shield, ShieldAlert, ShieldCheck,
  Sun, Trash2, Volume2, VolumeX, Wifi, Wrench, X,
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

type ShieldKey = 'download_watcher' | 'process_monitor' | 'clipboard_guard' | 'phishing_shield'

interface ShieldMonitorState {
  enabled?: boolean
  available?: boolean
  running?: boolean
  interval_seconds?: number
  last_check?: number | null
  last_error?: string | null
}

interface DefenderStatus {
  available?: boolean
  reason?: string
  service_enabled?: boolean
  antivirus_enabled?: boolean
  realtime_enabled?: boolean
  tamper_protected?: boolean | null
  signature_age_days?: number | null
  signatures_updated?: string | null
  quick_scan_age_days?: number | null
  full_scan_age_days?: number | null
  last_quick_scan?: string | null
  version?: string
}

interface ScanThreatItem {
  filename?: string
  path?: string
  threat_name?: string
  threat_level?: string
  verdict?: string
  findings?: string[]
}

interface LastScanSummary {
  summary?: string
  timestamp?: number
  duration_ms?: number
  scanned_files?: number
  threats_count?: number
  clean?: boolean
  threats?: ScanThreatItem[]
}

interface QuarantineItem {
  id: string
  filename: string
  original_path: string
  threat_name: string
  timestamp: number
  size_bytes?: number
  encrypted?: boolean
}

interface AvStatus {
  ok?: boolean
  shields?: Partial<Record<ShieldKey, boolean>>
  monitors?: Partial<Record<ShieldKey, ShieldMonitorState>>
  defender?: DefenderStatus
  quarantined_count?: number
  quarantined_items?: QuarantineItem[]
  last_scan?: LastScanSummary | null
  engine_version?: string
  system_protected?: boolean
  protection_state?: 'protected' | 'disabled' | 'unavailable'
  protection_reason?: string
}

interface FileScanReport {
  ok?: boolean
  clean?: boolean
  verdict?: 'threat' | 'suspicious' | 'clean' | 'unchecked'
  threat_level?: string
  threat_name?: string
  filename?: string
  path?: string
  sha256?: string
  findings?: string[]
  notes?: string[]
  error?: string
}

interface UrlScanReport {
  ok?: boolean
  url?: string
  clean?: boolean
  threat_level?: string
  findings?: string[]
  error?: string
}

interface ClipboardScanReport {
  clean?: boolean
  findings?: string[]
  crypto_detected?: Record<string, string[]>
  error?: string
}

interface WifiConnection {
  available?: boolean
  connected?: boolean
  ssid?: string
  bssid?: string
  authentication?: string
  cipher?: string
  radio?: string
  channel?: string
  signal?: number | null
  speed_mbps?: number | null
  risk?: string
  label?: string
  findings?: string[]
  fix?: string
  message?: string
}

interface WifiProfile {
  ssid: string
  hidden?: boolean
  auto_connect?: boolean
  authentication?: string
  encryption?: string
  risk?: string
  label?: string
  findings?: string[]
  fix?: string
}

interface WifiOverview {
  ok?: boolean
  connection?: WifiConnection
  profiles?: WifiProfile[]
  counts?: Record<string, number>
  error?: string
  kind?: string
}

interface WifiNearbyNetwork {
  ssid: string
  authentication?: string
  encryption?: string
  best_signal?: number | null
  risk?: string
  label?: string
}

interface WifiImpostor {
  ssid: string
  saved_security: string
  seen_security: string
  message: string
}

interface WifiAuditEntry {
  ssid: string
  strength: 'weak' | 'fair' | 'strong' | 'unknown'
  reasons?: string[]
}

interface WatchedSite {
  url: string
  label?: string
}

interface SiteCheckResult {
  url: string
  host?: string
  up: boolean
  status: number | null
  cert_days: number | null
  error?: string | null
  latency_ms?: number
  checked_at?: number
}

interface VaultEntryMeta {
  label: string
  username: string
  url: string
  updatedAt?: string
  hasPassword?: boolean
}

interface VaultEntryDetail {
  label: string
  username: string
  password: string
  unreadable?: boolean
  url?: string
  notes?: string
  saved?: string
}

const SHIELD_DEFS: Array<{ key: ShieldKey; label: string; desc: string }> = [
  {
    key: 'download_watcher',
    label: 'Downloads Protection',
    desc: 'Scans new files in Downloads using Windows Defender & heuristic checks.',
  },
  {
    key: 'process_monitor',
    label: 'Process & LOLBin Monitor',
    desc: 'Inspects active processes for miners, Temp executions, and LOLBins.',
  },
  {
    key: 'clipboard_guard',
    label: 'Clipboard & Crypto-Clipper Guard',
    desc: 'Detects pipe-to-shell commands and swapped cryptocurrency addresses.',
  },
  {
    key: 'phishing_shield',
    label: 'Browser Link Shield',
    desc: 'Checks the active browser address for look-alike and phishing domains.',
  },
]

const SECURITY_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
]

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

function fmtUnixTime(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return 'Never'
  const d = new Date(ts * 1000)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function fmtUnixDateTime(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '–'
  return new Date(ts * 1000).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function riskBadgeClass(risk?: string): string {
  switch ((risk || '').toLowerCase()) {
    case 'critical':
    case 'high':
    case 'weak':
    case 'threat':
      return 'bg-dng/15 text-dng'
    case 'medium':
    case 'fair':
    case 'suspicious':
    case 'unchecked':
      return 'bg-warn/15 text-warn'
    case 'good':
    case 'ok':
    case 'strong':
    case 'clean':
      return 'bg-ok/15 text-ok'
    default:
      return 'bg-overlay text-mut'
  }
}

function auditPasswordLocal(pw: string): {
  strength: 'weak' | 'fair' | 'strong'
  entropyBits: number
  checks: Array<{ label: string; pass: boolean }>
  warnings: string[]
} {
  const hasLower = /[a-z]/.test(pw)
  const hasUpper = /[A-Z]/.test(pw)
  const hasDigit = /\d/.test(pw)
  const hasSymbol = /[^A-Za-z0-9]/.test(pw)
  let pool = 0
  if (hasLower) pool += 26
  if (hasUpper) pool += 26
  if (hasDigit) pool += 10
  if (hasSymbol) pool += 32
  const entropyBits = pw.length > 0 && pool > 0 ? Math.round(pw.length * Math.log2(pool)) : 0
  const warnings: string[] = []
  if (pw.length < 12) warnings.push('Under 12 characters — easier to brute-force offline.')
  const low = pw.toLowerCase()
  if (['password', '123456', 'qwerty', 'admin', 'welcome', 'letmein'].some((w) => low.includes(w))) {
    warnings.push('Contains a common dictionary pattern.')
  }
  if (pw.length > 0 && new Set(pw).size <= 4) {
    warnings.push('Very few unique characters.')
  }
  const classes = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length
  let strength: 'weak' | 'fair' | 'strong' = 'fair'
  if (warnings.length > 0 || pw.length < 10) {
    strength = 'weak'
  } else if (pw.length >= 14 && classes >= 3 && entropyBits >= 72) {
    strength = 'strong'
  }
  return {
    strength,
    entropyBits,
    checks: [
      { label: '12+ chars', pass: pw.length >= 12 },
      { label: 'Lowercase', pass: hasLower },
      { label: 'Uppercase', pass: hasUpper },
      { label: 'Number', pass: hasDigit },
      { label: 'Symbol', pass: hasSymbol },
    ],
    warnings,
  }
}

function generateStrongPassword(length = 20): string {
  const pool = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*-_=+'
  const buf = new Uint32Array(length)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => pool[n % pool.length]).join('')
}

export function SystemPage() {
  const sidecar = useStore((s) => s.sidecar)
  const ready = sidecar.phase === 'ready'
  const [restarting, setRestarting] = useState(false)
  const [tab, setTab] = useState<'workbench' | 'security'>('workbench')
  const [secTab, setSecTab] = useState<'protection' | 'wifi' | 'watchdog' | 'vault'>('protection')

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

  // 1 & 2 & 3. Shields, Defender, On-Demand Scans & Quarantine
  const [avStatus, setAvStatus] = useState<AvStatus | null>(null)
  const [shieldBusy, setShieldBusy] = useState<ShieldKey | null>(null)
  const [shieldMsg, setShieldMsg] = useState('')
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

  // 4. Wi-Fi Security Center
  const [wifiOverview, setWifiOverview] = useState<WifiOverview | null>(null)
  const [nearbyBusy, setNearbyBusy] = useState(false)
  const [nearbyData, setNearbyData] = useState<{
    networks?: WifiNearbyNetwork[]
    impostors?: WifiImpostor[]
    error?: string
  } | null>(null)
  const [auditBusy, setAuditBusy] = useState(false)
  const [auditMap, setAuditMap] = useState<Record<string, WifiAuditEntry>>({})
  const [wifiActionBusy, setWifiActionBusy] = useState<string | null>(null)
  const [wifiFeedback, setWifiFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [revealedWifi, setRevealedWifi] = useState<Record<string, string>>({})

  // 5. Website Uptime & SSL Watchdog + Passive Link Safety Inspector
  const [watchedSites, setWatchedSites] = useState<WatchedSite[]>([])
  const [siteChecks, setSiteChecks] = useState<Record<string, SiteCheckResult>>({})
  const [newSiteUrl, setNewSiteUrl] = useState('')
  const [newSiteLabel, setNewSiteLabel] = useState('')
  const [watchdogBusy, setWatchdogBusy] = useState(false)
  const [checkingSiteUrl, setCheckingSiteUrl] = useState<string | null>(null)
  const [watchdogMsg, setWatchdogMsg] = useState('')
  const [linkInput, setLinkInput] = useState('')
  const [linkChecking, setLinkChecking] = useState(false)
  const [linkReport, setLinkReport] = useState<LinkReport | null>(null)

  // 6. DPAPI Vault & Cyber Toolkit
  const [vaultOpen, setVaultOpen] = useState(true)
  const [vaultEntries, setVaultEntries] = useState<VaultEntryMeta[]>([])
  const [vaultLabel, setVaultLabel] = useState('')
  const [vaultUser, setVaultUser] = useState('')
  const [vaultPass, setVaultPass] = useState('')
  const [vaultUrl, setVaultUrl] = useState('')
  const [vaultNotes, setVaultNotes] = useState('')
  const [vaultBusy, setVaultBusy] = useState(false)
  const [vaultMsg, setVaultMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [revealedVault, setRevealedVault] = useState<Record<string, VaultEntryDetail>>({})

  const [cyberMode, setCyberMode] = useState<'hash' | 'dns' | 'headers' | 'codec' | 'password'>('hash')
  const [hashInput, setHashInput] = useState('')
  const [hashAlgo, setHashAlgo] = useState('sha256')
  const [hashOut, setHashOut] = useState<{ hash?: string; algo?: string; error?: string } | null>(null)
  const [dnsInput, setDnsInput] = useState('')
  const [dnsOut, setDnsOut] = useState<{ host?: string; ip?: string; error?: string } | null>(null)
  const [headersInput, setHeadersInput] = useState('')
  const [headersOut, setHeadersOut] = useState<{
    url?: string
    status?: number
    headers?: Record<string, string>
    error?: string
  } | null>(null)
  const [codecInput, setCodecInput] = useState('')
  const [codecFmt, setCodecFmt] = useState('base64')
  const [codecOut, setCodecOut] = useState<{ out?: string; error?: string } | null>(null)
  const [pwAuditInput, setPwAuditInput] = useState('')
  const [pwAuditVisible, setPwAuditVisible] = useState(false)
  const [cyberBusy, setCyberBusy] = useState(false)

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

  const load = useCallback(async () => {
    if (!ready) return
    // Each section shows as soon as its own data arrives: the slow ones (process list,
    // antivirus, Wi-Fi) no longer hold back telemetry and the hardware controls.
    const apply = <T,>(p: Promise<{ ok: boolean; data: T }>, use: (data: T) => void) =>
      p.then((r) => { if (r.ok && r.data) use(r.data) }).catch(() => undefined)
    await Promise.all([
      apply(kalki().get<Telemetry>('/api/system/telemetry'), (tel) => {
        setTelemetry(tel)
        if (typeof tel.cpu_percent === 'number') setCpuHist((h) => [...h.slice(-23), tel.cpu_percent!])
        if (typeof tel.memory?.percent === 'number') setRamHist((h) => [...h.slice(-23), tel.memory!.percent])
        if (tel.volume && typeof tel.volume.level === 'number' && Date.now() > volDirtyUntilRef.current) {
          setVol(tel.volume.level!)
          setMuted(Boolean(tel.volume.muted))
        }
        if (typeof tel.brightness === 'number' && Date.now() > brightDirtyUntilRef.current) setBright(tel.brightness!)
      }),
      apply(kalki().get<SystemCapabilities>('/api/system/capabilities'), setCaps),
      apply(kalki().get<{ processes?: Proc[] }>('/api/system/processes'), (d) => { if (Array.isArray(d.processes)) setProcs(d.processes) }),
      apply(kalki().get<AvStatus>('/api/antivirus/status'), setAvStatus),
      apply(kalki().post<{ pending?: ApprovalItem[]; approvals?: ApprovalItem[] }>('/api/approvals/list', {}), (d) => {
        const list = d.pending ?? d.approvals
        if (Array.isArray(list)) setApprovals(list)
      }),
      apply(kalki().get<WifiOverview>('/api/wifi/overview'), setWifiOverview),
      apply(kalki().get<{ ok?: boolean; watchedSites?: WatchedSite[] }>('/api/oversight/status'), (d) => {
        if (Array.isArray(d.watchedSites)) setWatchedSites(d.watchedSites)
      }),
      apply(kalki().get<{ ok?: boolean; entries?: VaultEntryMeta[] }>('/api/vault/list'), (d) => {
        if (Array.isArray(d.entries)) setVaultEntries(d.entries)
      }),
    ])
  }, [ready])

  useEffect(() => {
    void load()
    const id = setInterval(load, 4000)
    return () => clearInterval(id)
  }, [load])

  // Clear ephemeral plaintext secrets when leaving the page
  useEffect(() => {
    return () => {
      setRevealedWifi({})
      setRevealedVault({})
    }
  }, [])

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

  // Antivirus & Shield handlers
  const toggleShield = async (key: ShieldKey) => {
    if (shieldBusy) return
    const current = Boolean(avStatus?.shields?.[key])
    const nextVal = !current
    play('tick')
    setShieldBusy(key)
    setShieldMsg('')
    setAvStatus((prev) => (prev ? { ...prev, shields: { ...(prev.shields ?? {}), [key]: nextVal } } : prev))
    const r = await kalki().post<{ ok?: boolean; shields?: Partial<Record<ShieldKey, boolean>>; error?: string }>(
      '/api/antivirus/settings',
      { updates: { [key]: nextVal } },
    )
    setShieldBusy(null)
    if (!r.ok || r.data?.ok === false) {
      setShieldMsg(r.data?.error || `Failed updating ${key}.`)
    }
    const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
    if (fresh.ok && fresh.data) setAvStatus(fresh.data)
  }

  const runScan = async (endpoint: '/api/antivirus/scan/quick' | '/api/antivirus/scan/processes', label: string) => {
    play('tick')
    setScanning(true)
    setScanResult(`Running ${label}…`)
    const r = await kalki().post<{ summary?: string; error?: string; ok?: boolean }>(endpoint, {})
    setScanning(false)
    if (!r.ok || r.data?.ok === false) {
      setScanResult(`Could not scan (${r.data?.error || 'Microsoft Defender unavailable'}).`)
      return
    }
    setScanResult(r.data?.summary || `${label} complete.`)
    const fresh = await kalki().get<AvStatus>('/api/antivirus/status')
    if (fresh.ok && fresh.data) setAvStatus(fresh.data)
  }

  const runFileScan = async (e: React.FormEvent) => {
    e.preventDefault()
    const path = filePathInput.trim()
    if (!path || fileScanning) return
    play('tick')
    setFileScanning(true)
    setFileScanReport(null)
    const r = await kalki().post<FileScanReport>('/api/antivirus/scan/file', { path })
    setFileScanning(false)
    setFileScanReport(r.data ?? { ok: false, error: 'File scan failed.' })
  }

  const runUrlScan = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = urlScanInput.trim()
    if (!url || urlScanning) return
    play('tick')
    setUrlScanning(true)
    setUrlScanReport(null)
    const r = await kalki().post<UrlScanReport>('/api/antivirus/scan/url', { url })
    setUrlScanning(false)
    setUrlScanReport(r.data ?? { ok: false, error: 'URL scan failed.' })
  }

  const runClipboardScan = async (overrideText?: string) => {
    const text = (overrideText ?? clipInput).trim()
    if (!text || clipScanning) return
    play('tick')
    setClipScanning(true)
    setClipReport(null)
    const r = await kalki().post<{ ok?: boolean; result?: ClipboardScanReport; error?: string }>('/api/antivirus/clipboard', { text })
    setClipScanning(false)
    if (!r.ok || r.data?.ok === false) {
      setClipReport({ error: r.data?.error || 'Clipboard inspection failed.' })
      return
    }
    setClipReport(r.data?.result ?? { clean: true })
  }

  const readAndScanClipboard = async () => {
    try {
      const txt = await navigator.clipboard.readText()
      setClipInput(txt)
      if (txt.trim()) await runClipboardScan(txt)
      else setClipReport({ clean: true, findings: [], crypto_detected: {} })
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

  // Wi-Fi Security Center handlers
  const refreshWifiOverview = async () => {
    const r = await kalki().get<WifiOverview>('/api/wifi/overview')
    if (r.ok && r.data) setWifiOverview(r.data)
  }

  const scanNearbyWifi = async () => {
    if (nearbyBusy) return
    play('tick')
    setNearbyBusy(true)
    const r = await kalki().post<{ ok?: boolean; networks?: WifiNearbyNetwork[]; impostors?: WifiImpostor[]; error?: string }>(
      '/api/wifi/nearby',
      {},
    )
    setNearbyBusy(false)
    setNearbyData(r.data ?? { error: 'Nearby scan failed.' })
  }

  const runWifiAudit = async () => {
    if (auditBusy) return
    play('tick')
    setAuditBusy(true)
    setWifiFeedback(null)
    const r = await kalki().post<{ ok?: boolean; results?: WifiAuditEntry[]; needs_admin?: boolean; error?: string }>(
      '/api/wifi/audit',
      {},
    )
    setAuditBusy(false)
    if (!r.ok || r.data?.ok === false) {
      setWifiFeedback({ ok: false, text: r.data?.error || 'Wi-Fi password audit declined or unavailable.' })
      return
    }
    const nextMap: Record<string, WifiAuditEntry> = {}
    for (const entry of r.data?.results ?? []) {
      if (entry.ssid) nextMap[entry.ssid] = entry
    }
    setAuditMap(nextMap)
    setWifiFeedback({
      ok: true,
      text: r.data?.needs_admin
        ? 'Password audit completed (some profiles require Administrator rights).'
        : `Audited ${r.data?.results?.length ?? 0} saved profile key(s).`,
    })
  }

  const toggleWifiAutoConnect = async (ssid: string, nextEnabled: boolean) => {
    if (wifiActionBusy) return
    play('tick')
    setWifiActionBusy(`ac:${ssid}`)
    setWifiFeedback(null)
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>(
      '/api/wifi/autoconnect',
      { ssid, enabled: nextEnabled },
    )
    setWifiActionBusy(null)
    if (!r.ok || r.data?.ok === false) {
      setWifiFeedback({ ok: false, text: r.data?.error || 'Could not update auto-connect.' })
      return
    }
    setWifiFeedback({ ok: true, text: r.data?.message || `Updated auto-connect for ${ssid}.` })
    await refreshWifiOverview()
  }

  const revealWifiPassword = async (ssid: string) => {
    if (wifiActionBusy) return
    play('tick')
    setWifiActionBusy(`rev:${ssid}`)
    setWifiFeedback(null)
    const r = await kalki().post<{ ok?: boolean; ssid?: string; password?: string; error?: string }>(
      '/api/wifi/reveal',
      { ssid },
    )
    setWifiActionBusy(null)
    if (!r.ok || r.data?.ok === false || !r.data?.password) {
      setWifiFeedback({ ok: false, text: r.data?.error || 'Could not reveal password.' })
      return
    }
    setRevealedWifi((prev) => ({ ...prev, [ssid]: r.data.password! }))
  }

  const forgetWifiNetwork = async (ssid: string) => {
    if (wifiActionBusy) return
    play('tick')
    setWifiActionBusy(`fgt:${ssid}`)
    setWifiFeedback(null)
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>(
      '/api/wifi/forget',
      { ssid },
    )
    setWifiActionBusy(null)
    if (!r.ok || r.data?.ok === false) {
      setWifiFeedback({ ok: false, text: r.data?.error || `Could not forget ${ssid}.` })
      return
    }
    setRevealedWifi((prev) => {
      const next = { ...prev }
      delete next[ssid]
      return next
    })
    setWifiFeedback({ ok: true, text: r.data?.message || `Forgot ${ssid}.` })
    await refreshWifiOverview()
  }

  // Watchdog handlers
  const checkOneSite = async (url: string): Promise<SiteCheckResult | null> => {
    const t0 = performance.now()
    const r = await kalki().post<{ ok?: boolean; result?: SiteCheckResult; error?: string }>(
      '/api/oversight/watchdog/check',
      { url },
    )
    const latency_ms = Math.max(1, Math.round(performance.now() - t0))
    if (r.ok && r.data?.result) {
      const res: SiteCheckResult = { ...r.data.result, latency_ms, checked_at: Date.now() / 1000 }
      setSiteChecks((prev) => ({ ...prev, [url]: res }))
      return res
    }
    return null
  }

  const checkAllSites = async () => {
    if (watchdogBusy || watchedSites.length === 0) return
    play('tick')
    setWatchdogBusy(true)
    setWatchdogMsg('')
    await Promise.all(watchedSites.map((s) => checkOneSite(s.url)))
    setWatchdogBusy(false)
    setWatchdogMsg(`Checked ${watchedSites.length} site(s).`)
  }

  const addWatchedSite = async (e: React.FormEvent) => {
    e.preventDefault()
    const rawUrl = newSiteUrl.trim()
    if (!rawUrl || watchdogBusy) return
    play('tick')
    setWatchdogBusy(true)
    setWatchdogMsg('')
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/oversight/watchdog/add', {
      url: rawUrl,
      label: newSiteLabel.trim() || rawUrl,
    })
    if (!r.ok || r.data?.ok === false) {
      setWatchdogBusy(false)
      setWatchdogMsg(r.data?.error || 'Could not add site.')
      return
    }
    setNewSiteUrl('')
    setNewSiteLabel('')
    const ovRes = await kalki().get<{ ok?: boolean; watchedSites?: WatchedSite[] }>('/api/oversight/status')
    const updated = ovRes.ok && Array.isArray(ovRes.data?.watchedSites) ? ovRes.data.watchedSites : []
    setWatchedSites(updated)
    const normalized = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl.replace(/\/+$/, '') : `https://${rawUrl.replace(/\/+$/, '')}`
    const target = updated.find((s) => s.url === normalized) ?? updated[updated.length - 1]
    if (target) await checkOneSite(target.url)
    setWatchdogBusy(false)
  }

  const removeWatchedSite = async (url: string) => {
    play('tick')
    await kalki().post('/api/oversight/watchdog/remove', { url })
    setSiteChecks((prev) => {
      const next = { ...prev }
      delete next[url]
      return next
    })
    await refreshOversightAndVault()
  }

  // Vault handlers
  const saveVaultEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    const label = vaultLabel.trim()
    if (!label || vaultBusy) return
    play('tick')
    setVaultBusy(true)
    setVaultMsg(null)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/vault/save', {
      label,
      username: vaultUser.trim(),
      password: vaultPass,
      url: vaultUrl.trim(),
      notes: vaultNotes.trim(),
    })
    setVaultBusy(false)
    if (!r.ok || r.data?.ok === false) {
      setVaultMsg({ ok: false, text: r.data?.error || 'Failed to save encrypted entry.' })
      return
    }
    setVaultLabel('')
    setVaultUser('')
    setVaultPass('')
    setVaultUrl('')
    setVaultNotes('')
    setVaultMsg({ ok: true, text: `Saved "${label}" with Windows DPAPI encryption.` })
    await refreshOversightAndVault()
  }

  const revealAndCopyVault = async (label: string) => {
    if (vaultBusy) return
    play('tick')
    setVaultBusy(true)
    setVaultMsg(null)
    const r = await kalki().post<{ ok?: boolean; entry?: VaultEntryDetail; error?: string }>('/api/vault/get', { label })
    setVaultBusy(false)
    if (!r.ok || !r.data?.ok || !r.data.entry) {
      setVaultMsg({ ok: false, text: r.data?.error || `Could not decrypt "${label}".` })
      return
    }
    const entry = r.data.entry
    setRevealedVault((prev) => ({ ...prev, [label]: entry }))
    if (entry.unreadable) {
      setVaultMsg({ ok: false, text: `Entry "${label}" could not be decrypted by this Windows user.` })
      return
    }
    if (entry.password) {
      copyText(entry.password, `vault:${label}`)
      setVaultMsg({ ok: true, text: `Revealed & copied password for "${label}".` })
    }
  }

  const deleteVaultEntry = async (label: string) => {
    if (vaultBusy) return
    play('tick')
    setVaultBusy(true)
    setVaultMsg(null)
    const r = await kalki().post<{ ok?: boolean }>('/api/vault/delete', { label })
    setVaultBusy(false)
    if (!r.ok || !r.data?.ok) {
      setVaultMsg({ ok: false, text: `Could not delete "${label}".` })
      return
    }
    setRevealedVault((prev) => {
      const next = { ...prev }
      delete next[label]
      return next
    })
    setVaultMsg({ ok: true, text: `Deleted "${label}".` })
    await refreshOversightAndVault()
  }

  // Cyber toolkit handlers
  const runHashTool = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!hashInput || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{ ok?: boolean; hash?: string; algo?: string; error?: string }>('/api/cyber/hash', {
      text: hashInput,
      algo: hashAlgo,
    })
    setCyberBusy(false)
    setHashOut(r.ok ? r.data : { error: 'Hash request failed.' })
  }

  const runDnsTool = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dnsInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{ ok?: boolean; host?: string; ip?: string; error?: string }>('/api/cyber/dns', {
      host: dnsInput.trim(),
    })
    setCyberBusy(false)
    setDnsOut(r.ok ? r.data : { error: 'DNS lookup failed.' })
  }

  const runHeadersTool = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!headersInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{ ok?: boolean; url?: string; status?: number; headers?: Record<string, string>; error?: string }>(
      '/api/cyber/headers',
      { url: headersInput.trim() },
    )
    setCyberBusy(false)
    setHeadersOut(r.ok ? r.data : { error: 'Header inspection failed.' })
  }

  const runCodecTool = async (direction: 'encode' | 'decode') => {
    if (!codecInput || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{ ok?: boolean; out?: string; error?: string }>(
      direction === 'encode' ? '/api/cyber/encode' : '/api/cyber/decode',
      { text: codecInput, fmt: codecFmt },
    )
    setCyberBusy(false)
    setCodecOut(r.ok ? r.data : { error: `${direction} failed.` })
  }

  const activeShieldsCount = SHIELD_DEFS.filter((s) => Boolean(avStatus?.shields?.[s.key])).length
  const quarantineCount = avStatus?.quarantined_items?.length ?? avStatus?.quarantined_count ?? 0
  const expiringSitesCount = Object.values(siteChecks).filter((s) => s.cert_days != null && s.cert_days < 14).length
  const pwAuditReport = auditPasswordLocal(pwAuditInput)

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
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">System &amp; Protection</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">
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
            {/* Security Posture Strip & Sub-Navigation */}
            <div className="glass-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'protection', label: 'Shields & Defender', badge: quarantineCount + approvals.length },
                  { id: 'wifi', label: 'Wi-Fi Security', badge: 0 },
                  { id: 'watchdog', label: 'Sites & Links', badge: expiringSitesCount },
                  { id: 'vault', label: 'Vault & Toolkit', badge: 0 },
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
                    <span>{item.label}</span>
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
                <span>Shields {activeShieldsCount}/4</span>
                <span>·</span>
                <span className={avStatus?.system_protected ? 'text-ok' : 'text-warn'}>
                  {avStatus?.system_protected ? 'Defender Active' : avStatus?.protection_state || 'Checking'}
                </span>
              </div>
            </div>

            {secTab === 'protection' && (
              <div className="space-y-4">
                {/* 1. Real-Time Threat Shields */}
                <section className="glass-card p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield size={16} className="text-fil" />
                      <span className="text-[14px] font-medium text-text">Real-Time Threat Shields</span>
                    </div>
                    <span className="font-mono text-[11px] text-mut">{activeShieldsCount} of 4 enabled</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {SHIELD_DEFS.map((s) => {
                      const enabled = Boolean(avStatus?.shields?.[s.key])
                      const mon = avStatus?.monitors?.[s.key]
                      const running = Boolean(mon?.running)
                      const healthLabel = !enabled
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
                              disabled={shieldBusy === s.key}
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
                  {shieldMsg && <p className="mt-2.5 mb-0 text-[12px] text-dng">{shieldMsg}</p>}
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
                            : avStatus?.protection_state === 'unavailable' || avStatus?.system_protected === false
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
                    <p className="m-0 text-[12px] text-mut">{avStatus.protection_reason}</p>
                  )}

                  {/* Defender Metrics */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="surface-soft rounded-xl px-3 py-2.5">
                      <div className="text-[10.5px] font-mono uppercase tracking-wider text-faint">Real-Time</div>
                      <div className={`mt-1 text-[13px] font-semibold ${
                        avStatus?.defender?.realtime_enabled ? 'text-ok' : avStatus?.defender?.available === false ? 'text-mut' : 'text-dng'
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
                    <button type="button" disabled={scanning} onClick={() => void runScan('/api/antivirus/scan/processes', 'Process scan')}
                      className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] text-text disabled:opacity-45">
                      Scan Processes
                    </button>
                    <button type="button" disabled={scanning} onClick={() => void runScan('/api/antivirus/scan/quick', 'Quick scan')}
                      className="kl-btn-press rounded-full bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-45">
                      {scanning ? 'Scanning…' : 'Quick Scan'}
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
                    {/* File Path Scan */}
                    <form onSubmit={(e) => void runFileScan(e)} className="surface-soft flex flex-col gap-2 rounded-xl p-3">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-text">
                        <FileSearch size={13} className="text-fil" /> Scan File Path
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

                    {/* URL Scan */}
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

                    {/* Clipboard Guard Inspect */}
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
                                {clipReport.clean ? 'Clean' : 'Threat Detected'}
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

                  {/* Direct Quarantine Path Input */}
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

            {secTab === 'wifi' && (
              <div className="space-y-4">
                {/* Current Connection & Evil-Twin Check */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <section className="glass-card p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Wifi size={15} className="text-fil" />
                        <span className="text-[14px] font-medium text-text">Current Wi-Fi Connection</span>
                      </div>
                      {wifiOverview?.connection?.label && (
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${riskBadgeClass(wifiOverview.connection.risk)}`}>
                          {wifiOverview.connection.label}
                        </span>
                      )}
                    </div>
                    {wifiOverview?.error ? (
                      <p className="m-0 text-[12.5px] text-mut">{wifiOverview.error}</p>
                    ) : wifiOverview?.connection?.available === false ? (
                      <p className="m-0 text-[12.5px] text-mut">{wifiOverview.connection.message || 'Wi-Fi adapter unavailable.'}</p>
                    ) : (
                      <div className="space-y-1.5 text-[12.5px]">
                        <div className="text-[15px] font-semibold text-text">
                          {wifiOverview?.connection?.ssid || 'Ethernet / Not connected to Wi-Fi'}
                        </div>
                        {(wifiOverview?.connection?.authentication || wifiOverview?.connection?.cipher) && (
                          <div className="font-mono text-[11.5px] text-mut">
                            {[wifiOverview.connection.authentication, wifiOverview.connection.cipher, wifiOverview.connection.radio].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-3 font-mono text-[11px] text-faint">
                          {wifiOverview?.connection?.signal != null && <span>Signal: {wifiOverview.connection.signal}%</span>}
                          {wifiOverview?.connection?.channel && <span>Ch {wifiOverview.connection.channel}</span>}
                          {wifiOverview?.connection?.speed_mbps != null && <span>{wifiOverview.connection.speed_mbps} Mbps</span>}
                        </div>
                        {!!wifiOverview?.connection?.findings?.length && (
                          <ul className="m-0 mt-1.5 list-disc pl-4 text-[11.5px] text-warn">
                            {wifiOverview.connection.findings.map((f, i) => <li key={i}>{f}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Nearby Networks / Evil-Twin Check */}
                  <section className="glass-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Radar size={15} className="text-sea" />
                        <span className="text-[14px] font-medium text-text">Nearby &amp; Evil-Twin Check</span>
                      </div>
                      <button
                        type="button"
                        disabled={nearbyBusy}
                        onClick={() => void scanNearbyWifi()}
                        className="kl-btn-press rounded-full bg-fil px-3 py-1 text-[11.5px] font-medium text-on-fil disabled:opacity-45"
                      >
                        {nearbyBusy ? 'Scanning…' : 'Scan Nearby'}
                      </button>
                    </div>
                    {!nearbyData ? (
                      <p className="m-0 text-[12px] text-mut">
                        Compare nearby Wi-Fi broadcasts against your saved profiles to detect weaker-security Evil-Twin access points.
                      </p>
                    ) : nearbyData.error ? (
                      <p className="m-0 text-[12px] text-dng">{nearbyData.error}</p>
                    ) : (
                      <div className="space-y-2">
                        {nearbyData.impostors && nearbyData.impostors.length > 0 ? (
                          <div className="rounded-xl border border-dng/40 bg-dng/10 p-2.5 text-[11.5px] text-dng">
                            <div className="flex items-center gap-1.5 font-semibold">
                              <AlertTriangle size={13} /> Possible Evil-Twin Impostor Detected
                            </div>
                            {nearbyData.impostors.map((imp, idx) => (
                              <p key={idx} className="m-0 mt-1 text-t2">{imp.message}</p>
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-lg bg-ok/15 px-2.5 py-1.5 text-[11.5px] text-ok">
                            No Evil-Twin impostors detected among {nearbyData.networks?.length ?? 0} nearby network(s).
                          </div>
                        )}
                        {!!nearbyData.networks?.length && (
                          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                            {nearbyData.networks.map((n, idx) => (
                              <div key={`${n.ssid}-${idx}`} className="surface-soft flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11.5px]">
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-text">{n.ssid || '(Hidden SSID)'}</div>
                                  <div className="font-mono text-[10.5px] text-mut">
                                    {[n.authentication, n.encryption].filter(Boolean).join(' · ') || 'Open'}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  {n.best_signal != null && <span className="font-mono text-[10.5px] text-faint">{n.best_signal}%</span>}
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${riskBadgeClass(n.risk)}`}>
                                    {n.label || n.risk}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </div>

                {/* Saved Wi-Fi Profiles & Password Strength Audit */}
                <section className="glass-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <KeyRound size={15} className="text-fil" />
                        <span className="text-[14px] font-medium text-text">
                          Saved Wi-Fi Profiles ({wifiOverview?.profiles?.length ?? 0})
                        </span>
                      </div>
                      <p className="m-0 mt-0.5 text-[11.5px] text-mut">
                        Revealing keys or auditing password strength triggers an OS native confirmation dialog.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={auditBusy}
                      onClick={() => void runWifiAudit()}
                      className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] font-medium text-text disabled:opacity-45"
                    >
                      {auditBusy ? 'Auditing…' : 'Audit Password Strength'}
                    </button>
                  </div>

                  {wifiFeedback && (
                    <div className={`rounded-xl px-3 py-2 text-[12px] ${wifiFeedback.ok ? 'bg-ok/15 text-ok' : 'bg-dng/15 text-dng'}`}>
                      {wifiFeedback.text}
                    </div>
                  )}

                  {!(wifiOverview?.profiles?.length) ? (
                    <p className="m-0 text-[12.5px] text-mut">No saved Wi-Fi profiles reported.</p>
                  ) : (
                    <div className="space-y-2">
                      {wifiOverview.profiles.map((p) => {
                        const audit = auditMap[p.ssid]
                        const revealedKey = revealedWifi[p.ssid]
                        return (
                          <div key={p.ssid} className="surface-soft rounded-xl px-3.5 py-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13px] font-medium text-text">{p.ssid}</span>
                                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${riskBadgeClass(p.risk)}`}>
                                    {p.label || p.risk || 'Unknown'}
                                  </span>
                                  {p.hidden && (
                                    <span className="rounded-full bg-overlay px-2 py-0.5 font-mono text-[10px] text-mut">Hidden</span>
                                  )}
                                  {audit && (
                                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${riskBadgeClass(audit.strength)}`}>
                                      PW: {audit.strength}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-faint">
                                  {[p.authentication, p.encryption].filter(Boolean).join(' / ') || 'Default'}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] text-t2">
                                  <span>Auto-Connect</span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={Boolean(p.auto_connect)}
                                    aria-label={`Auto-connect for ${p.ssid}`}
                                    disabled={wifiActionBusy === `ac:${p.ssid}`}
                                    onClick={() => void toggleWifiAutoConnect(p.ssid, !p.auto_connect)}
                                    className={`relative h-4.5 w-8 rounded-full transition-colors disabled:opacity-50 ${
                                      p.auto_connect ? 'bg-fil' : 'bg-overlay'
                                    }`}
                                  >
                                    <span
                                      className={`block size-3 rounded-full bg-white transition-transform ${
                                        p.auto_connect ? 'translate-x-4' : 'translate-x-1'
                                      }`}
                                    />
                                  </button>
                                </label>

                                <button
                                  type="button"
                                  disabled={wifiActionBusy === `rev:${p.ssid}`}
                                  onClick={() => {
                                    if (revealedKey) {
                                      setRevealedWifi((prev) => {
                                        const next = { ...prev }
                                        delete next[p.ssid]
                                        return next
                                      })
                                    } else {
                                      void revealWifiPassword(p.ssid)
                                    }
                                  }}
                                  className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-overlay px-2.5 py-1 text-[11px] font-medium text-text hover:bg-float disabled:opacity-45"
                                >
                                  {revealedKey ? <EyeOff size={11} /> : <Eye size={11} />}
                                  {wifiActionBusy === `rev:${p.ssid}` ? 'Confirming…' : revealedKey ? 'Hide' : 'Reveal Password'}
                                </button>

                                <button
                                  type="button"
                                  disabled={wifiActionBusy === `fgt:${p.ssid}`}
                                  onClick={() => void forgetWifiNetwork(p.ssid)}
                                  className="kl-btn-press rounded-lg bg-dng/15 px-2.5 py-1 text-[11px] font-medium text-dng hover:bg-dng/25 disabled:opacity-45"
                                >
                                  Forget
                                </button>
                              </div>
                            </div>

                            {revealedKey && (
                              <div className="flex items-center justify-between gap-2 rounded-lg bg-inset/80 px-3 py-1.5 font-mono text-[12px] text-text">
                                <span className="truncate">{revealedKey}</span>
                                <button
                                  type="button"
                                  onClick={() => copyText(revealedKey, `wifi:${p.ssid}`)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded bg-overlay px-2 py-0.5 text-[10.5px] text-t2 hover:text-text"
                                >
                                  {copiedKey === `wifi:${p.ssid}` ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
                                  {copiedKey === `wifi:${p.ssid}` ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            )}

                            {!!audit?.reasons?.length && (
                              <p className="m-0 text-[11.5px] text-mut">{audit.reasons.join(' ')}</p>
                            )}
                            {!!p.findings?.length && (
                              <p className="m-0 text-[11.5px] text-warn">{p.findings.join(' ')} {p.fix || ''}</p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {secTab === 'watchdog' && (
              <div className="space-y-4">
                {/* 5. Website Uptime & SSL Certificate Watchdog */}
                <section className="glass-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Globe size={15} className="text-sage" />
                        <span className="text-[14px] font-medium text-text">Website Uptime &amp; SSL Certificate Watchdog</span>
                      </div>
                      <p className="m-0 mt-0.5 text-[12px] text-mut">
                        Monitor endpoints for reachability, HTTP status, latency, and TLS certificate expiration (&lt; 14 days warning).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={watchdogBusy || watchedSites.length === 0}
                      onClick={() => void checkAllSites()}
                      className="kl-btn-press rounded-full bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-45"
                    >
                      {watchdogBusy ? 'Checking…' : 'Check All Now'}
                    </button>
                  </div>

                  <form onSubmit={(e) => void addWatchedSite(e)} className="flex flex-wrap gap-2">
                    <input
                      value={newSiteUrl}
                      onChange={(e) => setNewSiteUrl(e.target.value)}
                      placeholder="https://example.com or api.domain.org"
                      className="min-w-[210px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst"
                    />
                    <input
                      value={newSiteLabel}
                      onChange={(e) => setNewSiteLabel(e.target.value)}
                      placeholder="Label (optional)"
                      className="w-44 rounded-xl border border-subtle bg-raised px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst"
                    />
                    <button
                      type="submit"
                      disabled={!newSiteUrl.trim() || watchdogBusy}
                      className="kl-btn-press inline-flex items-center gap-1 rounded-xl bg-overlay px-3.5 py-1.5 text-[12.5px] font-medium text-text hover:bg-float disabled:opacity-40"
                    >
                      <Plus size={13} /> Add Domain
                    </button>
                  </form>

                  {watchdogMsg && <p className="m-0 text-[12px] text-t2">{watchdogMsg}</p>}

                  {watchedSites.length === 0 ? (
                    <p className="m-0 text-[12.5px] text-mut">No domains watched yet. Add a site above to track uptime and SSL expiry.</p>
                  ) : (
                    <div className="space-y-2">
                      {watchedSites.map((site) => {
                        const chk = siteChecks[site.url]
                        const certDays = chk?.cert_days
                        const certExpiring = certDays != null && certDays < 14
                        return (
                          <div key={site.url} className="surface-soft flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-medium text-text">{site.label || site.url}</span>
                                {chk ? (
                                  <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                    chk.up ? 'bg-ok/15 text-ok' : 'bg-dng/15 text-dng'
                                  }`}>
                                    {chk.up ? 'UP' : 'DOWN'}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-overlay px-2 py-0.5 font-mono text-[10px] text-mut">UNCHECKED</span>
                                )}
                                {chk?.status != null && (
                                  <span className="rounded-full bg-overlay px-2 py-0.5 font-mono text-[10px] text-t2">
                                    HTTP {chk.status}
                                  </span>
                                )}
                                {chk?.latency_ms != null && (
                                  <span className="font-mono text-[11px] text-mut">{chk.latency_ms} ms</span>
                                )}
                                {certDays != null && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                                      certExpiring
                                        ? 'cert-expiring border border-warn/40 bg-warn/20 text-warn'
                                        : 'bg-ok/15 text-ok'
                                    }`}
                                  >
                                    SSL {certDays}d
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate font-mono text-[11px] text-faint">{site.url}</div>
                              {chk?.error && <div className="mt-0.5 text-[11px] text-dng">{chk.error}</div>}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={checkingSiteUrl === site.url}
                                onClick={async () => {
                                  play('tick')
                                  setCheckingSiteUrl(site.url)
                                  await checkOneSite(site.url)
                                  setCheckingSiteUrl(null)
                                }}
                                className="kl-btn-press rounded-lg bg-overlay px-2.5 py-1 text-[11px] text-t2 hover:text-text disabled:opacity-45"
                              >
                                {checkingSiteUrl === site.url ? '…' : 'Check'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${site.url}`}
                                onClick={() => void removeWatchedSite(site.url)}
                                className="rounded-lg p-1.5 text-faint hover:bg-dng/15 hover:text-dng"
                                title="Remove site"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>

                {/* Passive Link Safety Inspector */}
                <section className="glass-card p-5">
                  <div className="mb-2 flex items-center gap-2">
                    <Globe size={15} className="text-dusk" />
                    <span className="text-[14px] font-medium text-text">Link Safety Check</span>
                    <span className="ml-auto font-mono text-[10.5px] text-faint">lookalikes · redirects · domain age · login forms</span>
                  </div>
                  <p className="mb-3 text-[12.5px] text-mut">
                    Paste a link before you open it. KALKI follows it to where it really goes, checks for fake brand names, brand-new
                    domains and login pages that send your password elsewhere, without opening it in your browser.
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
                      void kalki().post<LinkReport & { ok?: boolean }>('/api/security/check_link', { url: u })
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
                  {linkReport && <LinkReportView r={linkReport} />}
                </section>
              </div>
            )}

            {secTab === 'vault' && (
              <div className="space-y-4">
                {/* 6A. DPAPI Personal Password Vault */}
                <section className="glass-card p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lock size={15} className="text-fil" />
                      <span className="text-[14px] font-medium text-text">
                        DPAPI Encrypted Vault ({vaultEntries.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVaultOpen((o) => !o)}
                      className="inline-flex items-center gap-1 rounded-lg bg-overlay px-2.5 py-1 text-[11.5px] text-t2 hover:text-text"
                    >
                      {vaultOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {vaultOpen ? 'Collapse' : 'Expand'}
                    </button>
                  </div>

                  {vaultOpen && (
                    <div className="space-y-3">
                      <form onSubmit={(e) => void saveVaultEntry(e)} className="surface-soft grid grid-cols-1 gap-2 rounded-xl p-3 sm:grid-cols-2">
                        <input
                          value={vaultLabel}
                          onChange={(e) => setVaultLabel(e.target.value)}
                          placeholder="Label (e.g. GitHub, AWS Root)"
                          className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 text-[12px] text-text outline-none focus:border-lst"
                        />
                        <input
                          value={vaultUser}
                          onChange={(e) => setVaultUser(e.target.value)}
                          placeholder="Username / Email"
                          className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 text-[12px] text-text outline-none focus:border-lst"
                        />
                        <input
                          type="password"
                          value={vaultPass}
                          onChange={(e) => setVaultPass(e.target.value)}
                          placeholder="Password / Secret"
                          className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 text-[12px] text-text outline-none focus:border-lst"
                        />
                        <input
                          value={vaultUrl}
                          onChange={(e) => setVaultUrl(e.target.value)}
                          placeholder="URL (optional)"
                          className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 text-[12px] text-text outline-none focus:border-lst"
                        />
                        <input
                          value={vaultNotes}
                          onChange={(e) => setVaultNotes(e.target.value)}
                          placeholder="Notes (optional)"
                          className="rounded-lg border border-subtle bg-raised px-2.5 py-1.5 text-[12px] text-text outline-none focus:border-lst sm:col-span-2"
                        />
                        <div className="flex items-center justify-between sm:col-span-2">
                          <span className="font-mono text-[10.5px] text-faint">Encrypted locally via Windows DPAPI</span>
                          <button
                            type="submit"
                            disabled={!vaultLabel.trim() || vaultBusy}
                            className="kl-btn-press rounded-lg bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                          >
                            {vaultBusy ? 'Saving…' : 'Save Entry'}
                          </button>
                        </div>
                      </form>

                      {vaultMsg && (
                        <div className={`rounded-xl px-3 py-2 text-[12px] ${vaultMsg.ok ? 'bg-ok/15 text-ok' : 'bg-dng/15 text-dng'}`}>
                          {vaultMsg.text}
                        </div>
                      )}

                      {vaultEntries.length === 0 ? (
                        <p className="m-0 text-[12.5px] text-mut">No entries stored in your encrypted vault yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {vaultEntries.map((entry) => {
                            const revealed = revealedVault[entry.label]
                            return (
                              <div key={entry.label} className="surface-soft rounded-xl px-3.5 py-2.5 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[13px] font-medium text-text">{entry.label}</span>
                                      {entry.username && (
                                        <span className="font-mono text-[11.5px] text-mut">{entry.username}</span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap gap-2 font-mono text-[10.5px] text-faint">
                                      {entry.url && <span className="truncate">{entry.url}</span>}
                                      {entry.updatedAt && <span>Updated {entry.updatedAt}</span>}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {revealed ? (
                                      <button
                                        type="button"
                                        onClick={() => setRevealedVault((prev) => {
                                          const next = { ...prev }
                                          delete next[entry.label]
                                          return next
                                        })}
                                        className="rounded-lg bg-overlay px-2.5 py-1 text-[11px] font-medium text-t2 hover:text-text"
                                      >
                                        Hide
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={vaultBusy}
                                        onClick={() => void revealAndCopyVault(entry.label)}
                                        className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-overlay px-2.5 py-1 text-[11px] font-medium text-text hover:bg-float disabled:opacity-45"
                                      >
                                        <KeyRound size={11} /> Reveal &amp; Copy
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={vaultBusy}
                                      onClick={() => void deleteVaultEntry(entry.label)}
                                      className="rounded-lg bg-dng/15 px-2.5 py-1 text-[11px] font-medium text-dng hover:bg-dng/25 disabled:opacity-45"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>

                                {revealed && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-inset/80 px-3 py-1.5 font-mono text-[12px] text-text">
                                    <span className="truncate">{revealed.password || '(empty)'}</span>
                                    {revealed.password && (
                                      <button
                                        type="button"
                                        onClick={() => copyText(revealed.password, `vault:${entry.label}`)}
                                        className="inline-flex shrink-0 items-center gap-1 rounded bg-overlay px-2 py-0.5 text-[10.5px] text-t2 hover:text-text"
                                      >
                                        {copiedKey === `vault:${entry.label}` ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
                                        {copiedKey === `vault:${entry.label}` ? 'Copied' : 'Copy'}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* 6B. Compact Cyber & Network Toolkit */}
                <section className="glass-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wrench size={15} className="text-dusk" />
                      <span className="text-[14px] font-medium text-text">Cyber &amp; Network Toolkit</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {([
                        { id: 'hash', label: 'Hash' },
                        { id: 'dns', label: 'DNS' },
                        { id: 'headers', label: 'SSL / Headers' },
                        { id: 'codec', label: 'Encode / Decode' },
                        { id: 'password', label: 'Password Audit' },
                      ] as const).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => { play('tick'); setCyberMode(m.id) }}
                          className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                            cyberMode === m.id ? 'bg-fil font-medium text-on-fil' : 'bg-overlay text-mut hover:text-text'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {cyberMode === 'hash' && (
                    <form onSubmit={(e) => void runHashTool(e)} className="space-y-2.5">
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={hashInput}
                          onChange={(e) => setHashInput(e.target.value)}
                          placeholder="Plaintext string to digest…"
                          className="min-w-[200px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst"
                        />
                        <select
                          value={hashAlgo}
                          onChange={(e) => setHashAlgo(e.target.value)}
                          aria-label="Hash algorithm"
                          className="rounded-xl border border-subtle bg-raised px-2.5 py-1.5 font-mono text-[12px] text-text outline-none"
                        >
                          {['sha256', 'sha512', 'sha1', 'md5', 'ntlm', 'sha3-256'].map((a) => (
                            <option key={a} value={a}>{a.toUpperCase()}</option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={!hashInput || cyberBusy}
                          className="kl-btn-press inline-flex items-center gap-1 rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                        >
                          <Hash size={12} /> Digest
                        </button>
                      </div>
                      {hashOut && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-inset/75 px-3 py-2 font-mono text-[11.5px]">
                          {hashOut.error ? (
                            <span className="text-dng">{hashOut.error}</span>
                          ) : (
                            <>
                              <span className="break-all text-t2">{hashOut.hash}</span>
                              {hashOut.hash && (
                                <button
                                  type="button"
                                  onClick={() => copyText(hashOut.hash!, 'cyber:hash')}
                                  className="shrink-0 rounded bg-overlay px-2 py-0.5 text-[10.5px] text-t2 hover:text-text"
                                >
                                  {copiedKey === 'cyber:hash' ? 'Copied' : 'Copy'}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </form>
                  )}

                  {cyberMode === 'dns' && (
                    <form onSubmit={(e) => void runDnsTool(e)} className="space-y-2.5">
                      <div className="flex gap-2">
                        <input
                          value={dnsInput}
                          onChange={(e) => setDnsInput(e.target.value)}
                          placeholder="Hostname (e.g. github.com)"
                          className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12.5px] text-text outline-none focus:border-lst"
                        />
                        <button
                          type="submit"
                          disabled={!dnsInput.trim() || cyberBusy}
                          className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                        >
                          Resolve A Record
                        </button>
                      </div>
                      {dnsOut && (
                        <div className="rounded-xl bg-inset/75 px-3 py-2 font-mono text-[12px]">
                          {dnsOut.error ? (
                            <span className="text-dng">{dnsOut.error}</span>
                          ) : (
                            <span className="text-ok">{dnsOut.host} → {dnsOut.ip}</span>
                          )}
                        </div>
                      )}
                    </form>
                  )}

                  {cyberMode === 'headers' && (
                    <form onSubmit={(e) => void runHeadersTool(e)} className="space-y-2.5">
                      <div className="flex gap-2">
                        <input
                          value={headersInput}
                          onChange={(e) => setHeadersInput(e.target.value)}
                          placeholder="https://example.com"
                          className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12.5px] text-text outline-none focus:border-lst"
                        />
                        <button
                          type="submit"
                          disabled={!headersInput.trim() || cyberBusy}
                          className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                        >
                          {cyberBusy ? 'Checking…' : 'Check Headers'}
                        </button>
                      </div>
                      {headersOut && (
                        <div className="space-y-2 rounded-xl bg-inset/75 p-3 text-[11.5px]">
                          {headersOut.error ? (
                            <span className="text-dng">{headersOut.error}</span>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-2 font-mono">
                                <span className="rounded-full bg-ok/15 px-2 py-0.5 text-ok">HTTP {headersOut.status}</span>
                                <span className="truncate text-mut">{headersOut.url}</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {SECURITY_HEADERS.map((h) => {
                                  const present = Object.keys(headersOut.headers ?? {}).some((k) => k.toLowerCase() === h)
                                  return (
                                    <span
                                      key={h}
                                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                                        present ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn'
                                      }`}
                                    >
                                      {present ? '✓' : '✕'} {h}
                                    </span>
                                  )
                                })}
                              </div>
                              {headersOut.headers && (
                                <div className="max-h-36 overflow-auto rounded-lg bg-void/50 p-2 font-mono text-[10.5px] text-mut">
                                  {Object.entries(headersOut.headers).map(([k, v]) => (
                                    <div key={k}><span className="text-t2">{k}:</span> {v}</div>
                                  ))}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </form>
                  )}

                  {cyberMode === 'codec' && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={codecInput}
                          onChange={(e) => setCodecInput(e.target.value)}
                          placeholder="Text or encoded payload…"
                          className="min-w-[200px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
                        />
                        <select
                          value={codecFmt}
                          onChange={(e) => setCodecFmt(e.target.value)}
                          aria-label="Codec format"
                          className="rounded-xl border border-subtle bg-raised px-2.5 py-1.5 font-mono text-[12px] text-text outline-none"
                        >
                          {['base64', 'hex', 'url', 'rot13', 'binary', 'base32', 'morse'].map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!codecInput || cyberBusy}
                          onClick={() => void runCodecTool('encode')}
                          className="kl-btn-press rounded-xl bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                        >
                          Encode
                        </button>
                        <button
                          type="button"
                          disabled={!codecInput || cyberBusy}
                          onClick={() => void runCodecTool('decode')}
                          className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] font-medium text-text hover:bg-float disabled:opacity-40"
                        >
                          Decode
                        </button>
                      </div>
                      {codecOut && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-inset/75 px-3 py-2 font-mono text-[11.5px]">
                          {codecOut.error ? (
                            <span className="text-dng">{codecOut.error}</span>
                          ) : (
                            <>
                              <span className="break-all text-t2">{codecOut.out}</span>
                              {codecOut.out && (
                                <button
                                  type="button"
                                  onClick={() => copyText(codecOut.out!, 'cyber:codec')}
                                  className="shrink-0 rounded bg-overlay px-2 py-0.5 text-[10.5px] text-t2 hover:text-text"
                                >
                                  {copiedKey === 'cyber:codec' ? 'Copied' : 'Copy'}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {cyberMode === 'password' && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap gap-2">
                        <div className="relative min-w-[200px] flex-1">
                          <input
                            type={pwAuditVisible ? 'text' : 'password'}
                            value={pwAuditInput}
                            onChange={(e) => setPwAuditInput(e.target.value)}
                            placeholder="Test password locally (never leaves this PC)…"
                            className="w-full rounded-xl border border-subtle bg-raised px-3 py-1.5 pr-9 font-mono text-[12px] text-text outline-none focus:border-lst"
                          />
                          <button
                            type="button"
                            onClick={() => setPwAuditVisible((v) => !v)}
                            aria-label={pwAuditVisible ? 'Hide password' : 'Show password'}
                            className="absolute top-1/2 right-2.5 -translate-y-1/2 text-mut hover:text-text"
                          >
                            {pwAuditVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const pw = generateStrongPassword(20)
                            setPwAuditInput(pw)
                            setPwAuditVisible(true)
                            copyText(pw, 'cyber:pwgen')
                          }}
                          className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] font-medium text-text hover:bg-float"
                        >
                          {copiedKey === 'cyber:pwgen' ? 'Generated & Copied' : 'Generate Strong'}
                        </button>
                      </div>

                      {pwAuditInput && (
                        <div className="space-y-2 rounded-xl bg-inset/75 p-3 text-[11.5px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] uppercase ${riskBadgeClass(pwAuditReport.strength)}`}>
                              Strength: {pwAuditReport.strength}
                            </span>
                            <span className="font-mono text-mut">~{pwAuditReport.entropyBits} bits entropy</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {pwAuditReport.checks.map((c) => (
                              <span
                                key={c.label}
                                className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                                  c.pass ? 'bg-ok/15 text-ok' : 'bg-overlay text-mut'
                                }`}
                              >
                                {c.pass ? '✓' : '·'} {c.label}
                              </span>
                            ))}
                          </div>
                          {!!pwAuditReport.warnings.length && (
                            <p className="m-0 text-warn">{pwAuditReport.warnings.join(' ')}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

interface LinkReport {
  risk?: string
  summary?: string
  findings?: Array<{ severity: string; title: string; detail: string }>
  error?: string
  score?: number | null
  finalUrl?: string
  redirects?: string[]
  domainAgeDays?: number | null
  official?: string | null
}

const LINK_VERDICT: Record<string, { label: string; tone: string; bar: string }> = {
  safe: { label: 'No warning signs', tone: 'text-ok', bar: 'bg-ok' },
  caution: { label: 'Be careful', tone: 'text-warn', bar: 'bg-warn' },
  unsafe: { label: "Don't open this", tone: 'text-dng', bar: 'bg-dng' },
  unknown: { label: "Couldn't check", tone: 'text-mut', bar: 'bg-mut' },
}
const SEV_TONE: Record<string, string> = { CRITICAL: 'text-dng', HIGH: 'text-dng', MEDIUM: 'text-warn', LOW: 'text-t2', INFO: 'text-faint' }

/** The result of a link check: verdict, risk score, where the link really lands, and why. */
function LinkReportView({ r }: { r: LinkReport }) {
  if (r.error) return <p className="mt-3 rounded-xl border border-subtle bg-inset/70 p-3 text-[12.5px] text-dng">{r.error}</p>
  const v = LINK_VERDICT[r.risk || ''] ?? LINK_VERDICT.unknown
  const score = typeof r.score === 'number' ? r.score : null
  const age = typeof r.domainAgeDays === 'number' ? r.domainAgeDays : null
  const findings = (r.findings ?? []).filter((f) => f.severity !== 'INFO' || /domain|goes somewhere|shortened|password/i.test(f.title))
  const notes = (r.findings ?? []).filter((f) => !findings.includes(f))
  return (
    <div className="mt-3 rounded-xl border border-subtle bg-inset/70 p-3.5">
      <div className="flex items-center gap-2">
        {r.risk === 'safe' ? <Lock size={15} className={v.tone} /> : <AlertTriangle size={15} className={v.tone} />}
        <span className={`text-[14px] font-semibold ${v.tone}`}>{v.label}</span>
        {score !== null && <span className="ml-auto font-mono text-[11px] text-mut">risk {score}/100</span>}
      </div>
      {score !== null && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" role="meter" aria-label="Risk score" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
          <div className={`h-full rounded-full ${v.bar}`} style={{ width: `${Math.max(4, score)}%` }} />
        </div>
      )}
      <p className="m-0 mt-2 text-[12.5px] text-t2">{r.summary}</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
        {r.finalUrl && (<><dt className="text-faint">Lands on</dt><dd className="m-0 truncate font-mono text-t2" title={r.finalUrl}>{r.finalUrl}</dd></>)}
        {!!r.redirects?.length && (<><dt className="text-faint">Redirects</dt><dd className="m-0 text-t2">{r.redirects.length}</dd></>)}
        {age !== null && (<><dt className="text-faint">Domain age</dt><dd className={`m-0 ${age < 90 ? 'text-warn' : 'text-t2'}`}>{age < 365 ? `${age} days` : `${Math.floor(age / 365)} years`}</dd></>)}
        {r.official && (<><dt className="text-faint">Owner</dt><dd className="m-0 text-ok">The real {r.official.charAt(0).toUpperCase() + r.official.slice(1)} site</dd></>)}
      </dl>
      {findings.length > 0 && (
        <ul className="m-0 mt-3 list-none space-y-1.5 p-0">
          {findings.map((f, i) => (
            <li key={i} className="text-[12.5px] leading-snug">
              <span className={`font-medium ${SEV_TONE[f.severity] ?? 'text-t2'}`}>{f.title}.</span> <span className="text-mut">{f.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <details className="mt-2 text-[11.5px] text-faint">
          <summary className="cursor-pointer">{notes.length} note{notes.length === 1 ? '' : 's'} for the site's owner</summary>
          <ul className="m-0 mt-1 space-y-1 pl-4">{notes.map((f, i) => <li key={i}>{f.title}: {f.detail}</li>)}</ul>
        </details>
      )}
    </div>
  )
}
