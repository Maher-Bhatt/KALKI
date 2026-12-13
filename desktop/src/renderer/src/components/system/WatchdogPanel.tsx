import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Globe, Plus, Trash2 } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { LinkReportView } from './SystemPrimitives'
import type { LinkReport, SiteCheckResult, WatchedSite } from './systemHelpers'

export function WatchdogPanel({
  watchedSites,
  setWatchedSites,
  siteChecks,
  setSiteChecks,
  refreshOversightAndVault,
}: {
  watchedSites: WatchedSite[]
  setWatchedSites: Dispatch<SetStateAction<WatchedSite[]>>
  siteChecks: Record<string, SiteCheckResult>
  setSiteChecks: Dispatch<SetStateAction<Record<string, SiteCheckResult>>>
  refreshOversightAndVault: () => Promise<void>
}) {
  const [newSiteUrl, setNewSiteUrl] = useState('')
  const [newSiteLabel, setNewSiteLabel] = useState('')
  const [watchdogBusy, setWatchdogBusy] = useState(false)
  const [checkingSiteUrl, setCheckingSiteUrl] = useState<string | null>(null)
  const [watchdogMsg, setWatchdogMsg] = useState('')
  const [linkInput, setLinkInput] = useState('')
  const [linkChecking, setLinkChecking] = useState(false)
  const [linkReport, setLinkReport] = useState<LinkReport | null>(null)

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

  const addWatchedSite = async (e: FormEvent) => {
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

  return (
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
  )
}
