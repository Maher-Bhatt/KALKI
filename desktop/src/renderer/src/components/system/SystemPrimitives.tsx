import { AlertTriangle, Lock } from 'lucide-react'
import type { LinkReport } from './systemHelpers'

export function Sparkline({ data, stroke }: { data: number[]; stroke: string }) {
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

const LINK_VERDICT: Record<string, { label: string; tone: string; bar: string }> = {
  safe: { label: 'No warning signs', tone: 'text-ok', bar: 'bg-ok' },
  caution: { label: 'Be careful', tone: 'text-warn', bar: 'bg-warn' },
  unsafe: { label: "Don't open this", tone: 'text-dng', bar: 'bg-dng' },
  unknown: { label: "Couldn't check", tone: 'text-mut', bar: 'bg-mut' },
}
const SEV_TONE: Record<string, string> = {
  CRITICAL: 'text-dng',
  HIGH: 'text-dng',
  MEDIUM: 'text-warn',
  LOW: 'text-t2',
  INFO: 'text-faint',
}

/** The result of a link check: verdict, risk score, where the link really lands, and why. */
export function LinkReportView({ r }: { r: LinkReport }) {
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
