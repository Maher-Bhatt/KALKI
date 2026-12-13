/**
 * KALKI desktop: the main window, the notch at the top of the screen, the pet on the
 * desktop, a tray icon, and hold-to-talk from anywhere. Closing the window keeps KALKI
 * running in the background with the pet and notch; Quit is in the tray and pet menus.
 */
import {
  app, BrowserWindow, clipboard, globalShortcut, ipcMain, Menu, nativeImage, Notification, powerMonitor, protocol, screen, session, shell, Tray,
  type BrowserWindowConstructorOptions, type WebContents,
} from 'electron'
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join, resolve } from 'node:path'
import { CLOUD_SIGN_IN_REQUIRED, CloudSignInRequired, Sidecar, type SidecarState } from './sidecar'
import { prefs, updatePrefs, type Prefs } from './prefs'
import { cancelCapture, captureNextKey, getHookDiagnostics, hotkeyAvailable, isPrimaryButtonDown, onceLeftMouseUp, setRageCancelEscape, setTalkKey, startHotkey, stopHotkey, watchScreenGuideTarget } from './hotkey'
import { computeGuidePlacement, normalizeBox, resolveTargetDisplay } from './guideOverlay'
import {
  accountState, cancelSignIn, cloudCredentials, deepLinkIn, handleDeepLink, initAccount, onAccountChange, refreshAccount, registerProtocol,
  saveProfile, signOut, startSignIn, type AccountState, type Profile, type User,
} from './account'
import { normalizePlan, type Plan } from '../shared/entitlement'
import { paletteAllowed, sceneAllowed } from '../shared/theme'
import { applyPetsPatch, rosterOf } from '../shared/pets'
import { addToShelf, clearShelf, dragFromShelf, removeFromShelf, revealShelfItem, shelfItems } from './fileShelf'
import { clearClipHistory, clipHistory, copyClip, startClipHistory, stopClipHistory } from './clipHistory'
import { filterOwnedThreads, initSync, isForeignThread, noteLocalThreadOwner, startSync, stopSync, syncNow, syncState } from './sync'
import { checkForUpdatesNow, dismissWhatsNew, initUpdater, installDownloadedUpdate, updateState } from './updater'
import { clearCrashLogs, diagnosticsState, initCrashReporting, openCrashFolder, recordCrash } from './crash'
import { reportDesktopActive, reportTurn, reportUsage } from './usageTelemetry'
import { captureBugScreenshot, getBugDashboard, submitBugReport } from './bugs'
import { LockController } from './lockController'
import type { GuardReason, RageState } from './rageLockLogic'
import { overlayContains } from './overlayHitTest'
import { dragShouldEnd, dropAction } from './petDragLogic'
import { planReminderOnAccount } from './planReminder'
import { isRealFullscreen, otherAppFullscreen } from './fullscreen'
import { foregroundApp, foregroundGeometry } from './foreground'
import { sceneFor, shouldPlay } from './appScene'
import { computeHitPollMs, shouldCreateNotchWindow, shouldKeepPetWindow, shouldPollFullscreen } from './overlayLifecycle'

type Win = 'main' | 'notch' | 'pet' | 'auth' | 'pointer' | 'glitch'

const sidecar = new Sidecar()
const windows: Partial<Record<Win, BrowserWindow>> = {}
let tray: Tray | null = null
let quitting = false
let lastHiddenAt = 0
let draggingPet = false
let voicePhase = 'idle'
let activeThreadId = ''
const chats = new Map<string, AbortController>()
const voiceTurns = new Map<string, AbortController>()
const startedHidden = process.argv.includes('--hidden')

const NOTCH = { width: 580, height: 440 }
/** Room for the pet figurine and optional guide cue. */
const PET = { width: 280, height: 300 }
const PET_FIGURE = 148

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

function restoreFocusDndSync(): void {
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

function enableFocusDnd(): void {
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

function restoreFocusDnd(): void {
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

function syncFocusState(focusObj: unknown): void {
  if (!focusObj || typeof focusObj !== 'object') return
  const f = focusObj as { active?: unknown; paused?: unknown }
  const active = Boolean(f.active) && !Boolean(f.paused)
  currentFocusActive = active
  if (active && prefs().focusDndEnabled !== false) enableFocusDnd()
  else restoreFocusDnd()
}

export function showDesktopNotification(title: string, body: string, urgent = false): void {
  if (!urgent && currentFocusActive) return
  if (Notification.isSupported()) {
    new Notification({ title, body }).show()
  }
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'kalki-audio', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
])

// Electron would otherwise use %APPDATA%\KALKI itself, which is the Python service's data
// folder. Keep the desktop app's caches and prefs in their own subfolder (unless overridden).
if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), 'KALKI', 'desktop'))
}
if (prefs().disableGpu) {
  app.disableHardwareAcceleration()
}
// Allow Notch TTS playback even when woken globally via Mouse 5 / hotkey without a DOM click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

initCrashReporting()

// kalki:// brings the browser sign-in back to the app.
registerProtocol(app.getAppPath())

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Windows starts a second copy for a kalki:// link (or a second launch): hand it over.
  app.on('second-instance', (_event, argv) => {
    const link = deepLinkIn(argv)
    if (link) {
      void handleDeepLink(link)
      windows.auth?.show()
      windows.auth?.focus()
    } else showMain()
  })
  app.whenReady().then(boot)
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function iconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? '', 'kalki_icon.ico'),
    resolve(app.getAppPath(), '..', 'assets', 'kalki_icon.ico'),
  ]
  return candidates.find((p) => existsSync(p))
}

/** The main window gets the page with the boot splash; the see-through overlays don't. */
function rendererUrl(win: Win): { url?: string; file?: string; query: Record<string, string> } {
  const query: Record<string, string> = { win, glass: win === 'main' && supportsAcrylic() && !prefs().lowEndMode ? '1' : '0' }
  const page = win === 'main' ? 'index.html' : 'overlay.html'
  if (process.env.ELECTRON_RENDERER_URL) return { url: `${process.env.ELECTRON_RENDERER_URL}/${page}?${new URLSearchParams(query)}`, query }
  return { file: join(__dirname, '../renderer', page), query }
}

function load(win: BrowserWindow, kind: Win): void {
  const target = rendererUrl(kind)
  if (target.url) win.loadURL(target.url)
  else win.loadFile(target.file!, { query: target.query })
}

function isOwnPage(url: string): boolean {
  if (process.env.ELECTRON_RENDERER_URL && url.startsWith(process.env.ELECTRON_RENDERER_URL)) return true
  return url.startsWith('file://') && /\/renderer\/(index|overlay)\.html/.test(url)
}

/**
 * Defence in depth: IPC is only answered for KALKI's own pages, in their top frame. An embedded
 * frame (say, a YouTube player) or a page that somehow got navigated elsewhere gets nothing.
 */
function trustedSender(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame
  if (!frame || frame !== event.sender.mainFrame) return false
  return isOwnPage(frame.url)
}
{
  const rawHandle = ipcMain.handle.bind(ipcMain)
  const rawOn = ipcMain.on.bind(ipcMain)
  ipcMain.handle = ((channel: string, listener: (e: Electron.IpcMainInvokeEvent, ...args: unknown[]) => unknown) =>
    rawHandle(channel, (e, ...args) => {
      if (!trustedSender(e)) throw new Error('untrusted sender')
      return listener(e, ...args)
    })) as typeof ipcMain.handle
  ipcMain.on = ((channel: string, listener: (e: Electron.IpcMainEvent, ...args: unknown[]) => void) =>
    rawOn(channel, (e, ...args) => {
      if (trustedSender(e)) listener(e, ...args)
    })) as typeof ipcMain.on
}
app.on('web-contents-created', (_e, contents) => {
  // KALKI never uses <webview>; refuse any attempt to attach one.
  contents.on('will-attach-webview', (event) => event.preventDefault())
})

/** No popups, no navigating away; http(s) links open in the user's browser. */
function lockDown(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!isOwnPage(url)) event.preventDefault()
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    recordCrash('renderer_gone', `reason=${details.reason} exitCode=${details.exitCode}`)
  })
}

