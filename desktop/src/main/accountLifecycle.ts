/**
 * Account sign-in gate, workspace isolation on account switch, and bidirectional
 * sync between cloud profile and local Python sidecar settings.
 */
import { app, type BrowserWindow } from 'electron'
import os from 'node:os'
import { accountState, cloudCredentials, onAccountChange, saveProfile, type AccountState, type Profile, type User } from './account'
import { currentPlan } from './accountUtils'
import { clipHistory, startClipHistory, stopClipHistory } from './clipHistory'
import { clearShelf } from './fileShelf'
import type { LockController } from './lockController'
import { defaultAccountShortcuts, prefs, selectAccountPrefs, updatePrefs, type Prefs } from './prefs'
import type { Sidecar } from './sidecar'
import { startSync, stopSync } from './sync'
import { normalizePlan } from '../shared/entitlement'
import type { WinKind } from './ipcHandlers'

export interface AccountLifecycleDeps {
  sidecar: Sidecar
  windows: Partial<Record<WinKind, BrowserWindow>>
  chats: Map<string, AbortController>
  voiceTurns: Map<string, AbortController>
  lockController: LockController
  setActiveThreadId: (id: string) => void
  clearGuideAndPetTimers: () => void
  stopLive: () => void
  createAuth: () => BrowserWindow
  createMain: () => BrowserWindow
  createNotch: () => BrowserWindow
  shouldCreateNotchWindow: (p: Prefs) => boolean
  applyPrefs: (p: Prefs) => void
  broadcast: (channel: string, payload: unknown) => void
  send: (kind: WinKind, channel: string, payload?: unknown) => void
  refreshTray: () => void
}

