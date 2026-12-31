import { trayLabels } from './trayLabels'
/**
 * KALKI desktop entry point: orchestrates single-instance lock, window factory,
 * overlay controllers, account lifecycle, tray, IPC handlers, sidecar & updater.
 */
import { app, type BrowserWindow, globalShortcut, Menu, nativeImage, powerMonitor, protocol, screen, session, Tray } from 'electron'
import { join } from 'node:path'
import { accountState, deepLinkIn, handleDeepLink, initAccount, onAccountChange, PROTOCOL, refreshAccount, registerProtocol, signOut } from './account'
import { installMarketplacePackFromSite, installThemeFromSite, refreshThemeAccess, reconcileMarketplaceEntitlements } from './themes'
import { createAccountLifecycle } from './accountLifecycle'
import { initCrashReporting, recordCrash } from './crash'
import { restoreFocusDndSync, syncFocusState } from './dndRegistry'
import { resolveTargetDisplay } from './guideOverlay'
import { setRageCancelEscape, startHotkey, stopHotkey } from './hotkey'
import { type OverlayHitState, registerIpc, type WinKind } from './ipcHandlers'
import { createLiveCopilotController } from './liveCopilotController'
import { LockController } from './lockController'
import { shouldCreateNotchWindow } from './overlayLifecycle'
import { createOverlayControllers } from './overlayControllers'
import { planReminderOnAccount } from './planReminder'
import { prefs } from './prefs'
import type { GuardReason, RageState } from './rageLockLogic'
import { Sidecar, type SidecarState } from './sidecar'
import { initSync, stopSync, syncOnReturn } from './sync'
import { initUpdater } from './updater'
import { reportDesktopActive } from './usageTelemetry'
import { allowMicrophone, createWindowManager, iconPath, installIpcOriginGuard, PET, PET_FIGURE } from './windowFactory'

const sidecar = new Sidecar()
const windows: Partial<Record<WinKind, BrowserWindow>> = {}
let tray: Tray | null = null
let quitting = false
let voicePhase = 'idle'
let activeThreadId = ''
const chats = new Map<string, AbortController>()
const voiceTurns = new Map<string, AbortController>()
const startedHidden = process.argv.includes('--hidden')

