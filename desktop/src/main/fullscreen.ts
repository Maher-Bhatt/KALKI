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
