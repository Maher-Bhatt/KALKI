/** Auto-updates for packaged builds via GitHub Releases (electron-updater). */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import { autoUpdater } from 'electron-updater'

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
}

let started = false
let notify: ((state: UpdateState) => void) | null = null
let beforeQuitHook: (() => void) | null = null
let checkInterval: ReturnType<typeof setInterval> | null = null
let state: UpdateState = {
  phase: app.isPackaged ? 'idle' : 'unavailable',
  currentVersion: app.getVersion(),
  availableVersion: null,
  progress: null,
  detail: app.isPackaged ? '' : 'Updates run in packaged builds',
}

function setState(patch: Partial<UpdateState>): UpdateState {
  state = { ...state, currentVersion: app.getVersion(), ...patch }
  notify?.(state)
  return state
}

export function updateState(): UpdateState {
  return { ...state, currentVersion: app.getVersion() }
}

function isStoreBuild(): boolean {
  if (!app.isPackaged) return false
  if (process.windowsStore) return true
  try {
    return existsSync(join(dirname(process.execPath), 'store_build.txt'))
  } catch {
    return false
  }
}

export function initUpdater(onChange?: (next: UpdateState) => void, beforeQuit?: () => void): void {
  if (onChange) notify = onChange
  if (beforeQuit) beforeQuitHook = beforeQuit
  if (!app.isPackaged || started) return
  if (isStoreBuild()) {
    started = true
    setState({ phase: 'unavailable', progress: null, detail: 'Managed by Microsoft Store' })
    return
  }
  started = true
  try {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    // Allow early-beta / alpha / rc channels to detect subsequent prereleases on GitHub.
    autoUpdater.allowPrerelease = /-(alpha|beta|rc)\b/i.test(app.getVersion())

    autoUpdater.on('checking-for-update', () => {
      setState({ phase: 'checking', progress: null, detail: 'Checking GitHub Releases…' })
    })
    autoUpdater.on('update-available', (info) => {
      setState({
        phase: 'available',
        availableVersion: info?.version ?? null,
        progress: 0,
        detail: `Update v${info?.version ?? ''} available — downloading…`,
      })
    })
    autoUpdater.on('update-not-available', () => {
      setState({ phase: 'up-to-date', availableVersion: null, progress: null, detail: 'Up to date' })
    })
    autoUpdater.on('download-progress', (p) => {
      const pct = Number.isFinite(p?.percent) ? Math.max(0, Math.min(100, Math.round(p.percent))) : null
      setState({
        phase: 'downloading',
        progress: pct,
        detail: pct !== null ? `Downloading update (${pct}%)…` : 'Downloading update…',
      })
    })
    autoUpdater.on('update-downloaded', (info) => {
      setState({
        phase: 'downloaded',
        availableVersion: info?.version ?? state.availableVersion,
        progress: 100,
        detail: `Update v${info?.version ?? state.availableVersion ?? ''} ready — restart to install`,
      })
    })
    autoUpdater.on('error', (err) => {
      const msg = (err?.message || String(err)).slice(0, 160)
      console.info('[updater] check skipped:', msg)
      setState({ phase: 'error', progress: null, detail: msg })
    })

    setTimeout(() => {
      void checkForUpdatesNow()
    }, 15_000)
    if (!checkInterval) {
      checkInterval = setInterval(() => {
        void checkForUpdatesNow()
      }, 6 * 60 * 60 * 1000)
      checkInterval.unref()
    }
  } catch (err) {
    const msg = (err as Error)?.message || String(err)
    console.info('[updater] unavailable:', msg)
    setState({ phase: 'error', detail: msg })
  }
}

export async function checkForUpdatesNow(): Promise<UpdateState> {
  if (!app.isPackaged) {
    return setState({ phase: 'unavailable', detail: 'Updates run only in packaged builds' })
  }
  if (isStoreBuild()) {
    return setState({ phase: 'unavailable', progress: null, detail: 'Updates are delivered by Microsoft Store' })
  }
  try {
    setState({ phase: 'checking', progress: null, detail: 'Checking GitHub Releases…' })
    await autoUpdater.checkForUpdates()
  } catch (err) {
    setState({ phase: 'error', progress: null, detail: ((err as Error)?.message || String(err)).slice(0, 160) })
  }
  return updateState()
}

export function installDownloadedUpdate(): boolean {
  if (!app.isPackaged || state.phase !== 'downloaded') return false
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
