import { useState, type Dispatch, type SetStateAction } from 'react'
import { AlertTriangle, Check, Copy, Eye, EyeOff, KeyRound, Radar, Wifi } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import {
  riskBadgeClass,
  type WifiAuditEntry,
  type WifiImpostor,
  type WifiNearbyNetwork,
  type WifiOverview,
} from './systemHelpers'

export function WifiSecurityPanel({
  wifiOverview,
  setWifiOverview,
  copiedKey,
  copyText,
}: {
  wifiOverview: WifiOverview | null
  setWifiOverview: Dispatch<SetStateAction<WifiOverview | null>>
  copiedKey: string | null
  copyText: (text: string, key: string) => void
}) {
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

  return (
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
  )
}
