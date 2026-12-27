/**
 * Auto-updates for packaged builds via getkalki.xyz/updates (`electron-updater` generic provider).
 * Downloads in the background, tells the user once when a version is ready (a Windows notification),
 * installs on restart or quit, and after the restart shows that version's release notes once ("what's new").
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app, Notification } from 'electron'
import { autoUpdater } from 'electron-updater'
import { load } from 'js-yaml'
import { trustedUpdateConfig, friendlyUpdateError, notesToText, whatsNewFor } from './updaterLogic'

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error'
  | 'unavailable'

export interface UpdateState {
  phase: UpdatePhase
  currentVersion: string
  availableVersion: string | null
  progress: number | null
  detail: string
  /** The new version's release notes, as plain text ('' when there are none). */
  notes: string
  /** Set once after an update installed: that version and its notes, until dismissed. */
  whatsNew: { version: string; notes: string } | null
}

let started = false
let publisherConfigured = false
let notify: ((state: UpdateState) => void) | null = null
let beforeQuitHook: (() => void) | null = null
let checkInterval: ReturnType<typeof setInterval> | null = null
let state: UpdateState = {
  phase: app.isPackaged ? 'idle' : 'unavailable',
  currentVersion: app.getVersion(),
  availableVersion: null,
  progress: null,
  detail: app.isPackaged ? '' : 'Updates run in packaged builds',
  notes: '',
  whatsNew: null,
}

const whatsNewFile = (): string => join(app.getPath('userData'), 'whats-new.json')
function readWhatsNew(): unknown {
  try { return JSON.parse(readFileSync(whatsNewFile(), 'utf8')) } catch { return null }
}
function saveWhatsNew(v: object): void {
  try { writeFileSync(whatsNewFile(), JSON.stringify(v), 'utf8') } catch { /* a missing note is fine */ }
}

/** Hide the "what's new" card for good (the user read or closed it). */
export function dismissWhatsNew(): UpdateState {
  const saved = readWhatsNew()
  if (saved && typeof saved === 'object') saveWhatsNew({ ...(saved as object), seen: true })
  return setState({ whatsNew: null })
}

let notifiedVersion = ''
function notifyReady(version: string, onClick: () => void): void {
  if (!version || notifiedVersion === version || !Notification.isSupported()) return
  notifiedVersion = version
  const n = new Notification({
    title: `KALKI ${version} is ready`,
    body: "Restart KALKI when it suits you. It also installs on its own the next time you quit.",
    silent: true,
  })
  n.on('click', onClick)
  n.show()
}

function setState(patch: Partial<UpdateState>): UpdateState {
  state = { ...state, currentVersion: app.getVersion(), ...patch }
  notify?.(state)
  return state
}

export function updateState(): UpdateState {
  return { ...state, currentVersion: app.getVersion() }
}

export function isStoreBuild(): boolean {
  if (!app.isPackaged) return false
  if (process.windowsStore) return true
  try {
    return existsSync(join(dirname(process.execPath), 'store_build.txt'))
  } catch {
    return false
  }
}

let openUpdates: () => void = () => {}

