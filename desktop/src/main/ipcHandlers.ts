import { permitsRoute } from './ipcPolicy'
import { coalescePlanReads } from './cloudSchedule'
/**
 * Main-process IPC handler registration for sidecar requests, streaming chat/voice,
 * preferences, file shelf/clipboard, overlay hit regions, pet gestures, account & guides.
 */
import { clipboard, dialog, ipcMain, screen, shell, type BrowserWindow, type Menu, type WebContents } from 'electron'
import type { Profile } from './account'
import {
  accountFetch,
  accountState,
  cancelSignIn,
  getFoundersStats,
  refreshAccount,
  signOut,
  startSignIn,
} from './account'
import { captureBugScreenshot, getBugDashboard, submitBugReport } from './bugs'
import { clearClipHistory, clipHistory, copyClip, startClipHistory, stopClipHistory } from './clipHistory'
import { clearCrashLogs, diagnosticsState, openCrashFolder } from './crash'
import { syncFocusState } from './dndRegistry'
import { addToShelf, clearShelf, dragFromShelf, removeFromShelf, revealShelfItem, shelfItems } from './fileShelf'
import { foregroundApp } from './foreground'
import { sceneFor } from './appScene'
import { resolveTargetDisplay } from './guideOverlay'
import { cancelCapture, captureNextKey, getHookDiagnostics, hotkeyAvailable } from './hotkey'
import type { LockController } from './lockController'
import { PET_LOCK_LEASE_MS, visibleDockBounds } from './petDragLogic'
import { prefs, updatePrefs, type Prefs } from './prefs'
import { CLOUD_SIGN_IN_REQUIRED, CloudSignInRequired, type Sidecar } from './sidecar'
import { filterOwnedThreads, isForeignThread, noteLocalThreadOwner, startSync, stopSync, syncAfterEdit, syncNow, syncOnReturn, syncState } from './sync'
import { checkForUpdatesNow, dismissWhatsNew, installDownloadedUpdate, updateState } from './updater'
import { fetchMarketplaceCatalog, importThemeFile, importWallpaperImage, installMarketplacePackFromSite, installThemeFromSite, isThemeEntitled, listInstalledThemes, reconcileMarketplaceEntitlements, removeInstalledTheme } from './themes'
import { buildLocalMarketplaceThemeManifest } from '../shared/marketplaceCatalog'
import { reportDesktopActive, reportTurn, reportUsage } from './usageTelemetry'
import { reviewTargetForBuild, shouldPromptReview } from './reviewPromptLogic'
import { isStoreBuild } from './updater'
import { currentOwnedMarketplaceIds, currentPlan } from './accountUtils'
import { createLiveCopilotController, type LiveCopilotController } from './liveCopilotController'
import { applyPetsPatch, rosterOf } from '../shared/pets'
import { hasPlan } from '../shared/entitlement'
import { bundledLook, paletteAllowed, sceneAllowed } from '../shared/theme'

export type WinKind = 'main' | 'notch' | 'pet' | 'auth' | 'pointer' | 'glitch'
export type OverlayHitKind = 'notch' | 'pet' | 'glitch'
export type OverlayHitState = Record<OverlayHitKind, { rects: Electron.Rectangle[]; locked: boolean; catching: boolean }>

