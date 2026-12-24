/** The desktop app's own settings (window, pet, notch, audio, talk button), in userData/desktop.json. */
import { app } from 'electron'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { isPalette, isScene, isThemeMode, normalizeThemeId, type PaletteId, type SceneId, type ThemeMode } from '../shared/theme'
import { cleanPets, type PetProfile } from '../shared/pets'
import { UiohookKey } from './uiohookKeys'


export interface TalkKey {
  kind: 'mouse' | 'key'
  code: number
  label: string
}

export const DEFAULT_NOTCH_TILES = ['talk', 'music', 'focus', 'modes', 'next', 'pc'] as const
export const ALL_NOTCH_TILES = [
  'chat', 'talk', 'music', 'pc', 'screen', 'clipboard', 'notifications', 'tasks', 'modes', 'shortcuts',
  'focus', 'next', 'shelf', 'toggles',
] as const

export interface NotchShortcut {
  label: string
  target: string
}

export interface Prefs {
  onboarded: boolean
  talkKey: TalkKey | null
  copilotKey: TalkKey | null
  usageTelemetry: boolean
  usageTelemetryMarks: Record<string, string>
  labsEnabled: boolean
  petVisible: boolean
  /** The pet is curled up in the notch instead of on the desktop. */
  petDocked: boolean
  petPosition: { x: number; y: number } | null
  notchMode: 'always' | 'hover' | 'off'
  /** Step the notch and Bolt aside while another app is fullscreen (movies, games, slides). */
  hideInFullscreen: boolean
  /** A short, original animation in the notch when you switch to a known app (code, movies, chat...). */
  appScenes: boolean
  notchPositionMode: 'notch' | 'desktop'
  launchAtLogin: boolean
  sounds: boolean
  companionMode: 'pet' | 'orb' | 'interaction'
  companionStyle: 'orb' | 'pet' | 'futuristic' | 'custom'
  companionVisibility: 'always' | 'interaction' | 'hidden'
  companionCorner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'custom'
  companionAutonomy: 'off' | 'calm' | 'lively'
  companionShortcut: string
  companionPrivacyHide: boolean
  companionAccentColor: string
  notchContentProtected: boolean
  notchDeckTiles: string[]
  notchCustomShortcuts: NotchShortcut[]
  speechMuted: boolean
  speechVolume: number
  inputDeviceId: string
  outputDeviceId: string
  wakeWordEnabled: boolean
  screenGuidePointer: boolean
  /** dark, light, or follow Windows. */
  theme: ThemeMode
  /** Built-in theme/palette id (or legacy alias). */
  palette: PaletteId
  /** Optional synced/imported .kalkitheme.json pack id stored in userData/themes/. */
  customThemeId: string
  /** Illustrated backdrop ('' = none). Pro/Ultra only; gated in index.ts. */
  scene: SceneId
  lowEndMode: boolean
  disableGpu: boolean
  crashReporting: boolean
  rageLockEnabled: boolean
  rageLockConsentAt: number | null
  rageLockConsentVersion: number
  rageLockThreshold: number
  rageLockSound: boolean
  /** What the angry pet does after the countdown: lock Windows, or lock and then sleep. */
  rageLockAction: 'lock' | 'sleep'
  /** App accent colour as #rrggbb; '' keeps the golden-hour default. */
  accent: string
  /** Name shown for the desktop companion (Bolt by default). */
  petName: string
  /** Every pet the user keeps (Free 1, Pro 3, Ultra 6; gated in index.ts). Empty = the v2.0 single pet. */
  pets: PetProfile[]
  /** Id of the pet out on the desktop. */
  activePet: string
  /** Mirror chats and memories to the signed-in account. Off keeps everything on this PC. */
  cloudSync: boolean
  /** Show synced lyrics (looked up on lrclib.net by title and artist) in the notch. */
  lyrics: boolean
  /** Keep the last 10 copied texts in memory for the notch (never saved to disk). */
  clipboardHistory: boolean
  /** The first-minute tour has been shown (it runs once, right after onboarding). */
  tourDone: boolean
  /** The full app tour (every page, narrated) was finished or skipped. */
  appTourDone: boolean
  voiceTexture: 'natural' | 'electronic'
  cinemaQuietEnabled: boolean
  focusDndEnabled: boolean
  activeCommandDays: string[]
  reviewPromptStatus: 'pending' | 'dismissed' | 'submitted'
}

