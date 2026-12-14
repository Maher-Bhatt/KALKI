import { useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction } from 'react'
import { Archive, Download, FolderOpen, LogIn, LogOut, RefreshCw, Upload } from 'lucide-react'
import {
  kalki,
  type AccountState,
  type DiagnosticsState,
  type Prefs,
  type SyncState,
  type UpdateState,
} from '@/lib/bridge'
import { play } from '@/audio/sfx'
import type { Values } from './settingsData'
import { Group, Row, SecretRow, Toggle, syncHint } from './SettingsControls'

export function AccountTab({
  values,
  prefs,
  setPrefs,
  account,
  sync,
  updates,
  setUpdates,
  diagnostics,
  setDiagnostics,
  cacheSize,
  setCacheSize,
  secretStatus,
  keyDrafts,
  setKeyDrafts,
  save,
  saveSecretKey,
  clearSecretKey,
  setPref,
  setProblem,
  flash,
  reloadSettings,
  onOpenIntegrations,
}: {
  values: Values
  prefs: Prefs
  setPrefs: Dispatch<SetStateAction<Prefs | null>>
  account: AccountState
  sync: SyncState
  updates: UpdateState | null
  setUpdates: Dispatch<SetStateAction<UpdateState | null>>
  diagnostics: DiagnosticsState | null
  setDiagnostics: Dispatch<SetStateAction<DiagnosticsState | null>>
  cacheSize: string
  setCacheSize: Dispatch<SetStateAction<string>>
  secretStatus: Record<string, boolean>
  keyDrafts: Record<string, string>
  setKeyDrafts: Dispatch<SetStateAction<Record<string, string>>>
  save: (patch: Values, message?: string) => Promise<boolean>
  saveSecretKey: (key: string, label: string, val: string) => Promise<void>
  clearSecretKey: (key: string, label: string) => Promise<void>
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  setProblem: Dispatch<SetStateAction<string>>
  flash: (text: string) => void
  reloadSettings: () => Promise<void>
  onOpenIntegrations: () => void
}) {
  const backupRef = useRef<HTMLInputElement>(null)
  const fullRestoreRef = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [restorePath, setRestorePath] = useState('')
  const [confirmFullRestore, setConfirmFullRestore] = useState(false)
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const exportBackup = async () => {
    play('tick')
    const r = await kalki().get<Record<string, unknown>>('/api/settings/export')
    const payload = r.ok && r.data && r.data.ok !== false ? r.data : values
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kalki_backup_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    flash('Settings JSON exported (secrets excluded)')
  }

  const importBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setProblem('Backup file must be a JSON object.')
        return
      }
      await save(parsed as Values, 'Settings JSON restored')
      await reloadSettings()
    } catch {
      setProblem('Could not read that backup file.')
    }
  }

  const createFullBackup = async () => {
    play('tick')
    setBackupBusy(true)
    setBackupFeedback(null)
    const r = await kalki().post<{ ok?: boolean; file?: string; error?: string }>('/api/backup/create', {})
    setBackupBusy(false)
    if (r.ok && r.data?.ok) {
      const createdPath = String(r.data.file || '')
      if (createdPath) setRestorePath((cur) => cur || createdPath)
      setBackupFeedback({
        kind: 'ok',
        text: createdPath ? `Full profile backup saved to ${createdPath}` : 'Full profile backup created.',
      })
      flash('Full backup created')
    } else {
      setBackupFeedback({ kind: 'error', text: r.data?.error || 'Could not create full backup.' })
    }
  }

  const restoreFullBackup = async () => {
    const target = restorePath.trim()
    if (!target) {
      setBackupFeedback({ kind: 'error', text: 'Enter or select the path to a KALKI .zip backup first.' })
      return
    }
    play('tick')
    setBackupBusy(true)
    setBackupFeedback(null)
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/backup/restore', { path: target })
    setBackupBusy(false)
    setConfirmFullRestore(false)
    if (r.ok && r.data?.ok) {
      setBackupFeedback({ kind: 'ok', text: r.data.message || 'Full profile backup restored.' })
      flash('Profile restored')
      await reloadSettings()
    } else {
      setBackupFeedback({ kind: 'error', text: r.data?.error || 'Restore failed.' })
    }
  }

  const exportDiagnostics = async () => {
    play('tick')
    const r = await kalki().get<{ bundle?: Record<string, unknown> }>('/api/diagnostics/export')
    if (r.ok && r.data) {
      const payload = r.data.bundle ?? r.data
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kalki-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      flash('Diagnostics exported')
    } else {
      setProblem('Could not export diagnostics bundle.')
    }
  }

  return (
    <div className="kl-content-in">
      <Group title="Connected apps">
        <Row title="Spotify and Google Calendar" hint="Set up music playback and calendar access.">
          <button type="button" className="rounded-lg bg-raised px-3 py-1.5 text-t2" onClick={onOpenIntegrations}>Open integrations</button>
        </Row>
      </Group>
      <Group title="Account & Cloud Sync">
        {account.phase === 'signedIn' ? (
          <Row title={account.user.name}
            hint={`${account.user.email}${account.offline ? ' · offline, using your saved sign-in' : ''} · ${syncHint(sync)}`}>
            <div className="flex items-center gap-2.5">
              {account.user.imageUrl && <img src={account.user.imageUrl} alt="" className="size-9 rounded-full" />}
              <button type="button" disabled={sync.phase === 'syncing'} onClick={() => { play('tick'); void kalki().sync.now() }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
                <RefreshCw size={13} className={sync.phase === 'syncing' ? 'animate-spin' : ''} /> Sync now
              </button>
              <button type="button" onClick={() => void kalki().account.signOut()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                <LogOut size={13} /> Sign out
              </button>
            </div>
          </Row>
        ) : account.phase === 'waiting' ? (
          <Row title="Completing sign-in…" hint="Finish signing in using your browser window.">
            <button type="button" onClick={() => void kalki().account.cancel()}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">Cancel</button>
          </Row>
        ) : (
          <Row
            title="Not signed in"
            hint={account.phase === 'signedOut' && account.error ? account.error : 'Sign in to keep your setup when you move to a new PC.'}
          >
            <button type="button" onClick={() => { play('tick'); void kalki().account.signIn() }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil hover:opacity-90">
              <LogIn size={13} /> Sign in
            </button>
          </Row>
        )}
        <Row title="Sync chats and memories" hint="Sign in to keep encrypted copies of chats and memories in your account for your other PCs.">
          <Toggle label="Sync chats and memories" on={prefs.cloudSync === true}
            onChange={(v) => void kalki().prefs.set({ cloudSync: v }).then(setPrefs)} />
        </Row>
        <SecretRow
          secretKey="CLOUD_SYNC_PASSPHRASE"
          label="Cloud sync passphrase"
          hint="End-to-end encryption passphrase used for cloud sync snapshots."
          isSet={Boolean(secretStatus.CLOUD_SYNC_PASSPHRASE)}
          draft={keyDrafts.CLOUD_SYNC_PASSPHRASE ?? ''}
          placeholder="Enter sync passphrase…"
          onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
          onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
          onClear={(k, lbl) => void clearSecretKey(k, lbl)}
        />
      </Group>

      <Group title="Full Profile Backup & Restore">
        <input
          ref={fullRestoreRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] as (File & { path?: string }) | undefined
            e.target.value = ''
            if (!file) return
            if (file.path) {
              setRestorePath(file.path)
              setBackupFeedback(null)
            } else {
              setBackupFeedback({
                kind: 'error',
                text: `Selected "${file.name}". Paste the full file path below to restore.`,
              })
            }
          }}
        />
        <Row
          title="Create full profile backup (.zip)"
          hint="Archives SQLite database, settings, encrypted vault, usage & productivity into a timestamped zip."
        >
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void createFullBackup()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40"
          >
            <Archive size={13} /> {backupBusy ? 'Working…' : 'Create full backup'}
          </button>
        </Row>
        <div className="rule-b py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] text-text">Restore full profile archive (.zip)</div>
              <div className="mt-0.5 text-[12px] text-mut">Validates the database first and keeps pre-restore copies of replaced files.</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Full backup archive path"
                value={restorePath}
                onChange={(e) => { setRestorePath(e.target.value); setConfirmFullRestore(false) }}
                placeholder="C:\Users\...\backups\kalki_backup_....zip"
                className="w-64 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none placeholder:text-faint focus:border-lst"
              />
              <button
                type="button"
                onClick={() => fullRestoreRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
              >
                <FolderOpen size={13} /> Browse .zip
              </button>
              <button
                type="button"
                disabled={backupBusy || !restorePath.trim()}
                onClick={() => { play('tick'); setConfirmFullRestore(true) }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40"
              >
                <Upload size={13} /> Restore archive
              </button>
            </div>
          </div>
          {confirmFullRestore && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/35 bg-warn/10 px-3.5 py-2.5 text-[12.5px] text-t2">
              <span>Replace local database, settings, and vault with this archive?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmFullRestore(false)}
                  className="rounded-lg bg-raised px-3 py-1 text-[12px] text-t2 hover:bg-overlay"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void restoreFullBackup()}
                  className="rounded-lg bg-warn px-3 py-1 text-[12px] font-semibold text-on-fil hover:opacity-90 disabled:opacity-40"
                >
                  {backupBusy ? 'Restoring…' : 'Confirm Restore'}
                </button>
              </div>
            </div>
          )}
          {backupFeedback && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2 text-[12.5px] break-all ${
                backupFeedback.kind === 'ok'
                  ? 'border-ok/35 bg-ok/10 text-ok'
                  : 'border-dng/35 bg-dng/10 text-dng'
              }`}
            >
              {backupFeedback.text}
            </div>
          )}
        </div>
      </Group>

      <Group title="Settings JSON & Maintenance">
        <input ref={backupRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void importBackup(e)} />
        <Row title="Settings JSON export / import" hint="Export a clean JSON settings snapshot (secrets excluded) or import an earlier JSON file.">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void exportBackup()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
              <Download size={13} /> Export JSON
            </button>
            <button type="button" onClick={() => backupRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
              <Upload size={13} /> Import JSON
            </button>
          </div>
        </Row>
        <Row title="Clear temporary cache" hint={cacheSize ? `Current local cache usage: ${cacheSize}` : 'Remove stale TTS audio and search caches without affecting chats, databases, or keys.'}>
          <button
            type="button"
            onClick={() => {
              play('tick')
              void kalki().post<{ ok?: boolean }>('/api/settings/clear_cache', {}).then((r) => {
                if (r.ok) {
                  setCacheSize('0.00 MB')
                  flash('Cache cleared')
                }
              })
            }}
            className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
          >
            Clear cache
          </button>
        </Row>
        <Row title="Factory reset settings" hint="Clears saved preferences and OAuth tokens on this PC (keeps local chats and memories).">
          <button
            type="button"
            onClick={() => {
              play('tick')
              if (!confirmReset) {
                setConfirmReset(true)
                setTimeout(() => setConfirmReset(false), 3500)
                return
              }
              setConfirmReset(false)
              void kalki().post<{ ok?: boolean }>('/api/settings/reset', {}).then((r) => {
                if (r.ok && r.data?.ok) {
                  flash('Settings reset to defaults')
                  void reloadSettings()
                }
              })
            }}
            className={`rounded-lg px-3 py-1.5 text-[12.5px] transition ${
              confirmReset ? 'bg-dng text-white font-medium' : 'bg-raised text-t2 hover:bg-dng/15 hover:text-dng'
            }`}
          >
            {confirmReset ? 'Click again to confirm reset' : 'Reset defaults'}
          </button>
        </Row>
      </Group>

      <Group title="Updates & Diagnostics">
        <Row
          title={`KALKI Desktop${updates?.currentVersion ? ` v${updates.currentVersion}` : ''}`}
          hint={updates?.detail || 'KALKI checks for updates on its own, downloads them in the background and installs on restart.'}
        >
          <div className="flex items-center gap-2">
            {updates?.phase === 'downloaded' ? (
              <button type="button" onClick={() => { play('tick'); void kalki().updates?.install() }}
                className="rounded-lg bg-fil px-3 py-1.5 text-[12.5px] font-medium text-on-fil hover:opacity-90">
                Restart &amp; install
              </button>
            ) : (
              <button type="button" disabled={updates?.phase === 'checking' || updates?.phase === 'downloading'}
                onClick={() => { play('tick'); void kalki().updates?.check().then(setUpdates) }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
                <RefreshCw size={13} className={updates?.phase === 'checking' || updates?.phase === 'downloading' ? 'animate-spin' : ''} />
                Check for updates
              </button>
            )}
          </div>
        </Row>
        {(updates?.phase === 'downloading' || updates?.phase === 'available') && (
          <div className="px-1 pb-2" role="progressbar" aria-label="Update download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={updates.progress ?? 0}>
            <div className="h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(3, updates.progress ?? 0)}%` }} />
            </div>
          </div>
        )}
        {!!updates?.notes && updates.availableVersion && updates.phase !== 'up-to-date' && (
          <details className="px-1 pb-3 text-[12.5px] text-t2">
            <summary className="cursor-pointer text-mut hover:text-text">What's new in KALKI {updates.availableVersion}</summary>
            <p className="m-0 mt-2 whitespace-pre-line leading-relaxed">{updates.notes}</p>
          </details>
        )}
        <Row
          title="Share redacted crash reports (opt-in)"
          hint="Usernames, paths, emails, and API tokens are scrubbed before saving locally or uploading when enabled."
        >
          <Toggle
            label="Share redacted crash reports"
            on={Boolean(prefs.crashReporting)}
            onChange={(v) => {
              void setPref({ crashReporting: v }, v ? 'Opt-in crash reporting enabled' : 'Crash reporting disabled')
              void kalki().diagnostics?.get().then(setDiagnostics)
            }}
          />
        </Row>
        <Row
          title="Local crash logs"
          hint={`${diagnostics?.localCount ?? 0} redacted report${(diagnostics?.localCount ?? 0) === 1 ? '' : 's'} stored on this PC.`}
        >
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { play('tick'); void kalki().diagnostics?.openFolder() }}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
              Open folder
            </button>
            <button type="button" disabled={!diagnostics?.localCount}
              onClick={() => { play('tick'); void kalki().diagnostics?.clear().then(setDiagnostics) }}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
              Clear
            </button>
          </div>
        </Row>
        <Row
          title="Diagnostics export"
          hint="Download a redacted system, sidecar, and configuration diagnostics bundle (secrets stripped)."
        >
          <button
            type="button"
            onClick={() => void exportDiagnostics()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
          >
            <Download size={13} /> Export diagnostics
          </button>
        </Row>
      </Group>
    </div>
  )
}
