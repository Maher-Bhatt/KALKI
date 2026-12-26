/**
 * Overlay window controllers: visual screen guide pointer, pet drag/dock/menu,
 * fullscreen suppression, companion shortcut, overlay hit-testing loop, idle poll, and tour.
 */
import { app, globalShortcut, Menu, powerMonitor, screen, type BrowserWindow } from 'electron'
import { trayLabels } from './trayLabels'
import { sceneFor, shouldPlay } from './appScene'
import { enableFocusDnd, isFocusActive, restoreFocusDnd } from './dndRegistry'
import { foregroundApp, foregroundGeometry } from './foreground'
import { isRealFullscreen, otherAppFullscreen } from './fullscreen'
import { computeGuidePlacement, normalizeBox, resolveTargetDisplay } from './guideOverlay'
import { fireCopilotToggle, hotkeyAvailable, isPrimaryButtonDown, onceLeftMouseUp, setCopilotKey, setTalkKey, suppressGuideTargetClick, toElectronAccelerator, watchScreenGuideTarget } from './hotkey'
import type { OverlayHitState, WinKind } from './ipcHandlers'
import type { LockController } from './lockController'
import { computeUndockedPetPoint } from './notchBoundsLogic'
import { computeHitPollMs, shouldCreateNotchWindow, shouldKeepPetWindow, shouldPollFullscreen } from './overlayLifecycle'
import { dragShouldEnd, dropAction, leaseExpired, overDock, visibleDockBounds, DRAG_MAX_MS } from './petDragLogic'
import { prefs, updatePrefs, type Prefs } from './prefs'
import type { Sidecar } from './sidecar'
import { PET, PET_FIGURE, type WindowManager } from './windowFactory'

export interface OverlayControllerDeps {
  sidecar: Sidecar
  windows: Partial<Record<WinKind, BrowserWindow>>
  hitState: OverlayHitState
  lockController: LockController
  winMgr: WindowManager
  isInApp: () => boolean
  setQuitting: () => void
  refreshTray: () => void
}