const DEFAULTS: Prefs = {
  onboarded: false,
  talkKey: { kind: 'key', code: UiohookKey.AltRight, label: 'Right Alt' },
  copilotKey: { kind: 'key', code: UiohookKey.F8, label: 'F8' },
  usageTelemetry: false,
  usageTelemetryMarks: {},
  labsEnabled: true,
  petVisible: true,
  petDocked: false,
  petPosition: null,
  notchMode: 'always',
  hideInFullscreen: true,
  appScenes: true,
  notchPositionMode: 'notch',
  launchAtLogin: true,
  sounds: true,
  companionMode: 'pet',
  companionStyle: 'pet',
  companionVisibility: 'always',
  companionCorner: 'bottom-right',
  companionAutonomy: 'calm',
  companionShortcut: 'Alt+Shift+K',
  companionPrivacyHide: true,
  companionAccentColor: '#f59e0b',
  notchContentProtected: false,
  notchDeckTiles: [...DEFAULT_NOTCH_TILES],
  notchCustomShortcuts: [
    { label: 'Planner', target: 'route:planner' },
    { label: 'New Chat', target: 'route:chat' },
    { label: 'Designs', target: 'route:designs' },
  ],
  speechMuted: false,
  speechVolume: 100,
  inputDeviceId: '',
  outputDeviceId: '',
  wakeWordEnabled: false,
  screenGuidePointer: true,
  theme: 'dark',
  palette: '',
  customThemeId: '',
  scene: '',
  lowEndMode: false,
  disableGpu: false,
  crashReporting: false,
  rageLockEnabled: false,
  rageLockConsentAt: null,
  rageLockConsentVersion: 1,
  rageLockThreshold: 6,
  rageLockSound: true,
  rageLockAction: 'lock',
  accent: '',
  petName: '',
  pets: [],
  activePet: 'bolt',
  cloudSync: true,
  lyrics: true,
  clipboardHistory: true,
  tourDone: false,
  appTourDone: false,
  voiceTexture: 'natural',
  cinemaQuietEnabled: true,
  focusDndEnabled: true,
  activeCommandDays: [],
  reviewPromptStatus: 'pending',
}

let cached: Prefs | null = null
const file = (): string => join(app.getPath('userData'), 'desktop.json')

