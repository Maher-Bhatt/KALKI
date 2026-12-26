/** Types for what the preload script exposes, and small helpers over it. */
import type { PetProfile } from '../../../shared/pets'
import type { PaletteId, ThemeMode } from '../../../shared/theme'

export interface SidecarState {
  phase: 'starting' | 'ready' | 'failed' | 'stopped'
  port: number
  owned: boolean
  detail: string
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  data: T
}

export interface ToolCard {
  id?: string
  tool: string
  label: string
  status: 'pending' | 'running' | 'completed' | 'done' | 'waiting' | 'refused' | 'failed' | 'cancelled'
  detail: string
  approvalId?: string
  error?: string
  durationMs?: number
}

export interface ChatFrame {
  id: string
  payload: { token?: string; done?: boolean; model?: string; tool?: ToolCard }
}

export interface ChatEnd {
  id: string
  error?: string
  stopped?: boolean
}

export interface TalkKey {
  kind: 'mouse' | 'key'
  code: number
  label: string
}

export interface NotchShortcut {
  label: string
  target: string
}

export interface Prefs {
  uiLanguage?: string
  welcomeBack?: boolean
  usageTelemetry: boolean
  labsEnabled: boolean
  onboarded: boolean
  /** The 15-second notch tour ran; the full app tour was finished or skipped. */
  tourDone?: boolean
  appTourDone?: boolean
  seenReleases?: string[]
  talkKey: TalkKey | null
  copilotKey?: TalkKey | null
  petVisible: boolean
  petDocked: boolean
  petPosition: { x: number; y: number } | null
  notchMode: 'always' | 'hover' | 'off'
  hideInFullscreen?: boolean
  /** A short animation in the notch when you switch to a known app. */
  appScenes?: boolean
  notchPositionMode?: 'notch' | 'desktop'
  launchAtLogin: boolean
  sounds: boolean
  companionMode: 'pet' | 'orb' | 'interaction'
  companionStyle?: 'orb' | 'pet' | 'futuristic' | 'custom'
  companionVisibility?: 'always' | 'interaction' | 'hidden'
  companionCorner?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'custom'
  companionAutonomy?: 'off' | 'calm' | 'lively'
  companionShortcut?: string
  companionPrivacyHide?: boolean
  companionAccentColor?: string
  notchContentProtected: boolean
  notchDeckTiles: string[]
  notchCustomShortcuts?: NotchShortcut[]
  speechMuted: boolean
  speechVolume: number
  inputDeviceId: string
  outputDeviceId: string
  wakeWordEnabled: boolean
  screenGuidePointer?: boolean
  theme: ThemeMode
  palette?: PaletteId
  customThemeId?: string
  lowEndMode?: boolean
  disableGpu?: boolean
  crashReporting: boolean
  rageLockEnabled?: boolean
  rageLockConsentAt?: number | null
  rageLockConsentVersion?: number
  rageLockThreshold?: number
  rageLockSound?: boolean
  rageLockAction?: 'lock' | 'sleep'
  accent?: string
  petName?: string
  scene?: string
  pets?: PetProfile[]
  activePet?: string
  cloudSync?: boolean
  lyrics?: boolean
  clipboardHistory?: boolean
  voiceTexture?: 'natural' | 'electronic'
  cinemaQuietEnabled?: boolean
  focusDndEnabled?: boolean
  hotkeyAvailable?: boolean
  shortcutWarning?: string
}

export type RagePhase = 'idle' | 'countdown' | 'locking' | 'locked' | 'unconfirmed' | 'cancelled' | 'error'

export interface RageState {
  phase: RagePhase
  remainingSec: number
  preview: boolean
  cooldownUntil: number
  lastOutcome: string
  lastErrorCode: number | null
  reason: string
  lockRequestedAt: number | null
  lockObservedAt: number | null
}