export interface MainIpcContext {
  sidecar: Sidecar
  windows: Partial<Record<WinKind, BrowserWindow>>
  chats: Map<string, AbortController>
  voiceTurns: Map<string, AbortController>
  hitState: OverlayHitState
  lockController: LockController
  petDimensions: { width: number; height: number; figure: number }
  getActiveThreadId: () => string
  setActiveThreadId: (id: string) => void
  getVoicePhase: () => string
  setVoicePhase: (phase: string) => void
  getShortcutWarning: () => string
  getFullscreenAside: () => boolean
  getLatestGuideState: () => Record<string, unknown>
  getLatestNumbersState?: () => Record<string, unknown>
  liveCopilot?: LiveCopilotController
  setDragLockUntil: (ts: number) => void
  isMainHidden: () => boolean
  broadcast: (channel: string, payload: unknown) => void
  send: (kind: WinKind, channel: string, payload?: unknown) => void
  windowOf: (contents: WebContents) => WinKind | null
  showMain: (route?: string) => void
  applyPrefs: (p: Prefs) => void
  waitForCloudSignIn: (signal: AbortSignal) => Promise<boolean>
  serviceState: () => Sidecar['state']
  saveSettings: (payload: unknown) => Promise<{ ok: boolean; status: number; data: unknown }>
  syncProfileFromLocal: (onboarded: boolean) => Promise<Profile | null>
  clipChanged: () => void
  cornerPosition: (corner: Prefs['companionCorner']) => { x: number; y: number }
  placePet: (pet: BrowserWindow, x: number, y: number) => void
  clampToDisplay: (x: number, y: number) => { x: number; y: number }
  petMenu: () => Menu
  dockPet: () => void
  undockPet: () => void
  trackCursorPetDrag: (offX: number, offY: number, fromNotch?: boolean) => void
  runTour: () => void
  updateOverlayHit: (kind: OverlayHitKind, cursor?: Electron.Point, blocked?: boolean) => boolean
  updateNotchAndPetHits: (cursor?: Electron.Point) => void
  setNotchShellState?: (
    patch: { width?: number; height?: number; expanded?: boolean; closing?: boolean; hoverOnly?: boolean; dragSuppressed?: boolean; focusable?: boolean },
    forceBounds?: boolean,
  ) => void
}

