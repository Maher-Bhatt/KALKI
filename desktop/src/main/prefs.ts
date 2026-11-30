/** The desktop app's own settings (window, pet, notch, talk button), in userData/desktop.json. */
import { app } from 'electron'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'

export interface TalkKey {
  kind: 'mouse' | 'key'
  code: number
  label: string
}

export interface Prefs {
  onboarded: boolean
  talkKey: TalkKey | null
  petVisible: boolean
  /** The pet is curled up in the notch instead of on the desktop. */
  petDocked: boolean
  petPosition: { x: number; y: number } | null
  notchMode: 'always' | 'hover' | 'off'
  launchAtLogin: boolean
  sounds: boolean
}

const DEFAULTS: Prefs = {
  onboarded: false,
  talkKey: null,
  petVisible: true,
  petDocked: false,
  petPosition: null,
  notchMode: 'always',
  launchAtLogin: true,
  sounds: true,
}

let cached: Prefs | null = null
const file = (): string => join(app.getPath('userData'), 'desktop.json')

function valid(value: unknown): Partial<Prefs> {
  if (!value || typeof value !== 'object') return {}
  const v = value as Record<string, unknown>
  const out: Partial<Prefs> = {}
  if (typeof v.onboarded === 'boolean') out.onboarded = v.onboarded
  if (typeof v.petVisible === 'boolean') out.petVisible = v.petVisible
  if (typeof v.petDocked === 'boolean') out.petDocked = v.petDocked
  if (typeof v.launchAtLogin === 'boolean') out.launchAtLogin = v.launchAtLogin
  if (typeof v.sounds === 'boolean') out.sounds = v.sounds
  if (v.notchMode === 'always' || v.notchMode === 'hover' || v.notchMode === 'off') out.notchMode = v.notchMode
  const k = v.talkKey as Record<string, unknown> | null | undefined
  if (k === null) out.talkKey = null
  else if (k && (k.kind === 'mouse' || k.kind === 'key') && Number.isInteger(k.code) && typeof k.label === 'string') {
    out.talkKey = { kind: k.kind, code: k.code as number, label: k.label.slice(0, 40) }
  }
  const p = v.petPosition as Record<string, unknown> | null | undefined
  if (p === null) out.petPosition = null
  else if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) out.petPosition = { x: Math.round(p.x as number), y: Math.round(p.y as number) }
  return out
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