export interface RageTapResult {
  stage: 'ignored' | 'notice' | 'annoyed' | 'warning' | 'rage'
  count: number
  threshold: number
  remainingToLock: number
  blocked?: string
  state: RageState
}

export interface GuideState {
  active: boolean
  sessionId?: string
  goal?: string
  stepIndex?: number
  maxAutoSteps?: number
  status?: 'locating' | 'pointing' | 'waiting_click' | 'paused' | 'completed' | 'stopped' | 'error'
  instruction?: string
  targetLabel?: string
  pauseReason?: string
  approvalId?: string | null
  autoRun?: boolean
  action?: 'click' | 'type' | 'key' | 'scroll'
  box?: number[] | null
  boxLocalDip?: { x: number; y: number; width: number; height: number } | null
  anchorLocalDip?: { x: number; y: number; side: 'right' | 'left' | 'bottom' | 'top' } | null
  pointerTipLocalDip?: { x: number; y: number } | null
  homeLocalDip?: { x: number; y: number } | null
}

export interface NumberBadge {
  number: number
  id: string
  role: string
  label: string
  xDip: number
  yDip: number
  box?: number[]
}

export interface NumbersState {
  active: boolean
  expiresAt?: number
  badges: NumberBadge[]
}

export interface LiveCopilotState {
  active: boolean
  phase: 'off' | 'connecting' | 'listening' | 'speaking' | 'thinking' | 'paused' | 'error'
  modality: 'AUDIO' | 'TEXT'
  streamingMic: boolean
  streamingScreen: boolean
  nativeScreen?: boolean
  threadId?: string
  generation: number
  model?: string
  transcript?: string
  replyText?: string
  lastError?: string
  hasResumption?: boolean
  toolsRun?: number
}

/** What the voice engine (in the notch page) is doing. Shared with every window. */
export interface VoiceState {
  phase: 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error'
  level: number
  heard: string
  reply: string
  error: string
}

/** A file parked on the notch shelf. */
export interface ShelfItem { path: string; name: string; size: number; isDir: boolean; at: number }

/** One copied text in the notch's clipboard history. */
export interface ClipEntry { id: string; text: string; at: number }

export interface Rect { x: number; y: number; width: number; height: number }

export type Provider = 'oauth_google' | 'oauth_github' | 'oauth_discord' | 'oauth_microsoft'

export interface AccountProfile {
  onboarded: boolean
  name: string
  persona: 'buddy' | 'savage' | 'calm' | ''
  humor: 0 | 1 | 2
  replyLength: 'short' | 'normal' | 'detailed'
  talkKey: TalkKey | null
  copilotKey?: TalkKey | null
  language?: string
  foundVia?: string
  workMode?: string
  ttsVoice?: string
  stylePreset?: string
  behaviorNotes?: string
  proactive?: boolean
  plan?: 'free' | 'pro' | 'ultra'
}

export interface AccountFounderMember {
  memberNumber: number
  meetStatus: string
  userNote: string
  meetUrl: string
  bookingUrl: string
}

export interface FoundersStats {
  total: number
  claimed: number
  remaining: number
  available: boolean
  mySpot?: AccountFounderMember | null
}

export interface AccountBillingSummary {
  plan: 'free' | 'pro' | 'ultra'
  period: 'monthly' | 'yearly'
  status: string
  until: number
  provider?: 'razorpay' | 'manual' | 'trial'
}

export interface AccountUser {
  id: string
  name: string
  firstName: string
  email: string
  imageUrl: string
  profile: AccountProfile
  billing?: AccountBillingSummary | null
  founderMember?: AccountFounderMember | null
  foundersStats?: FoundersStats | null
  ownedMarketplaceIds?: string[]
}

export type AccountState =
  | { phase: 'checking' }
  | { phase: 'signedOut'; error?: string }
  | { phase: 'waiting'; provider?: Provider }
  | { phase: 'signedIn'; user: AccountUser; offline?: boolean }

