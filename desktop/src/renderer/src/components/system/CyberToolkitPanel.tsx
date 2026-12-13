import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Hash, Wrench } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import {
  SECURITY_HEADERS,
  auditPasswordLocal,
  generateStrongPassword,
  riskBadgeClass,
} from './systemHelpers'

export function CyberToolkitPanel({
  copiedKey,
  copyText,
}: {
  copiedKey: string | null
  copyText: (text: string, key: string) => void
}) {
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
  )
}
