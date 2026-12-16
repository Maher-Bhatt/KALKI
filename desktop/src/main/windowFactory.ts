/**
 * Electron BrowserWindow factory, security hardening (origin guards, webview blocking,
 * sandboxed preload, permission allowlist), and overlay hit-testing primitives.
 */
import {
  app, BrowserWindow, ipcMain, screen, session, shell,
  type BrowserWindowConstructorOptions, type WebContents,
} from 'electron'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { recordCrash } from './crash'
import type { OverlayHitKind, OverlayHitState, WinKind } from './ipcHandlers'
import { overlayContains } from './overlayHitTest'
import { prefs } from './prefs'
import type { RageState } from './rageLockLogic'
import type { Sidecar } from './sidecar'
import { reportDesktopActive } from './usageTelemetry'

export const NOTCH = { width: 580, height: 440 }
/** Room for the pet figurine and optional guide cue. */
export const PET = { width: 280, height: 300 }
export const PET_FIGURE = 148

const ALLOWED_MEDIA_PERMS = new Set([
  'media',
  'speaker-selection',
  'audioCapture',
  'clipboard-read',
  'clipboard-sanitized-write',
])

export function iconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? '', 'kalki_icon.ico'),
    resolve(app.getAppPath(), '..', 'assets', 'kalki_icon.ico'),
  ]
  return candidates.find((p) => existsSync(p))
}

/** Windows 11 (build 22000+) has the acrylic backdrop; elsewhere the window is solid. */
export function supportsAcrylic(): boolean {
  if (process.platform !== 'win32') return false
  return Number(process.getSystemVersion().split('.')[2] || 0) >= 22000
}

const OWN_RENDERER_FILES = new Set([
  resolve(__dirname, '../renderer/index.html').toLowerCase(),
  resolve(__dirname, '../renderer/overlay.html').toLowerCase(),
])