const securePrefs: BrowserWindowConstructorOptions['webPreferences'] = {
  preload: join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

function send(kind: Win, channel: string, payload?: unknown): void {
  const win = windows[kind]
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function windowOf(contents: WebContents): Win | null {
  for (const [kind, win] of Object.entries(windows) as Array<[Win, BrowserWindow]>) {
    if (win && !win.isDestroyed() && win.webContents === contents) return kind
  }
  return null
}

let pointerDestroyTimer: ReturnType<typeof setTimeout> | null = null
let petIdleDestroyTimer: ReturnType<typeof setTimeout> | null = null

function clearPetIdleDestroy(): void {
  if (petIdleDestroyTimer) {
    clearTimeout(petIdleDestroyTimer)
    petIdleDestroyTimer = null
  }
}

function destroyOverlay(kind: 'notch' | 'pet' | 'pointer' | 'glitch'): void {
  const win = windows[kind]
  if (win && !win.isDestroyed()) {
    try {
      win.removeAllListeners('close')
      win.destroy()
    } catch { /* noop */ }
  }
  delete windows[kind]
  if (kind !== 'pointer') {
    hitState[kind].rects = []
    hitState[kind].catching = false
    hitState[kind].locked = false
  }
}

// ── Main window ──────────────────────────────────────────────────────────────

/** Windows 11 (build 22000+) has the acrylic backdrop; elsewhere the window is solid. */
function supportsAcrylic(): boolean {
  if (process.platform !== 'win32') return false
  return Number(process.getSystemVersion().split('.')[2] || 0) >= 22000
}

function isMainHidden(): boolean {
  const win = windows.main
  return !win || win.isDestroyed() || !win.isVisible() || win.isMinimized()
}

function syncMainHiddenState(hidden = isMainHidden()): void {
  if (sidecar.state.phase !== 'ready') return
  void sidecar.request('GET', `/api/status?hidden=${hidden ? '1' : '0'}`).catch(() => undefined)
}

function createMain(): BrowserWindow {
  const glass = supportsAcrylic() && !prefs().lowEndMode
  const win = new BrowserWindow({
    width: 1200, height: 780, minWidth: 960, minHeight: 680, show: false, title: 'KALKI', icon: iconPath(),
    backgroundColor: glass ? '#00000000' : '#0a0a0a',
    ...(glass ? { backgroundMaterial: 'acrylic' as const } : {}),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#b5b5b5', height: 40 },
    webPreferences: { ...securePrefs, spellcheck: true },
  })
  win.once('ready-to-show', () => {
    if (!startedHidden || !prefs().onboarded) {
      win.show()
      syncMainHiddenState(false)
      broadcast('kalki:appOpened', { reason: 'boot', hiddenDurationSec: 0 })
    } else {
      syncMainHiddenState(true)
    }
  })
  lockDown(win)
  win.on('close', (event) => {
    if (!quitting) {
      event.preventDefault()
      lastHiddenAt = Date.now()
      win.hide()
      syncMainHiddenState(true)
    }
  })
  win.on('hide', () => syncMainHiddenState(true))
  win.on('minimize', () => syncMainHiddenState(true))
  win.on('show', () => syncMainHiddenState(false))
  win.on('restore', () => syncMainHiddenState(false))
  win.on('closed', () => { delete windows.main; syncMainHiddenState(true) })
  // Windows can let a newly focused window cover non-focusable topmost ones: lift them back.
  win.on('focus', raiseOverlays)
  // Back in front: pick up a plan bought or cancelled on the website (throttled in refreshAccount).
  win.on('focus', () => { void refreshAccount() })
  load(win, 'main')
  return win
}

function raiseOverlays(): void {
  for (const kind of ['notch', 'pet'] as const) {
    const w = windows[kind]
    if (w && !w.isDestroyed() && w.isVisible()) w.moveTop()
  }
}

/**
 * The first-minute tour: about 15 seconds that point at the real notch, Bolt and the talk key.
 * The notch shows each caption in its pill (and opens once to show the tiles); Bolt waves and
 * listens on cue. Runs once after onboarding, and again from Settings on request.
 */
let tourTimers: NodeJS.Timeout[] = []
function runTour(): void {
  tourTimers.forEach(clearTimeout)
  const key = prefs().talkKey?.label
  const steps: Array<{ at: number; step: string; text: string }> = [
    { at: 0, step: 'notch', text: 'This is the notch. Hover it any time.' },
    { at: 3600, step: 'notch-open', text: '' },
    { at: 7600, step: 'bolt', text: "That's Bolt. Drag him, or dock him up here." },
    { at: 11800, step: 'talk', text: key ? `Hold ${key} and talk to me.` : 'Open the notch and tap Talk to speak.' },
    { at: 16000, step: 'done', text: '' },
  ]
  tourTimers = steps.map((s) => setTimeout(() => {
    for (const w of [windows.notch, windows.pet]) {
      if (w && !w.isDestroyed()) w.webContents.send('kalki:tour', { step: s.step, text: s.text })
    }
    if (s.step === 'done') updatePrefs({ tourDone: true })
  }, s.at))
}

function showMain(route?: string): void {
  reportDesktopActive()
  const created = !windows.main || windows.main.isDestroyed()
  if (created) windows.main = createMain()
  const win = windows.main!
  const wasHidden = created || !win.isVisible() || win.isMinimized()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  if (route) win.webContents.send('kalki:route', route)
  if (!created && wasHidden) {
    const awaySec = lastHiddenAt ? Math.round((Date.now() - lastHiddenAt) / 1000) : 0
    lastHiddenAt = 0
    broadcast('kalki:appOpened', { reason: 'reopen', hiddenDurationSec: awaySec })
  }
}

// ── Notch ────────────────────────────────────────────────────────────────────

function notchBounds(): Electron.Rectangle {
  const display = screen.getPrimaryDisplay()
  if (prefs().notchPositionMode === 'desktop') {
    const area = display.workArea
    return {
      x: Math.round(area.x + area.width - NOTCH.width - 24),
      y: Math.round(area.y + 12),
      width: NOTCH.width,
      height: NOTCH.height,
    }
  }
  const { bounds } = display
  return { x: Math.round(bounds.x + (bounds.width - NOTCH.width) / 2), y: bounds.y, width: NOTCH.width, height: NOTCH.height }
}

let pendingPttDown = false

function dispatchPtt(down: boolean): void {
  const notch = windows.notch
  if (!notch || notch.isDestroyed()) {
    pendingPttDown = down
    return
  }
  if (notch.webContents.isLoadingMainFrame()) {
    pendingPttDown = down
    return
  }
  pendingPttDown = false
  notch.webContents.send(down ? 'ptt:down' : 'ptt:up')
}

function createNotch(): BrowserWindow {
  const win = new BrowserWindow({
    ...notchBounds(), frame: false, transparent: true, resizable: false, movable: false, hasShadow: false,
    skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { ...securePrefs, backgroundThrottling: false },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.setIgnoreMouseEvents(true, { forward: true })
  hitState.notch = { rects: [], locked: false, catching: false }
  lockDown(win)
  win.webContents.on('did-finish-load', () => {
    if (pendingPttDown) {
      pendingPttDown = false
      setTimeout(() => {
        if (!win.isDestroyed()) win.webContents.send('ptt:down')
      }, 150)
    }
  })
  win.once('ready-to-show', () => { if (prefs().notchMode !== 'off') win.showInactive() })
  win.on('blur', () => { win.setFocusable(false) })
  win.on('show', () => updateNotchAndPetHits())
  win.on('hide', () => {
    win.webContents.send('notch:cursorInside', false)
    updateNotchAndPetHits()
  })
  win.on('closed', () => { delete windows.notch })
  load(win, 'notch')
  return win
}

// ── Pet ──────────────────────────────────────────────────────────────────────

function clampToDisplay(x: number, y: number): { x: number; y: number } {
  const area = screen.getDisplayNearestPoint({ x: x + PET.width / 2, y: y + PET.height / 2 }).workArea
  return {
    x: Math.min(Math.max(x, area.x - 60), area.x + area.width - PET.width + 60),
    // It can go high enough that only the pet itself, at the bottom of its window, stays on screen.
    y: Math.min(Math.max(y, area.y - PET.height + PET_FIGURE), area.y + area.height - PET.height + 24),
  }
}

/**
 * Move the pet with its size stated every time. At fractional display scaling (125%, 150%)
 * moving a frameless window by position alone slowly changes its size on Windows.
 */
function placePet(pet: BrowserWindow, x: number, y: number): void {
  pet.setBounds({ x: Math.round(x), y: Math.round(y), width: PET.width, height: PET.height })
}

function cornerPosition(corner: Prefs['companionCorner']): { x: number; y: number } {
  const area = screen.getPrimaryDisplay().workArea
  switch (corner) {
    case 'top-left':
      return { x: area.x + 24, y: area.y + 24 }
    case 'top-right':
      return { x: area.x + area.width - PET.width - 24, y: area.y + 24 }
    case 'bottom-left':
      return { x: area.x + 24, y: area.y + area.height - PET.height + 24 }
    case 'bottom-right':
    default:
      return { x: area.x + area.width - PET.width - 40, y: area.y + area.height - PET.height + 24 }
  }
}

function petStart(): { x: number; y: number } {
  const p = prefs()
  if (p.companionCorner && p.companionCorner !== 'custom') {
    return cornerPosition(p.companionCorner)
  }
  if (p.petPosition) return clampToDisplay(p.petPosition.x, p.petPosition.y)
  return cornerPosition('bottom-right')
}

function createPet(): BrowserWindow {
  const win = new BrowserWindow({
    ...petStart(), ...PET, frame: false, transparent: true, resizable: false, hasShadow: false,
    skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { ...securePrefs, backgroundThrottling: false },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.setIgnoreMouseEvents(true, { forward: true })
  lockDown(win)
  win.once('ready-to-show', () => {
    const p = prefs()
    if (((p.petVisible && !p.petDocked) || !p.onboarded) && p.companionVisibility !== 'hidden') win.showInactive()
  })
  win.on('blur', () => { if (prefs().onboarded) win.setFocusable(false) })
  win.on('closed', () => { delete windows.pet })
  load(win, 'pet')
  return win
}

// ── Visual Screen Guide Pointer Overlay ─────────────────────────────────────

let latestGuideState: Record<string, unknown> = { active: false }
let pointerHideTimer: ReturnType<typeof setTimeout> | null = null

function createPointer(): BrowserWindow {
  const { display } = resolveTargetDisplay()
  const win = new BrowserWindow({
    ...display.bounds, frame: false, transparent: true, resizable: false, movable: false, hasShadow: false,
    skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { ...securePrefs, backgroundThrottling: false },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.setIgnoreMouseEvents(true)
  lockDown(win)
  win.on('closed', () => { delete windows.pointer })
  load(win, 'pointer')
  return win
}

// ── Companion Privacy-First Glitch Overlay ──────────────────────────────────

function glitchDisplayBounds(): Electron.Rectangle {
  const pet = windows.pet
  if (pet && !pet.isDestroyed()) {
    const [x, y] = pet.getPosition()
    return screen.getDisplayNearestPoint({ x: x + PET.width / 2, y: y + PET.height / 2 }).bounds
  }
  return screen.getPrimaryDisplay().bounds
}

function createGlitch(): BrowserWindow {
  const bounds = glitchDisplayBounds()
  const win = new BrowserWindow({
    ...bounds, frame: false, transparent: true, resizable: false, movable: false, hasShadow: false,
    skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { ...securePrefs, backgroundThrottling: false },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.setIgnoreMouseEvents(true, { forward: true })
  lockDown(win)
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.showInactive()
      win.moveTop()
      win.webContents.send('pet:rageState', lastRageState)
    }
  })
  win.on('closed', () => {
    hitState.glitch.rects = []
    hitState.glitch.locked = false
    hitState.glitch.catching = false
    delete windows.glitch
  })
  load(win, 'glitch')
  return win
}

function openGlitchOverlay(): void {
  if (!windows.glitch || windows.glitch.isDestroyed()) {
    windows.glitch = createGlitch()
    return
  }
  const gw = windows.glitch
  gw.setBounds(glitchDisplayBounds())
  if (!gw.isVisible()) gw.showInactive()
  gw.moveTop()
  gw.webContents.send('pet:rageState', lastRageState)
}

function closeGlitchOverlay(): void {
  hitState.glitch.rects = []
  hitState.glitch.locked = false
  hitState.glitch.catching = false
  const gw = windows.glitch
  if (gw && !gw.isDestroyed()) {
    try { gw.destroy() } catch { /* noop */ }
  }
  delete windows.glitch
}

let lastRageState: RageState = {
  phase: 'idle',
  remainingSec: 0,
  preview: false,
  cooldownUntil: 0,
  lastOutcome: '',
  lastErrorCode: null,
  reason: '',
  lockRequestedAt: null,
  lockObservedAt: null,
}

const lockController = new LockController({
  getPrefs: () => ({ ...prefs(), rageLockEnabled: prefs().labsEnabled && prefs().rageLockEnabled }),
  isSystemLocked: () => {
    try { return powerMonitor.getSystemIdleState(1) === 'locked' } catch { return false }
  },
  getGuard: (): GuardReason | null => {
    if (!prefs().onboarded) return 'onboarding'
    if (draggingPet) return 'drag'
    if (voicePhase !== 'idle') return 'voice'
    return null
  },
  requestNativeLock: async () => {
    const res = await sidecar.request('POST', '/api/system/lock_workstation', {
      source: 'companion_rage',
      confirmed: true,
    })
    const data = (res.data && typeof res.data === 'object' ? res.data : {}) as Record<string, unknown>
    const result = {
      ok: Boolean(res.ok && data.ok),
      initiated: Boolean(data.initiated),
      winError: typeof data.winError === 'number' ? data.winError : undefined,
      error: typeof data.error === 'string' ? data.error : undefined,
    }
    // "Lock and sleep": Windows is locked first, so waking the PC lands on the lock screen.
    if (result.ok && prefs().rageLockAction === 'sleep') {
      setTimeout(() => { void sidecar.request('POST', '/api/system/power', { action: 'sleep', confirmed: true }) }, 1500)
    }
    return result
  },
  openOverlay: openGlitchOverlay,
  closeOverlay: closeGlitchOverlay,
  setEscapeHandler: setRageCancelEscape,
  onStateChange: (next) => {
    lastRageState = next
    broadcast('pet:rageState', next)
  },
  onDiagLog: (code, detail) => console.info(`[kalki] ${code}: ${detail}`),
  onUnlockedFromRage: () => {
    send('pet', 'pet:cue', { pose: 'smirk', text: 'Next time think twice before poking me.' })
  },
})

function handleGuideEvent(raw: Record<string, unknown>): void {
  if (pointerHideTimer) {
    clearTimeout(pointerHideTimer)
    pointerHideTimer = null
  }
  if (pointerDestroyTimer) {
    clearTimeout(pointerDestroyTimer)
    pointerDestroyTimer = null
  }
  const active = Boolean(raw.active)
  const petBounds = windows.pet && !windows.pet.isDestroyed() ? windows.pet.getBounds() : null
  const stopGuide = (): void => { void sidecar.request('POST', '/api/guide/stop') }

  if (!active || !prefs().screenGuidePointer) {
    watchScreenGuideTarget(null, null, null)
    const { display } = resolveTargetDisplay()
    const homeLocalDip = petBounds
      ? { x: petBounds.x - display.bounds.x + 80, y: petBounds.y - display.bounds.y + PET.height - 90 }
      : undefined
    const payload = { ...raw, active: false, homeLocalDip }
    latestGuideState = payload
    broadcast('guide:state', payload)
    if (windows.pointer && !windows.pointer.isDestroyed()) {
      pointerHideTimer = setTimeout(() => {
        if (!latestGuideState.active) windows.pointer?.hide()
      }, 420)
      pointerDestroyTimer = setTimeout(() => {
        if (!latestGuideState.active) destroyOverlay('pointer')
      }, 5000)
    }
    return
  }

  const norm = normalizeBox(raw.box)
  const { display } = resolveTargetDisplay()
  const placement = norm ? computeGuidePlacement(norm, display.id) : null
  const db = placement ? placement.displayBounds : display.bounds
  const homeLocalDip = petBounds
    ? { x: petBounds.x - db.x + 80, y: petBounds.y - db.y + PET.height - 90 }
    : undefined

  const payload = {
    ...raw,
    active: true,
    boxLocalDip: placement?.boxLocalDip ?? null,
    anchorLocalDip: placement?.anchorLocalDip ?? null,
    pointerTipLocalDip: placement?.pointerTipLocalDip ?? null,
    homeLocalDip,
  }
  latestGuideState = payload

  if (!windows.pointer || windows.pointer.isDestroyed()) {
    windows.pointer = createPointer()
    windows.pointer.once('ready-to-show', () => {
      if (latestGuideState.active) windows.pointer?.webContents.send('guide:state', latestGuideState)
    })
  }
  const pw = windows.pointer
  pw.setBounds(db)
  pw.setIgnoreMouseEvents(true)
  if (!pw.isVisible()) pw.showInactive()
  pw.moveTop()

  broadcast('guide:state', payload)

  if (placement && raw.status === 'pointing') {
    const phys = placement.physicalBounds
    watchScreenGuideTarget(
      placement.targetHitRectPhysical,
      () => { void sidecar.request('POST', '/api/guide/next', { reason: 'click', displayBounds: phys }) },
      stopGuide,
    )
  } else {
    watchScreenGuideTarget(null, null, stopGuide)
  }
}

function setPetVisible(visible: boolean): void {
  if (!visible) lockController.cancel('Companion hidden')
  updatePrefs({ petVisible: visible })
  const pet = windows.pet
  if (!pet || pet.isDestroyed()) return
  if (visible && !prefs().petDocked) pet.showInactive()
  else pet.hide()
  broadcast('kalki:prefs', prefs())
}

function petMenu(): Menu {
  const p = prefs()
  return Menu.buildFromTemplate([
    { label: p.talkKey ? `Talk (hold ${p.talkKey.label})` : 'Talk to KALKI', click: () => send('notch', 'voice:toggle') },
    { label: 'Open Music', click: () => showMain('music') },
    { label: 'Open Planner', click: () => showMain('planner') },
    { label: 'Dock to Notch', click: () => dockPet() },
    { label: 'Open KALKI', click: () => showMain() },
    { label: 'Settings', click: () => showMain('settings') },
    { type: 'separator' },
    { label: 'Hide me for now', click: () => setPetVisible(false) },
    { label: 'Quit KALKI', click: () => { quitting = true; app.quit() } },
  ])
}

let dragLockUntil = 0

function dockPet(): void {
  lockController.cancel('Companion docked')
  lockController.recordNonTap()
  dragLockUntil = 0
  hitState.pet.locked = false
  hitState.pet.catching = false
  // Keep the last reported hit rects: the pet only re-reports when its layout changes, and
  // docking doesn't change it. Clearing them left the undocked pet click-through (undraggable).
  // A hidden window never catches clicks anyway.
  const pet = windows.pet
  if (pet && !pet.isDestroyed()) {
    pet.setIgnoreMouseEvents(true, { forward: true })
    hitState.pet.catching = false // keep the hit test in step with the window
    pet.hide()
  }
  applyPrefs(updatePrefs({ petDocked: true }))
}

function undockPet(): void {
  clearPetIdleDestroy()
  lockController.recordNonTap()
  dragLockUntil = 0
  hitState.pet.locked = false
  hitState.pet.catching = false
  applyPrefs(updatePrefs({ petDocked: false, petVisible: true }))
  const pet = windows.pet
  if (!pet || pet.isDestroyed()) return
  const n = notchBounds()
  placePet(pet, Math.round(n.x + (n.width - PET.width) / 2), n.y + 42 - (PET.height - PET_FIGURE))
  pet.showInactive()
  pet.moveTop()
  if (pet.webContents.isLoadingMainFrame()) {
    pet.once('ready-to-show', () => {
      if (!pet.isDestroyed()) pet.webContents.send('pet:undocked')
    })
  } else {
    pet.webContents.send('pet:undocked')
  }
}

/** Ends the cursor-following drag in progress, if any (drops the pet where it is). */
let endPetDrag: (() => void) | null = null

/** The notch's dock zone: near the top edge, within 140 px of the centre. */
function inDockZone(c: { x: number; y: number }): boolean {
  const area = screen.getDisplayNearestPoint(c).workArea
  return c.y <= area.y + 46 && Math.abs(c.x - (area.x + area.width / 2)) < 140
}

function trackCursorPetDrag(offX: number, offY: number, fromNotch = false): void {
  const pet = windows.pet
  if (!pet || pet.isDestroyed()) return
  if (!hotkeyAvailable()) {
    // The pet window already handed its drag over; tell it the drag is over, or it waits forever.
    pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
    return
  }
  // One drag at a time: a new one used to leave the old loop running, glued to the cursor.
  endPetDrag?.()
  draggingPet = true
  lockController.recordNonTap()
  lockController.cancel('Cancelled by drag')
  hitState.pet.locked = true
  dragLockUntil = Date.now() + 12_000
  let leftDock = false
  const move = () => {
    const c = screen.getCursorScreenPoint()
    if (!inDockZone(c)) leftDock = true
    const p = clampToDisplay(c.x - offX, c.y - offY)
    placePet(pet, p.x, p.y)
    return c.x
  }
  let lastX = move()
  pet.showInactive()
  pet.moveTop()
  pet.webContents.send('pet:carry', { carrying: true, vx: 0 })
  const startedAt = Date.now()
  let seenDown = false
  let ended = false
  // The hook's release is the fast path; polling the real button covers a missed release,
  // the win32 fallback (no hook) and a tap released before the drag started.
  const timer = setInterval(() => {
    if (!pet || pet.isDestroyed()) {
      finish()
      return
    }
    const buttonDown = isPrimaryButtonDown()
    if (buttonDown) seenDown = true
    if (dragShouldEnd({ buttonDown, seenDown, elapsedMs: Date.now() - startedAt })) {
      finish()
      return
    }
    const x = move()
    pet.webContents.send('pet:carry', { carrying: true, vx: x - lastX })
    lastX = x
  }, 16)
  const withdrawHook = onceLeftMouseUp(() => finish())
  function finish(): void {
    if (ended) return
    ended = true
    clearInterval(timer)
    withdrawHook()
    if (endPetDrag === supersede) endPetDrag = null
    draggingPet = false
    dragLockUntil = 0
    hitState.pet.locked = false
    if (!pet || pet.isDestroyed() || superseded) return
    const action = dropAction({ inDock: inDockZone(screen.getCursorScreenPoint()), fromNotch, leftDock })
    if (action === 'dock') {
      pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
      dockPet()
      return
    }
    if (action === 'popOut') {
      pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
      undockPet()
      return
    }
    const [x, y] = pet.getPosition()
    updatePrefs({ petPosition: { x, y } })
    pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
  }
  let superseded = false
  const supersede = (): void => { superseded = true; finish() }
  endPetDrag = supersede
}

// ── Tray ─────────────────────────────────────────────────────────────────────

function refreshTray(): void {
  if (!tray) return
  const p = prefs()
  const signedIn = accountState().phase === 'signedIn'
  const quit = { label: 'Quit KALKI', click: () => { quitting = true; app.quit() } }
  tray.setContextMenu(Menu.buildFromTemplate(signedIn ? [
    { label: 'Open KALKI', click: () => showMain() },
    { label: p.petVisible ? 'Hide the companion' : 'Show the companion', click: () => { setPetVisible(!prefs().petVisible); refreshTray() } },
    { type: 'separator' },
    { label: 'Sign out', click: () => signOut() },
    quit,
  ] : [
    { label: 'Open KALKI', click: () => showMain() },
    { label: 'Sign in to KALKI', click: () => showSignIn() },
    { type: 'separator' },
    quit,
  ]))
}

function createTray(): void {
  const icon = iconPath()
  tray = new Tray(icon ? nativeImage.createFromPath(icon) : nativeImage.createEmpty())
  tray.setToolTip('KALKI')
  tray.on('click', () => showMain())
  refreshTray()
}

// ── IPC ──────────────────────────────────────────────────────────────────────

/** Only KALKI's own API, and only GET and POST. The page can't reach anything else. */
function safePath(path: unknown): string | null {
  if (typeof path !== 'string' || !/^\/api\/[A-Za-z0-9_\-/]+(\?[A-Za-z0-9_=&\-.:%+,()*!'~]*)?$/.test(path)) return null
  return path
}

let registeredCompanionShortcut = ''
let shortcutWarning = ''

function refreshCompanionShortcut(shortcut: string): void {
  shortcutWarning = ''
  if (registeredCompanionShortcut) {
    try { globalShortcut.unregister(registeredCompanionShortcut) } catch { /* noop */ }
    registeredCompanionShortcut = ''
  }
  const clean = shortcut.trim()
  if (!clean || !app.isReady()) return
  try {
    const ok = globalShortcut.register(clean, () => {
      const cur = prefs()
      const nextVis = cur.petVisible && cur.companionVisibility !== 'hidden'
      const next = updatePrefs({
        petVisible: !nextVis,
        companionVisibility: !nextVis ? 'always' : 'hidden',
      })
      applyPrefs(next)
    })
    if (ok) registeredCompanionShortcut = clean
    else shortcutWarning = `Shortcut "${clean}" is already in use by another app.`
  } catch {
    shortcutWarning = `Shortcut "${clean}" isn't a valid shortcut.`
  }
}

/** True while another app is fullscreen and the overlays have stepped aside (see fullscreen.ts). */
let fullscreenAside = false

function watchFullscreen(): void {
  // One cheap shell call a second. Movies, games and slides get the whole screen; the notch
  // and Bolt come back the moment fullscreen ends.
  const played = new Map<string, number>()
  let lastSceneKey = ''
  setInterval(() => {
    const p = prefs()
    if (!shouldPollFullscreen(p, fullscreenAside)) return
    // The app in front picks the notch's scene; the same app again within a few minutes doesn't replay.
    if (p.appScenes !== false && !fullscreenAside && p.onboarded && p.notchMode !== 'off') {
      const fg = foregroundApp()
      const scene = fg ? sceneFor(fg.exe, fg.title) : null
      const key = scene ? `${scene.kind}:${scene.name}` : ''
      if (key !== lastSceneKey) {
        lastSceneKey = key
        const notch = windows.notch
        if (scene && notch && !notch.isDestroyed() && notch.isVisible() && shouldPlay(scene, played, Date.now())) {
          notch.webContents.send('kalki:appScene', scene)
        }
      }
    }
    const want = p.hideInFullscreen !== false && isRealFullscreen({
      busy: otherAppFullscreen(),
      exe: foregroundApp()?.exe,
      geometry: foregroundGeometry(),
    })
    if (want === fullscreenAside) return
    fullscreenAside = want
    if (want) {
      // Reset hit state the way dockPet does, so neither window is left catching clicks.
      for (const kind of ['notch', 'pet'] as const) {
        hitState[kind].catching = false
        hitState[kind].locked = false
        const w = windows[kind]
        if (w && !w.isDestroyed()) w.setIgnoreMouseEvents(true, { forward: true })
      }
    }
    applyPrefs(prefs())
  }, 1000)
}

function applyPrefs(p: Prefs): void {
  if (!p.labsEnabled || !p.rageLockEnabled || !p.rageLockConsentAt) {
    const cur = lockController.state()
    if (!cur.preview && (cur.phase === 'countdown' || cur.phase === 'locking')) {
      lockController.cancel('Rage lock disabled')
    }
  }
  if (!p.petVisible || p.companionVisibility === 'hidden' || p.petDocked) {
    lockController.cancel('Companion hidden')
  }
  setTalkKey(p.talkKey)
  sidecar.setWakeListener(Boolean(p.wakeWordEnabled))
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: p.launchAtLogin, args: ['--hidden'] })
  const asideForFullscreen = fullscreenAside && p.onboarded
  if (!shouldCreateNotchWindow(p)) {
    destroyOverlay('notch')
  } else if (inApp && (!windows.notch || windows.notch.isDestroyed())) {
    windows.notch = createNotch()
  }
  const notch = windows.notch
  if (notch && !notch.isDestroyed()) {
    const bounds = notch.getBounds()
    const target = notchBounds()
    if (bounds.x !== target.x || bounds.y !== target.y || bounds.width !== target.width || bounds.height !== target.height) {
      notch.setBounds(target)
    }
    notch.setContentProtection(Boolean(p.notchContentProtected))
    if (asideForFullscreen) notch.hide()
    else if (!notch.isVisible()) notch.showInactive()
  }
  const wantPet = shouldKeepPetWindow(p, inApp)
  if (wantPet) {
    clearPetIdleDestroy()
    if (!windows.pet || windows.pet.isDestroyed()) windows.pet = createPet()
  } else if (!asideForFullscreen && windows.pet && !windows.pet.isDestroyed() && !petIdleDestroyTimer) {
    petIdleDestroyTimer = setTimeout(() => {
      petIdleDestroyTimer = null
      if (!shouldKeepPetWindow(prefs(), inApp)) destroyOverlay('pet')
    }, 5000)
  }
  const pet = windows.pet
  if (pet && !pet.isDestroyed()) {
    pet.setContentProtection(Boolean(p.notchContentProtected))
    if (asideForFullscreen && !draggingPet) {
      pet.hide()
    } else if (wantPet) {
      pet.showInactive()
    } else {
      pet.hide()
    }
  }
  refreshCompanionShortcut(p.companionShortcut || '')
  refreshTray()
  if (p.focusDndEnabled === false) restoreFocusDnd()
  else if (currentFocusActive) enableFocusDnd()
  broadcast('kalki:prefs', p)
}

function registerIpc(): void {
  ipcMain.handle('kalki:sidecar', () => sidecar.state)
  ipcMain.handle('kalki:sidecar:restart', () => sidecar.restart())
  ipcMain.handle('kalki:request', async (_e, method: unknown, path: unknown, body: unknown) => {
    const clean = safePath(path)
    if (!clean || (method !== 'GET' && method !== 'POST')) return { ok: false, status: 400, data: { error: 'bad request' } }
    const pathOnly = clean.split('?')[0]
    let requestPath = clean
    if (method === 'GET' && pathOnly === '/api/status' && !clean.includes('hidden=')) {
      const sep = clean.includes('?') ? '&' : '?'
      requestPath = `${clean}${sep}hidden=${isMainHidden() ? '1' : '0'}`
    }
    if (method === 'POST' && body && typeof body === 'object') {
      const payload = body as { id?: unknown; thread?: { id?: unknown } }
      if (pathOnly === '/api/threads/save') {
        if (isForeignThread(payload.thread?.id)) return { ok: false, status: 403, data: { error: 'Not your conversation.' } }
        noteLocalThreadOwner(payload.thread?.id)
        if (typeof payload.thread?.id === 'string' && payload.thread.id.trim()) {
          activeThreadId = payload.thread.id.trim().slice(0, 64)
          broadcast('kalki:activeThread', activeThreadId)
        }
      } else if (pathOnly === '/api/threads/delete' || pathOnly === '/api/threads/truncate') {
        if (isForeignThread(payload.id)) return { ok: false, status: 403, data: { error: 'Not your conversation.' } }
      }
    }
    const localTurn = method === 'POST' && (pathOnly === '/api/chat' || pathOnly === '/api/voice/transcribe')
    const turnBody = body && typeof body === 'object' ? body as Record<string, unknown> : {}
    const payload = localTurn ? { ...turnBody, localOnly: turnBody.localOnly === true || accountState().phase !== 'signedIn' } : body
    const res = await sidecar.request(method, requestPath, payload)
    if (localTurn) {
      const turn = res.data as { ok?: boolean; source?: string } | null
      if (pathOnly === '/api/chat' && res.ok) reportTurn(turnBody.voiceMode ? 'voice' : 'chat', turn?.source)
      if (pathOnly === '/api/voice/transcribe' && (!res.ok || !turn?.ok)) {
        void reportUsage({ event: 'command_failed', category: 'voice', errorCode: 'stt_failed' })
      }
    }
    if (method === 'POST' && res.ok) {
      if (pathOnly === '/api/alerts/ack' || pathOnly === '/api/alerts/dismiss' || pathOnly === '/api/alerts/clear') {
        broadcast('kalki:event', { type: 'alerts_changed', ts: Date.now() })
      } else if (pathOnly.startsWith('/api/focus/') && pathOnly !== '/api/focus/history' && res.data && typeof res.data === 'object') {
        syncFocusState(res.data)
        broadcast('kalki:event', { type: 'focus', data: res.data, ts: Date.now() })
      }
    }
    if (pathOnly === '/api/threads/list' && res.ok && res.data && typeof res.data === 'object') {
      const data = res.data as { threads?: unknown }
      if (Array.isArray(data.threads)) {
        return { ...res, data: { ...(res.data as Record<string, unknown>), threads: filterOwnedThreads(data.threads) } }
      }
    }
    if (pathOnly === '/api/threads/search' && res.ok && res.data && typeof res.data === 'object') {
      const data = res.data as { threads?: unknown }
      if (Array.isArray(data.threads)) {
        return { ...res, data: { ...(res.data as Record<string, unknown>), threads: filterOwnedThreads(data.threads) } }
      }
    }
    if (pathOnly === '/api/search/all' && res.ok && res.data && typeof res.data === 'object') {
      const data = res.data as { chats?: unknown }
      if (Array.isArray(data.chats)) {
        return { ...res, data: { ...(res.data as Record<string, unknown>), chats: filterOwnedThreads(data.chats) } }
      }
    }
    return res
  })

  ipcMain.handle('kalki:thread:getActive', () => activeThreadId)
  ipcMain.on('kalki:thread:setActive', (_e, tid: unknown) => {
    if (typeof tid === 'string' && tid.trim()) {
      activeThreadId = tid.trim().slice(0, 64)
      broadcast('kalki:activeThread', activeThreadId)
    }
  })

  ipcMain.handle('kalki:chat:start', (event, id: unknown, body: unknown) => {
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || chats.has(id)) return false
    if (body && typeof body === 'object' && typeof (body as { threadId?: unknown }).threadId === 'string') {
      const tid = ((body as { threadId: string }).threadId).trim().slice(0, 64)
      if (isForeignThread(tid)) return false
      if (tid) {
        activeThreadId = tid
        broadcast('kalki:activeThread', activeThreadId)
      }
    }
    const controller = new AbortController()
    chats.set(id, controller)
    const sender = event.sender
    const frame = (payload: Record<string, unknown>): void => {
      if (payload.done === true) reportTurn('chat', payload.source)
      if (!sender.isDestroyed()) sender.send('kalki:chat:frame', { id, payload })
    }
    const request = async (): Promise<void> => {
      const localOnly = accountState().phase !== 'signedIn'
      const payload = { ...(body && typeof body === 'object' ? body : {}), localOnly }
      try {
        await sidecar.stream(payload, frame, controller.signal)
      } catch (error) {
        if (!localOnly || !(error instanceof CloudSignInRequired) || controller.signal.aborted) throw error
        if (!(await waitForCloudSignIn(controller.signal))) throw error
        await sidecar.stream({ ...payload, localOnly: false }, frame, controller.signal)
      }
    }
    void request()
      .then(() => { if (!sender.isDestroyed()) sender.send('kalki:chat:end', { id }) })
      .catch((error: Error) => {
        if (!controller.signal.aborted && !(error instanceof CloudSignInRequired)) {
          void reportUsage({ event: 'command_failed', category: 'chat', errorCode: 'turn_failed' })
        }
        if (sender.isDestroyed()) return
        sender.send('kalki:chat:end', controller.signal.aborted ? { id, stopped: true } : { id, error: error.message })
      })
      .finally(() => chats.delete(id))
    return true
  })
  ipcMain.handle('kalki:chat:stop', async (_e, id: unknown) => {
    const controller = typeof id === 'string' ? chats.get(id) : undefined
    controller?.abort()
    await sidecar.request('POST', '/api/stop', {})
    return true
  })

  ipcMain.handle('kalki:voice:ask', async (event, id: unknown, body: unknown) => {
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || voiceTurns.has(id)) {
      return { ok: false, reply: '', error: 'invalid voice turn' }
    }
    const controller = new AbortController()
    voiceTurns.set(id, controller)
    const sender = event.sender
    try {
      const payload = (body && typeof body === 'object' ? { ...(body as Record<string, unknown>) } : {}) as Record<string, unknown>
      if (!payload.threadId && activeThreadId) payload.threadId = activeThreadId
      if (isForeignThread(payload.threadId)) return { ok: false, reply: '', error: 'Not your conversation.' }
      const localOnly = accountState().phase !== 'signedIn'
      const onToken = (token: string): void => {
        if (!sender.isDestroyed()) sender.send('kalki:voice:token', { id, token })
      }
      let result = await sidecar.voiceTurn({ ...payload, localOnly }, onToken, controller.signal)
      if (localOnly && result.code === CLOUD_SIGN_IN_REQUIRED && !controller.signal.aborted && await waitForCloudSignIn(controller.signal)) {
        result = await sidecar.voiceTurn({ ...payload, localOnly: false }, onToken, controller.signal)
      }
      if (result.ok && result.reply) reportTurn('voice', result.source)
      else if (!controller.signal.aborted && result.code !== CLOUD_SIGN_IN_REQUIRED) {
        void reportUsage({ event: 'command_failed', category: 'voice', errorCode: 'turn_failed' })
      }
      return result
    } finally {
      voiceTurns.delete(id)
    }
  })
  ipcMain.handle('kalki:voice:stop', async (_e, id: unknown) => {
    if (typeof id === 'string') voiceTurns.get(id)?.abort()
    else for (const controller of voiceTurns.values()) controller.abort()
    await sidecar.request('POST', '/api/stop', {})
    return true
  })
  ipcMain.handle('kalki:voice:speak', async (_e, text: unknown) => {
    if (typeof text !== 'string' || !text.trim()) return null
    const buf = await sidecar.speakBytes(text, accountState().phase !== 'signedIn')
    return buf ? new Uint8Array(buf) : null
  })
  ipcMain.handle('kalki:voice:diag', () => ({
    ...getHookDiagnostics(),
    voicePhase,
    notchReady: Boolean(windows.notch && !windows.notch.isDestroyed()),
    // Why an overlay does or doesn't take clicks (support: "I can't move the pet").
    overlays: Object.fromEntries((['notch', 'pet'] as const).map((k) => {
      const w = windows[k]
      return [k, {
        visible: Boolean(w && !w.isDestroyed() && w.isVisible()),
        bounds: w && !w.isDestroyed() ? w.getBounds() : null,
        rects: hitState[k].rects.length, catching: hitState[k].catching, locked: hitState[k].locked,
      }]
    })),
    petDocked: prefs().petDocked,
    fullscreenAside,
    scene: (() => { const fg = foregroundApp(); const sc = fg ? sceneFor(fg.exe, fg.title) : null; return { exe: fg ? fg.exe.split(/[\\/]/).pop() : null, scene: sc } })(),
  }))

  ipcMain.handle('kalki:openExternal', (_e, url: unknown) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
    void shell.openExternal(url)
    return true
  })
  // Fix-it buttons: only these Windows Settings pages can be opened.
  const WINDOWS_SETTINGS = new Set(['bluetooth', 'display', 'sound', 'privacy-microphone', 'network-status'])
  ipcMain.handle('kalki:openWindowsSettings', (_e, page: unknown) => {
    if (typeof page !== 'string' || !WINDOWS_SETTINGS.has(page)) return false
    void shell.openExternal(`ms-settings:${page}`)
    return true
  })
  ipcMain.handle('kalki:showMain', (_e, route: unknown) => {
    showMain(typeof route === 'string' && /^[a-z-]{0,32}$/.test(route) ? route : undefined)
    return true
  })

  // Preferences.
  ipcMain.handle('kalki:prefs', () => ({ ...prefs(), hotkeyAvailable: hotkeyAvailable(), ...(shortcutWarning ? { shortcutWarning } : {}) }))
  ipcMain.handle('kalki:prefs:set', async (_e, patch: unknown) => {
    const rawPatch = patch && typeof patch === 'object' ? { ...(patch as Record<string, unknown>) } : {}
    delete rawPatch.usageTelemetryMarks
    if (rawPatch.cloudSync === true && accountState().phase !== 'signedIn') {
      const prompt = new AbortController()
      if (!(await waitForCloudSignIn(prompt.signal))) delete rawPatch.cloudSync
    }
    // Palettes are a Pro/Ultra benefit: the plan comes from the server, never from the page.
    if ('palette' in rawPatch && !paletteAllowed(rawPatch.palette, currentPlan())) delete rawPatch.palette
    if ('scene' in rawPatch && !sceneAllowed(rawPatch.scene, currentPlan())) delete rawPatch.scene
    // So are extra pets and their looks. The active pet's name is also the old petName.
    if ('pets' in rawPatch || 'activePet' in rawPatch) {
      const cur = prefs()
      const r = applyPetsPatch(rosterOf(cur.pets, cur.petName), rawPatch.pets, rawPatch.activePet, cur.activePet, currentPlan())
      rawPatch.pets = r.pets
      rawPatch.activePet = r.activePet
      rawPatch.petName = r.pets.find((p) => p.id === r.activePet)?.name ?? cur.petName
    } else if (typeof rawPatch.petName === 'string' && rawPatch.petName.trim()) {
      const cur = prefs()
      const name = rawPatch.petName
      const roster = rosterOf(cur.pets, cur.petName).map((p) => (p.id === cur.activePet ? { ...p, name } : p))
      rawPatch.pets = applyPetsPatch(roster, roster, undefined, cur.activePet, currentPlan()).pets
    }
    const next = updatePrefs(rawPatch)
    if (rawPatch.usageTelemetry === true) {
      reportDesktopActive()
      if (next.talkKey && next.onboarded) void reportUsage({ event: 'talk_key_set' })
    }
    if ('talkKey' in rawPatch && next.talkKey) void reportUsage({ event: 'talk_key_set' })
    const pet = windows.pet
    if (pet && !pet.isDestroyed()) {
      if (typeof rawPatch.companionCorner === 'string' && rawPatch.companionCorner !== 'custom') {
        const pos = cornerPosition(next.companionCorner)
        placePet(pet, pos.x, pos.y)
      }
      if (next.petVisible && next.companionVisibility !== 'hidden' && !next.petDocked) {
        pet.showInactive()
      } else {
        pet.hide()
      }
    }
    applyPrefs(next)
    if (typeof rawPatch.cloudSync === 'boolean') {
      if (next.cloudSync) startSync()
      else stopSync()
    }
    if (typeof rawPatch.clipboardHistory === 'boolean') {
      if (next.clipboardHistory && accountState().phase === 'signedIn') startClipHistory(clipChanged)
      else { stopClipHistory(); clipChanged() }
    }
    if (sidecar.state.phase === 'ready' && ('inputDeviceId' in rawPatch || 'outputDeviceId' in rawPatch || 'cinemaQuietEnabled' in rawPatch)) {
      void sidecar.request('POST', '/api/settings/save', {
        ...(typeof rawPatch.inputDeviceId === 'string' ? { STT_INPUT_DEVICE: rawPatch.inputDeviceId } : {}),
        ...(typeof rawPatch.outputDeviceId === 'string' ? { TTS_OUTPUT_DEVICE: rawPatch.outputDeviceId } : {}),
        ...(typeof rawPatch.cinemaQuietEnabled === 'boolean' ? { CINEMA_QUIET_ENABLED: rawPatch.cinemaQuietEnabled } : {}),
      })
    }
    return { ...next, hotkeyAvailable: hotkeyAvailable(), ...(shortcutWarning ? { shortcutWarning } : {}) }
  })
  ipcMain.handle('kalki:clipboard:read', () => clipboard.readText())
  ipcMain.handle('kalki:clipHistory:list', () => (prefs().clipboardHistory === false ? [] : clipHistory()))
  ipcMain.handle('kalki:clipHistory:copy', async (_e, id: unknown) => { const ok = await copyClip(id); if (ok) clipChanged(); return ok })
  ipcMain.handle('kalki:clipHistory:clear', () => { clearClipHistory(); clipChanged(); return true })
  // File shelf (notch): only dropped paths, in memory; drags out only what's on the shelf.
  ipcMain.handle('kalki:shelf:list', () => shelfItems())
  ipcMain.handle('kalki:shelf:add', (_e, paths: unknown) => addToShelf(paths))
  ipcMain.handle('kalki:shelf:remove', (_e, path: unknown) => removeFromShelf(path))
  ipcMain.handle('kalki:shelf:clear', () => clearShelf())
  ipcMain.handle('kalki:shelf:reveal', (_e, path: unknown) => revealShelfItem(path))
  ipcMain.on('kalki:shelf:drag', (event, path: unknown) => { void dragFromShelf(event.sender, path) })
  ipcMain.handle('kalki:clipboard:write', (_e, text: unknown) => {
    if (typeof text !== 'string') return false
    clipboard.writeText(text)
    return true
  })
  ipcMain.handle('kalki:hotkey:capture', async () => captureNextKey())
  ipcMain.handle('kalki:hotkey:cancel', () => { cancelCapture(); return true })

  // Overlays: click-through everywhere except the shapes the page reports.
  ipcMain.on('overlay:rects', (event, rects: unknown) => {
    const kind = windowOf(event.sender)
    if ((kind !== 'notch' && kind !== 'pet' && kind !== 'glitch') || !Array.isArray(rects)) return
    hitState[kind].rects = rects
      .filter((r): r is number[] => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite))
      .slice(0, 16)
      .map(([x, y, w, h]) => ({ x, y, width: w, height: h }))
    // Apply the new shape immediately; waiting for the next poll loses fast clicks
    // while the notch is expanding, especially in low-end mode.
    if (kind === 'glitch') updateOverlayHit(kind)
    else updateNotchAndPetHits()
  })
  ipcMain.on('overlay:lock', (event, on: unknown) => {
    const kind = windowOf(event.sender)
    if (kind === 'notch' || kind === 'pet' || kind === 'glitch') {
      hitState[kind].locked = !!on
      if (kind === 'glitch') updateOverlayHit(kind)
      else updateNotchAndPetHits()
    }
  })
  // Typing in an overlay needs focus; it's handed back as soon as the field loses it.
  ipcMain.on('overlay:focus', (event, want: unknown) => {
    const kind = windowOf(event.sender)
    const win = kind && windows[kind]
    if (!win || kind === 'main') return
    if (want) {
      win.setFocusable(true)
      win.focus()
    } else {
      win.setFocusable(false)
    }
  })

  // Pet movement.
  ipcMain.on('pet:moveTo', (_e, x: unknown, y: unknown) => {
    const pet = windows.pet
    if (!pet || !Number.isFinite(x) || !Number.isFinite(y)) return
    const p = clampToDisplay(Math.round(x as number), Math.round(y as number))
    placePet(pet, p.x, p.y)
  })
  ipcMain.handle('pet:position', () => {
    const pet = windows.pet
    if (!pet) return null
    const [x, y] = pet.getPosition()
    const area = screen.getDisplayNearestPoint({ x, y }).workArea
    return { x, y, area }
  })
  ipcMain.handle('pet:foregroundRect', async () => {
    const res = await sidecar.request('GET', '/api/system/foreground_rect')
    if (!res.ok || !res.data || typeof res.data !== 'object') return null
    const raw = res.data as { ok?: boolean; title?: string; exe?: string; x?: number; y?: number; width?: number; height?: number }
    if (!raw.ok || typeof raw.x !== 'number' || typeof raw.y !== 'number' || typeof raw.width !== 'number' || typeof raw.height !== 'number') {
      return null
    }
    const dip = screen.screenToDipRect(null, { x: raw.x, y: raw.y, width: raw.width, height: raw.height })
    const area = screen.getDisplayNearestPoint({ x: dip.x + dip.width / 2, y: dip.y + dip.height / 2 }).workArea
    return { ok: true, title: raw.title || '', exe: raw.exe || '', ...dip, area }
  })
  ipcMain.on('pet:savePosition', () => {
    const pet = windows.pet
    if (!pet) return
    const [x, y] = pet.getPosition()
    updatePrefs({ petPosition: { x, y }, companionCorner: 'custom' })
  })
  ipcMain.on('pet:menu', () => {
    lockController.recordNonTap()
    const pet = windows.pet
    if (pet) petMenu().popup({ window: pet })
  })
  ipcMain.handle('pet:rageTap', () => lockController.tap())
  ipcMain.handle('pet:ragePreview', () => prefs().labsEnabled ? lockController.startPreview() : { started: false })
  ipcMain.handle('pet:rageCancel', (_e, reason: unknown) => {
    const msg = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 80) : 'Cancelled by user'
    return lockController.cancel(msg)
  })
  ipcMain.handle('pet:rageStatus', () => lockController.state())
  ipcMain.handle('pet:rageResetCooldown', () => lockController.resetCooldown())
  // Dropped into the notch: the pet curls up there until it's pulled back out.
  ipcMain.on('pet:dock', () => dockPet())
  ipcMain.on('pet:undock', () => undockPet())
  ipcMain.on('pet:startDrag', (_e, offX: unknown, offY: unknown) => {
    const ox = Number.isFinite(offX) ? Number(offX) : PET.width / 2
    const oy = Number.isFinite(offY) ? Number(offY) : PET.height - PET_FIGURE / 2
    trackCursorPetDrag(ox, oy)
  })
  ipcMain.on('pet:setHideTemp', (_e, hide: unknown) => {
    const pet = windows.pet
    if (!pet || pet.isDestroyed()) return
    if (hide) {
      dragLockUntil = 0
      hitState.pet.locked = false
      hitState.pet.catching = false
      pet.setIgnoreMouseEvents(true, { forward: true })
      pet.hide()
    } else if (prefs().petVisible && !prefs().petDocked) {
      pet.showInactive()
      pet.moveTop()
    }
  })
  // Pulled straight out of the notch: the pet follows the cursor cleanly until released.
  ipcMain.on('pet:pullOut', () => {
    const pet = windows.pet
    if (!pet || pet.isDestroyed() || !hotkeyAvailable()) {
      undockPet()
      return
    }
    hitState.pet.locked = false
    applyPrefs(updatePrefs({ petDocked: false, petVisible: true }))
    trackCursorPetDrag(PET.width / 2, PET.height - PET_FIGURE + 24, true)
  })
  ipcMain.on('pet:onboarded', () => {
    void syncProfileFromLocal(true)
    applyPrefs(updatePrefs({ onboarded: true }))
    if (prefs().talkKey) void reportUsage({ event: 'talk_key_set' })
    windows.pet?.setFocusable(false)
  })
  ipcMain.handle('kalki:tour:start', () => { runTour(); return true })
  // The app tour (renderer/components/AppTour.tsx) puts each step's line in the notch pill.
  ipcMain.handle('kalki:tour:caption', (_e, text: unknown) => {
    const t = typeof text === 'string' ? text.slice(0, 160) : ''
    for (const w of [windows.notch, windows.pet]) {
      if (w && !w.isDestroyed()) w.webContents.send('kalki:tour', t ? { step: 'app', text: t } : { step: 'done', text: '' })
    }
    return true
  })

  // Account.
  ipcMain.handle('kalki:account', () => accountState())
  ipcMain.handle('kalki:account:signIn', (_e, provider: unknown) => startSignIn(provider))
  ipcMain.handle('kalki:account:cancel', () => { cancelSignIn(); return true })
  ipcMain.handle('kalki:account:signOut', () => { signOut(); return true })
  ipcMain.handle('kalki:account:sync', () => syncProfileFromLocal(false))
  ipcMain.handle('kalki:account:refresh', () => refreshAccount())
  ipcMain.handle('kalki:sync:get', () => syncState())
  ipcMain.handle('kalki:sync:now', () => syncNow())
  ipcMain.handle('kalki:updates:get', () => updateState())
  ipcMain.handle('kalki:updates:check', () => checkForUpdatesNow())
  ipcMain.handle('kalki:updates:install', () => installDownloadedUpdate())
  ipcMain.handle('kalki:updates:dismissWhatsNew', () => dismissWhatsNew())
  ipcMain.handle('kalki:diagnostics:get', () => diagnosticsState())
  ipcMain.handle('kalki:diagnostics:openFolder', () => { openCrashFolder(); return true })
  ipcMain.handle('kalki:diagnostics:clear', () => clearCrashLogs())
  ipcMain.handle('kalki:bugs:summary', () => getBugDashboard({ sidecarPhase: sidecar.state.phase }))
  ipcMain.handle('kalki:bugs:submit', (_e, payload: unknown) => submitBugReport(payload, sidecar.state.phase))
  ipcMain.handle('kalki:bugs:captureScreen', () => captureBugScreenshot())
  ipcMain.handle('kalki:guide:getState', () => latestGuideState)
  ipcMain.handle('kalki:guide:start', (_e, goal: unknown) => {
    const { physicalBounds } = resolveTargetDisplay()
    return sidecar.request('POST', '/api/guide/start', { goal: String(goal ?? ''), displayBounds: physicalBounds })
  })
  ipcMain.handle('kalki:guide:next', () => {
    const { physicalBounds } = resolveTargetDisplay()
    return sidecar.request('POST', '/api/guide/next', { reason: 'manual', displayBounds: physicalBounds })
  })
  ipcMain.handle('kalki:guide:stop', () => sidecar.request('POST', '/api/guide/stop'))
  ipcMain.handle('kalki:guide:clickStep', () => {
    const { physicalBounds } = resolveTargetDisplay()
    return sidecar.request('POST', '/api/guide/click_step', { displayBounds: physicalBounds })
  })
  ipcMain.handle('kalki:guide:autoRun', (_e, enabled: unknown) => {
    return sidecar.request('POST', '/api/guide/auto_run', { enabled: Boolean(enabled) })
  })
  ipcMain.on('kalki:auth:close', () => {
    if (accountState().phase === 'waiting') cancelSignIn()
    windows.auth?.close()
  })
  ipcMain.on('kalki:auth:minimize', () => windows.auth?.minimize())

  // Voice: the notch page runs the microphone and playback; everyone else hears about it.
  ipcMain.on('voice:report', (_e, state: unknown) => {
    if (state && typeof state === 'object' && typeof (state as { phase?: unknown }).phase === 'string') {
      voicePhase = String((state as { phase: string }).phase)
      if (voicePhase !== 'idle' && lockController.isActive()) {
        lockController.cancel('Cancelled during voice session')
      }
    }
    broadcast('voice:state', state)
  })
  ipcMain.on('voice:toggle', () => send('notch', 'voice:toggle'))
  ipcMain.on('voice:say', (_e, text: unknown) => {
    if (typeof text === 'string' && text.trim()) send('notch', 'voice:say', text.trim())
  })
  ipcMain.on('notch:preview', (_e, payload: unknown) => send('notch', 'notch:preview', payload))
  ipcMain.on('pet:cue', (_e, payload: unknown) => send('pet', 'pet:cue', payload))
}

// ── Boot ─────────────────────────────────────────────────────────────────────

const ALLOWED_MEDIA_PERMS = new Set([
  'media',
  'speaker-selection',
  'audioCapture',
  'clipboard-read',
  'clipboard-sanitized-write',
])

function allowMicrophone(): void {
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => {
    callback(ALLOWED_MEDIA_PERMS.has(permission) && isOwnPage(contents.getURL()))
  })
  session.defaultSession.setPermissionCheckHandler((contents, permission, requestingOrigin) => {
    if (!ALLOWED_MEDIA_PERMS.has(permission)) return false
    if (contents) return isOwnPage(contents.getURL())
    return requestingOrigin === 'file://' || isOwnPage(requestingOrigin)
  })
}

const hitState: Record<'notch' | 'pet' | 'glitch', { rects: Electron.Rectangle[]; locked: boolean; catching: boolean }> = {
  notch: { rects: [], locked: false, catching: false },
  pet: { rects: [], locked: false, catching: false },
  glitch: { rects: [], locked: false, catching: false },
}

/** 25 times a second: does the cursor sit on an interactive overlay region? Only then take the mouse. */
function updateOverlayHit(kind: 'notch' | 'pet' | 'glitch', cursor = screen.getCursorScreenPoint(), blocked = false): boolean {
  const win = windows[kind]
  if (!win || win.isDestroyed()) return false
  const state = hitState[kind]
  const b = win.getBounds()
  const catching = !blocked && win.isVisible() && (state.locked || overlayContains(
    state.rects, cursor.x - b.x, cursor.y - b.y, win.webContents.getZoomFactor(),
  ))
  if (catching !== state.catching) {
    win.setIgnoreMouseEvents(!catching, { forward: true })
    state.catching = catching
  }
  return catching
}

function updateNotchAndPetHits(cursor = screen.getCursorScreenPoint()): void {
  // The pet can be above the notch in the Windows z-order after undocking or wandering.
  // Give the notch its own clicks while preserving the pet's mouse-up during a drag.
  const pet = windows.pet
  const petDragging = hitState.pet.locked && !!pet && !pet.isDestroyed() && pet.isVisible()
  const wasInside = hitState.notch.catching
  const notchCatching = updateOverlayHit('notch', cursor, petDragging)
  updateOverlayHit('pet', cursor, notchCatching)
  // A fully transparent Windows window may never receive mouseenter, even when
  // mouse events are enabled. Drive hover mode and closing from the same hit test.
  if (notchCatching !== wasInside) send('notch', 'notch:cursorInside', notchCatching)
}

function watchOverlayHits(): void {
  // Idle CPU: when the mouse is still and no overlay moved, resized, changed its hit areas or
  // lock, nothing can change, so the tick reads one cursor position and stops there.
  const kinds = ['notch', 'pet', 'glitch'] as const
  const watched = new WeakSet<BrowserWindow>()
  let geometry = 0
  const bump = (): void => { geometry++ }
  // Self-heal. The loop below only calls setIgnoreMouseEvents when it thinks the answer
  // changed, so if Windows and KALKI ever disagree (after sleep, a display or DPI change, or a
  // path that toggled click-through directly) a notch or pet stayed click-through until KALKI
  // was restarted. Re-apply the real state every 2 s and on wake; the next tick re-measures.
  const reassert = (): void => {
    let anyVisible = false
    for (const kind of kinds) {
      const win = windows[kind]
      if (win && !win.isDestroyed() && win.isVisible()) {
        anyVisible = true
        win.setIgnoreMouseEvents(!hitState[kind].catching, { forward: true })
      }
    }
    if (anyVisible) bump()
  }
  setInterval(reassert, 2000).unref()
  powerMonitor.on('resume', reassert)
  powerMonitor.on('unlock-screen', reassert)
  screen.on('display-metrics-changed', reassert)
  let lastSig = ''
  let lastPoll = 0
  setInterval(() => {
    const hasVisibleOverlay = kinds.some((k) => {
      const w = windows[k]
      return Boolean(w && !w.isDestroyed() && w.isVisible())
    })
    const anyCatching = kinds.some((k) => hitState[k].catching || hitState[k].locked)
    const interval = computeHitPollMs(Boolean(prefs().lowEndMode), hasVisibleOverlay, anyCatching)
    const now = Date.now()
    if (now - lastPoll < interval - 5) return
    lastPoll = now
    if (hitState.pet.locked && dragLockUntil > 0 && now > dragLockUntil) {
      hitState.pet.locked = false
      dragLockUntil = 0
    }
    if (!hasVisibleOverlay) return
    let sig = ''
    const rects: unknown[] = []
    for (const kind of kinds) {
      const win = windows[kind]
      if (win && !win.isDestroyed() && !watched.has(win)) {
        watched.add(win)
        for (const ev of ['move', 'resize', 'show', 'hide'] as const) win.on(ev as 'move', bump)
        bump()
      }
      sig += `${win && !win.isDestroyed() ? 'w' : '-'}${hitState[kind].locked ? 'L' : ''};`
      rects.push(hitState[kind].rects) // replaced, never mutated, when a window reports new hit areas
    }
    const cursor = screen.getCursorScreenPoint()
    sig += `${cursor.x},${cursor.y}|${geometry}`
    if (sig === lastSig && rects.every((r, i) => r === lastRects[i])) return
    lastSig = sig
    lastRects = rects
    updateNotchAndPetHits(cursor)
    updateOverlayHit('glitch', cursor)
  }, 40)
  let lastRects: unknown[] = []
}

function watchIdle(): void {
  // How long since the user last touched the keyboard or mouse: only query when a consumer is visible.
  setInterval(() => {
    const petVisible = Boolean(windows.pet && !windows.pet.isDestroyed() && windows.pet.isVisible())
    if (!petVisible && isMainHidden()) return
    broadcast('kalki:idle', powerMonitor.getSystemIdleTime())
  }, 5000)
}

async function boot(): Promise<void> {
  reportDesktopActive()
  restoreFocusDndSync()
  app.setAppUserModelId('xyz.getkalki.desktop')
  allowMicrophone()
  protocol.handle('kalki-audio', (req) => {
    const u = new URL(req.url)
    const trackId = u.searchParams.get('trackId') || u.searchParams.get('id') || ''
    const videoId = u.searchParams.get('videoId') || u.searchParams.get('v') || ''
    return sidecar.proxyAudio({ trackId, videoId }, req.headers.get('range'))
  })
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://*.youtube.com/*', 'https://*.youtube-nocookie.com/*'] },
    (details, callback) => {
      details.requestHeaders.Referer = 'https://www.youtube.com/'
      details.requestHeaders.Origin = 'https://www.youtube.com'
      callback({ requestHeaders: details.requestHeaders })
    },
  )
  registerIpc()
  sidecar.onChange((state: SidecarState) => {
    console.info(`[kalki] service ${state.phase} on port ${state.port}${state.owned ? ' (started by this app)' : ''}${state.detail ? `: ${state.detail}` : ''}`)
    broadcast('kalki:sidecar', state)
    if (state.phase === 'ready') {
      void pushCloudSession()
      // Enforce desktop push-to-talk vs wake-word preference over any stale user_config.json
      const wake = Boolean(prefs().wakeWordEnabled)
      void sidecar.request('POST', '/api/settings/save', { LISTEN_MODE: wake ? 'always' : 'push' })
      void sidecar.request('POST', wake ? '/api/listener/resume' : '/api/listener/pause', {})
      sidecar.setWakeListener(wake)
      syncMainHiddenState()
    }
    if (state.phase === 'failed') recordCrash('sidecar_failed', state.detail || 'sidecar failed')
  })
  sidecar.onEvent((ev) => {
    broadcast('kalki:event', ev)
    if (ev.type === 'focus') {
      syncFocusState(ev.data)
    } else if (ev.type === 'status' && ev.data && typeof ev.data === 'object' && 'focus' in ev.data) {
      syncFocusState((ev.data as { focus?: unknown }).focus)
    }
    if (ev.type === 'pet' && ev.data && typeof ev.data === 'object') {
      const petWin = windows.pet
      const rawPet = ev.data as Record<string, unknown>
      let targetDip: Electron.Rectangle | undefined
      const tr = rawPet.targetRect as { x?: number; y?: number; width?: number; height?: number } | undefined
      if (tr && typeof tr.x === 'number' && typeof tr.y === 'number' && typeof tr.width === 'number' && typeof tr.height === 'number') {
        targetDip = screen.screenToDipRect(null, { x: tr.x, y: tr.y, width: tr.width, height: tr.height })
      }
      if (petWin && !petWin.isDestroyed()) {
        if (prefs().petVisible && !prefs().petDocked && !petWin.isVisible()) petWin.showInactive()
        petWin.webContents.send('pet:cue', targetDip ? { ...rawPet, targetDip } : rawPet)
      }
    } else if (ev.type === 'guide' && ev.data && typeof ev.data === 'object') {
      handleGuideEvent(ev.data as Record<string, unknown>)
    }
  })
  createTray()
  initSync(sidecar, (s) => broadcast('kalki:sync', s))
  onAccountChange(onAccount)
  onAccountChange(planReminderOnAccount)
  void sidecar.start()
  enterApp()
  // Started by the sign-in link itself: restore the saved account first, so its slower
  // network check can't overwrite the sign-in the link is finishing.
  const coldLink = deepLinkIn(process.argv)
  void initAccount().finally(() => { if (coldLink) void handleDeepLink(coldLink) })
  startHotkey({ down: () => dispatchPtt(true), up: () => dispatchPtt(false) })
  applyPrefs(prefs())
  watchIdle()
  watchOverlayHits()
  watchFullscreen()
  const clampOverlaysToDisplays = (): void => {
    windows.notch?.setBounds(notchBounds())
    const pet = windows.pet
    if (pet && !pet.isDestroyed()) {
      const [x, y] = pet.getPosition()
      const p = clampToDisplay(x, y)
      placePet(pet, p.x, p.y)
    }
    if (windows.glitch && !windows.glitch.isDestroyed()) {
      windows.glitch.setBounds(glitchDisplayBounds())
    }
  }
  screen.on('display-metrics-changed', clampOverlaysToDisplays)
  screen.on('display-removed', clampOverlaysToDisplays)
  powerMonitor.on('lock-screen', () => lockController.notifyOsLocked())
  powerMonitor.on('unlock-screen', () => lockController.notifyOsUnlocked())
  initUpdater(
    (next) => broadcast('kalki:updates', next),
    () => { quitting = true; sidecar.stop() },
    () => showMain('settings'),
  )
}

// ── Account gate ─────────────────────────────────────────────────────────────
// The local workspace opens for everyone. The account window is used on demand.

let inApp = false

function createAuth(): BrowserWindow {
  const win = new BrowserWindow({
    width: 440, height: 600, resizable: false, maximizable: false, fullscreenable: false, frame: false,
    show: false, title: 'Sign in to KALKI', icon: iconPath(), backgroundColor: '#0a0a0b',
    webPreferences: { ...securePrefs },
  })
  win.once('ready-to-show', () => win.show())
  lockDown(win)
  win.on('closed', () => { delete windows.auth })
  load(win, 'auth')
  return win
}

function showSignIn(): BrowserWindow {
  const win = windows.auth && !windows.auth.isDestroyed() ? windows.auth : createAuth()
  windows.auth = win
  win.show()
  win.focus()
  return win
}

async function waitForCloudSignIn(signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return false
  if (accountState().phase !== 'signedIn') {
    const win = showSignIn()
    const signedIn = await new Promise<boolean>((resolve) => {
      const finish = (): void => {
        clearTimeout(timer)
        signal.removeEventListener('abort', finish)
        win.removeListener('closed', finish)
        unsubscribe()
        resolve(!signal.aborted && accountState().phase === 'signedIn')
      }
      const unsubscribe = onAccountChange((state) => {
        if (state.phase === 'signedIn' || (state.phase === 'signedOut' && !state.error)) finish()
      })
      const timer = setTimeout(finish, 10 * 60_000)
      signal.addEventListener('abort', finish, { once: true })
      win.once('closed', finish)
    })
    if (!signedIn) return false
  }
  if (signal.aborted || !(await pushCloudSession())) return false
  return !signal.aborted && accountState().phase === 'signedIn'
}

function clipChanged(): void {
  send('notch', 'kalki:clipHistory', prefs().clipboardHistory === false ? [] : clipHistory())
}

function leaveApp(): void {
  inApp = false
  clearPetIdleDestroy()
  if (pointerHideTimer) { clearTimeout(pointerHideTimer); pointerHideTimer = null }
  if (pointerDestroyTimer) { clearTimeout(pointerDestroyTimer); pointerDestroyTimer = null }
  lockController.dispose()
  for (const controller of chats.values()) controller.abort()
  chats.clear()
  for (const controller of voiceTurns.values()) controller.abort()
  voiceTurns.clear()
  activeThreadId = ''
  stopSync()
  stopClipHistory() // the next account must not see this one's copies
  clearShelf()
  void pushCloudSession()
  for (const kind of ['main', 'notch', 'pet', 'pointer', 'glitch'] as const) {
    const win = windows[kind]
    if (win && !win.isDestroyed()) {
      win.removeAllListeners('close')
      win.destroy()
    }
    delete windows[kind]
  }
}

function enterApp(user?: User, keepSetupOpen = false): void {
  inApp = true
  const p = user?.profile
  if (user && p?.onboarded) {
    // Returning account: no setup again, and its choices come back on this PC.
    if (!keepSetupOpen) applyPrefs(updatePrefs({ onboarded: true, ...(p.talkKey ? { talkKey: p.talkKey } : {}) }))
    void restoreLocalSettings(user)
  }
  if (shouldCreateNotchWindow(prefs()) && (!windows.notch || windows.notch.isDestroyed())) windows.notch = createNotch()
  if (!windows.main || windows.main.isDestroyed()) windows.main = createMain()
  applyPrefs(prefs())
  if (user) {
    startSync()
    if (prefs().clipboardHistory !== false) startClipHistory(clipChanged)
  }
}

let lastPlan = ''
let activeAccountId = ''

/** The signed-in account's plan as the server reported it; Free when signed out or unknown. */
function currentPlan(): Plan {
  const s = accountState()
  return s.phase === 'signedIn' ? normalizePlan(s.user.profile.plan) : 'free'
}

function onAccount(state: AccountState): void {
  broadcast('kalki:account', state)
  refreshTray()
  void pushCloudSession()
  if (state.phase === 'signedIn') {
    const keepSetupOpen = Boolean(windows.auth && !prefs().onboarded)
    windows.auth?.close()
    const plan = normalizePlan(state.user.profile.plan)
    if (activeAccountId !== state.user.id) {
      if (activeAccountId) leaveApp()
      activeAccountId = state.user.id
      enterApp(state.user, keepSetupOpen)
    }
    if (plan !== lastPlan) {
      // A plan bought or cancelled on the website: the local service gates features on it too.
      void serviceReady().then(async (ok) => {
        if (ok && activeAccountId === state.user.id && currentPlan() === plan) {
          await sidecar.request('POST', '/api/settings/save', { ACCOUNT_PLAN: plan })
        }
      })
    }
    lastPlan = plan
  } else if (state.phase === 'signedOut') {
    if (activeAccountId) {
      activeAccountId = ''
      lastPlan = ''
      if (inApp) leaveApp()
      enterApp()
      void serviceReady(5000).then(async (ok) => { if (ok && accountState().phase !== 'signedIn') await sidecar.request('POST', '/api/settings/save', { ACCOUNT_PLAN: 'free' }) })
    }
  }
}

async function serviceReady(ms = 45_000): Promise<boolean> {
  const until = Date.now() + ms
  while (sidecar.state.phase !== 'ready' && Date.now() < until) await new Promise((r) => setTimeout(r, 300))
  return sidecar.state.phase === 'ready'
}

/** Share the signed-in account URL + token in memory with the sidecar for KALKI Cloud AI. */
async function pushCloudSession(): Promise<boolean> {
  if (sidecar.state.phase !== 'ready') return false
  const creds = cloudCredentials()
  const result = await sidecar.request('POST', '/api/cloud/session', creds ?? { url: '', token: '' })
  return result.ok && Boolean(creds)
}

/** Put the account's saved name, personality, language, plan, and voice into KALKI's local service. */
async function restoreLocalSettings(user: User): Promise<void> {
  if (!(await serviceReady()) || activeAccountId !== user.id) return
  const p = user.profile
  const patch: Record<string, unknown> = { OWNER_NAME: p.name || user.firstName || user.name }
  if (p.persona) Object.assign(patch, { PERSONA: p.persona, ROAST_MODE: p.persona === 'savage' })
  Object.assign(patch, {
    HUMOR_LEVEL: p.humor,
    REPLY_LENGTH: p.replyLength,
    ACCOUNT_PLAN: normalizePlan(p.plan),
  })
  if (p.language) patch.STT_LANGUAGE = p.language
  if (p.foundVia) patch.ONBOARDING_SOURCE = p.foundVia
  if (p.workMode) patch.ONBOARDING_FOCUS = p.workMode
  if (p.ttsVoice) patch.TTS_VOICE = p.ttsVoice
  if (typeof p.stylePreset === 'string') patch.STYLE_PRESET = p.stylePreset
  if (typeof p.behaviorNotes === 'string') patch.BEHAVIOR_NOTES = p.behaviorNotes
  if (typeof p.proactive === 'boolean') patch.PROACTIVE_INTERACTIONS = p.proactive
  await sidecar.request('POST', '/api/settings/save', patch)
}

/** Save what's set on this PC (onboarding answers, name, personality, voice, talk key) with the account. */
async function syncProfileFromLocal(onboarded: boolean): Promise<Profile | null> {
  if (accountState().phase !== 'signedIn' || !(await serviceReady(5000))) return null
  const r = await sidecar.request('GET', '/api/settings/get')
  const v = ((r.data as { settings?: Record<string, unknown> })?.settings ?? {}) as Record<string, unknown>
  const persona = ['buddy', 'savage', 'calm'].includes(String(v.PERSONA)) ? String(v.PERSONA) : 'buddy'
  const patch: Record<string, unknown> = {
    name: String(v.OWNER_NAME ?? '').replace(/^YourName$/, ''),
    persona,
    humor: Number(v.HUMOR_LEVEL ?? 1),
    replyLength: String(v.REPLY_LENGTH ?? 'normal'),
    talkKey: prefs().talkKey,
    language: String(v.STT_LANGUAGE ?? 'en-IN'),
    foundVia: String(v.ONBOARDING_SOURCE ?? ''),
    workMode: String(v.ONBOARDING_FOCUS ?? ''),
    ttsVoice: String(v.TTS_VOICE ?? 'en-US-AndrewNeural'),
    stylePreset: String(v.STYLE_PRESET ?? ''),
    behaviorNotes: String(v.BEHAVIOR_NOTES ?? ''),
    proactive: v.PROACTIVE_INTERACTIONS !== false,
    appVersion: app.getVersion(),
    osInfo: `Windows ${os.release()} (${process.arch})`,
  }
  if (onboarded) patch.onboarded = true
  return saveProfile(patch as Partial<Profile>)
}

app.on('before-quit', () => {
  quitting = true
  restoreFocusDndSync()
  lockController.dispose()
  try { globalShortcut.unregisterAll() } catch { /* noop */ }
  for (const controller of chats.values()) controller.abort()
  for (const controller of voiceTurns.values()) controller.abort()
  stopSync()
  stopHotkey()
  sidecar.stop()
})

// KALKI lives in the tray: closing windows never quits it.
app.on('window-all-closed', () => { /* stay running */ })