export type SyncPhase = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
export interface SyncState {
  phase: SyncPhase
  lastSyncedAt: number | null
  error?: string
  notice?: string
}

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
  /** The new version's release notes as plain text. */
  notes?: string
  /** After an update installed: that version's notes, shown once. */
  whatsNew?: { version: string; notes: string } | null
}

export interface BugAccountSummary {
  userId: string
  email: string
  displayName: string
  totalPoints: number
  reportsCount: number
  tier: string
  nextTier: string | null
  nextTierAt: number | null
}

export interface BugReportSummaryItem {
  id: string
  title: string
  category: string
  severity: string
  pointsAwarded: number
  screenshotCount: number
  status: string
  createdAt: number
}

export interface BugDashboardData {
  signedIn?: boolean
  account?: BugAccountSummary
  recentReports?: BugReportSummaryItem[]
  error?: string
}

export interface DiagnosticsState {
  enabled: boolean
  sentryConfigured: boolean
  localCount: number
  folder: string
}

export interface SidecarEvent {
  type: string
  data?: unknown
  ts?: number
}

interface KalkiBridge {
  platform: string
  sidecar(): Promise<SidecarState>
  sidecarRestart?(): Promise<SidecarState>
  onSidecar(fn: (s: SidecarState) => void): () => void
  events: {
    on(fn: (ev: SidecarEvent) => void): () => void
  }
  get<T = Record<string, unknown>>(path: string): Promise<ApiResult<T>>
  post<T = Record<string, unknown>>(path: string, body?: unknown): Promise<ApiResult<T>>
  chat: {
    start(id: string, body: unknown): Promise<boolean>
    stop(id: string): Promise<boolean>
    onFrame(fn: (f: ChatFrame) => void): () => void
    onEnd(fn: (e: ChatEnd) => void): () => void
  }
  openExternal?(url: string): Promise<boolean>
  /** Open one of a few Windows Settings pages (bluetooth, display, sound, privacy-microphone, network-status). */
  openWindowsSettings?(page: string): Promise<boolean>
  /** The first-minute tour (notch, Bolt, talk key): replay it, or follow its steps in an overlay. */
  /** The app in front changed to one with a notch scene (see main/appScene.ts). */
  onAppScene?(fn: (s: { kind: 'cinema' | 'code' | 'terminal' | 'chat' | 'music' | 'design' | 'game' | 'office' | 'ai'; name: string; accent: string }) => void): () => void
  tour?: {
    start(): Promise<boolean>
    /** Show a line in the notch pill during the app tour ('' ends it). */
    caption?(text: string): Promise<boolean>
    onStep(fn: (s: { step: 'notch' | 'notch-open' | 'bolt' | 'talk' | 'done' | string; text: string }) => void): () => void
  }
  showMain(route?: string): Promise<boolean>
  onRoute(fn: (route: string) => void): () => void
  onAppOpened?(fn: (info: { reason: 'boot' | 'reopen'; hiddenDurationSec: number }) => void): () => void
  prefs: {
    get(): Promise<Prefs>
    set(patch: Partial<Prefs>): Promise<Prefs>
    onChange(fn: (p: Prefs) => void): () => void
    captureKey(): Promise<TalkKey | null>
    cancelCapture(): Promise<boolean>
  }
  onIdle(fn: (seconds: number) => void): () => void
  account: {
    get(): Promise<AccountState>
    onChange(fn: (s: AccountState) => void): () => void
    signIn(provider?: Provider): Promise<void>
    cancel(): Promise<boolean>
    signOut(): Promise<boolean>
    sync(): Promise<AccountProfile | null>
    /** Ask the account site again (throttled); a new plan arrives through onChange. */
    refresh?(): Promise<AccountState>
  }
  founders?: {
    stats(): Promise<FoundersStats | null>
  }
  sync: {
    get(): Promise<SyncState>
    now(): Promise<SyncState>
    onChange(fn: (s: SyncState) => void): () => void
  }
  authWindow: { close(): void; minimize(): void }
  overlay: { rects(rects: Array<[number, number, number, number]>): void; lock(on: boolean): void; focus(want: boolean): void }
  notch: {
    preview(payload: { open: boolean; tab?: 'grid' | 'chat' }): void
    resize?(payload: { width: number; height: number; expanded: boolean; closing?: boolean; focusable?: boolean }): void
    onCursorInside(fn: (inside: boolean) => void): () => void
    onPreview(fn: (payload: { open: boolean; tab?: 'grid' | 'chat' }) => void): () => void
    onBlur?(fn: () => void): () => void
  }
  pet: {
    moveTo(x: number, y: number): void
    startDrag?(offX: number, offY: number): void
    setHideTemp?(hide: boolean): void
    position(): Promise<{ x: number; y: number; area: Rect; dock: Rect | null; right: boolean } | null>
    foregroundRect?(): Promise<{ ok: boolean; title?: string; exe?: string; x: number; y: number; width: number; height: number; area: Rect } | null>
    savePosition(): void
    menu(): void
    onboarded(): void
    dock(): void
    undock(): void
    pullOut(): void
    cue(payload: { pose?: string; text?: string; targetDip?: Rect }): void
    onCarry(fn: (c: { carrying: boolean; vx: number }) => void): () => void
    onUndocked(fn: () => void): () => void
    onCue(fn: (payload: { pose?: string; text?: string; targetDip?: Rect }) => void): () => void
    rageTap?(): Promise<RageTapResult>
    rageStartPreview?(): Promise<{ started: boolean; block?: string; state: RageState }>
    rageCancel?(reason?: string): Promise<{ cancelled: boolean; state: RageState }>
    rageStatus?(): Promise<RageState>
    rageResetCooldown?(): Promise<RageState>
    onRageState?(fn: (state: RageState) => void): () => void
  }
  voice: {
    report(state: VoiceState): void
    toggle(): void
    say?(text: string): void
    ask(id: string, body: unknown): Promise<{ ok: boolean; reply: string; error?: string }>
    stop(id?: string): Promise<boolean>
    speak?(text: string): Promise<Uint8Array | null>
    diag?(): Promise<{
      uiohookStarted: boolean
      win32FallbackActive: boolean
      boundKey: TalkKey | null
      uipiBlocked: boolean
      lastEventAt: number
      lastPollAt: number
      isDown: boolean
      voicePhase: string
      notchReady: boolean
    }>
    onToken(fn: (ev: { id: string; token: string }) => void): () => void
    onState(fn: (s: VoiceState) => void): () => void
    onSay?(fn: (text: string) => void): () => void
    onPttDown(fn: () => void): () => void
    onPttUp(fn: () => void): () => void
    onToggle(fn: () => void): () => void
  }
  activeThread?: {
    get(): Promise<string>
    set(id: string): void
    onChange(fn: (id: string) => void): () => void
  }
  clipboard?: {
    read(): Promise<string>
    write(text: string): Promise<boolean>
  }
  /** Files parked on the notch shelf (paths only, in memory) and dragged back out. */
  shelf?: {
    list(): Promise<ShelfItem[]>
    add(files: File[]): Promise<ShelfItem[]>
    remove(path: string): Promise<ShelfItem[]>
    clear(): Promise<ShelfItem[]>
    reveal(path: string): Promise<boolean>
    drag(path: string): void
  }
  /** The last 10 copied texts (notch), kept in memory by the main process only. */
  clipHistory?: {
    list(): Promise<ClipEntry[]>
    copy(id: string): Promise<boolean>
    clear(): Promise<boolean>
    onChange(fn: (entries: ClipEntry[]) => void): () => void
  }
  updates?: {
    get(): Promise<UpdateState>
    check(): Promise<UpdateState>
    install(): Promise<boolean>
    dismissWhatsNew?(): Promise<UpdateState>
    onChange(fn: (s: UpdateState) => void): () => void
  }
  diagnostics?: {
    get(): Promise<DiagnosticsState>
    openFolder(): Promise<boolean>
    clear(): Promise<DiagnosticsState>
  }
  guide?: {
    getState(): Promise<GuideState>
    start(goal: string): Promise<unknown>
    next(): Promise<unknown>
    clickStep?(): Promise<unknown>
    resume?(): Promise<unknown>
    setAutoRun?(enabled: boolean): Promise<unknown>
    stop(): Promise<unknown>
    onState(fn: (s: GuideState) => void): () => void
    getNumbersState?(): Promise<NumbersState>
    showNumbers?(): Promise<unknown>
    hideNumbers?(): Promise<unknown>
    clickNumber?(n: number): Promise<unknown>
    onNumbers?(fn: (s: NumbersState) => void): () => void
  }
  live?: {
    getState(): Promise<{ ok: boolean; data?: LiveCopilotState }>
    start(opts?: { modality?: 'AUDIO' | 'TEXT'; screen?: boolean; mic?: boolean }): Promise<{ ok: boolean; data?: LiveCopilotState; error?: string }>
    stop(): Promise<{ ok: boolean; data?: LiveCopilotState }>
    bargeIn(): Promise<{ ok: boolean }>
    sendText(text: string): Promise<{ ok: boolean; data?: { local?: boolean; reply?: string } }>
    sendAudio(b64: string): void
    sendScreen(b64: string): void
    onState(fn: (s: LiveCopilotState) => void): () => void
    onAudio(fn: (ev: { type: string; data?: string; generation?: number }) => void): () => void
    onClear(fn: (ev: { type: string; generation?: number }) => void): () => void
  }
  bugs?: {
    summary(): Promise<{ ok: boolean } & BugDashboardData>
    submit(payload: unknown): Promise<{ ok: boolean; report?: BugReportSummaryItem } & BugDashboardData>
    captureScreen(): Promise<{ ok: boolean; dataUrl?: string; error?: string }>
  }
  themes?: {
    list(): Promise<import('../../../shared/theme').CustomThemeManifest[]>
    installFromSite(id: string): Promise<{ ok: boolean; theme?: import('../../../shared/theme').CustomThemeManifest; error?: string }>
    importFile(): Promise<{ ok: boolean; cancelled?: boolean; theme?: import('../../../shared/theme').CustomThemeManifest; error?: string }>
    importWallpaper(): Promise<{ ok: boolean; cancelled?: boolean; theme?: import('../../../shared/theme').CustomThemeManifest; error?: string }>
    remove(id: string): Promise<{ ok: boolean; themes: import('../../../shared/theme').CustomThemeManifest[] }>
    onChanged(fn: (items: import('../../../shared/theme').CustomThemeManifest[]) => void): () => void
  }
  marketplace?: {
    welcomeGift(id: string, action: 'enroll' | 'claim' | 'status'): Promise<'none' | 'available' | 'claimed' | 'unavailable'>
    catalog(): Promise<{ ok: boolean; source: 'remote' | 'offline'; currency: 'INR' | 'USD'; ownedIds: string[]; items: unknown[] }>
    owned(): Promise<string[]>
    sync(): Promise<{ synced: number; revoked: number }>
    installFromSite(packId: string): Promise<{ ok: boolean; message?: string; error?: string }>
  }
  review?: {
    status(): Promise<{ shouldPrompt: boolean; isStore: boolean; targetUrl: string; actionLabel: string }>
    open(): Promise<{ ok: boolean; url: string }>
    dismiss(): Promise<{ ok: boolean }>
  }
  dialog?: {
    pickFile(): Promise<string | null>
  }
}

