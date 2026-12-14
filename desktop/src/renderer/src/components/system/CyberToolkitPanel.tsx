import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Globe, Hash, Lock, Plus, ShieldAlert, Wrench, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import {
  SECURITY_HEADERS,
  auditPasswordLocal,
  generateStrongPassword,
  riskBadgeClass,
} from './systemHelpers'

interface SurfaceResult {
  target?: string
  url?: string
  host?: string
  ip?: string | null
  open_ports?: number[]
  port_findings?: Array<{ port: number; service?: string; note?: string; risk?: string }>
  header_findings?: { missing?: string[]; exposed?: string[] }
  tls?: { tls_version?: string; expires_in_days?: number; sample_sans?: string[]; error?: string }
  subdomains?: { subdomains?: string[]; total_found?: number; error?: string } | null
  score?: number
  grade?: string
  remediation?: Array<{ priority?: string; action?: string; impact?: string }>
  blocked?: string
  error?: string
}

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
  const [surfaceTarget, setSurfaceTarget] = useState('http://127.0.0.1')
  const [surfaceIncludeSubs, setSurfaceIncludeSubs] = useState(false)
  const [portListInput, setPortListInput] = useState('')
  const [surfaceOut, setSurfaceOut] = useState<SurfaceResult | null>(null)
  const [portsOut, setPortsOut] = useState<{ host?: string; open?: number[]; blocked?: string; error?: string } | null>(null)
  const [subsOut, setSubsOut] = useState<{ domain?: string; subdomains?: string[]; total_found?: number; source?: string; blocked?: string; error?: string } | null>(null)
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

  const runDnsTool = async (e: FormEvent) => {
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

  const runHeadersTool = async (e: FormEvent) => {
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

  const runSurfaceTool = async () => {
    if (!surfaceTarget.trim() || cyberBusy) return
    play('tick')
    setCyberBusy(true)
    setPortsOut(null)
    setSubsOut(null)
    const r = await kalki().post<SurfaceResult>('/api/cyber/surface', {
      target: surfaceTarget.trim(),
      includeSubdomains: surfaceIncludeSubs,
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
    const domain = surfaceTarget.trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0]
    const r = await kalki().post<{ domain?: string; subdomains?: string[]; total_found?: number; source?: string; blocked?: string; error?: string }>(
      '/api/cyber/subdomains',
      { domain, limit: 50 },
    )
    setCyberBusy(false)
    setSubsOut(r.data ?? (r.ok ? {} : { error: 'Subdomain lookup failed.' }))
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
              className="w-[180px] rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
            />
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
                  {!!surfaceOut.header_findings?.missing?.length && (
                    <div className="flex flex-wrap gap-1.5">
                      {surfaceOut.header_findings.missing.map((h) => (
                        <span key={h} className="rounded-full bg-warn/15 px-2 py-0.5 font-mono text-[10px] text-warn">
                          Missing: {h}
                        </span>
                      ))}
                    </div>
                  )}
                  {!!surfaceOut.remediation?.length && (
                    <div className="space-y-1 border-t border-subtle pt-2">
                      {surfaceOut.remediation.slice(0, 4).map((item, idx) => (
                        <div key={idx} className="text-[11px] text-mut">
                          <span className="font-mono text-fil">[{item.priority}]</span> {item.action}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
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
