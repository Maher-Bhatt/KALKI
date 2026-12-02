/**
 * Hold-to-talk from anywhere: a keyboard key or a mouse side button, even inside games.
 *
 * Capture mode records the next key or button the user presses, for setup and Settings.
 * Left and right click can't be the talk button: they'd fire on every click.
 */
import { uIOhook, UiohookKey, type UiohookKeyboardEvent, type UiohookMouseEvent } from 'uiohook-napi'
import type { TalkKey } from './prefs'

const KEY_NAMES = new Map<number, string>(Object.entries(UiohookKey).map(([name, code]) => [code as number, name]))
const MOUSE_NAMES: Record<number, string> = { 3: 'Middle mouse', 4: 'Mouse 4', 5: 'Mouse 5' }
// Keys that would break normal typing or the OS if held to talk.
const REFUSED_KEYS = new Set<number>([UiohookKey.Escape, UiohookKey.Enter, UiohookKey.Backspace, UiohookKey.Tab])
const BARE_TYPING_KEYS = new Set<number>([
  UiohookKey.Space,
  UiohookKey.A, UiohookKey.B, UiohookKey.C, UiohookKey.D, UiohookKey.E, UiohookKey.F, UiohookKey.G,
  UiohookKey.H, UiohookKey.I, UiohookKey.J, UiohookKey.K, UiohookKey.L, UiohookKey.M, UiohookKey.N,
  UiohookKey.O, UiohookKey.P, UiohookKey.Q, UiohookKey.R, UiohookKey.S, UiohookKey.T, UiohookKey.U,
  UiohookKey.V, UiohookKey.W, UiohookKey.X, UiohookKey.Y, UiohookKey.Z,
  UiohookKey['0'], UiohookKey['1'], UiohookKey['2'], UiohookKey['3'], UiohookKey['4'],
  UiohookKey['5'], UiohookKey['6'], UiohookKey['7'], UiohookKey['8'], UiohookKey['9'],
])
const MAX_PTT_HOLD_MS = 65_000

type Handler = () => void
let started = false
let key: TalkKey | null = null
let down = false
let stuckTimer: ReturnType<typeof setTimeout> | null = null
let onDown: Handler = () => {}
let onUp: Handler = () => {}
let capture: ((k: TalkKey | null) => void) | null = null
let leftUp: (() => void) | null = null
let guideTarget: { rect: { x: number; y: number; width: number; height: number }; onHit: () => void } | null = null
let guideEscape: (() => void) | null = null
let rageEscape: (() => void) | null = null
let guideMouseDownInside = false

function clearStuckTimer(): void {
  if (stuckTimer) {
    clearTimeout(stuckTimer)
    stuckTimer = null
  }
}

/** Call `fn` once, the next time the left mouse button is released anywhere. */
export function onceLeftMouseUp(fn: () => void): void {
  leftUp = fn
}

/** Watch for a global left click inside `rect` (physical screen px) to advance the Screen Guide. */
export function watchScreenGuideTarget(
  rect: { x: number; y: number; width: number; height: number } | null,
  onHit: (() => void) | null,
  onEscape?: (() => void) | null,
): void {
  guideMouseDownInside = false
  if (rect && onHit) {
    guideTarget = { rect, onHit }
    guideEscape = onEscape ?? null
  } else {
    guideTarget = null
    guideEscape = onEscape ?? null
  }
}

/** Register an Escape handler that cancels an active rage countdown cleanly. */
export function setRageCancelEscape(fn: (() => void) | null): void {
  rageEscape = fn
}

function keyLabel(code: number): string {
  const name = KEY_NAMES.get(code)
  if (!name) return `Key ${code}`
  return name.length === 1 ? name.toUpperCase() : name.replace(/([a-z])([A-Z])/g, '$1 $2')
}

function press(k: TalkKey, allowPrintable = true): void {
  if (capture) {
    if (!allowPrintable) return
    const done = capture
    capture = null
    done(k)
    return
  }
  if (key && key.kind === k.kind && key.code === k.code && !down) {
    down = true
    clearStuckTimer()
    stuckTimer = setTimeout(() => {
      if (down) {
        down = false
        onUp()
      }
    }, MAX_PTT_HOLD_MS)
    onDown()
  }
}

function release(k: TalkKey): void {
  if (key && key.kind === k.kind && key.code === k.code && down) {
    down = false
    clearStuckTimer()
    onUp()
  }
}

export function startHotkey(handlers: { down: Handler; up: Handler }): void {
  onDown = handlers.down
  onUp = handlers.up
  if (started) return
  uIOhook.on('keydown', (e: UiohookKeyboardEvent) => {
    if (e.keycode === UiohookKey.Escape && capture) {
      cancelCapture()
      return
    }
    if (e.keycode === UiohookKey.Escape && rageEscape) {
      const fn = rageEscape
      rageEscape = null
      fn()
      return
    }
    if (e.keycode === UiohookKey.Escape && guideEscape) {
      const fn = guideEscape
      guideEscape = null
      guideTarget = null
      fn()
      return
    }
    if (REFUSED_KEYS.has(e.keycode)) return
    const hasMod = Boolean(e.ctrlKey || e.altKey || e.shiftKey || e.metaKey)
    const allowCapture = !(BARE_TYPING_KEYS.has(e.keycode) && !hasMod)
    press({ kind: 'key', code: e.keycode, label: keyLabel(e.keycode) }, allowCapture)
  })
  uIOhook.on('keyup', (e: UiohookKeyboardEvent) => release({ kind: 'key', code: e.keycode, label: '' }))
  uIOhook.on('mousedown', (e: UiohookMouseEvent) => {
    const button = Number(e.button)
    if (button === 1 && guideTarget) {
      const r = guideTarget.rect
      guideMouseDownInside = e.x >= r.x && e.x <= r.x + r.width && e.y >= r.y && e.y <= r.y + r.height
    }
    if (!MOUSE_NAMES[button]) return
    press({ kind: 'mouse', code: button, label: MOUSE_NAMES[button] })
  })
  uIOhook.on('mouseup', (e: UiohookMouseEvent) => {
    if (Number(e.button) === 1) {
      if (guideTarget) {
        const r = guideTarget.rect
        const upInside = e.x >= r.x && e.x <= r.x + r.width && e.y >= r.y && e.y <= r.y + r.height
        if (guideMouseDownInside && upInside) {
          const fn = guideTarget.onHit
          guideTarget = null
          guideMouseDownInside = false
          fn()
        } else {
          guideMouseDownInside = false
        }
      }
      if (leftUp) {
        const fn = leftUp
        leftUp = null
        fn()
      }
    }
    release({ kind: 'mouse', code: Number(e.button), label: '' })
  })
  try {
    uIOhook.start()
    started = true
  } catch (error) {
    console.error('[kalki] global hotkey unavailable:', error)
  }
}

export function setTalkKey(next: TalkKey | null): void {
  clearStuckTimer()
  if (down) {
    down = false
    onUp()
  }
  key = next
}

/** Resolve with the next key or side button pressed, or null after `ms`. */
export function captureNextKey(ms = 15_000): Promise<TalkKey | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { capture = null; resolve(null) }, ms)
    capture = (k) => { clearTimeout(timer); resolve(k) }
  })
}

export function cancelCapture(): void {
  if (capture) {
    const done = capture
    capture = null
    done(null)
  }
}

export function stopHotkey(): void {
  clearStuckTimer()
  if (down) {
    down = false
    onUp()
  }
  if (started) uIOhook.stop()
  started = false
}

export function hotkeyAvailable(): boolean {
  return started
}