declare global {
  interface Window {
    kalki: KalkiBridge
  }
}

export const kalki = (): KalkiBridge => window.kalki

export function uid(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export const IDLE_VOICE: VoiceState = { phase: 'idle', level: 0, heard: '', reply: '', error: '' }

/** While dragging, the window keeps the mouse even if the cursor leaves the pet. */
export function lockOverlayHit(on: boolean): void {
  kalki().overlay.lock(on)
}

/**
 * Overlay windows are click-through except the shapes marked data-hit. The page reports
 * those rectangles; the main process compares them with the real cursor position. (Mouse
 * events alone miss fast exits, which left invisible areas catching clicks.)
 */
export function trackOverlayHits(observeResize = false): () => void {
  let last = ''
  let sentAt = 0
  let stopped = false
  let observed: Element | null = null
  const resize = observeResize ? new ResizeObserver(() => report()) : null
  const report = (): void => {
    if (stopped) return
    const elements = document.querySelectorAll('[data-hit]')
    const first = elements.item(0)
    if (resize && first !== observed) {
      resize.disconnect()
      observed = first
      if (first) resize.observe(first)
    }
    const rects = Array.from(elements, (el) => {
      const r = el.getBoundingClientRect()
      // A shape that's growing (the notch opening animates its width and height) reports the
      // size it's heading to, so a click on a button near the edge isn't lost mid-animation.
      // data-hit-anchor says which edge stays put: "center" (default) or "end" (right).
      const style = (el as HTMLElement).style
      const w = Math.max(r.width, parseFloat(style?.width) || 0)
      const h = Math.max(r.height, parseFloat(style?.height) || 0)
      const anchor = (el as HTMLElement).dataset?.hitAnchor
      const left = w === r.width ? r.left : anchor === 'end' ? r.right - w : r.left + r.width / 2 - w / 2
      return [Math.round(left), Math.round(r.top), Math.round(w), Math.round(h)] as [number, number, number, number]
    }).filter(([, , w, h]) => w > 0 && h > 0)
    const key = JSON.stringify(rects)
    // A renderer can outlive a reset of the native window's hit map.
    if (key !== last || (!document.hidden && performance.now() - sentAt > 1500)) {
      sentAt = performance.now()
      last = key
      kalki().overlay.rects(rects)
    }
  }
  // Idle CPU: sample every 75ms only for a moment after something changed (a DOM change, a
  // mouse move, a CSS animation or transition starting); otherwise every 500ms is enough.
  let busyUntil = 0
  const wake = (): void => { busyUntil = performance.now() + 1500 }
  const mutObs = new MutationObserver(() => {
    wake()
    if (!moveFrame) moveFrame = requestAnimationFrame(() => { moveFrame = 0; report() })
  })
  mutObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'data-hit'] })
  const onVis = () => { last = ''; requestAnimationFrame(report) }
  let moveFrame = 0
  const onMove = () => {
    wake()
    // Forwarded mousemove is the fastest way to restore a click-through window.
    last = ''
    if (moveFrame) return
    moveFrame = requestAnimationFrame(() => { moveFrame = 0; report() })
  }
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('resize', onVis)
  // Forwarded movement arrives even while the native window is click-through.
  // Sample animated geometry immediately instead of waiting up to 75ms.
  window.addEventListener('mousemove', onMove, true)
  for (const ev of ['transitionrun', 'animationstart'] as const) document.addEventListener(ev, wake, true)
  report()
  wake()
  let id = 0
  const tick = (): void => {
    report()
    id = window.setTimeout(tick, performance.now() < busyUntil ? 75 : 500)
  }
  id = window.setTimeout(tick, 75)
  return () => {
    stopped = true
    clearTimeout(id)
    resize?.disconnect()
    for (const ev of ['transitionrun', 'animationstart'] as const) document.removeEventListener(ev, wake, true)
    mutObs.disconnect()
    document.removeEventListener('visibilitychange', onVis)
    window.removeEventListener('resize', onVis)
    window.removeEventListener('mousemove', onMove, true)
    cancelAnimationFrame(moveFrame)
  }
}