const hitState: OverlayHitState = {
  notch: { rects: [], locked: false, catching: false },
  pet: { rects: [], locked: false, catching: false },
  glitch: { rects: [], locked: false, catching: false },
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
registerProtocol(app.getAppPath())

const winMgr = createWindowManager({
  windows,
  hitState,
  sidecar,
  startedHidden,
  isQuitting: () => quitting,
  getLastRageState: () => lastRageState,
  onRefreshAccount: () => refreshAccount(),
  onResolveGuideDisplay: () => resolveTargetDisplay(),
})

installIpcOriginGuard(winMgr.windowOf)

const lockController = new LockController({
  getPrefs: () => ({ ...prefs(), rageLockEnabled: prefs().labsEnabled && prefs().rageLockEnabled }),
  isSystemLocked: () => {
    try { return powerMonitor.getSystemIdleState(1) === 'locked' } catch { return false }
  },
  getGuard: (): GuardReason | null => {
    if (!prefs().onboarded) return 'onboarding'
    if (overlay.isDraggingPet()) return 'drag'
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
    if (result.ok && prefs().rageLockAction === 'sleep') {
      setTimeout(() => { void sidecar.request('POST', '/api/system/power', { action: 'sleep', confirmed: true }) }, 1500)
    }
    return result
  },
  openOverlay: winMgr.openGlitchOverlay,
  closeOverlay: winMgr.closeGlitchOverlay,
  setEscapeHandler: setRageCancelEscape,
  onStateChange: (next) => {
    lastRageState = next
    winMgr.broadcast('pet:rageState', next)
  },
  onDiagLog: (code, detail) => console.info(`[kalki] ${code}: ${detail}`),
  onUnlockedFromRage: () => {
    winMgr.send('pet', 'pet:cue', { pose: 'smirk', text: 'Next time think twice before poking me.' })
  },
})

const overlay = createOverlayControllers({
  sidecar,
  windows,
  hitState,
  lockController,
  winMgr,
  isInApp: () => acct.isInApp(),
  setQuitting: () => { quitting = true },
  refreshTray,
})

const liveCopilot = createLiveCopilotController({
  sidecar,
  broadcast: winMgr.broadcast,
  onUpgradeRequired: () => {
    if (windows.main && !windows.main.isDestroyed() && windows.main.isVisible()) winMgr.showMain('plan')
    else if (windows.notch && !windows.notch.isDestroyed() && prefs().notchMode !== 'off') {
      winMgr.send('notch', 'notch:preview', { open: true, tab: 'chat' })
    }
  },
  onScreenSharingChanged: (sharing) => {
    overlay.setLiveSharing(sharing)
    const protect = sharing || Boolean(prefs().notchContentProtected)
    for (const kind of ['notch', 'pet'] as const) {
      const w = windows[kind]
      if (w && !w.isDestroyed()) {
        try { w.setContentProtection(protect) } catch { /* ignore */ }
      }
    }
  },
})

function stopLive(): void {
  void liveCopilot.stop().catch(() => undefined)
}

const acct = createAccountLifecycle({
  stopLive,
  sidecar,
  windows,
  chats,
  voiceTurns,
  lockController,
  setActiveThreadId: (id) => { activeThreadId = id },
  clearGuideAndPetTimers: overlay.clearAllTimers,
  createAuth: winMgr.createAuth,
  createMain: winMgr.createMain,
  createNotch: winMgr.createNotch,
  shouldCreateNotchWindow,
  applyPrefs: overlay.applyPrefs,
  broadcast: winMgr.broadcast,
  send: winMgr.send,
  refreshTray,
})

function refreshTray(): void {
  if (!tray) return
  const p = prefs()
  const signedIn = accountState().phase === 'signedIn'
  const label = (key: string) => trayLabels[p.uiLanguage]?.[key] ?? key
  const restore = { label: label('Restart notch and companion'), click: () => overlay.restoreOverlays() }
  const quit = { label: label('Quit KALKI'), click: () => { quitting = true; app.quit() } }
  tray.setContextMenu(Menu.buildFromTemplate(signedIn ? [
    { label: label('Open KALKI'), click: () => winMgr.showMain() },
    restore,
    { label: p.petVisible ? label('Hide the companion') : label('Show the companion'), click: () => { overlay.setPetVisible(!prefs().petVisible); refreshTray() } },
    { type: 'separator' },
    { label: label('Sign out'), click: () => signOut() },
    quit,
  ] : [
    restore,
    { label: label('Sign in to KALKI'), click: () => acct.showSignIn() },
    { type: 'separator' },
    quit,
  ]))
}

function createTray(): void {
  const icon = iconPath()
  tray = new Tray(icon ? nativeImage.createFromPath(icon) : nativeImage.createEmpty())
  tray.setToolTip('KALKI')
  tray.on('click', () => (accountState().phase === 'signedIn' ? winMgr.showMain() : acct.showSignIn()))
  refreshTray()
}

async function routeIncomingDeepLink(raw: string): Promise<void> {
  let u: URL | null = null
  try { u = new URL(raw) } catch { u = null }
  if (u?.protocol === `${PROTOCOL}:` && (u.hostname === 'install-theme' || u.hostname === 'install-pack')) {
    const id = u.searchParams.get('id') ?? ''
    winMgr.showMain('settings')
    if (id) {
      const res = u.hostname === 'install-pack'
        ? await installMarketplacePackFromSite(id)
        : await installThemeFromSite(id)
      const notice = 'message' in res && res.message
        ? res.message
        : res.ok
          ? `Synced & applied: ${res.theme?.name ?? id}`
          : (res.error || 'Could not install pack.')
      winMgr.broadcast('kalki:themeNotice', notice)
    }
    return
  }
  await handleDeepLink(raw)
}

let accountReady = false
let pendingUrl: string | undefined
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Windows starts a second copy for a kalki:// link (or a second launch): hand it over.
  app.on('second-instance', (_event, argv) => {
    const link = deepLinkIn(argv)
    if (link) {
      void routeIncomingDeepLink(link)
      if (!link.startsWith(`${PROTOCOL}://install-theme`) && !link.startsWith(`${PROTOCOL}://install-pack`)) {
        if (windows.auth?.isMinimized()) windows.auth.restore()
        windows.auth?.show()
        windows.auth?.focus()
      }
    } else if (accountState().phase === 'signedIn') {
      winMgr.showMain()
    } else {
      acct.showSignIn()
    }
  })
  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (app.isReady() && accountReady) void routeIncomingDeepLink(url)
    else pendingUrl = url
  })
  app.on('activate', () => {
    if (!accountReady) return
    if (acct.isInApp()) winMgr.showMain()
    else acct.showSignIn()
  })
  app.whenReady().then(boot)
}

