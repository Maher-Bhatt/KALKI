/**
 * Crash-safe reversible Windows Focus Do-Not-Disturb registry management and
 * focus-aware desktop notifications.
 */
import { app, Notification } from 'electron'
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { prefs } from './prefs'

const DND_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings'
const DND_REG_VALUE = 'NOC_GLOBAL_SETTING_TOASTS_ENABLED'
const dndRestoreFile = (): string => join(app.getPath('userData'), 'dnd-restore.json')

interface DndBackup {
  existed: boolean
  value: number | null
  savedAt: number
}

let currentFocusActive = false
let dndAppliedByUs = false
let dndQueue: Promise<void> = Promise.resolve()

function parseDndQueryOutput(stdout: string): { existed: boolean; value: number | null } {
  const m = stdout.match(/NOC_GLOBAL_SETTING_TOASTS_ENABLED\s+REG_DWORD\s+(0x[0-9a-fA-F]+|\d+)/i)
  if (!m) return { existed: false, value: null }
  const val = Number(m[1])
  return Number.isFinite(val) ? { existed: true, value: val } : { existed: false, value: null }
}

function runRegAsync(args: string[]): Promise<{ ok: boolean; stdout: string }> {
  return new Promise((resolve) => {
    execFile('reg.exe', args, { encoding: 'utf8', windowsHide: true }, (err, stdout) => {
      resolve({ ok: !err, stdout: stdout || '' })
    })
  })
}

function writeDndRestoreBackup(backup: DndBackup): void {
  const path = dndRestoreFile()
  const tmp = `${path}.tmp`
  writeFileSync(tmp, JSON.stringify(backup))
  renameSync(tmp, path)
}

function readDndRestoreBackup(): DndBackup | null {
  const path = dndRestoreFile()
  if (!existsSync(path)) return null
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<DndBackup>
    return {
      existed: Boolean(raw.existed),
      value: typeof raw.value === 'number' && Number.isFinite(raw.value) ? raw.value : null,
      savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : Date.now(),
    }
  } catch {
    return null
  }
}

function clearDndRestoreBackup(): void {
  const path = dndRestoreFile()
  if (existsSync(path)) {
    try { unlinkSync(path) } catch { /* noop */ }
  }
}

export function restoreFocusDndSync(): void {
  if (process.platform !== 'win32') return
  const path = dndRestoreFile()
  if (!existsSync(path)) {
    dndAppliedByUs = false
    return
  }
  const backup = readDndRestoreBackup()
  try {
    if (backup && backup.existed && backup.value !== null) {
      execFileSync('reg.exe', ['add', DND_REG_KEY, '/v', DND_REG_VALUE, '/t', 'REG_DWORD', '/d', String(backup.value), '/f'], { windowsHide: true, stdio: 'ignore' })
    } else {
      execFileSync('reg.exe', ['delete', DND_REG_KEY, '/v', DND_REG_VALUE, '/f'], { windowsHide: true, stdio: 'ignore' })
    }
  } catch {
    // Best-effort registry restore; still clear stale marker so we don't loop on unreadable state.
  } finally {
    clearDndRestoreBackup()
    dndAppliedByUs = false
  }
}

export function enableFocusDnd(): void {
  if (process.platform !== 'win32' || prefs().focusDndEnabled === false) return
  dndQueue = dndQueue.then(async () => {
    if (dndAppliedByUs || prefs().focusDndEnabled === false) return
    if (!existsSync(dndRestoreFile())) {
      const q = await runRegAsync(['query', DND_REG_KEY, '/v', DND_REG_VALUE])
      const prev = q.ok ? parseDndQueryOutput(q.stdout) : { existed: false, value: null }
      try {
        writeDndRestoreBackup({ ...prev, savedAt: Date.now() })
      } catch {
        return
      }
    }
    const res = await runRegAsync(['add', DND_REG_KEY, '/v', DND_REG_VALUE, '/t', 'REG_DWORD', '/d', '0', '/f'])
    if (res.ok) dndAppliedByUs = true
  }).catch(() => undefined)
}

export function restoreFocusDnd(): void {
  if (process.platform !== 'win32') return
  dndQueue = dndQueue.then(async () => {
    if (!existsSync(dndRestoreFile()) && !dndAppliedByUs) return
    const backup = readDndRestoreBackup()
    if (backup && backup.existed && backup.value !== null) {
      await runRegAsync(['add', DND_REG_KEY, '/v', DND_REG_VALUE, '/t', 'REG_DWORD', '/d', String(backup.value), '/f'])
    } else if (backup) {
      await runRegAsync(['delete', DND_REG_KEY, '/v', DND_REG_VALUE, '/f'])
    }
    clearDndRestoreBackup()
    dndAppliedByUs = false
  }).catch(() => undefined)
}

export function syncFocusState(focusObj: unknown): void {
  if (!focusObj || typeof focusObj !== 'object') return
  const f = focusObj as { active?: unknown; paused?: unknown }
  const active = Boolean(f.active) && !Boolean(f.paused)
  currentFocusActive = active
  if (active && prefs().focusDndEnabled !== false) enableFocusDnd()
  else restoreFocusDnd()
}

export function isFocusActive(): boolean {
  return currentFocusActive
}

export function showDesktopNotification(title: string, body: string, urgent = false): void {
  if (!urgent && currentFocusActive) return
  if (Notification.isSupported()) {
    new Notification({ title, body }).show()
  }
}
