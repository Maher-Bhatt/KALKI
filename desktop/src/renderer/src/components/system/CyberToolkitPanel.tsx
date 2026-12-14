import { useEffect, useState, type FormEvent } from 'react'
import { Copy, ExternalLink, Eye, EyeOff, Globe, Hash, Lock, Plus, Search, ShieldAlert, Wrench, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import {
  SECURITY_HEADERS,
  auditPasswordLocal,
  generateStrongPassword,
  riskBadgeClass,
} from './systemHelpers'

interface HeaderMissingItem { header: string; fix?: string }
interface HeaderExposedItem { header: string; value?: string }

interface TlsDetails {
  tls_version?: string
  cipher?: string
  bits?: number | null
  expires_in_days?: number | null
  not_after?: string
  san_count?: number
  sample_sans?: string[]
  error?: string
}

interface PolicyChecks {
  origin?: string
  checks?: Record<string, { status?: number; present?: boolean; error?: string }>
}

interface DnsSummaryResult {
  domain?: string
  records?: Record<string, string[] | { error?: string }>
  findings?: string[]
  error?: string
}

interface SurfaceResult {
  target?: string
  url?: string
  host?: string
  ip?: string | null
  open_ports?: number[]
  port_findings?: Array<{ port: number; service?: string; note?: string; risk?: string }>
  header_findings?: {
    missing?: Array<HeaderMissingItem | string>
    exposed?: Array<HeaderExposedItem | string>
  }
  dns_records?: DnsSummaryResult
  technology?: Array<{ name: string; evidence?: string }>
  policy_files?: PolicyChecks
  tls?: TlsDetails
  subdomains?: { subdomains?: string[]; total_found?: number; error?: string } | null
  score?: number
  grade?: string
  remediation?: Array<string | { priority?: string; action?: string; impact?: string }>
  summary?: string
  blocked?: string
  error?: string
}

const PORT_PRESETS: Array<{ label: string; ports: string }> = [
  { label: 'Web', ports: '80,443,8080,8443' },
  { label: 'Local Dev', ports: '3000,5050,5173,8000,8080' },
  { label: 'DB & Cache', ports: '1433,3306,5432,6379,27017' },
  { label: 'Core Services', ports: '21,22,25,53,80,443,445,3389' },
]

interface CveResult {
  cve_id?: string
  description?: string
  cvss_score?: number | null
  severity?: string | null
  published?: string
  modified?: string
  references?: string[]
  error?: string
}

export function CyberToolkitPanel({
  copiedKey,
  copyText,
}: {
  copiedKey: string | null
  copyText: (text: string, key: string) => void
}) {
  const [cyberMode, setCyberMode] = useState<'hash' | 'dns' | 'headers' | 'surface' | 'cve' | 'codec' | 'password'>('hash')
  const [hashInput, setHashInput] = useState('')
  const [hashAlgo, setHashAlgo] = useState('sha256')
  const [hashOut, setHashOut] = useState<{
    hash?: string
    algo?: string
    guesses?: string[]
    cracked?: { password?: string; algo?: string; tried?: number; result?: string; hint?: string; error?: string }
    error?: string
  } | null>(null)
  const [dnsInput, setDnsInput] = useState('')
  const [dnsOut, setDnsOut] = useState<{ host?: string; ip?: string; summary?: DnsSummaryResult; error?: string } | null>(null)
  const [headersInput, setHeadersInput] = useState('')
  const [headersOut, setHeadersOut] = useState<{
    url?: string
    status?: number
    headers?: Record<string, string>
    header_findings?: { missing?: HeaderMissingItem[]; exposed?: HeaderExposedItem[] }
    tls?: TlsDetails
    policy_files?: PolicyChecks
    error?: string
  } | null>(null)
  const [surfaceTarget, setSurfaceTarget] = useState('http://127.0.0.1')
  const [surfaceIncludeSubs, setSurfaceIncludeSubs] = useState(false)
  const [portListInput, setPortListInput] = useState('')
  const [surfaceOut, setSurfaceOut] = useState<SurfaceResult | null>(null)
  const [portsOut, setPortsOut] = useState<{ host?: string; open?: number[]; blocked?: string; error?: string } | null>(null)
  const [subsOut, setSubsOut] = useState<{ domain?: string; subdomains?: string[]; total_found?: number; source?: string; blocked?: string; error?: string } | null>(null)
  const [dorksOut, setDorksOut] = useState<Array<{ name: string; url: string }> | null>(null)
  const [cveInput, setCveInput] = useState('CVE-2024-3094')
  const [cveOut, setCveOut] = useState<CveResult | null>(null)
  const [labsEnabled, setLabsEnabled] = useState(false)
  const [verifiedDomains, setVerifiedDomains] = useState<string[]>([])
  const [verifyTxtToken, setVerifyTxtToken] = useState('')
  const [domainDraft, setDomainDraft] = useState('')
  const [scopeStatus, setScopeStatus] = useState('')
  const [scopeBusy, setScopeBusy] = useState(false)
  const [codecInput, setCodecInput] = useState('')
  const [codecFmt, setCodecFmt] = useState('base64')
  const [codecOut, setCodecOut] = useState<{ out?: string; error?: string } | null>(null)
  const [pwAuditInput, setPwAuditInput] = useState('')
  const [pwAuditVisible, setPwAuditVisible] = useState(false)
  const [cyberBusy, setCyberBusy] = useState(false)

  useEffect(() => {
    let active = true
    void kalki().get<{ settings?: Record<string, unknown> }>('/api/settings/get').then((r) => {
      if (!active || !r.ok || !r.data?.settings) return
      const s = r.data.settings
      setLabsEnabled(Boolean(s.SECURITY_LABS_ENABLED))
      const rawList = s.VERIFIED_SCAN_DOMAINS
      if (Array.isArray(rawList)) {
        setVerifiedDomains(rawList.map((d) => String(d).trim()).filter(Boolean))
      } else if (typeof rawList === 'string' && rawList.trim()) {
        setVerifiedDomains(rawList.split(',').map((d) => d.trim()).filter(Boolean))
      }
      if (typeof s.VERIFIED_SCAN_TXT_TOKEN === 'string') {
        setVerifyTxtToken(s.VERIFIED_SCAN_TXT_TOKEN)
      }
    })
    return () => { active = false }
  }, [])

  const saveSecurityScope = async (patch: Record<string, unknown>, message: string) => {
    setScopeBusy(true)
    setScopeStatus('')
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/settings/save', patch)
    setScopeBusy(false)
    if (!r.ok || r.data?.ok === false) {
      setScopeStatus(r.data?.error || 'Could not update Security Labs setting.')
      return false
    }
    if ('SECURITY_LABS_ENABLED' in patch) setLabsEnabled(Boolean(patch.SECURITY_LABS_ENABLED))
    if ('VERIFIED_SCAN_DOMAINS' in patch && Array.isArray(patch.VERIFIED_SCAN_DOMAINS)) {
      setVerifiedDomains(patch.VERIFIED_SCAN_DOMAINS.map((x) => String(x)))
    }
    setScopeStatus(message)
    return true
  }

  const addVerifiedDomain = async (e: FormEvent) => {
    e.preventDefault()
    const dom = domainDraft.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
    if (!dom || scopeBusy) return
    if (verifiedDomains.includes(dom)) {
      setDomainDraft('')
      return
    }
    const next = [...verifiedDomains, dom]
    const ok = await saveSecurityScope({ VERIFIED_SCAN_DOMAINS: next }, `Added ${dom} to verified scan domains`)
    if (ok) setDomainDraft('')
  }

  const removeVerifiedDomain = async (dom: string) => {
    if (scopeBusy) return
    const next = verifiedDomains.filter((d) => d !== dom)
    await saveSecurityScope({ VERIFIED_SCAN_DOMAINS: next }, `Removed ${dom}`)
  }

  const runHashTool = async (e: FormEvent) => {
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

  const runIdentifyHash = async () => {
    if (!hashInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{ ok?: boolean; guesses?: string[]; error?: string }>('/api/cyber/identify', {
      hash: hashInput.trim(),
    })
    setCyberBusy(false)
    setHashOut(r.ok ? { guesses: r.data?.guesses ?? [] } : { error: 'Hash identification failed.' })
  }

  const runCrackHash = async () => {
    if (!hashInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{
      ok?: boolean
      password?: string
      algo?: string
      tried?: number
      result?: string
      hint?: string
      error?: string
    }>('/api/cyber/crack', { hash: hashInput.trim() })
    setCyberBusy(false)
    setHashOut(r.ok ? { cracked: r.data ?? {} } : { error: 'Dictionary lookup failed.' })
  }

  const runDnsTool = async (e: FormEvent, fullPosture = false) => {
    e.preventDefault()
    if (!dnsInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    if (fullPosture) {
      const r = await kalki().post<DnsSummaryResult & { ok?: boolean }>('/api/cyber/dns-summary', {
        host: dnsInput.trim(),
      })
      setCyberBusy(false)
      setDnsOut(r.ok ? (r.data?.error ? { error: r.data.error } : { host: dnsInput.trim(), summary: r.data }) : { error: 'DNS posture lookup failed.' })
      return
    }
    const r = await kalki().post<{ ok?: boolean; host?: string; ip?: string; error?: string }>('/api/cyber/dns', {
      host: dnsInput.trim(),
    })
    setCyberBusy(false)
    setDnsOut(r.ok ? r.data : { error: 'DNS lookup failed.' })
  }

  const runHeadersTool = async (e: FormEvent) => {
    e.preventDefault()
    if (!headersInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<{
      ok?: boolean
      url?: string
      status?: number
      headers?: Record<string, string>
      header_findings?: { missing?: HeaderMissingItem[]; exposed?: HeaderExposedItem[] }
      tls?: TlsDetails
      policy_files?: PolicyChecks
      error?: string
    }>(
      '/api/cyber/headers',
      { url: headersInput.trim(), detailed: true },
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

  const runSurfaceTool = async () => {
    if (!surfaceTarget.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    setPortsOut(null)
    setSubsOut(null)
    setDorksOut(null)
    const ports = portListInput
      .split(/[,\s]+/)
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 65535)
    const r = await kalki().post<SurfaceResult>('/api/cyber/surface', {
      target: surfaceTarget.trim(),
      includeSubdomains: surfaceIncludeSubs,
      ...(ports.length > 0 ? { ports } : {}),
    })
    setCyberBusy(false)
    setSurfaceOut(r.data ?? (r.ok ? {} : { error: 'Attack surface audit failed.' }))
  }

  const runPortScanTool = async () => {
    if (!surfaceTarget.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    setSurfaceOut(null)
    setSubsOut(null)
    setDorksOut(null)
    const ports = portListInput
      .split(/[,\s]+/)
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 65535)
    const host = surfaceTarget.trim().replace(/^https?:\/\//i, '').split('/')[0]
    const r = await kalki().post<{ ok?: boolean; host?: string; open?: number[]; blocked?: string; error?: string }>(
      '/api/cyber/portscan',
      { host, ...(ports.length > 0 ? { ports } : {}) },
    )
    setCyberBusy(false)
    setPortsOut(r.data ?? (r.ok ? {} : { error: 'Port scan failed.' }))
  }

  const runSubdomainTool = async () => {
    if (!surfaceTarget.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    setSurfaceOut(null)
    setPortsOut(null)
    setDorksOut(null)
    const domain = surfaceTarget.trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0]
    const r = await kalki().post<{ domain?: string; subdomains?: string[]; total_found?: number; source?: string; blocked?: string; error?: string }>(
      '/api/cyber/subdomains',
      { domain, limit: 50 },
    )
    setCyberBusy(false)
    setSubsOut(r.data ?? (r.ok ? {} : { error: 'Subdomain lookup failed.' }))
  }

  const runDorksTool = async () => {
    if (!surfaceTarget.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    setDorksOut(null)
    const domain = surfaceTarget.trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0]
    const r = await kalki().post<{ ok?: boolean; dorks?: Array<{ name: string; url: string }> }>('/api/cyber/dorks', {
      target: domain,
    })
    setCyberBusy(false)
    if (r.ok && Array.isArray(r.data?.dorks)) setDorksOut(r.data.dorks)
  }

  const runCveTool = async (e: FormEvent) => {
    e.preventDefault()
    if (!cveInput.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    const r = await kalki().post<CveResult>('/api/cyber/cve', { id: cveInput.trim() })
    setCyberBusy(false)
    setCveOut(r.data ?? (r.ok ? {} : { error: 'CVE lookup failed.' }))
  }

  const pwAuditReport = auditPasswordLocal(pwAuditInput)

  return (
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
            { id: 'surface', label: 'Domain Audit & Ports' },
            { id: 'cve', label: 'CVE' },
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
              placeholder="Plaintext to hash, or paste a hex digest to identify/test…"
              className="min-w-[220px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst"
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
            <button
              type="button"
              disabled={!hashInput.trim() || cyberBusy}
              onClick={() => void runIdentifyHash()}
              className="kl-btn-press inline-flex items-center gap-1 rounded-xl bg-overlay px-3 py-1.5 text-[12px] text-text hover:bg-float disabled:opacity-40"
            >
              <Search size={12} /> Identify
            </button>
            <button
              type="button"
              disabled={!hashInput.trim() || cyberBusy}
              onClick={() => void runCrackHash()}
              className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] text-t2 hover:text-text disabled:opacity-40"
            >
              Dictionary Check
            </button>
          </div>
          {hashOut && (
            <div className="space-y-1.5 rounded-xl bg-inset/75 px-3 py-2.5 font-mono text-[11.5px]">
              {hashOut.error ? (
                <span className="text-dng">{hashOut.error}</span>
              ) : hashOut.guesses ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-mut">Likely format:</span>
                  {hashOut.guesses.map((g) => (
                    <span key={g} className="rounded-full bg-fil/15 px-2 py-0.5 text-fil">{g}</span>
                  ))}
                </div>
              ) : hashOut.cracked ? (
                hashOut.cracked.password ? (
                  <div className="text-ok">
                    Match ({hashOut.cracked.algo}): <span className="font-semibold text-text">{hashOut.cracked.password}</span>{' '}
                    <span className="text-mut">({hashOut.cracked.tried ?? 0} tested)</span>
                  </div>
                ) : (
                  <div className="text-mut">
                    {hashOut.cracked.error || hashOut.cracked.result || 'No match'}
                    {hashOut.cracked.hint ? ` · ${hashOut.cracked.hint}` : ''}
                  </div>
                )
              ) : (
                <div className="flex items-center justify-between gap-2">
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
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {cyberMode === 'dns' && (
        <form onSubmit={(e) => void runDnsTool(e, true)} className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <input
              value={dnsInput}
              onChange={(e) => setDnsInput(e.target.value)}
              placeholder="Hostname or domain (e.g. github.com)"
              className="min-w-[200px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12.5px] text-text outline-none focus:border-lst"
            />
            <button
              type="button"
              disabled={!dnsInput.trim() || cyberBusy}
              onClick={(e) => void runDnsTool(e, false)}
              className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] text-text hover:bg-float disabled:opacity-40"
            >
              Quick A Record
            </button>
            <button
              type="submit"
              disabled={!dnsInput.trim() || cyberBusy}
              className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
            >
              {cyberBusy ? 'Querying…' : 'Full DNS + Email Posture'}
            </button>
          </div>
          {dnsOut && (
            <div className="space-y-2.5 rounded-xl bg-inset/75 p-3 font-mono text-[11.5px]">
              {dnsOut.error ? (
                <span className="text-dng">{dnsOut.error}</span>
              ) : dnsOut.summary?.records ? (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {Object.entries(dnsOut.summary.records).map(([typ, val]) => {
                      const rows = Array.isArray(val) ? val : []
                      return (
                        <div key={typ} className="rounded-lg bg-void/45 px-2.5 py-2">
                          <div className="text-[10px] uppercase tracking-wider text-fil">{typ}</div>
                          {rows.length > 0 ? (
                            <div className="mt-1 space-y-0.5 text-[11px] text-t2">
                              {rows.slice(0, 4).map((r, i) => (
                                <div key={i} className="truncate" title={r}>{r}</div>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-1 text-[10.5px] text-faint">
                              {!Array.isArray(val) && val?.error ? val.error : 'None'}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {!!dnsOut.summary.findings?.length && (
                    <div className="space-y-1 border-t border-subtle pt-2 font-sans text-[11.5px] text-warn">
                      {dnsOut.summary.findings.map((f, i) => (
                        <div key={i}>• {f}</div>
                      ))}
                    </div>
                  )}
                </>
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
              {cyberBusy ? 'Inspecting…' : 'Inspect TLS & Headers'}
            </button>
          </div>
          {headersOut && (
            <div className="space-y-2.5 rounded-xl bg-inset/75 p-3 text-[11.5px]">
              {headersOut.error ? (
                <span className="text-dng">{headersOut.error}</span>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span className="rounded-full bg-ok/15 px-2 py-0.5 text-ok">HTTP {headersOut.status}</span>
                    {headersOut.tls && !headersOut.tls.error && headersOut.tls.tls_version && (
                      <span className={`rounded-full px-2 py-0.5 ${
                        (headersOut.tls.expires_in_days ?? 99) < 21 ? 'bg-warn/15 text-warn' : 'bg-ok/15 text-ok'
                      }`}>
                        {headersOut.tls.tls_version} · {headersOut.tls.cipher || 'TLS'} · expires in {headersOut.tls.expires_in_days ?? '?'}d
                      </span>
                    )}
                    <span className="truncate text-mut">{headersOut.url}</span>
                  </div>
                  {headersOut.tls?.error && (
                    <div className="font-mono text-[11px] text-warn">TLS check: {headersOut.tls.error}</div>
                  )}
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
                  {!!headersOut.header_findings?.exposed?.length && (
                    <div className="space-y-0.5 text-[11px] text-warn">
                      {headersOut.header_findings.exposed.map((ex, i) => (
                        <div key={i} className="font-mono">Exposed {ex.header}: {ex.value}</div>
                      ))}
                    </div>
                  )}
                  {!!headersOut.header_findings?.missing?.length && (
                    <div className="space-y-0.5 text-[11px] text-mut">
                      {headersOut.header_findings.missing.slice(0, 4).map((m, i) => (
                        <div key={i}>• <span className="font-mono text-t2">{m.header}</span>: {m.fix}</div>
                      ))}
                    </div>
                  )}
                  {headersOut.policy_files?.checks && (
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                      {Object.entries(headersOut.policy_files.checks).map(([path, info]) => (
                        <span key={path} className={`rounded px-2 py-0.5 ${info.present ? 'bg-ok/15 text-ok' : 'bg-overlay text-faint'}`}>
                          {path}: {info.present ? `HTTP ${info.status ?? 200}` : 'absent'}
                        </span>
                      ))}
                    </div>
                  )}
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

      {cyberMode === 'surface' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-line bg-inset/70 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12px] font-medium text-text">
                <Globe size={13} className="text-fil" />
                <span>Authorized Domain Protection &amp; Security Labs</span>
              </div>
              <button
                type="button"
                disabled={scopeBusy}
                onClick={() => void saveSecurityScope(
                  { SECURITY_LABS_ENABLED: !labsEnabled },
                  !labsEnabled ? 'Security Labs active scanning enabled' : 'Security Labs active scanning disabled',
                )}
                className={`rounded-full px-3 py-1 font-mono text-[10.5px] uppercase tracking-wider transition-colors ${
                  labsEnabled ? 'bg-ok/15 text-ok border border-ok/30' : 'bg-overlay text-mut border border-subtle'
                }`}
              >
                {labsEnabled ? 'Security Labs: ON' : 'Security Labs: OFF'}
              </button>
            </div>
            <p className="m-0 text-[11.5px] text-mut leading-5">
              Loopback targets (`localhost`, `127.0.0.1`) always work. External domain audits and port scans require Security Labs ON plus domain ownership verification in your allowlist or DNS TXT <code className="font-mono text-t2">_kalki-verify.&lt;host&gt;</code>.
            </p>
            <form onSubmit={(e) => void addVerifiedDomain(e)} className="flex flex-wrap gap-2">
              <input
                value={domainDraft}
                onChange={(e) => setDomainDraft(e.target.value)}
                placeholder="Add owned domain (e.g. getkalki.xyz or *.staging.local)"
                className="min-w-[210px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
              />
              <button
                type="submit"
                disabled={!domainDraft.trim() || scopeBusy}
                className="kl-btn-press inline-flex items-center gap-1 rounded-xl bg-overlay px-3 py-1.5 text-[12px] text-text hover:bg-float disabled:opacity-40"
              >
                <Plus size={12} /> Add Domain
              </button>
            </form>
            {verifiedDomains.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {verifiedDomains.map((dom) => (
                  <span key={dom} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 py-0.5 font-mono text-[11px] text-t2">
                    {dom}
                    <button
                      type="button"
                      onClick={() => void removeVerifiedDomain(dom)}
                      aria-label={`Remove ${dom}`}
                      className="text-faint hover:text-dng"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {verifyTxtToken && (
              <div className="text-[11px] font-mono text-faint">
                DNS TXT record value: <span className="text-t2">{verifyTxtToken}</span>
              </div>
            )}
            {scopeStatus && <div className="text-[11.5px] text-fil">{scopeStatus}</div>}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              value={surfaceTarget}
              onChange={(e) => setSurfaceTarget(e.target.value)}
              placeholder="Target host or URL (e.g. http://127.0.0.1 or getkalki.xyz)"
              className="min-w-[220px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12.5px] text-text outline-none focus:border-lst"
            />
            <input
              value={portListInput}
              onChange={(e) => setPortListInput(e.target.value)}
              placeholder="Ports (optional, e.g. 22,80,443)"
              className="w-[200px] rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-mono text-faint">Presets:</span>
            {PORT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => { play('tick'); setPortListInput(preset.ports) }}
                className="rounded-full border border-subtle bg-raised px-2.5 py-0.5 text-t2 hover:border-lst hover:text-text"
              >
                {preset.label}
              </button>
            ))}
            {portListInput && (
              <button
                type="button"
                onClick={() => setPortListInput('')}
                className="rounded-full px-2 py-0.5 text-faint hover:text-text"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[12px] text-t2">
              <input
                type="checkbox"
                checked={surfaceIncludeSubs}
                onChange={(e) => setSurfaceIncludeSubs(e.target.checked)}
                className="accent-[var(--color-fil)]"
              />
              <span>Include passive subdomains (CT logs)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!surfaceTarget.trim() || cyberBusy}
                onClick={() => void runSurfaceTool()}
                className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
              >
                {cyberBusy ? 'Auditing…' : 'Run Surface Audit'}
              </button>
              <button
                type="button"
                disabled={!surfaceTarget.trim() || cyberBusy}
                onClick={() => void runPortScanTool()}
                className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] font-medium text-text hover:bg-float disabled:opacity-40"
              >
                Port Scan
              </button>
              <button
                type="button"
                disabled={!surfaceTarget.trim() || cyberBusy}
                onClick={() => void runSubdomainTool()}
                className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] font-medium text-text hover:bg-float disabled:opacity-40"
              >
                Subdomains
              </button>
              <button
                type="button"
                disabled={!surfaceTarget.trim() || cyberBusy}
                onClick={() => void runDorksTool()}
                className="kl-btn-press rounded-xl bg-overlay px-3 py-1.5 text-[12px] font-medium text-t2 hover:bg-float hover:text-text disabled:opacity-40"
              >
                GitHub Leak Dorks
              </button>
            </div>
          </div>

          {surfaceOut && (
            <div className="space-y-2.5 rounded-xl bg-inset/75 p-3 text-[12px]">
              {surfaceOut.error ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-dng">
                    <ShieldAlert size={13} /> {surfaceOut.blocked === 'unverified_target' ? 'Target Verification Required' : 'Audit Blocked'}
                  </div>
                  <p className="m-0 text-[11.5px] text-mut">{surfaceOut.error}</p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono text-t2">
                      {surfaceOut.host} {surfaceOut.ip ? `(${surfaceOut.ip})` : ''}
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="rounded-full bg-fil/15 px-2.5 py-0.5 text-fil">
                        Score {surfaceOut.score ?? '—'}/100 ({surfaceOut.grade ?? '—'})
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(JSON.stringify(surfaceOut, null, 2), 'cyber:surface')}
                        className="inline-flex items-center gap-1 rounded-full bg-overlay px-2.5 py-0.5 text-[10.5px] text-t2 hover:text-text"
                      >
                        <Copy size={10} /> {copiedKey === 'cyber:surface' ? 'Copied JSON' : 'Copy JSON'}
                      </button>
                    </div>
                  </div>
                  {surfaceOut.tls && !surfaceOut.tls.error && surfaceOut.tls.tls_version && (
                    <div className="font-mono text-[11px] text-ok">
                      TLS {surfaceOut.tls.tls_version} · cert expires in {surfaceOut.tls.expires_in_days ?? '?'}d
                    </div>
                  )}
                  <div className="text-[11.5px] text-t2">
                    Open ports:{' '}
                    <span className="font-mono text-text">
                      {surfaceOut.open_ports?.length ? surfaceOut.open_ports.join(', ') : 'None detected'}
                    </span>
                  </div>
                  {!!surfaceOut.port_findings?.length && (
                    <div className="space-y-0.5 rounded-lg bg-dng/10 px-2.5 py-1.5 text-[11px] text-dng">
                      {surfaceOut.port_findings.map((pf) => (
                        <div key={pf.port}>
                          <span className="font-mono font-semibold">Port {pf.port}:</span> {pf.risk || pf.note}
                        </div>
                      ))}
                    </div>
                  )}
                  {!!surfaceOut.technology?.length && (
                    <div className="flex flex-wrap gap-1.5">
                      {surfaceOut.technology.map((t) => (
                        <span key={t.name} className="rounded-full bg-raised px-2 py-0.5 font-mono text-[10px] text-t2">
                          {t.name}
                        </span>
                      ))}
                    </div>
                  )}
                  {!!surfaceOut.header_findings?.missing?.length && (
                    <div className="flex flex-wrap gap-1.5">
                      {surfaceOut.header_findings.missing.map((item, idx) => {
                        const headerName = typeof item === 'string' ? item : item.header
                        const fix = typeof item === 'string' ? undefined : item.fix
                        return (
                          <span
                            key={`${headerName}-${idx}`}
                            title={fix}
                            className="rounded-full bg-warn/15 px-2 py-0.5 font-mono text-[10px] text-warn"
                          >
                            Missing: {headerName}
                          </span>
                        )
                      })}
                    </div>
                  )}
                  {!!surfaceOut.remediation?.length && (
                    <div className="space-y-1 border-t border-subtle pt-2">
                      {surfaceOut.remediation.slice(0, 6).map((item, idx) => {
                        if (typeof item === 'string') {
                          return (
                            <div key={idx} className="text-[11px] text-mut">
                              • {item}
                            </div>
                          )
                        }
                        return (
                          <div key={idx} className="text-[11px] text-mut">
                            {item.priority ? <span className="font-mono text-fil">[{item.priority}] </span> : null}
                            {item.action}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {dorksOut && (
            <div className="space-y-2 rounded-xl bg-inset/75 p-3 text-[11.5px]">
              <div className="font-medium text-text">Defensive GitHub Secret-Leak Queries</div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {dorksOut.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => void kalki().openExternal?.(d.url)}
                    className="inline-flex items-center justify-between gap-1.5 rounded-lg bg-raised px-2.5 py-1.5 text-left text-[11px] text-t2 hover:bg-float hover:text-text"
                  >
                    <span className="truncate">{d.name}</span>
                    <ExternalLink size={10} className="shrink-0 text-fil" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {portsOut && (
            <div className="rounded-xl bg-inset/75 p-3 font-mono text-[12px]">
              {portsOut.error ? (
                <span className="text-dng">{portsOut.error}</span>
              ) : (
                <span className="text-t2">
                  {portsOut.host} open ports:{' '}
                  <span className="text-ok">{portsOut.open?.length ? portsOut.open.join(', ') : 'None open in probed range'}</span>
                </span>
              )}
            </div>
          )}

          {subsOut && (
            <div className="space-y-1.5 rounded-xl bg-inset/75 p-3 font-mono text-[11.5px]">
              {subsOut.error ? (
                <span className="text-dng">{subsOut.error}</span>
              ) : (
                <>
                  <div className="text-t2">{subsOut.domain}: {subsOut.total_found ?? 0} subdomain(s) ({subsOut.source})</div>
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-auto">
                    {(subsOut.subdomains ?? []).map((s) => (
                      <span key={s} className="rounded bg-raised px-2 py-0.5 text-[10.5px] text-mut">{s}</span>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {cyberMode === 'cve' && (
        <form onSubmit={(e) => void runCveTool(e)} className="space-y-2.5">
          <div className="flex gap-2">
            <input
              value={cveInput}
              onChange={(e) => setCveInput(e.target.value)}
              placeholder="CVE-2024-3094"
              className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12.5px] text-text outline-none focus:border-lst"
            />
            <button
              type="submit"
              disabled={!cveInput.trim() || cyberBusy}
              className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
            >
              {cyberBusy ? 'Looking up…' : 'Lookup CVE'}
            </button>
          </div>
          {cveOut && (
            <div className="space-y-2 rounded-xl bg-inset/75 p-3 text-[12px]">
              {cveOut.error ? (
                <span className="text-dng">{cveOut.error}</span>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-text">{cveOut.cve_id}</span>
                    <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-[11px] text-warn">
                      {cveOut.severity || 'N/A'} {cveOut.cvss_score != null ? `· CVSS ${cveOut.cvss_score}` : ''}
                    </span>
                  </div>
                  <p className="m-0 text-[12px] leading-5 text-t2">{cveOut.description}</p>
                  {!!cveOut.references?.length && (
                    <div className="space-y-0.5 font-mono text-[10.5px] text-mut">
                      {cveOut.references.map((ref) => (
                        <div key={ref} className="truncate">{ref}</div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </form>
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

      <div className="flex items-center gap-2 border-t border-subtle pt-2.5 text-[11px] text-faint">
        <Lock size={11} className="shrink-0" />
        <span>Defensive auditing only: exploit &amp; reverse-shell payload generation stays disabled (`403`), and active external scans require verified ownership.</span>
      </div>
    </section>
  )
}