export function isOwnPage(url: string): boolean {
  try {
    const parsed = new URL(url)
    const devBase = process.env.ELECTRON_RENDERER_URL
    if (devBase) {
      const devUrl = new URL(devBase)
      if (parsed.origin === devUrl.origin) return true
    }
    if (parsed.protocol === 'file:') {
      const localPath = resolve(fileURLToPath(parsed)).toLowerCase()
      return OWN_RENDERER_FILES.has(localPath)
    }
    return false
  } catch {
    return false
  }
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

let ipcGuardInstalled = false
export function installIpcOriginGuard(): void {
  if (ipcGuardInstalled) return
  ipcGuardInstalled = true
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

  app.on('web-contents-created', (_e, contents) => {
    // KALKI never uses <webview>; refuse any attempt to attach one.
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
}

export function allowMicrophone(): void {
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => {
    callback(ALLOWED_MEDIA_PERMS.has(permission) && isOwnPage(contents.getURL()))
  })
  session.defaultSession.setPermissionCheckHandler((contents, permission, requestingOrigin) => {
    if (!ALLOWED_MEDIA_PERMS.has(permission)) return false
    if (contents) return isOwnPage(contents.getURL())
    return requestingOrigin === 'file://' || isOwnPage(requestingOrigin)
  })
}

const securePrefs: BrowserWindowConstructorOptions['webPreferences'] = {
  preload: join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
}

/** No popups, no navigating away; http(s) links open in the user's browser. */
export function lockDown(win: BrowserWindow): void {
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

/** The main window gets the page with the boot splash; the see-through overlays don't. */
function rendererUrl(win: WinKind): { url?: string; file?: string; query: Record<string, string> } {
  const query: Record<string, string> = { win, glass: win === 'main' && supportsAcrylic() && !prefs().lowEndMode ? '1' : '0' }
  const page = win === 'main' ? 'index.html' : 'overlay.html'
  if (process.env.ELECTRON_RENDERER_URL) return { url: `${process.env.ELECTRON_RENDERER_URL}/${page}?${new URLSearchParams(query)}`, query }
  return { file: join(__dirname, '../renderer', page), query }
}

export function loadRenderer(win: BrowserWindow, kind: WinKind): void {
  const target = rendererUrl(kind)
  if (target.url) win.loadURL(target.url)
  else win.loadFile(target.file!, { query: target.query })
}

export interface WindowManagerDeps {
  windows: Partial<Record<WinKind, BrowserWindow>>
  hitState: OverlayHitState
  sidecar: Sidecar
  startedHidden: boolean
  isQuitting: () => boolean
  getLastRageState: () => RageState
  onRefreshAccount: () => Promise<unknown>
  onResolveGuideDisplay: () => { display: Electron.Display }
}

export function createWindowManager(deps: WindowManagerDeps) {
  const { windows, hitState, sidecar } = deps
  let lastHiddenAt = 0
  let pendingPttDown = false

  function broadcast(channel: string, payload: unknown): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send(channel, payload)
    }
  }

  function send(kind: WinKind, channel: string, payload?: unknown): void {
    const win = windows[kind]
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
  }

  function windowOf(contents: WebContents): WinKind | null {
    for (const [kind, win] of Object.entries(windows) as Array<[WinKind, BrowserWindow]>) {
      if (win && !win.isDestroyed() && win.webContents === contents) return kind
    }
    return null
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

  function isMainHidden(): boolean {
    const win = windows.main
    return !win || win.isDestroyed() || !win.isVisible() || win.isMinimized()
  }

  function syncMainHiddenState(hidden = isMainHidden()): void {
    if (sidecar.state.phase !== 'ready') return
    void sidecar.request('GET', `/api/status?hidden=${hidden ? '1' : '0'}`).catch(() => undefined)
  }

  function raiseOverlays(): void {
    for (const kind of ['notch', 'pet'] as const) {
      const w = windows[kind]
      if (w && !w.isDestroyed() && w.isVisible()) w.moveTop()
    }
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
      if (!deps.startedHidden || !prefs().onboarded) {
        win.show()
        syncMainHiddenState(false)
        broadcast('kalki:appOpened', { reason: 'boot', hiddenDurationSec: 0 })
      } else {
        syncMainHiddenState(true)
      }
    })
    lockDown(win)
    win.on('close', (event) => {
      if (!deps.isQuitting()) {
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
    win.on('focus', () => { void deps.onRefreshAccount() })
    loadRenderer(win, 'main')
    return win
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

  function dispatchPtt(down: boolean): void {
    const notch = windows.notch
    if (!notch || notch.isDestroyed() || notch.webContents.isLoadingMainFrame()) {
      pendingPttDown = down
      return
    }
    pendingPttDown = false
    notch.webContents.send(down ? 'ptt:down' : 'ptt:up')
  }

  function updateOverlayHit(kind: OverlayHitKind, cursor = screen.getCursorScreenPoint(), blocked = false): boolean {
    const win = windows[kind]
    if (!win || win.isDestroyed()) return false
    const state = hitState[kind]
    const b = win.getBounds()
    const catching = !blocked && win.isVisible() && (state.locked || overlayContains(
      state.rects, cursor.x - b.x, cursor.y - b.y, win.webContents.getZoomFactor(),
    ))
    if (catching !== state.catching) {
      if (catching) win.setIgnoreMouseEvents(false)
      else win.setIgnoreMouseEvents(true, { forward: true })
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
    win.on('closed', () => { if (windows.notch === win) delete windows.notch })
    loadRenderer(win, 'notch')
    return win
  }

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

  function cornerPosition(corner: ReturnType<typeof prefs>['companionCorner']): { x: number; y: number } {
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
    win.on('show', () => updateNotchAndPetHits())
    win.on('hide', () => {
      if (windows.pet !== win) return
      hitState.pet.locked = false
      updateNotchAndPetHits()
    })
    win.on('closed', () => { if (windows.pet === win) delete windows.pet })
    hitState.pet = { rects: [], locked: false, catching: false }
    loadRenderer(win, 'pet')
    return win
  }

  function createPointer(): BrowserWindow {
    const { display } = deps.onResolveGuideDisplay()
    const win = new BrowserWindow({
      ...display.bounds, frame: false, transparent: true, resizable: false, movable: false, hasShadow: false,
      skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, fullscreenable: false,
      backgroundColor: '#00000000',
      webPreferences: { ...securePrefs, backgroundThrottling: false },
    })
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    win.setIgnoreMouseEvents(true)
    try { win.setContentProtection(true) } catch { /* unsupported on some virtual displays */ }
    lockDown(win)
    win.on('closed', () => { delete windows.pointer })
    loadRenderer(win, 'pointer')
    return win
  }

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
        win.webContents.send('pet:rageState', deps.getLastRageState())
      }
    })
    win.on('closed', () => {
      hitState.glitch.rects = []
      hitState.glitch.locked = false
      hitState.glitch.catching = false
      delete windows.glitch
    })
    loadRenderer(win, 'glitch')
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
    gw.webContents.send('pet:rageState', deps.getLastRageState())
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

  function createAuth(): BrowserWindow {
    const win = new BrowserWindow({
      width: 440, height: 600, resizable: false, maximizable: false, fullscreenable: false, frame: false,
      show: false, title: 'Sign in to KALKI', icon: iconPath(), backgroundColor: '#0a0a0b',
      webPreferences: { ...securePrefs },
    })
    win.once('ready-to-show', () => win.show())
    lockDown(win)
    win.on('closed', () => { delete windows.auth })
    loadRenderer(win, 'auth')
    return win
  }

  return {
    broadcast,
    send,
    windowOf,
    destroyOverlay,
    isMainHidden,
    syncMainHiddenState,
    createMain,
    showMain,
    notchBounds,
    dispatchPtt,
    updateOverlayHit,
    updateNotchAndPetHits,
    createNotch,
    clampToDisplay,
    placePet,
    cornerPosition,
    createPet,
    createPointer,
    glitchDisplayBounds,
    openGlitchOverlay,
    closeGlitchOverlay,
    createAuth,
  }
}

export type WindowManager = ReturnType<typeof createWindowManager>