/** Only KALKI's own API, and only GET and POST. The page can't reach anything else. */
function safePath(path: unknown): string | null {
  if (typeof path !== 'string' || !/^\/api\/[A-Za-z0-9_\-/]+(\?[A-Za-z0-9_=&\-.:%+,()*!'~]*)?$/.test(path)) return null
  return path
}

export function registerIpc(ctx: MainIpcContext): void {
  const {
    sidecar, windows, chats, voiceTurns, hitState, lockController, petDimensions,
    broadcast, send, windowOf, showMain, applyPrefs, waitForCloudSignIn,
    syncProfileFromLocal, clipChanged, cornerPosition, placePet, clampToDisplay,
    petMenu, dockPet, undockPet, trackCursorPetDrag, runTour,
    updateOverlayHit, updateNotchAndPetHits,
  } = ctx

  const readPlan = coalescePlanReads(() => sidecar.request('GET', '/api/plan/status'))
  ipcMain.handle('kalki:sidecar', () => ctx.serviceState())
  ipcMain.handle('kalki:sidecar:restart', () => sidecar.restart())
  ipcMain.handle('kalki:request', async (_e, method: unknown, path: unknown, body: unknown) => {
    const clean = safePath(path)
    if (!clean || (method !== 'GET' && method !== 'POST')) return { ok: false, status: 400, data: { error: 'bad request' } }
    if (_e.sender.isDestroyed() || ctx.serviceState().phase !== 'ready') return { ok: false, status: 0, data: null }
    const pathOnly = clean.split('?')[0]
    if (!permitsRoute(windowOf(_e.sender), method, pathOnly)) {
      return { ok: false, status: 403, data: { error: 'Unavailable in this window.' } }
    }
    if (method === 'POST' && pathOnly === '/api/settings/save') return ctx.saveSettings(body)
    if (method === 'GET' && clean === '/api/plan/status') {
      if (windowOf(_e.sender) === 'main' && !ctx.isMainHidden()) syncOnReturn()
      const account = accountState()
      const result = await readPlan(account)
      if (accountState() !== account || _e.sender.isDestroyed()) return { ok: false, status: 0, data: null }
      return result
    }
    let requestPath = clean
    if (method === 'GET' && pathOnly === '/api/status' && !clean.includes('hidden=')) {
      const sep = clean.includes('?') ? '&' : '?'
      requestPath = `${clean}${sep}hidden=${ctx.isMainHidden() ? '1' : '0'}`
    }
    if (method === 'POST' && body && typeof body === 'object') {
      const payload = body as { id?: unknown; thread?: { id?: unknown } }
      if (pathOnly === '/api/threads/save') {
        if (isForeignThread(payload.thread?.id)) return { ok: false, status: 403, data: { error: 'Not your conversation.' } }
        noteLocalThreadOwner(payload.thread?.id)
        if (typeof payload.thread?.id === 'string' && payload.thread.id.trim()) {
          const tid = payload.thread.id.trim().slice(0, 64)
          ctx.setActiveThreadId(tid)
          broadcast('kalki:activeThread', tid)
        }
      } else if (pathOnly === '/api/threads/delete' || pathOnly === '/api/threads/truncate') {
        if (isForeignThread(payload.id)) return { ok: false, status: 403, data: { error: 'Not your conversation.' } }
      }
    }
    const localTurn = method === 'POST' && (
      pathOnly === '/api/chat' || pathOnly === '/api/voice/transcribe' ||
      pathOnly === '/api/voice/speak' || pathOnly === '/api/voice/speak_raw'
    )
    const turnBody = body && typeof body === 'object' ? body as Record<string, unknown> : {}
    if (localTurn) {
      for (const id of [turnBody.threadId, turnBody.thread_id]) {
        if (id != null && (typeof id !== 'string' || isForeignThread(id) || isForeignThread(id.trim().slice(0, 64)))) {
          return { ok: false, status: 403, data: { error: 'Not your conversation.' } }
        }
      }
    }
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
      if (['/api/threads/save', '/api/threads/delete', '/api/threads/truncate'].includes(pathOnly) &&
          (res.data as { ok?: boolean } | null)?.ok !== false) syncAfterEdit()
      if (
        pathOnly === '/api/alerts/ack' ||
        pathOnly === '/api/alerts/ack_all' ||
        pathOnly === '/api/alerts/dismiss' ||
        pathOnly === '/api/alerts/clear'
      ) {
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

  ipcMain.handle('kalki:thread:getActive', () => ctx.getActiveThreadId())
  ipcMain.on('kalki:thread:setActive', (_e, tid: unknown) => {
    if (typeof tid === 'string' && tid.trim()) {
      const nextTid = tid.trim().slice(0, 64)
      ctx.setActiveThreadId(nextTid)
      broadcast('kalki:activeThread', nextTid)
    }
  })

  ipcMain.handle('kalki:chat:start', (event, id: unknown, body: unknown) => {
    if (ctx.serviceState().phase !== 'ready' || typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || chats.has(id)) return false
    if (body && typeof body === 'object' && typeof (body as { threadId?: unknown }).threadId === 'string') {
      const tid = ((body as { threadId: string }).threadId).trim().slice(0, 64)
      if (isForeignThread(tid)) return false
      if (tid) {
        ctx.setActiveThreadId(tid)
        broadcast('kalki:activeThread', tid)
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
    if (ctx.serviceState().phase !== 'ready' || typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || voiceTurns.has(id)) {
      return { ok: false, reply: '', error: 'invalid voice turn' }
    }
    const controller = new AbortController()
    voiceTurns.set(id, controller)
    const sender = event.sender
    try {
      const payload = (body && typeof body === 'object' ? { ...(body as Record<string, unknown>) } : {}) as Record<string, unknown>
      if (!payload.threadId && ctx.getActiveThreadId()) payload.threadId = ctx.getActiveThreadId()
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
    const buf = await sidecar.speakBytes(text, false)
    return buf ? new Uint8Array(buf) : null
  })
  ipcMain.handle('kalki:voice:diag', () => ({
    ...getHookDiagnostics(),
    voicePhase: ctx.getVoicePhase(),
    notchReady: Boolean(windows.notch && !windows.notch.isDestroyed()),
    overlays: Object.fromEntries((['notch', 'pet'] as const).map((k) => {
      const w = windows[k]
      return [k, {
        visible: Boolean(w && !w.isDestroyed() && w.isVisible()),
        bounds: w && !w.isDestroyed() ? w.getBounds() : null,
        rects: hitState[k].rects.length, catching: hitState[k].catching, locked: hitState[k].locked,
      }]
    })),
    petDocked: prefs().petDocked,
    fullscreenAside: ctx.getFullscreenAside(),
    scene: (() => { const fg = foregroundApp(); const sc = fg ? sceneFor(fg.exe, fg.title) : null; return { exe: fg ? fg.exe.split(/[\\/]/).pop() : null, scene: sc } })(),
  }))

  ipcMain.handle('kalki:openExternal', (_e, url: unknown) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
    void shell.openExternal(url)
    return true
  })
  const WINDOWS_SETTINGS = new Set(['bluetooth', 'display', 'sound', 'privacy-microphone', 'network-status'])
  ipcMain.handle('kalki:openWindowsSettings', async (_e, page: unknown) => {
    if (typeof page !== 'string' || !WINDOWS_SETTINGS.has(page)) return false
    if (process.platform === 'darwin' && page === 'privacy-microphone') {
      return shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone').then(() => true, () => false)
    }
    if (process.platform !== 'win32') return false
    return shell.openExternal('ms-settings:' + page).then(() => true, () => false)
  })
  ipcMain.handle('kalki:showMain', (_e, route: unknown) => {
    showMain(typeof route === 'string' && /^[a-z-]{0,32}$/.test(route) ? route : undefined)
    return true
  })

  ipcMain.handle('kalki:prefs', () => {
    const sw = ctx.getShortcutWarning()
    return { ...prefs(), hotkeyAvailable: hotkeyAvailable(), ...(sw ? { shortcutWarning: sw } : {}) }
  })
  ipcMain.handle('kalki:prefs:set', async (_e, patch: unknown) => {
    const rawPatch = patch && typeof patch === 'object' ? { ...(patch as Record<string, unknown>) } : {}
    if (windowOf(_e.sender) === 'notch') {
      for (const key of Object.keys(rawPatch)) {
        if (!['notchDeckTiles', 'notchCustomShortcuts'].includes(key)) delete rawPatch[key]
      }
    }
    delete rawPatch.usageTelemetryMarks
    if (rawPatch.cloudSync === true && accountState().phase !== 'signedIn') {
      const prompt = new AbortController()
      if (!(await waitForCloudSignIn(prompt.signal))) delete rawPatch.cloudSync
    }
    if (_e.sender.isDestroyed()) return prefs()
    if ('palette' in rawPatch && !paletteAllowed(rawPatch.palette, currentPlan())) delete rawPatch.palette
    if ('customThemeId' in rawPatch && rawPatch.customThemeId !== '') {
      const targetId = typeof rawPatch.customThemeId === 'string' ? rawPatch.customThemeId : ''
      const match = bundledLook(targetId) ?? listInstalledThemes().find((t) => t.id === targetId) ?? buildLocalMarketplaceThemeManifest(targetId)
      if (!match || !isThemeEntitled(match)) delete rawPatch.customThemeId
    }
    if ('scene' in rawPatch && !sceneAllowed(rawPatch.scene, currentPlan())) delete rawPatch.scene
    if ('pets' in rawPatch || 'activePet' in rawPatch) {
      const cur = prefs()
      const r = applyPetsPatch(rosterOf(cur.pets, cur.petName), rawPatch.pets, rawPatch.activePet, cur.activePet, currentPlan(), currentOwnedMarketplaceIds())
      rawPatch.pets = r.pets
      rawPatch.activePet = r.activePet
      rawPatch.petName = r.pets.find((p) => p.id === r.activePet)?.name ?? cur.petName
    } else if (typeof rawPatch.petName === 'string' && rawPatch.petName.trim()) {
      const cur = prefs()
      const name = rawPatch.petName
      const roster = rosterOf(cur.pets, cur.petName).map((p) => (p.id === cur.activePet ? { ...p, name } : p))
      rawPatch.pets = applyPetsPatch(roster, roster, undefined, cur.activePet, currentPlan(), currentOwnedMarketplaceIds()).pets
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
    const sw = ctx.getShortcutWarning()
    return { ...next, hotkeyAvailable: hotkeyAvailable(), ...(sw ? { shortcutWarning: sw } : {}) }
  })
  ipcMain.handle('kalki:clipboard:read', () => clipboard.readText())
  ipcMain.handle('kalki:clipHistory:list', () => (prefs().clipboardHistory === false ? [] : clipHistory()))
  ipcMain.handle('kalki:clipHistory:copy', async (_e, id: unknown) => { const ok = await copyClip(id); if (ok) clipChanged(); return ok })
  ipcMain.handle('kalki:clipHistory:clear', () => { clearClipHistory(); clipChanged(); return true })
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

  ipcMain.on('overlay:rects', (event, rects: unknown) => {
    const kind = windowOf(event.sender)
    if ((kind !== 'notch' && kind !== 'pet' && kind !== 'glitch') || !Array.isArray(rects)) return
    hitState[kind].rects = rects
      .filter((r): r is number[] => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite))
      .slice(0, 16)
      .map(([x, y, w, h]) => ({ x, y, width: w, height: h }))
    if (kind === 'glitch') updateOverlayHit(kind)
    else updateNotchAndPetHits()
  })
  ipcMain.on('overlay:lock', (event, on: unknown) => {
    const kind = windowOf(event.sender)
    if (kind === 'notch' || kind === 'pet' || kind === 'glitch') {
      if (kind === 'pet') ctx.setDragLockUntil(on ? Date.now() + PET_LOCK_LEASE_MS : 0)
      hitState[kind].locked = !!on
      if (kind === 'glitch') updateOverlayHit(kind)
      else updateNotchAndPetHits()
    }
  })
  ipcMain.on('notch:resize', (event, payload: unknown) => {
    if (windowOf(event.sender) !== 'notch' || !payload || typeof payload !== 'object') return
    const p = payload as { width?: unknown; height?: unknown; expanded?: unknown; closing?: unknown; focusable?: unknown }
    const width = Number.isFinite(p.width) ? Math.max(48, Math.min(800, Math.round(Number(p.width)))) : undefined
    const height = Number.isFinite(p.height) ? Math.max(12, Math.min(600, Math.round(Number(p.height)))) : undefined
    ctx.setNotchShellState?.({
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(typeof p.expanded === 'boolean' ? { expanded: p.expanded } : {}),
      ...(typeof p.closing === 'boolean' ? { closing: p.closing } : {}),
      ...(typeof p.focusable === 'boolean' ? { focusable: p.focusable } : {}),
    })
  })
  ipcMain.on('overlay:focus', (event, want: unknown) => {
    const kind = windowOf(event.sender)
    const win = kind && windows[kind]
    if (!win || kind === 'main') return
    if (kind === 'notch') {
      if (want) {
        ctx.setNotchShellState?.({ focusable: true })
        win.focus()
      }
      return
    }
    if (want) {
      win.setFocusable(true)
      win.focus()
    } else {
      win.setFocusable(false)
    }
  })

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
    const notch = windows.notch
    const dock = visibleDockBounds(notch, prefs().notchMode)
    return { x, y, area, dock, right: prefs().notchPositionMode === 'desktop' }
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
  ipcMain.on('pet:dock', () => dockPet())
  ipcMain.on('pet:undock', () => undockPet())
  ipcMain.on('pet:startDrag', (event, offX: unknown, offY: unknown) => {
    if (windowOf(event.sender) !== 'pet' || !windows.pet?.isVisible()) return
    const ox = Number.isFinite(offX) ? Number(offX) : petDimensions.width / 2
    const oy = Number.isFinite(offY) ? Number(offY) : petDimensions.height - petDimensions.figure / 2
    trackCursorPetDrag(ox, oy)
  })
  ipcMain.on('pet:setHideTemp', (_e, hide: unknown) => {
    const pet = windows.pet
    if (!pet || pet.isDestroyed()) return
    if (hide) {
      ctx.setDragLockUntil(0)
      hitState.pet.locked = false
      hitState.pet.catching = false
      pet.setIgnoreMouseEvents(true, { forward: true })
      pet.hide()
    } else if (prefs().petVisible && !prefs().petDocked) {
      pet.showInactive()
      pet.moveTop()
    }
  })
  ipcMain.on('pet:pullOut', () => {
    const pet = windows.pet
    if (!pet || pet.isDestroyed() || !hotkeyAvailable()) {
      undockPet()
      return
    }
    hitState.pet.locked = false
    applyPrefs(updatePrefs({ petDocked: false, petVisible: true }))
    trackCursorPetDrag(petDimensions.width / 2, petDimensions.height - petDimensions.figure + 24, true)
  })
  ipcMain.on('pet:onboarded', (event) => {
    if (event.sender !== windows.main?.webContents || event.sender.isDestroyed() || accountState().phase !== 'signedIn') return
    if (prefs().onboarded || ctx.serviceState().phase !== 'ready') return
    void syncProfileFromLocal(true)
    applyPrefs(updatePrefs({ onboarded: true }))
    if (prefs().talkKey) void reportUsage({ event: 'talk_key_set' })
    windows.pet?.setFocusable(false)
  })
  ipcMain.handle('kalki:tour:start', () => { runTour(); return true })
  ipcMain.handle('kalki:tour:caption', (_e, text: unknown) => {
    const t = typeof text === 'string' ? text.slice(0, 160) : ''
    for (const w of [windows.notch, windows.pet]) {
      if (w && !w.isDestroyed()) w.webContents.send('kalki:tour', t ? { step: 'app', text: t } : { step: 'done', text: '' })
    }
    return true
  })

  ipcMain.handle('kalki:account', () => accountState())
  ipcMain.handle('kalki:account:signIn', (_e, provider: unknown) => startSignIn(provider))
  ipcMain.handle('kalki:account:cancel', () => { cancelSignIn(); return true })
  ipcMain.handle('kalki:account:signOut', () => { signOut(); return true })
  ipcMain.handle('kalki:account:sync', e => e.sender.isDestroyed() ? null : syncProfileFromLocal(false))
  ipcMain.handle('kalki:account:refresh', () => refreshAccount())
  ipcMain.handle('kalki:founders:stats', () => getFoundersStats())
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
  ipcMain.handle('kalki:guide:getState', () => ctx.getLatestGuideState())
  ipcMain.handle('kalki:guide:start', (_e, goal: unknown, opts?: unknown) => {
    if (!['pro', 'ultra'].includes(currentPlan())) {
      return { ok: false, status: 403, error: 'Vision requires Pro or Ultra.' }
    }
    const o = opts && typeof opts === 'object' ? (opts as { autoRun?: unknown }) : {}
    const { physicalBounds } = resolveTargetDisplay()
    return sidecar.request('POST', '/api/guide/start', {
      goal: String(goal ?? ''),
      displayBounds: physicalBounds,
      autoRun: typeof o.autoRun === 'boolean' ? o.autoRun : true,
    })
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
  ipcMain.handle('kalki:guide:resume', () => {
    const { physicalBounds } = resolveTargetDisplay()
    return sidecar.request('POST', '/api/guide/resume', { displayBounds: physicalBounds })
  })
  ipcMain.handle('kalki:guide:autoRun', (_e, enabled: unknown) => {
    return sidecar.request('POST', '/api/guide/auto_run', { enabled: Boolean(enabled) })
  })
  ipcMain.handle('kalki:guide:numbersState', () => ctx.getLatestNumbersState?.() ?? { active: false, badges: [] })
  ipcMain.handle('kalki:guide:showNumbers', () => {
    const { physicalBounds, display } = resolveTargetDisplay()
    return sidecar.request('POST', '/api/guide/numbers/show', {
      displayBounds: { ...physicalBounds, scaleFactor: display.scaleFactor },
    })
  })
  ipcMain.handle('kalki:guide:hideNumbers', () => sidecar.request('POST', '/api/guide/numbers/hide'))
  ipcMain.handle('kalki:guide:clickNumber', (_e, n: unknown) => {
    return sidecar.request('POST', '/api/guide/numbers/click', { number: Number(n) || 0 })
  })
  const live = ctx.liveCopilot ?? createLiveCopilotController({ sidecar, broadcast })
  ipcMain.handle('kalki:live:getState', () => live.getState())
  ipcMain.handle('kalki:live:start', async (_e, opts: unknown) => {
    const o = opts && typeof opts === 'object' ? (opts as { modality?: string; screen?: boolean; mic?: boolean }) : {}
    return live.start({
      modality: o.modality === 'TEXT' ? 'TEXT' : 'AUDIO',
      screen: o.screen !== false,
      mic: o.mic !== false,
    })
  })
  ipcMain.handle('kalki:live:stop', async () => live.stop())
  ipcMain.handle('kalki:live:bargeIn', () => sidecar.request('POST', '/api/live/barge-in'))
  ipcMain.handle('kalki:live:text', (_e, text: unknown) => {
    return sidecar.request('POST', '/api/live/text', { text: String(text ?? '') })
  })
  ipcMain.on('kalki:live:audio', (_e, b64: unknown) => {
    if (typeof b64 === 'string' && b64) sidecar.sendLiveFrame({ type: 'audio', data: b64 })
  })
  ipcMain.on('kalki:live:screen', (_e, b64: unknown) => {
    if (typeof b64 === 'string' && b64) sidecar.sendLiveFrame({ type: 'screen', data: b64 })
  })
  ipcMain.on('kalki:auth:close', () => {
    if (accountState().phase === 'waiting') cancelSignIn()
    windows.auth?.close()
  })
  ipcMain.on('kalki:auth:minimize', () => windows.auth?.minimize())

  ipcMain.on('voice:report', (_e, state: unknown) => {
    if (state && typeof state === 'object' && typeof (state as { phase?: unknown }).phase === 'string') {
      const nextPhase = String((state as { phase: string }).phase)
      ctx.setVoicePhase(nextPhase)
      if (nextPhase !== 'idle' && lockController.isActive()) {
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

  ipcMain.handle('kalki:themes:list', () => listInstalledThemes())
  ipcMain.handle('kalki:themes:installFromSite', (_e, themeId: unknown) => installThemeFromSite(String(themeId ?? '')))
  ipcMain.handle('kalki:themes:importFile', () => importThemeFile())
  ipcMain.handle('kalki:themes:importWallpaper', () => importWallpaperImage())
  ipcMain.handle('kalki:themes:remove', (_e, id: unknown) => removeInstalledTheme(String(id ?? '')))
  ipcMain.handle('kalki:marketplace:welcomeGift', async (event, accountId: unknown, action: unknown) => {
    const current = () => {
      const s = accountState()
      return s.phase === 'signedIn' && s.user.id === accountId
    }
    if (event.sender !== windows.main?.webContents || !current() ||
        (action !== 'enroll' && action !== 'status' && action !== 'claim')) return 'none'
    try {
      const result = await accountFetch<{ state: string }>('/api/desktop/welcome-gift', {
        method: 'POST', body: JSON.stringify({ action }),
      })
      if (!current() || result.status === 404) return 'none'
      if (result.status !== 200 || !result.data) return 'unavailable'
      if (action === 'claim' && result.data.state === 'claimed') await refreshAccount(0)
      return current() ? result.data.state : 'none'
    } catch { return 'unavailable' }
  })
  ipcMain.handle('kalki:marketplace:catalog', () => fetchMarketplaceCatalog())
  ipcMain.handle('kalki:marketplace:owned', () => currentOwnedMarketplaceIds())
  ipcMain.handle('kalki:marketplace:sync', () => reconcileMarketplaceEntitlements())
  ipcMain.handle('kalki:marketplace:installFromSite', (_e, packId: unknown) => installMarketplacePackFromSite(String(packId ?? '')))
  ipcMain.handle('kalki:review:status', () => {
    const p = prefs()
    const target = reviewTargetForBuild(isStoreBuild())
    return {
      shouldPrompt: shouldPromptReview({
        activeCommandDays: p.activeCommandDays,
        reviewPromptStatus: p.reviewPromptStatus,
        onboarded: p.onboarded,
      }),
      isStore: isStoreBuild(),
      targetUrl: target.url,
      actionLabel: target.label,
    }
  })
  ipcMain.handle('kalki:review:open', async () => {
    const target = reviewTargetForBuild(isStoreBuild())
    updatePrefs({ reviewPromptStatus: 'submitted' })
    await shell.openExternal(target.url)
    return { ok: true, url: target.url }
  })
  ipcMain.handle('kalki:review:dismiss', () => {
    updatePrefs({ reviewPromptStatus: 'dismissed' })
    return { ok: true }
  })
  ipcMain.handle('kalki:dialog:pickFile', async () => {
    const owner = Object.values(windows).find((w) => w && !w.isDestroyed() && w.isFocused()) ?? windows.main
    const opts: Electron.OpenDialogOptions = { properties: ['openFile'] }
    const res = owner ? await dialog.showOpenDialog(owner, opts) : await dialog.showOpenDialog(opts)
    if (res.canceled || !res.filePaths.length) return null
    return res.filePaths[0]
  })
}