export function initUpdater(onChange?: (next: UpdateState) => void, beforeQuit?: () => void, showUpdates?: () => void): void {
  if (onChange) notify = onChange
  if (beforeQuit) beforeQuitHook = beforeQuit
  if (showUpdates) openUpdates = showUpdates
  if (!started) {
    const wn = whatsNewFor(readWhatsNew(), app.getVersion())
    if (wn) state = { ...state, whatsNew: wn }
  }
  if (!app.isPackaged || started) return
  if (process.platform !== 'win32') {
    started = true
    setState({ phase: 'unavailable', detail: 'Install the latest test package for your platform to update.' })
    return
  }
  if (isStoreBuild()) {
    started = true
    setState({ phase: 'unavailable', progress: null, detail: 'Managed by Microsoft Store' })
    return
  }
  started = true
  try {
    const config = load(readFileSync(join(process.resourcesPath, 'app-update.yml'), 'utf8'))
    if (!trustedUpdateConfig(config)) throw new Error('Missing trusted Windows update publisher')
    autoUpdater.allowDowngrade = false
    publisherConfigured = true
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    // Allow early-beta / alpha / rc channels to detect subsequent prereleases on GitHub.
    autoUpdater.allowPrerelease = /-(alpha|beta|rc)\b/i.test(app.getVersion())

    autoUpdater.on('checking-for-update', () => {
      setState({ phase: 'checking', progress: null, detail: 'Checking for updates…' })
    })
    autoUpdater.on('update-available', (info) => {
      setState({
        phase: 'available',
        availableVersion: info?.version ?? null,
        progress: 0,
        notes: notesToText(info?.releaseNotes),
        detail: `KALKI ${info?.version ?? ''} found. Downloading in the background…`,
      })
    })
    autoUpdater.on('update-not-available', () => {
      setState({ phase: 'up-to-date', availableVersion: null, progress: null, detail: `You're on the latest version.` })
    })
    autoUpdater.on('download-progress', (p) => {
      const pct = Number.isFinite(p?.percent) ? Math.max(0, Math.min(100, Math.round(p.percent))) : null
      setState({
        phase: 'downloading',
        progress: pct,
        detail: pct !== null ? `Downloading the update: ${pct}%` : 'Downloading the update…',
      })
    })
    autoUpdater.on('update-downloaded', (info) => {
      const version = info?.version ?? state.availableVersion ?? ''
      const notes = notesToText(info?.releaseNotes) || state.notes
      setState({
        phase: 'downloaded',
        availableVersion: version || null,
        progress: 100,
        notes,
        detail: `KALKI ${version} is ready. Restart to update, or it installs when you quit.`,
      })
      // Remembered so the next run (the new version) can show what changed, once.
      saveWhatsNew({ version, notes })
      notifyReady(version, openUpdates)
    })
    autoUpdater.on('error', (err) => {
      const msg = (err?.message || String(err)).slice(0, 300)
      console.info('[updater] check skipped:', msg)
      setState({ phase: 'error', progress: null, detail: friendlyUpdateError(msg) })
    })

    setTimeout(() => {
      void checkForUpdatesNow()
    }, 15_000)
    if (!checkInterval) {
      checkInterval = setInterval(() => {
        // Never interrupt a download or a ready update with another check.
        if (state.phase !== 'downloading' && state.phase !== 'downloaded') void checkForUpdatesNow()
      }, 6 * 60 * 60 * 1000)
      checkInterval.unref()
    }
  } catch (err) {
    const msg = (err as Error)?.message || String(err)
    console.info('[updater] unavailable:', msg)
    setState({ phase: 'error', detail: friendlyUpdateError(msg) })
  }
}

export async function checkForUpdatesNow(): Promise<UpdateState> {
  if (!app.isPackaged) {
    return setState({ phase: 'unavailable', detail: 'Updates run only in packaged builds' })
  }
  if (isStoreBuild()) {
    return setState({ phase: 'unavailable', progress: null, detail: 'Updates are delivered by Microsoft Store' })
  }
  if (process.platform !== 'win32') return updateState()
  if (!publisherConfigured) return setState({ phase: 'unavailable', detail: 'Trusted Windows update configuration unavailable.' })
  if (state.phase === 'downloading' || state.phase === 'downloaded') return updateState()
  try {
    setState({ phase: 'checking', progress: null, detail: 'Checking for updates…' })
    await autoUpdater.checkForUpdates()
  } catch (err) {
    const msg = ((err as Error)?.message || String(err)).slice(0, 300)
    console.info('[updater] check failed:', msg)
    setState({ phase: 'error', progress: null, detail: friendlyUpdateError(msg) })
  }
  return updateState()
}

export function installDownloadedUpdate(): boolean {
  if (!app.isPackaged || !publisherConfigured || state.phase !== 'downloaded') return false
  try {
    beforeQuitHook?.()
  } catch {
    /* Never block update installation on cleanup hook errors. */
  }
  setTimeout(() => {
    autoUpdater.quitAndInstall(false, true)
  }, 250)
  return true
}