async function boot(): Promise<void> {
  reportDesktopActive()
  restoreFocusDndSync()
  if (process.platform === 'win32') app.setAppUserModelId('xyz.getkalki.desktop')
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
  registerIpc({
    sidecar,
    windows,
    chats,
    voiceTurns,
    hitState,
    lockController,
    petDimensions: { width: PET.width, height: PET.height, figure: PET_FIGURE },
    getActiveThreadId: () => activeThreadId,
    setActiveThreadId: (id) => { activeThreadId = id },
    getVoicePhase: () => voicePhase,
    setVoicePhase: (phase) => { voicePhase = phase },
    getShortcutWarning: overlay.getShortcutWarning,
    getFullscreenAside: overlay.getFullscreenAside,
    getLatestGuideState: overlay.getLatestGuideState,
    getLatestNumbersState: overlay.getLatestNumbersState,
    liveCopilot,
    setDragLockUntil: overlay.setDragLockUntil,
    isMainHidden: winMgr.isMainHidden,
    broadcast: winMgr.broadcast,
    send: winMgr.send,
    windowOf: winMgr.windowOf,
    showMain: winMgr.showMain,
    applyPrefs: overlay.applyPrefs,
    waitForCloudSignIn: acct.waitForCloudSignIn,
    serviceState: acct.serviceState,
    saveSettings: acct.saveSettings,
    syncProfileFromLocal: acct.syncProfileFromLocal,
    clipChanged: acct.clipChanged,
    cornerPosition: winMgr.cornerPosition,
    placePet: winMgr.placePet,
    clampToDisplay: winMgr.clampToDisplay,
    petMenu: overlay.petMenu,
    dockPet: overlay.dockPet,
    undockPet: overlay.undockPet,
    trackCursorPetDrag: overlay.trackCursorPetDrag,
    runTour: overlay.runTour,
    updateOverlayHit: winMgr.updateOverlayHit,
    updateNotchAndPetHits: winMgr.updateNotchAndPetHits,
    setNotchShellState: winMgr.setNotchShellState,
  })
  sidecar.onChange((state: SidecarState) => {
    console.info(`[kalki] service ${state.phase} on port ${state.port}${state.owned ? ' (started by this app)' : ''}${state.detail ? `: ${state.detail}` : ''}`)
    acct.engineChanged()
    winMgr.broadcast('kalki:sidecar', acct.serviceState())
    if (state.phase === 'ready') {
      void acct.pushCloudSession()
      const wake = Boolean(prefs().wakeWordEnabled)
      void sidecar.request('POST', '/api/settings/save', { LISTEN_MODE: wake ? 'always' : 'push' })
      void sidecar.request('POST', wake ? '/api/listener/resume' : '/api/listener/pause', {})
      sidecar.setWakeListener(wake)
      if (acct.isInApp()) winMgr.syncMainHiddenState()
    }
    if (state.phase !== 'ready') liveCopilot.reset()
    if (state.phase === 'failed') recordCrash('sidecar_failed', state.detail || 'sidecar failed')
  })
  sidecar.onEvent((ev) => {
    if (acct.serviceState().phase !== 'ready' || !acct.isInApp()) return
    if (ev.type === 'live') {
      if (!ev.data || typeof ev.data !== 'object' || !liveCopilot.acceptState(ev.data)) return
      winMgr.broadcast('live:state', ev.data)
    }
    winMgr.broadcast('kalki:event', ev)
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
      overlay.handleGuideEvent(ev.data as Record<string, unknown>)
    } else if (ev.type === 'numbers' && ev.data && typeof ev.data === 'object') {
      overlay.handleNumbersEvent(ev.data as Record<string, unknown>)
    } else if (ev.type === 'guide_clicking' && ev.data && typeof ev.data === 'object') {
      overlay.handleGuideClicking(ev.data as Record<string, unknown>)
    } else if (ev.type === 'guide_overlay_hide' && ev.data && typeof ev.data === 'object') {
      overlay.handleGuideOverlayHide(ev.data as Record<string, unknown>)
    }
  })
  createTray()
  initSync(sidecar, (s) => winMgr.broadcast('kalki:sync', s), () =>
    !!windows.main && !windows.main.isDestroyed() && windows.main.isFocused() && powerMonitor.getSystemIdleTime() < 300)
  app.on('browser-window-focus', (_event, window) => {
    if (window === windows.main) syncOnReturn()
  })
  onAccountChange(acct.onAccount)
  onAccountChange(planReminderOnAccount)
  onAccountChange((s) => {
    if (s.phase === 'signedIn') refreshThemeAccess()
    if (s.phase === 'signedIn' && !s.offline) {
      void reconcileMarketplaceEntitlements()
    }
  })
  void sidecar.start()
  await initAccount()
  accountReady = true
  const coldLink = pendingUrl ?? deepLinkIn(process.argv)
  pendingUrl = undefined
  if (coldLink) await routeIncomingDeepLink(coldLink)
  const st = accountState()
  if (st.phase === 'signedIn') {
    if (!acct.isInApp()) acct.enterApp(st.user)
  } else {
    acct.showSignIn()
  }
  startHotkey({
    down: () => { if (acct.isInApp()) winMgr.dispatchPtt(true); else acct.showSignIn() },
    up: () => { if (acct.isInApp()) winMgr.dispatchPtt(false) },
    copilotToggle: () => {
      if (!acct.isInApp()) { acct.showSignIn(); return }
      void liveCopilot.toggle()
    },
  })
  overlay.applyPrefs(prefs())
  overlay.watchIdle()
  overlay.watchOverlayHits()
  overlay.watchFullscreen()
  const clampOverlaysToDisplays = (): void => {
    winMgr.applyNotchGeometry(true)
    const pet = windows.pet
    if (pet && !pet.isDestroyed()) {
      const [x, y] = pet.getPosition()
      const p = winMgr.clampToDisplay(x, y)
      winMgr.placePet(pet, p.x, p.y)
    }
    if (windows.glitch && !windows.glitch.isDestroyed()) {
      windows.glitch.setBounds(winMgr.glitchDisplayBounds())
    }
  }
  screen.on('display-added', clampOverlaysToDisplays)
  screen.on('display-metrics-changed', clampOverlaysToDisplays)
  screen.on('display-removed', clampOverlaysToDisplays)
  powerMonitor.on('resume', () => { void refreshAccount(0); syncOnReturn() })
  powerMonitor.on('lock-screen', () => {
    lockController.notifyOsLocked()
    stopLive()
  })
  powerMonitor.on('suspend', stopLive)
  powerMonitor.on('unlock-screen', () => lockController.notifyOsUnlocked())
  initUpdater(
    (next) => winMgr.broadcast('kalki:updates', next),
    () => { quitting = true; sidecar.stop() },
    () => winMgr.showMain('settings'),
  )
}

app.on('before-quit', () => {
  quitting = true
  restoreFocusDndSync()
  overlay.dispose()
  lockController.dispose()
  try { globalShortcut.unregisterAll() } catch { /* noop */ }
  for (const controller of chats.values()) controller.abort()
  for (const controller of voiceTurns.values()) controller.abort()
  stopSync()
  stopHotkey()
  sidecar.disconnectLiveStream()
  sidecar.stop()
})

// KALKI lives in the tray: closing windows never quits it.
app.on('window-all-closed', () => { /* stay running */ })
