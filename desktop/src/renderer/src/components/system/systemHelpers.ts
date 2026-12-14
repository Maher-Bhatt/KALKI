export interface Telemetry {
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

export interface SystemCapabilities {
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

export interface Proc { pid: number; name: string; mem_mb: number; cpu: number }
export interface ApprovalItem { id: string; description: string }

export type ShieldKey = 'download_watcher' | 'process_monitor' | 'clipboard_guard' | 'phishing_shield'

export interface ShieldMonitorState {
  enabled?: boolean
  available?: boolean
  running?: boolean
  interval_seconds?: number
  last_check?: number | null
  last_error?: string | null
}

export interface DefenderStatus {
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

export interface ScanThreatItem {
  filename?: string
  path?: string
  threat_name?: string
  threat_level?: string
  verdict?: string
  findings?: string[]
}

export interface LastScanSummary {
  summary?: string
  timestamp?: number
  duration_ms?: number
  scanned_files?: number
  threats_count?: number
  clean?: boolean
  threats?: ScanThreatItem[]
}

export interface QuarantineItem {
  id: string
  filename: string
  original_path: string
  threat_name: string
  timestamp: number
  size_bytes?: number
  encrypted?: boolean
}

export interface ShieldEventItem {
  id: string
  ts?: number
  kind: string
  title: string
  message: string
  severity: string
}

export interface AvStatus {
  ok?: boolean
  shields?: Partial<Record<ShieldKey, boolean>>
  monitors?: Partial<Record<ShieldKey, ShieldMonitorState>>
  defender?: DefenderStatus
  quarantined_count?: number
  quarantined_items?: QuarantineItem[]
  last_scan?: LastScanSummary | null
  shield_events?: ShieldEventItem[]
  engine_version?: string
  system_protected?: boolean
  protection_state?: 'protected' | 'disabled' | 'unavailable'
  protection_reason?: string
}

export interface FileScanReport {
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

export interface UrlScanReport {
  ok?: boolean
  url?: string
  clean?: boolean
  threat_level?: string
  findings?: string[]
  error?: string
}

export interface ClipboardScanReport {
  clean?: boolean
  findings?: string[]
  crypto_detected?: Record<string, string[]>
  error?: string
}

export interface WifiConnection {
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

export interface WifiProfile {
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

export interface WifiOverview {
  ok?: boolean
  connection?: WifiConnection
  profiles?: WifiProfile[]
  counts?: Record<string, number>
  error?: string
  kind?: string
}

export interface WifiNearbyNetwork {
  ssid: string
  authentication?: string
  encryption?: string
  best_signal?: number | null
  risk?: string
  label?: string
}

export interface WifiImpostor {
  ssid: string
  saved_security: string
  seen_security: string
  message: string
}

export interface WifiAuditEntry {
  ssid: string
  strength: 'weak' | 'fair' | 'strong' | 'unknown'
  reasons?: string[]
}

export interface WatchedSite {
  url: string
  label?: string
}

export interface SiteCheckResult {
  url: string
  host?: string
  up: boolean
  status: number | null
  cert_days: number | null
  error?: string | null
  latency_ms?: number
  checked_at?: number
}

export interface VaultEntryMeta {
  label: string
  username: string
  url: string
  updatedAt?: string
  hasPassword?: boolean
}

export interface VaultEntryDetail {
  label: string
  username: string
  password: string
  unreadable?: boolean
  url?: string
  notes?: string
  saved?: string
}

export interface LinkReport {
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

export const SHIELD_DEFS: Array<{ key: ShieldKey; label: string; desc: string }> = [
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

export const SECURITY_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
]

export function fmtUptime(sec?: number): string {
  if (!sec || sec <= 0) return '–'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export function fmtUnixTime(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return 'Never'
  const d = new Date(ts * 1000)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function fmtUnixDateTime(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '–'
  return new Date(ts * 1000).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function riskBadgeClass(risk?: string): string {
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

export function auditPasswordLocal(pw: string): {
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

export function generateStrongPassword(length = 20): string {
  const pool = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*-_=+'
  const buf = new Uint32Array(length)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => pool[n % pool.length]).join('')
}