export function createOverlayControllers(deps: OverlayControllerDeps) {
  const { sidecar, windows, hitState, lockController, winMgr } = deps

  let liveSharing = false
  let draggingPet = false
  let dragLockUntil = 0
  let endPetDrag: (() => void) | null = null
  let latestGuideState: Record<string, unknown> = { active: false }
  let latestNumbersState: Record<string, unknown> = { active: false, badges: [] }
  let pointerHideTimer: ReturnType<typeof setTimeout> | null = null
  let pointerDestroyTimer: ReturnType<typeof setTimeout> | null = null
  let petIdleDestroyTimer: ReturnType<typeof setTimeout> | null = null
  let overlayTempHideTimer: ReturnType<typeof setTimeout> | null = null
  let tourTimers: NodeJS.Timeout[] = []
  let registeredCompanionShortcut = ''
  let registeredCopilotShortcut = ''
  let shortcutWarning = ''
  let fullscreenAside = false
  const watcherIntervals: Array<ReturnType<typeof setInterval>> = []
  let hitPollTimeout: ReturnType<typeof setTimeout> | null = null

  function clearPetIdleDestroy(): void {
    if (petIdleDestroyTimer) {
      clearTimeout(petIdleDestroyTimer)
      petIdleDestroyTimer = null
    }
  }

  function clearAllTimers(): void {
    clearPetIdleDestroy()
    if (pointerHideTimer) { clearTimeout(pointerHideTimer); pointerHideTimer = null }
    if (pointerDestroyTimer) { clearTimeout(pointerDestroyTimer); pointerDestroyTimer = null }
    if (overlayTempHideTimer) { clearTimeout(overlayTempHideTimer); overlayTempHideTimer = null }
  }

  function physicalRectFor(win: BrowserWindow | undefined): Electron.Rectangle | null {
    if (!win || win.isDestroyed() || !win.isVisible()) return null
    try {
      return screen.dipToScreenRect(null, win.getBounds())
    } catch {
      return null
    }
  }

  function syncOverlayBoundsToSidecar(): void {
    void sidecar.request('POST', '/api/guide/overlay_state', {
      notch: physicalRectFor(windows.notch),
      pet: physicalRectFor(windows.pet),
    })
  }

  function handleGuideClicking(data: Record<string, unknown>): void {
    if (Boolean(data.active)) suppressGuideTargetClick(1200)
  }

  function handleGuideOverlayHide(data: Record<string, unknown>): void {
    const hideId = typeof data.hideId === 'string' ? data.hideId : ''
    const durationMs = Math.max(25, Math.min(200, Number(data.durationMs ?? 35) || 35))
    const targets = Array.isArray(data.targets) ? data.targets.map((v) => String(v)) : ['notch', 'pet']
    const hidden: BrowserWindow[] = []
    let failed = false
    suppressGuideTargetClick(1200)

    for (const kind of targets) {
      if (kind !== 'notch' && kind !== 'pet') continue
      const win = windows[kind]
      if (!win || win.isDestroyed() || !win.isVisible()) continue
      try {
        win.hide()
        hidden.push(win)
      } catch {
        failed = true
      }
    }

    if (hideId) {
      void sidecar.request('POST', '/api/guide/overlay_ack', { hideId, ok: !failed })
    }

    if (overlayTempHideTimer) {
      clearTimeout(overlayTempHideTimer)
      overlayTempHideTimer = null
    }
    if (hidden.length > 0) {
      overlayTempHideTimer = setTimeout(() => {
        overlayTempHideTimer = null
        if (fullscreenAside) return
        for (const win of hidden) {
          if (!win.isDestroyed()) {
            try { win.showInactive() } catch { /* ignore */ }
          }
        }
      }, durationMs)
    }
  }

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
    syncOverlayBoundsToSidecar()

    if (!active || !prefs().screenGuidePointer) {
      watchScreenGuideTarget(null, null, null)
      const { display } = resolveTargetDisplay()
      const homeLocalDip = petBounds
        ? { x: petBounds.x - display.bounds.x + 80, y: petBounds.y - display.bounds.y + PET.height - 90 }
        : undefined
      const payload = { ...raw, active: false, homeLocalDip }
      latestGuideState = payload
      winMgr.broadcast('guide:state', payload)
      if (windows.pointer && !windows.pointer.isDestroyed()) {
        pointerHideTimer = setTimeout(() => {
          if (!latestGuideState.active && !latestNumbersState.active) windows.pointer?.hide()
        }, 420)
        pointerDestroyTimer = setTimeout(() => {
          if (!latestGuideState.active && !latestNumbersState.active) winMgr.destroyOverlay('pointer')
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
      windows.pointer = winMgr.createPointer()
      windows.pointer.once('ready-to-show', () => {
        if (latestGuideState.active) windows.pointer?.webContents.send('guide:state', latestGuideState)
      })
    }
    const pw = windows.pointer
    pw.setBounds(db)
    pw.setIgnoreMouseEvents(true)
    if (!pw.isVisible()) pw.showInactive()
    pw.moveTop()

    winMgr.broadcast('guide:state', payload)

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

  function handleNumbersEvent(raw: Record<string, unknown>): void {
    if (pointerHideTimer) { clearTimeout(pointerHideTimer); pointerHideTimer = null }
    if (pointerDestroyTimer) { clearTimeout(pointerDestroyTimer); pointerDestroyTimer = null }
    const active = Boolean(raw.active) && Array.isArray(raw.badges) && raw.badges.length > 0
    const payload = { ...raw, active }
    latestNumbersState = payload

    if (!active) {
      winMgr.broadcast('numbers:state', payload)
      if (!latestGuideState.active && windows.pointer && !windows.pointer.isDestroyed()) {
        pointerHideTimer = setTimeout(() => {
          if (!latestGuideState.active && !latestNumbersState.active) windows.pointer?.hide()
        }, 250)
        pointerDestroyTimer = setTimeout(() => {
          if (!latestGuideState.active && !latestNumbersState.active) winMgr.destroyOverlay('pointer')
        }, 5000)
      }
      return
    }

    const { display } = resolveTargetDisplay()
    if (!windows.pointer || windows.pointer.isDestroyed()) {
      windows.pointer = winMgr.createPointer()
      windows.pointer.once('ready-to-show', () => {
        if (latestNumbersState.active) windows.pointer?.webContents.send('numbers:state', latestNumbersState)
      })
    }
    const pw = windows.pointer
    pw.setBounds(display.bounds)
    pw.setIgnoreMouseEvents(true)
    if (!pw.isVisible()) pw.showInactive()
    pw.moveTop()
    winMgr.broadcast('numbers:state', payload)
  }

  function setPetVisible(visible: boolean): void {
    if (!visible) lockController.cancel('Companion hidden')
    if (!visible) endPetDrag?.()
    applyPrefs(updatePrefs({ petVisible: visible,
      ...(visible && prefs().companionVisibility === 'hidden' ? { companionVisibility: 'always' as const } : {}),
    }))
  }

  function restoreOverlays(): void {
    endPetDrag?.()
    clearPetIdleDestroy()
    for (const kind of ['pet', 'notch'] as const) winMgr.destroyOverlay(kind)
    applyPrefs(prefs())
  }

  function dockPet(): void {
    lockController.cancel('Companion docked')
    lockController.recordNonTap()
    dragLockUntil = 0
    hitState.pet.locked = false
    hitState.pet.catching = false
    const pet = windows.pet
    if (pet && !pet.isDestroyed()) {
      pet.setIgnoreMouseEvents(true, { forward: true })
      hitState.pet.catching = false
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
    const n = windows.notch && !windows.notch.isDestroyed() ? windows.notch.getBounds() : winMgr.notchBounds(156, 24)
    const area = screen.getDisplayNearestPoint({ x: n.x + n.width / 2, y: n.y }).workArea
    const pt = computeUndockedPetPoint(n, { width: PET.width, height: PET.height, figure: PET_FIGURE }, area)
    winMgr.placePet(pet, pt.x, pt.y)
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

  function petMenu(): Menu {
    const p = prefs()
    const label = (key: string) => trayLabels[p.uiLanguage]?.[key] ?? key
    return Menu.buildFromTemplate([
      { label: p.talkKey ? label('Talk to KALKI') + ' (' + label('Hold') + ' ' + p.talkKey.label + ')' : label('Talk to KALKI'), click: () => winMgr.send('notch', 'voice:toggle') },
      { label: label('Open Music'), click: () => winMgr.showMain('music') },
      { label: label('Open Planner'), click: () => winMgr.showMain('planner') },
      { label: label('Dock to Notch'), click: () => dockPet() },
      { label: label('Open KALKI'), click: () => winMgr.showMain() },
      { label: label('Settings'), click: () => winMgr.showMain('settings') },
      { type: 'separator' },
      { label: label('Hide the companion'), click: () => setPetVisible(false) },
      { label: label('Quit KALKI'), click: () => { deps.setQuitting(); app.quit() } },
    ])
  }

  function inDockZone(c: { x: number; y: number }): boolean {
    const hoverDockRect = visibleDockBounds(windows.notch, prefs().notchMode)
    return overDock(c, hoverDockRect, prefs().notchPositionMode === 'desktop')
  }

  function trackCursorPetDrag(offX: number, offY: number, fromNotch = false): void {
    const pet = windows.pet
    if (!pet || pet.isDestroyed()) return
    if (!hotkeyAvailable()) {
      pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
      return
    }
    endPetDrag?.()
    draggingPet = true
    lockController.recordNonTap()
    lockController.cancel('Cancelled by drag')
    hitState.pet.locked = true
    dragLockUntil = Date.now() + DRAG_MAX_MS
    let leftDock = false
    const move = (): number => {
      const c = screen.getCursorScreenPoint()
      if (!inDockZone(c)) leftDock = true
      const p = winMgr.clampToDisplay(c.x - offX, c.y - offY)
      winMgr.placePet(pet, p.x, p.y)
      return c.x
    }
    let lastX = move()
    pet.showInactive()
    pet.moveTop()
    pet.webContents.send('pet:carry', { carrying: true, vx: 0 })
    const startedAt = Date.now()
    let lastReadableAt = startedAt
    let seenDown = false
    let ended = false
    const timer = setInterval(() => {
      if (pet.isDestroyed() || !pet.isVisible() || pet !== windows.pet) {
        supersede()
        return
      }
      const buttonDown = isPrimaryButtonDown()
      if (buttonDown) seenDown = true
      const now = Date.now()
      if (buttonDown !== null) lastReadableAt = now
      if (dragShouldEnd({ buttonDown, seenDown, elapsedMs: now - startedAt, unreadableMs: now - lastReadableAt })) {
        if (buttonDown === false) finish()
        else supersede()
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
      if (!pet || pet.isDestroyed() || pet !== windows.pet) return
      winMgr.updateNotchAndPetHits()
      if (superseded) {
        if (!pet.webContents.isDestroyed()) pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
        return
      }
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
      updatePrefs({ petPosition: { x, y }, companionCorner: 'custom' })
      pet.webContents.send('pet:carry', { carrying: false, vx: 0 })
    }
    let superseded = false
    const supersede = (): void => { superseded = true; finish() }
    endPetDrag = supersede
  }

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

  function refreshCopilotShortcut(k: Prefs['copilotKey']): void {
    if (registeredCopilotShortcut) {
      try { globalShortcut.unregister(registeredCopilotShortcut) } catch { /* noop */ }
      registeredCopilotShortcut = ''
    }
    const acc = toElectronAccelerator(k)
    if (!acc || !app.isReady()) return
    try {
      if (globalShortcut.register(acc, () => { fireCopilotToggle() })) {
        registeredCopilotShortcut = acc
      }
    } catch {
      /* Global shortcut optional; uIOhook + Win32 key poll remain active */
    }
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
    setCopilotKey(p.copilotKey ?? null)
    sidecar.setWakeListener(Boolean(p.wakeWordEnabled))
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: p.launchAtLogin, args: ['--hidden'] })
    const inApp = deps.isInApp()
    const asideForFullscreen = fullscreenAside && p.onboarded
    if (!shouldCreateNotchWindow(p)) {
      winMgr.destroyOverlay('notch')
    } else if (inApp && (!windows.notch || windows.notch.isDestroyed())) {
      windows.notch = winMgr.createNotch()
    }
    const notch = windows.notch
    if (notch && !notch.isDestroyed()) {
      winMgr.setNotchShellState({ hoverOnly: p.notchMode === 'hover', dragSuppressed: draggingPet }, true)
      notch.setContentProtection(liveSharing || Boolean(p.notchContentProtected))
      if (asideForFullscreen) notch.hide()
      else if (!notch.isVisible()) {
        notch.showInactive()
        notch.setAlwaysOnTop(true, 'screen-saver')
        notch.moveTop()
      }
    }
    const wantPet = shouldKeepPetWindow(p, inApp)
    if (wantPet) {
      clearPetIdleDestroy()
      if (!windows.pet || windows.pet.isDestroyed()) windows.pet = winMgr.createPet()
    } else if (!asideForFullscreen && windows.pet && !windows.pet.isDestroyed() && !petIdleDestroyTimer) {
      petIdleDestroyTimer = setTimeout(() => {
        petIdleDestroyTimer = null
        if (!shouldKeepPetWindow(prefs(), deps.isInApp())) winMgr.destroyOverlay('pet')
      }, 5000)
    }
    const pet = windows.pet
    if (pet && !pet.isDestroyed()) {
      pet.setContentProtection(liveSharing || Boolean(p.notchContentProtected))
      if (asideForFullscreen && !draggingPet) {
        pet.hide()
      } else if (wantPet) {
        pet.showInactive()
      } else {
        pet.hide()
      }
    }
    refreshCompanionShortcut(p.companionShortcut || '')
    refreshCopilotShortcut(p.copilotKey ?? null)
    deps.refreshTray()
    if (p.focusDndEnabled === false) restoreFocusDnd()
    else if (isFocusActive()) enableFocusDnd()
    winMgr.broadcast('kalki:prefs', p)
  }

  function runTour(): void {
    tourTimers.forEach(clearTimeout)
    const key = prefs().talkKey?.label
    const label = (key: string) => trayLabels[prefs().uiLanguage]?.[key] ?? key
    const steps: Array<{ at: number; step: string; text: string }> = [
      { at: 0, step: 'notch', text: label('This is the notch. Hover it any time.') },
      { at: 3600, step: 'notch-open', text: '' },
      { at: 7600, step: 'bolt', text: label("That's Bolt. Drag him, or dock him up here.") },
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

  function watchFullscreen(): void {
    const played = new Map<string, number>()
    let lastSceneKey = ''
    const fullscreenTimer = setInterval(() => {
      const p = prefs()
      if (!shouldPollFullscreen(p, fullscreenAside)) return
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
        endPetDrag?.()
        for (const kind of ['notch', 'pet'] as const) {
          hitState[kind].catching = false
          hitState[kind].locked = false
          const w = windows[kind]
          if (w && !w.isDestroyed()) w.setIgnoreMouseEvents(true, { forward: true })
        }
      }
      applyPrefs(prefs())
    }, 1000)
    watcherIntervals.push(fullscreenTimer)
  }

  let stopWatching: (() => void) | undefined
  function watchOverlayHits(): void {
    const kinds = ['notch', 'pet', 'glitch'] as const
    const watched = new WeakSet<BrowserWindow>()
    const restartCounts = { notch: 0, pet: 0 }
    const lastRestart = { notch: 0, pet: 0 }
    let geometry = 0
    const bump = (): void => { geometry++ }
    const reassert = (): void => {
      let anyVisible = false
      for (const kind of kinds) {
        const win = windows[kind]
        if (win && !win.isDestroyed() && win.isVisible()) {
          anyVisible = true
          if (kind === 'notch') {
            winMgr.applyNotchGeometry(true)
          } else {
            if (hitState[kind].catching) win.setIgnoreMouseEvents(false)
            else win.setIgnoreMouseEvents(true, { forward: true })
            win.setAlwaysOnTop(true, kind === 'glitch' ? 'screen-saver' : 'floating')
          }
        }
      }
      if (anyVisible) {
        bump()
        winMgr.updateNotchAndPetHits()
      }
    }
    const reassertTimer = setInterval(reassert, 2000)
    reassertTimer.unref()
    watcherIntervals.push(reassertTimer)
    powerMonitor.on('resume', reassert)
    powerMonitor.on('unlock-screen', reassert)
    screen.on('display-added', reassert)
    screen.on('display-metrics-changed', reassert)
    screen.on('display-removed', reassert)
    const interruptCarry = (): void => {
      endPetDrag?.()
      hitState.pet.locked = false
      dragLockUntil = 0
      winMgr.setNotchShellState({ dragSuppressed: false })
      winMgr.updateNotchAndPetHits()
    }
    screen.on('display-removed', interruptCarry)
    powerMonitor.on('suspend', interruptCarry)
    powerMonitor.on('lock-screen', interruptCarry)
    stopWatching = () => {
      screen.off('display-removed', interruptCarry)
      powerMonitor.off('suspend', interruptCarry)
      powerMonitor.off('lock-screen', interruptCarry)
      powerMonitor.off('resume', reassert)
      powerMonitor.off('unlock-screen', reassert)
      screen.off('display-added', reassert)
      screen.off('display-metrics-changed', reassert)
      screen.off('display-removed', reassert)
    }
    let lastSig = ''
    let lastRects: unknown[] = []
    let hitPollDisposed = false
    const scheduleHitPoll = (delayMs: number): void => {
      if (hitPollDisposed) return
      hitPollTimeout = setTimeout(() => {
        if (hitPollDisposed) return
        const hasVisibleOverlay = kinds.some((k) => {
          const w = windows[k]
          return Boolean(w && !w.isDestroyed() && w.isVisible())
        })
        const anyCatching = kinds.some((k) => hitState[k].catching || hitState[k].locked)
        const nextDelay = computeHitPollMs(Boolean(prefs().lowEndMode), hasVisibleOverlay, anyCatching)
        const now = Date.now()
        if (!draggingPet && hitState.pet.locked && now >= dragLockUntil &&
            leaseExpired(dragLockUntil, now, isPrimaryButtonDown())) {
          hitState.pet.locked = false
          dragLockUntil = 0
          winMgr.setNotchShellState({ dragSuppressed: false })
        }
        if (!hasVisibleOverlay) {
          scheduleHitPoll(nextDelay)
          return
        }
        let sig = ''
        const rects: unknown[] = []
        for (const kind of kinds) {
          const win = windows[kind]
          if (win && !win.isDestroyed() && !watched.has(win)) {
            watched.add(win)
            if (kind !== 'glitch') win.webContents.once('render-process-gone', () => {
              if (windows[kind] !== win || win.isDestroyed()) return
              if (kind === 'pet') interruptCarry()
              winMgr.destroyOverlay(kind)
              const nowCrash = Date.now()
              if (nowCrash - lastRestart[kind] > 60_000) restartCounts[kind] = 0
              restartCounts[kind]++
              lastRestart[kind] = nowCrash
              if (restartCounts[kind] > 4) return
              const backoffMs = Math.min(15_000, 1000 * Math.pow(2, restartCounts[kind] - 1))
              setTimeout(() => applyPrefs(prefs()), backoffMs)
            })
            for (const ev of ['move', 'resize', 'show', 'hide'] as const) win.on(ev as 'move', bump)
            bump()
          }
          sig += `${win && !win.isDestroyed() ? 'w' : '-'}${hitState[kind].locked ? 'L' : ''};`
          rects.push(hitState[kind].rects)
        }
        const cursor = screen.getCursorScreenPoint()
        sig += `${cursor.x},${cursor.y}|${geometry}`
        // A stationary pointer must finish its 100 ms dwell before polling goes idle.
        if (winMgr.notchDwellPending() || sig !== lastSig || !rects.every((r, i) => r === lastRects[i])) {
          lastSig = sig
          lastRects = rects
          winMgr.updateNotchAndPetHits(cursor)
          winMgr.updateOverlayHit('glitch', cursor)
        }
        scheduleHitPoll(nextDelay)
      }, delayMs)
    }
    scheduleHitPoll(computeHitPollMs(Boolean(prefs().lowEndMode), true, false))
    const prevStopWatching = stopWatching
    stopWatching = () => {
      hitPollDisposed = true
      if (hitPollTimeout) { clearTimeout(hitPollTimeout); hitPollTimeout = null }
      prevStopWatching?.()
    }
  }

  function watchIdle(): void {
    const idleTimer = setInterval(() => {
      const petVisible = Boolean(windows.pet && !windows.pet.isDestroyed() && windows.pet.isVisible())
      if (!petVisible && winMgr.isMainHidden()) return
      winMgr.broadcast('kalki:idle', powerMonitor.getSystemIdleTime())
    }, 5000)
    watcherIntervals.push(idleTimer)
  }

  function dispose(): void {
    stopWatching?.()
    clearAllTimers()
    tourTimers.forEach(clearTimeout)
    tourTimers = []
    endPetDrag?.()
    while (watcherIntervals.length > 0) {
      const id = watcherIntervals.pop()
      if (id) clearInterval(id)
    }
  }

  return {
    setLiveSharing: (enabled: boolean) => { liveSharing = enabled },
    isDraggingPet: () => draggingPet,
    getShortcutWarning: () => shortcutWarning,
    getFullscreenAside: () => fullscreenAside,
    getLatestGuideState: () => latestGuideState,
    getLatestNumbersState: () => latestNumbersState,
    setDragLockUntil: (ts: number) => { dragLockUntil = ts },
    clearAllTimers,
    handleGuideEvent,
    handleNumbersEvent,
    handleGuideClicking,
    handleGuideOverlayHide,
    restoreOverlays,
    setPetVisible,
    dockPet,
    undockPet,
    petMenu,
    trackCursorPetDrag,
    applyPrefs,
    runTour,
    watchFullscreen,
    watchOverlayHits,
    watchIdle,
    dispose,
  }
}
