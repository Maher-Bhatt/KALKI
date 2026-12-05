/**
 * Is another app fullscreen right now (a movie, a game, a presentation)?
 *
 * Windows answers this itself: SHQueryUserNotificationState says "busy" while any app is
 * fullscreen, including fullscreen video in a browser, and while presenting. The notch and Bolt
 * step aside then and come back when it ends. Off Windows, or if the call fails: never.
 */
import { createRequire } from 'node:module'

const _require = createRequire(import.meta.url)

// QUERY_USER_NOTIFICATION_STATE
const QUNS_BUSY = 2 // a fullscreen app is running, or presentation settings are on
const QUNS_RUNNING_D3D_FULL_SCREEN = 3 // an exclusive-fullscreen Direct3D game
const QUNS_PRESENTATION_MODE = 4

type Query = (out: number[]) => number
let query: Query | null | undefined

function load(): Query | null {
  if (query !== undefined) return query
  query = null
  if (process.platform !== 'win32') return query
  try {
    const koffi = _require('koffi')
    const shell32 = koffi.load('shell32.dll')
    query = shell32.func('int __stdcall SHQueryUserNotificationState(_Out_ int *pquns)') as Query
  } catch (err) {
    console.warn('[kalki] fullscreen detection unavailable:', err)
  }
  return query
}

export function isFullscreenState(state: number): boolean {
  return state === QUNS_BUSY || state === QUNS_RUNNING_D3D_FULL_SCREEN || state === QUNS_PRESENTATION_MODE
}

export function otherAppFullscreen(): boolean {
  const q = load()
  if (!q) return false
  try {
    const out = [0]
    return q(out) === 0 && isFullscreenState(out[0])
  } catch {
    return false
  }
}

/**
 * Windows also says "busy" for things that aren't a fullscreen app in front: the NVIDIA and
 * Game Bar overlays, Wallpaper Engine, a window left fullscreen behind others. So the notch only
 * steps aside when the window in front really fills its monitor and isn't the desktop, KALKI
 * itself or one of those overlays.
 */
const NOT_FULLSCREEN_APPS = new Set([
  'explorer.exe', 'nvidia overlay.exe', 'nvidia share.exe', 'gamebar.exe', 'gamebarftserver.exe',
  'wallpaper32.exe', 'wallpaper64.exe', 'textinputhost.exe', 'searchhost.exe', 'startmenuexperiencehost.exe',
  'shellexperiencehost.exe', 'kalki.exe', 'electron.exe',
])

export interface RectLike { left: number; top: number; right: number; bottom: number }

export function coversMonitor(win: RectLike, mon: RectLike): boolean {
  return win.left <= mon.left && win.top <= mon.top && win.right >= mon.right && win.bottom >= mon.bottom
    && mon.right > mon.left && mon.bottom > mon.top
}

export function isRealFullscreen(input: {
  busy: boolean
  exe: string | null | undefined
  geometry: { window: RectLike; monitor: RectLike } | null
}): boolean {
  if (!input.busy) return false
  const name = (input.exe || '').split(/[\\/]/).pop()?.toLowerCase() || ''
  if (!name || NOT_FULLSCREEN_APPS.has(name)) return false
  // No geometry (the call failed): trust Windows, as before.
  return input.geometry ? coversMonitor(input.geometry.window, input.geometry.monitor) : true
}
