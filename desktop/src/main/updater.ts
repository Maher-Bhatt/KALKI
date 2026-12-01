/** Auto-updates for packaged builds via GitHub Releases (electron-updater). */
import { app } from 'electron'
import { autoUpdater } from 'electron-updater'

let started = false

export function initUpdater(): void {
  if (!app.isPackaged || started) return
  started = true
  try {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('error', (err) => {
      console.info('[updater] check skipped:', err?.message || String(err))
    })
    setTimeout(() => {
      void autoUpdater.checkForUpdatesAndNotify().catch(() => undefined)
    }, 15_000)
  } catch (err) {
    console.info('[updater] unavailable:', (err as Error)?.message || String(err))
  }
}