export function createAccountLifecycle(deps: AccountLifecycleDeps) {
  const { sidecar, windows, chats, voiceTurns } = deps
  let inApp = false
  let lastPlan = ''
  let activeAccountId = ''
  let epoch = 0
  let restoring = false
  let restoreFailed = false
  let writes = Promise.resolve()

  // The engine is shared. Complete old writes before installing a new identity.
  function serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = writes.then(operation)
    writes = result.then(() => undefined, () => undefined)
    return result
  }

  function serviceState() {
    if (sidecar.state.phase !== 'ready' || !inApp) return sidecar.state
    if (restoreFailed) return { ...sidecar.state, phase: 'failed' as const, detail: 'Could not load your profile. Restart the service to retry.' }
    return restoring ? { ...sidecar.state, phase: 'starting' as const } : sidecar.state
  }

  function saveSettings(payload: unknown) {
    const session = epoch
    return serialize(async () => {
      if (session !== epoch || !inApp || serviceState().phase !== 'ready') return { ok: false, status: 0, data: null }
      const res = await sidecar.request('POST', '/api/settings/save', payload)
      if (session === epoch && res.ok && (res.data as { ok?: boolean })?.ok !== false) {
        const body = payload as Record<string, unknown>
        const patch = (body?.updates ?? body) as Record<string, unknown>
        if (typeof patch?.STT_LANGUAGE === 'string' || typeof patch?.OWNER_TITLE === 'string' || typeof patch?.WELCOME_BACK_GREETING === 'boolean') {
          deps.applyPrefs(updatePrefs({ uiLanguage: patch.STT_LANGUAGE, ownerTitle: patch.OWNER_TITLE, welcomeBack: patch.WELCOME_BACK_GREETING }))
        }
      }
      return res
    })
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

  function showSignIn(): BrowserWindow {
    const win = windows.auth && !windows.auth.isDestroyed() ? windows.auth : deps.createAuth()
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
    deps.send('notch', 'kalki:clipHistory', prefs().clipboardHistory === false ? [] : clipHistory())
  }

  /** Put the account's saved name, personality, language, plan, and voice into KALKI's local service. */
  function restoreLocalSettings(user: User): void {
    const session = ++epoch
    restoring = true
    restoreFailed = false
    if (sidecar.state.phase !== 'ready') return
    const p = user.profile
    const patch: Record<string, unknown> = {
      OWNER_NAME: (p.name || user.firstName || user.name || 'YourName').slice(0, 60),
      OWNER_TITLE: prefs().ownerTitle,
      WELCOME_BACK_GREETING: prefs().welcomeBack,
      LISTEN_MODE: prefs().wakeWordEnabled ? 'always' : 'push',
      CINEMA_QUIET_ENABLED: prefs().cinemaQuietEnabled,
    }
    Object.assign(patch, { PERSONA: p.persona || 'buddy', ROAST_MODE: p.persona === 'savage' })
    Object.assign(patch, {
      HUMOR_LEVEL: p.humor ?? 1,
      REPLY_LENGTH: p.replyLength || 'normal',
      ACCOUNT_PLAN: currentPlan(),
    })
    patch.STT_LANGUAGE = p.language || 'en-IN'
    patch.ONBOARDING_SOURCE = p.foundVia || ''
    patch.ONBOARDING_FOCUS = p.workMode || ''
    patch.BEHAVIOR_NOTES = p.behaviorNotes || ''
    patch.STYLE_PRESET = ['professional', 'casual', 'friendly', 'playful', 'technical', 'minimal'].includes(p.stylePreset ?? '') ? p.stylePreset : ''
    patch.TTS_VOICE = p.ttsVoice || 'en-US-AndrewNeural'
    patch.PROACTIVE_INTERACTIONS = p.proactive === true
    void serialize(async () => {
      if (session !== epoch || activeAccountId !== user.id) return
      // No undo entry for an identity switch. It could restore the previous name.
      const res = await sidecar.request('POST', '/api/settings/save', { updates: patch, fromUndo: true }).catch(() => null)
      if (session !== epoch) return
      restoreFailed = !res?.ok || (res.data as { ok?: boolean })?.ok !== true
      restoring = false
      deps.broadcast('kalki:sidecar', serviceState())
    })
  }

  function engineChanged(): void {
    const state = accountState()
    if (state.phase === 'signedIn' && state.user.id === activeAccountId && inApp) {
      if (sidecar.state.phase === 'ready' && (restoring || restoreFailed)) restoreLocalSettings(state.user)
    }
  }

  /** Save what's set on this PC (onboarding answers, name, personality, voice, talk key) with the account. */
  async function syncProfileFromLocal(onboarded: boolean): Promise<Profile | null> {
    const owner = activeAccountId
    const session = epoch
    await writes
    if (session !== epoch || restoring || restoreFailed) return null
    if (!owner || accountState().phase !== 'signedIn' || !(await serviceReady(5000)) || owner !== activeAccountId) return null
    const r = await sidecar.request('GET', '/api/settings/get')
    if (!r.ok || session !== epoch || owner !== activeAccountId) return null
    const v = ((r.data as { settings?: Record<string, unknown> })?.settings ?? {}) as Record<string, unknown>
    const persona = ['buddy', 'savage', 'calm'].includes(String(v.PERSONA)) ? String(v.PERSONA) : 'buddy'
    const patch: Record<string, unknown> = {
      name: String(v.OWNER_NAME ?? '').replace(/^YourName$/, ''),
      persona,
      humor: Number(v.HUMOR_LEVEL ?? 1),
      replyLength: String(v.REPLY_LENGTH ?? 'normal'),
      talkKey: prefs().talkKey,
      copilotKey: prefs().copilotKey,
      language: String(v.STT_LANGUAGE ?? 'en-IN'),
      foundVia: String(v.ONBOARDING_SOURCE ?? ''),
      workMode: String(v.ONBOARDING_FOCUS ?? ''),
      ttsVoice: String(v.TTS_VOICE ?? 'en-US-AndrewNeural'),
      stylePreset: String(v.STYLE_PRESET ?? ''),
      behaviorNotes: String(v.BEHAVIOR_NOTES ?? ''),
      proactive: v.PROACTIVE_INTERACTIONS !== false,
      appVersion: app.getVersion(),
      osInfo: `${process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : os.type()} ${os.release()} (${process.arch})`,
    }
    if (onboarded) patch.onboarded = true
    return saveProfile(patch as Partial<Profile>)
  }

  function leaveApp(): void {
    inApp = false
    ++epoch
    restoring = false
    restoreFailed = false
    selectAccountPrefs('')
    sidecar.setWakeListener(false)
    deps.clearGuideAndPetTimers()
    deps.lockController.dispose()
    for (const controller of chats.values()) controller.abort()
    chats.clear()
    for (const controller of voiceTurns.values()) controller.abort()
    voiceTurns.clear()
    deps.setActiveThreadId('')
    deps.stopLive()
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

  function enterApp(user?: User, restoredSession = false): void {
    inApp = true
    const p = user?.profile
    if (user && p) {
      activeAccountId = user.id
      selectAccountPrefs(user.id, restoredSession && p.onboarded === true)
      // Resolve setup before creating any window. A prior PC session cannot skip this account's tour.
      const completed = p.onboarded === true
      const defaults = defaultAccountShortcuts()
      updatePrefs({
        onboarded: completed,
        uiLanguage: p.language || 'en-IN',
        ...(!completed ? { tourDone: false, appTourDone: false } : {}),
        copilotKey: p.copilotKey === undefined ? defaults.copilotKey : p.copilotKey,
        talkKey: completed && p.talkKey === null ? null : p.talkKey ?? defaults.talkKey,
      })
      restoreLocalSettings(user)
    }
    if (deps.shouldCreateNotchWindow(prefs()) && (!windows.notch || windows.notch.isDestroyed())) windows.notch = deps.createNotch()
    if (!windows.main || windows.main.isDestroyed()) windows.main = deps.createMain()
    deps.applyPrefs(prefs())
    if (user) {
      startSync()
      if (prefs().clipboardHistory !== false) startClipHistory(clipChanged)
    }
  }

  function onAccount(state: AccountState): void {
    // Destroy the previous account's windows before announcing the next profile.
    if (state.phase === 'signedIn' && activeAccountId && activeAccountId !== state.user.id) {
      leaveApp()
      activeAccountId = ''
      lastPlan = ''
    }
    deps.broadcast('kalki:account', state)
    deps.refreshTray()
    void pushCloudSession()
    if (state.phase === 'signedIn') {
      windows.auth?.close()
      const plan = normalizePlan(state.user.profile.plan)
      if (activeAccountId !== state.user.id) {
        activeAccountId = state.user.id
        enterApp(state.user, state.restoredSession)
        lastPlan = plan
      }
      if (plan !== lastPlan) {
        if (plan === 'free') deps.stopLive()
        // A plan bought or cancelled on the website: the local service gates features on it too.
        void serviceReady().then(async (ok) => {
          if (ok && activeAccountId === state.user.id && currentPlan() === plan) {
            await saveSettings({ updates: { ACCOUNT_PLAN: plan }, fromUndo: true })
          }
        })
      }
      lastPlan = plan
    } else if (state.phase === 'signedOut') {
      if (activeAccountId || inApp) {
        activeAccountId = ''
        lastPlan = ''
        if (inApp) leaveApp()
        const session = epoch
        void serialize(async () => {
          if (session === epoch && sidecar.state.phase === 'ready') {
            await sidecar.request('POST', '/api/settings/save', { updates: {
              ACCOUNT_PLAN: 'free', OWNER_NAME: 'YourName', OWNER_TITLE: '', BEHAVIOR_NOTES: '', LISTEN_MODE: 'push',
            }, fromUndo: true })
          }
        })
        deps.refreshTray()
        showSignIn()
      }
    }
  }

  return {
    isInApp: () => inApp,
    serviceReady,
    serviceState,
    engineChanged,
    saveSettings,
    pushCloudSession,
    showSignIn,
    waitForCloudSignIn,
    clipChanged,
    syncProfileFromLocal,
    leaveApp,
    enterApp,
    onAccount,
  }
}
