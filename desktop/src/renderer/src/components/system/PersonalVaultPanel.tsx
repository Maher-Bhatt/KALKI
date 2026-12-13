import { useState, type FormEvent } from 'react'
import { Check, ChevronDown, ChevronUp, Copy, KeyRound, Lock } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import type { VaultEntryDetail, VaultEntryMeta } from './systemHelpers'

export function PersonalVaultPanel({
  vaultEntries,
  refreshOversightAndVault,
  copiedKey,
  copyText,
}: {
  vaultEntries: VaultEntryMeta[]
  refreshOversightAndVault: () => Promise<void>
  copiedKey: string | null
  copyText: (text: string, key: string) => void
}) {
  const [vaultOpen, setVaultOpen] = useState(true)
  const [vaultLabel, setVaultLabel] = useState('')
  const [vaultUser, setVaultUser] = useState('')
  const [vaultPass, setVaultPass] = useState('')
  const [vaultUrl, setVaultUrl] = useState('')
  const [vaultNotes, setVaultNotes] = useState('')
  const [vaultBusy, setVaultBusy] = useState(false)
  const [vaultMsg, setVaultMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [revealedVault, setRevealedVault] = useState<Record<string, VaultEntryDetail>>({})

  const saveVaultEntry = async (e: FormEvent) => {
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

  return (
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
  )
}