function valid(value: unknown): Partial<Prefs> {
  if (!value || typeof value !== 'object') return {}
  const v = value as Record<string, unknown>
  const out: Partial<Prefs> = {}
  if (typeof v.onboarded === 'boolean') out.onboarded = v.onboarded
  if (typeof v.labsEnabled === 'boolean') out.labsEnabled = v.labsEnabled
  if (typeof v.petVisible === 'boolean') out.petVisible = v.petVisible
  if (typeof v.petDocked === 'boolean') out.petDocked = v.petDocked
  if (typeof v.launchAtLogin === 'boolean') out.launchAtLogin = v.launchAtLogin
  if (typeof v.sounds === 'boolean') out.sounds = v.sounds
  if (typeof v.hideInFullscreen === 'boolean') out.hideInFullscreen = v.hideInFullscreen
  if (typeof v.appScenes === 'boolean') out.appScenes = v.appScenes
  if (v.notchMode === 'always' || v.notchMode === 'hover' || v.notchMode === 'off') out.notchMode = v.notchMode
  if (v.notchPositionMode === 'notch' || v.notchPositionMode === 'desktop') out.notchPositionMode = v.notchPositionMode
  if (v.companionMode === 'pet' || v.companionMode === 'orb' || v.companionMode === 'interaction') out.companionMode = v.companionMode
  if (v.companionStyle === 'orb' || v.companionStyle === 'pet' || v.companionStyle === 'futuristic' || v.companionStyle === 'custom') {
    out.companionStyle = v.companionStyle
  }
  if (v.companionVisibility === 'always' || v.companionVisibility === 'interaction' || v.companionVisibility === 'hidden') {
    out.companionVisibility = v.companionVisibility
  }
  if (
    v.companionCorner === 'top-left' || v.companionCorner === 'top-right' ||
    v.companionCorner === 'bottom-left' || v.companionCorner === 'bottom-right' || v.companionCorner === 'custom'
  ) {
    out.companionCorner = v.companionCorner
  }
  if (v.companionAutonomy === 'off' || v.companionAutonomy === 'calm' || v.companionAutonomy === 'lively') {
    out.companionAutonomy = v.companionAutonomy
  }
  if (typeof v.companionShortcut === 'string') out.companionShortcut = v.companionShortcut.slice(0, 64)
  if (typeof v.companionPrivacyHide === 'boolean') out.companionPrivacyHide = v.companionPrivacyHide
  if (typeof v.companionAccentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.companionAccentColor)) {
    out.companionAccentColor = v.companionAccentColor
  }
  if (typeof v.notchContentProtected === 'boolean') out.notchContentProtected = v.notchContentProtected
  if (Array.isArray(v.notchDeckTiles)) {
    const allowed = new Set<string>(ALL_NOTCH_TILES)
    const clean = v.notchDeckTiles.filter((t): t is string => typeof t === 'string' && allowed.has(t))
    if (clean.length > 0) out.notchDeckTiles = Array.from(new Set(clean)).slice(0, 12)
  }
  if (Array.isArray(v.notchCustomShortcuts)) {
    out.notchCustomShortcuts = v.notchCustomShortcuts
      .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
      .map((s) => ({ label: String(s.label ?? '').trim().slice(0, 32), target: String(s.target ?? '').trim().slice(0, 160) }))
      .filter((s) => s.label && s.target)
      .slice(0, 8)
  }
  if (typeof v.speechMuted === 'boolean') out.speechMuted = v.speechMuted
  if (typeof v.speechVolume === 'number' && Number.isFinite(v.speechVolume)) {
    out.speechVolume = Math.max(0, Math.min(100, Math.round(v.speechVolume)))
  }
  if (typeof v.inputDeviceId === 'string') out.inputDeviceId = v.inputDeviceId.slice(0, 128)
  if (typeof v.outputDeviceId === 'string') out.outputDeviceId = v.outputDeviceId.slice(0, 128)
  if (typeof v.wakeWordEnabled === 'boolean') out.wakeWordEnabled = v.wakeWordEnabled
  if (typeof v.screenGuidePointer === 'boolean') out.screenGuidePointer = v.screenGuidePointer
  if (isThemeMode(v.theme)) out.theme = v.theme
  if (isPalette(v.palette)) out.palette = v.palette ? normalizeThemeId(v.palette) : ''
  if (typeof v.customThemeId === 'string' && (v.customThemeId === '' || /^[a-z0-9][a-z0-9-]{1,40}$/.test(v.customThemeId))) {
    out.customThemeId = v.customThemeId
  }
  if (isScene(v.scene)) out.scene = v.scene
  if (typeof v.lowEndMode === 'boolean') out.lowEndMode = v.lowEndMode
  if (typeof v.disableGpu === 'boolean') out.disableGpu = v.disableGpu
  if (typeof v.crashReporting === 'boolean') out.crashReporting = v.crashReporting
  if (typeof v.usageTelemetry === 'boolean') out.usageTelemetry = v.usageTelemetry
  if (v.usageTelemetryMarks && typeof v.usageTelemetryMarks === 'object') {
    const marks = v.usageTelemetryMarks as Record<string, unknown>
    out.usageTelemetryMarks = {}
    for (const event of ['app_installed', 'first_launch', 'talk_key_set', 'first_command_success', 'first_cloud_answer']) {
      if (marks[event] === 'recorded') out.usageTelemetryMarks[event] = 'recorded'
    }
    if (typeof marks.daily_active === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(marks.daily_active)) {
      out.usageTelemetryMarks.daily_active = marks.daily_active
    }
  }
  if (typeof v.rageLockEnabled === 'boolean') out.rageLockEnabled = v.rageLockEnabled
  if (v.rageLockConsentAt === null) out.rageLockConsentAt = null
  else if (typeof v.rageLockConsentAt === 'number' && Number.isFinite(v.rageLockConsentAt)) {
    out.rageLockConsentAt = Math.round(v.rageLockConsentAt)
  }
  if (typeof v.rageLockConsentVersion === 'number' && Number.isFinite(v.rageLockConsentVersion)) {
    out.rageLockConsentVersion = Math.max(1, Math.round(v.rageLockConsentVersion))
  }
  if (typeof v.rageLockThreshold === 'number' && Number.isFinite(v.rageLockThreshold)) {
    out.rageLockThreshold = Math.max(5, Math.min(10, Math.round(v.rageLockThreshold)))
  }
  if (typeof v.rageLockSound === 'boolean') out.rageLockSound = v.rageLockSound
  if (v.rageLockAction === 'lock' || v.rageLockAction === 'sleep') out.rageLockAction = v.rageLockAction
  if (Array.isArray(v.pets)) out.pets = cleanPets(v.pets)
  if (typeof v.activePet === 'string' && /^[a-z0-9-]{1,32}$/.test(v.activePet)) out.activePet = v.activePet
  if (typeof v.petName === 'string') out.petName = v.petName.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 40)
  if (typeof v.cloudSync === 'boolean') out.cloudSync = v.cloudSync
  if (typeof v.lyrics === 'boolean') out.lyrics = v.lyrics
  if (typeof v.clipboardHistory === 'boolean') out.clipboardHistory = v.clipboardHistory
  if (typeof v.tourDone === 'boolean') out.tourDone = v.tourDone
  if (typeof v.appTourDone === 'boolean') out.appTourDone = v.appTourDone
  if (typeof v.accent === 'string' && (v.accent === '' || /^#[0-9a-f]{6}$/i.test(v.accent))) out.accent = v.accent.toLowerCase()
  if (v.voiceTexture === 'natural' || v.voiceTexture === 'electronic') out.voiceTexture = v.voiceTexture
  if (typeof v.cinemaQuietEnabled === 'boolean') out.cinemaQuietEnabled = v.cinemaQuietEnabled
  if (typeof v.focusDndEnabled === 'boolean') out.focusDndEnabled = v.focusDndEnabled
  if (Array.isArray(v.activeCommandDays)) {
    out.activeCommandDays = v.activeCommandDays
      .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
      .slice(-14)
  }
  if (v.reviewPromptStatus === 'pending' || v.reviewPromptStatus === 'dismissed' || v.reviewPromptStatus === 'submitted') {
    out.reviewPromptStatus = v.reviewPromptStatus
  }

function cleanTalkKey(raw: unknown): TalkKey | null | undefined {
  if (raw === null) return null
  const k = raw as Record<string, unknown> | undefined
  if (k && (k.kind === 'mouse' || k.kind === 'key') && Number.isInteger(k.code) && typeof k.label === 'string') {
    return { kind: k.kind, code: k.code as number, label: k.label.slice(0, 40) }
  }
  return undefined
}
  const tk = cleanTalkKey(v.talkKey)
  if (tk !== undefined) out.talkKey = tk
  const ck = cleanTalkKey(v.copilotKey)
  if (ck !== undefined) out.copilotKey = ck
  const p = v.petPosition as Record<string, unknown> | null | undefined
  if (p === null) out.petPosition = null
  else if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) out.petPosition = { x: Math.round(p.x as number), y: Math.round(p.y as number) }
  return out
}

export function defaultAccountShortcuts(): Pick<Prefs, 'talkKey' | 'copilotKey'> {
  return { talkKey: DEFAULTS.talkKey, copilotKey: DEFAULTS.copilotKey }
}

export function prefs(): Prefs {
  if (cached) return cached
  let saved: Partial<Prefs> = {}
  try {
    saved = valid(JSON.parse(readFileSync(file(), 'utf8')))
  } catch {
    /* First run, or an unreadable file: defaults. */
  }
  cached = { ...DEFAULTS, ...saved }
  return cached
}

/** Merge a validated patch and save it atomically. Returns the new prefs. */
export function updatePrefs(patch: unknown): Prefs {
  cached = { ...prefs(), ...valid(patch) }
  const tmp = file() + '.tmp'
  writeFileSync(tmp, JSON.stringify(cached, null, 2))
  renameSync(tmp, file())
  return cached
}
