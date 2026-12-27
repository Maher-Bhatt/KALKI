/**
 * Hold-to-talk from anywhere: a keyboard key or a mouse side button, even inside games.
 *
 * Capture mode records the next key or button the user presses, for setup and Settings.
 * Left and right click can't be the talk button: they'd fire on every click.
 */
import { createRequire } from 'node:module'
import type { UiohookKeyboardEvent, UiohookMouseEvent } from 'uiohook-napi'
import { UiohookKey } from './uiohookKeys.ts'
import type { TalkKey } from './prefs'

const _require = createRequire(import.meta.url)

type HookApi = typeof import('uiohook-napi')['uIOhook']
let hookApi: HookApi | null | undefined
let hookLoadError = ''
/**
 * The native keyboard/mouse hook, loaded on first use. Windows Smart App Control or a WDAC
 * policy can refuse to load an unsigned .node file; then KALKI keeps running without the
 * global hold-to-talk key instead of crashing at startup.
 */
function loadHook(): HookApi | null {
  if (process.platform === 'darwin' && !(_require('electron') as typeof import('electron')).systemPreferences.isTrustedAccessibilityClient(false)) {
    hookLoadError = 'Enable Accessibility for KALKI in System Settings to use global shortcuts.'
    return null
  }
  if (process.platform === 'linux' && (!process.env.DISPLAY || process.env.XDG_SESSION_TYPE === 'wayland')) {
    hookLoadError = 'Global hotkeys require X11. Use the on-screen microphone.'
    return null
  }
  if (hookApi !== undefined) return hookApi
  try {
    hookApi = (_require('uiohook-napi') as typeof import('uiohook-napi')).uIOhook
  } catch (error) {
    hookApi = null
    hookLoadError = error instanceof Error ? error.message : String(error)
    console.error('[kalki] global hotkey blocked or missing:', hookLoadError)
  }
  return hookApi
}
export function hotkeyBlockedReason(): string {
  loadHook()
  return hookLoadError
}

const KEY_NAMES = new Map<number, string>(Object.entries(UiohookKey).map(([name, code]) => [code as number, name]))
const MOUSE_NAMES: Record<number, string> = { 3: 'Middle mouse', 4: 'Mouse 4', 5: 'Mouse 5' }
export const MOUSE_TO_VK: Record<number, number> = { 3: 0x04, 4: 0x05, 5: 0x06 } // VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2

interface Win32AsyncApi {
  GetAsyncKeyState(vKey: number): number
  GetForegroundWindow(): unknown
  GetWindowThreadProcessId(hwnd: unknown, pidOut: Uint32Array): number
  OpenProcess(access: number, inherit: boolean, pid: number): unknown
  CloseHandle(handle: unknown): number
  GetLastError(): number
  GetSystemMetrics(index: number): number
}

let winApi: Win32AsyncApi | null | undefined
let pollTimer: ReturnType<typeof setInterval> | null = null
let lastEventAt = 0
let lastPollAt = 0
let uipiBlocked = false

function getWinApi(): Win32AsyncApi | null {
  if (winApi !== undefined) return winApi
  if (process.platform !== 'win32') {
    winApi = null
    return null
  }
  try {
    const koffi = _require('koffi')
    const user32 = koffi.load('user32.dll')
    const kernel32 = koffi.load('kernel32.dll')
    const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int vKey)')
    const GetForegroundWindow = user32.func('void * __stdcall GetForegroundWindow()')
    const GetWindowThreadProcessId = user32.func('uint32 __stdcall GetWindowThreadProcessId(void *hwnd, uint32 *pid)')
    const OpenProcess = kernel32.func('void * __stdcall OpenProcess(uint32 access, int inherit, uint32 pid)')
    const CloseHandle = kernel32.func('int __stdcall CloseHandle(void *hObject)')
    const GetLastError = kernel32.func('uint32 __stdcall GetLastError()')
    const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int nIndex)')
    winApi = { GetAsyncKeyState, GetForegroundWindow, GetWindowThreadProcessId, OpenProcess, CloseHandle, GetLastError, GetSystemMetrics }
  } catch (err) {
    console.warn('[kalki] koffi win32 hotkey fallback unavailable:', err)
    winApi = null
  }
  return winApi
}

export function talkKeyToVk(k: TalkKey | null): number | null {
  if (!k) return null
  if (k.kind === 'mouse') return MOUSE_TO_VK[k.code] ?? null
  // Map F1..F24 and common non-printable PTT keys cleanly for Win32 fallback
  const label = (KEY_NAMES.get(k.code) || k.label || '').toUpperCase().replace(/\s+/g, '')
  const fMatch = /^F(\d{1,2})$/.exec(label)
  if (fMatch) {
    const n = Number(fMatch[1])
    if (n >= 1 && n <= 24) return 0x6f + n // VK_F1 = 0x70
  }
  const vkMap: Record<string, number> = {
    SPACE: 0x20,
    CAPSLOCK: 0x14,
    SCROLLLOCK: 0x91,
    PAUSE: 0x13,
    PRINTSCREEN: 0x2c,
    INSERT: 0x2d,
    HOME: 0x24,
    END: 0x23,
    TAB: 0x09,
    BACKSPACE: 0x08,
    DELETE: 0x2e,
    PAGEUP: 0x21,
    PAGEDOWN: 0x22,
    CTRL: 0x11,
    CTRLRIGHT: 0xa3,
    ALT: 0x12,
    ALTRIGHT: 0xa5,
    SHIFT: 0x10,
    SHIFTRIGHT: 0xa1,
    BACKQUOTE: 0xc0,
    MINUS: 0xbd,
    EQUAL: 0xbb,
    BRACKETLEFT: 0xdb,
    BRACKETRIGHT: 0xdd,
    BACKSLASH: 0xdc,
    SEMICOLON: 0xba,
    QUOTE: 0xde,
    COMMA: 0xbc,
    PERIOD: 0xbe,
    SLASH: 0xbf,
  }
  if (/^[A-Z]$/.test(label)) return label.charCodeAt(0)
  if (/^[0-9]$/.test(label)) return label.charCodeAt(0)
  return vkMap[label] ?? null
}

/** Convert a TalkKey to an Electron globalShortcut accelerator when supported (keys only, never mouse). */
export function toElectronAccelerator(k: TalkKey | null | undefined): string | null {
  if (!k || k.kind !== 'key') return null
  const raw = (KEY_NAMES.get(k.code) || k.label || '').trim()
  const compact = raw.toUpperCase().replace(/\s+/g, '')
  const fMatch = /^F(\d{1,2})$/.exec(compact)
  if (fMatch) {
    const n = Number(fMatch[1])
    if (n >= 1 && n <= 24) return `F${n}`
  }
  const simpleMap: Record<string, string> = {
    PAUSE: 'Pause',
    SCROLLLOCK: 'Scrolllock',
    INSERT: 'Insert',
    DELETE: 'Delete',
    HOME: 'Home',
    END: 'End',
    PAGEUP: 'PageUp',
    PAGEDOWN: 'PageDown',
    PRINTSCREEN: 'PrintScreen',
  }
  return simpleMap[compact] ?? null
}

function checkForegroundUipi(): boolean {
  const api = getWinApi()
  if (!api) return false
  try {
    const hwnd = api.GetForegroundWindow()
    if (!hwnd) return false
    const pidOut = new Uint32Array(1)
    api.GetWindowThreadProcessId(hwnd, pidOut)
    const pid = pidOut[0]
    if (!pid || pid === process.pid) return false
    // PROCESS_QUERY_LIMITED_INFORMATION = 0x1000; ACCESS_DENIED (5) indicates elevated/UIPI target
    const h = api.OpenProcess(0x1000, false, pid)
    if (h) {
      api.CloseHandle(h)
      return false
    }
    return api.GetLastError() === 5
  } catch {
    return false
  }
}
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
const COPILOT_TOGGLE_COOLDOWN_MS = 350

type Handler = () => void
let started = false
let key: TalkKey | null = null
let down = false
let copilotKey: TalkKey | null = null
let copilotDown = false
let win32CopilotDown = false
let lastCopilotToggleAt = 0
let stuckTimer: ReturnType<typeof setTimeout> | null = null
let onDown: Handler = () => {}
let onUp: Handler = () => {}
let onCopilotToggle: Handler = () => {}

export function fireCopilotToggle(): void {
  const now = Date.now()
  if (now - lastCopilotToggleAt < COPILOT_TOGGLE_COOLDOWN_MS) return
  lastCopilotToggleAt = now
  onCopilotToggle()
}

export function setCopilotToggleHandler(fn: Handler): void {
  onCopilotToggle = fn
}
let capture: ((k: TalkKey | null) => void) | null = null
let leftUp: (() => void) | null = null
let guideTarget: { rect: { x: number; y: number; width: number; height: number }; onHit: () => void } | null = null
let guideEscape: (() => void) | null = null
let rageEscape: (() => void) | null = null
let guideMouseDownInside = false
let guideSuppressUntil = 0

/** Temporarily ignore physical mouse clicks matching the guide box (prevents double-advance on programmatic click). */
export function suppressGuideTargetClick(durationMs = 1200): void {
  const until = Date.now() + Math.max(0, durationMs)
  if (until > guideSuppressUntil) guideSuppressUntil = until
  guideMouseDownInside = false
}

export function isGuideClickSuppressed(now = Date.now()): boolean {
  return now < guideSuppressUntil
}

function clearStuckTimer(): void {
  if (stuckTimer) {
    clearTimeout(stuckTimer)
    stuckTimer = null
  }
}

/**
 * Call `fn` once, the next time the hook sees the left mouse button released anywhere.
 * Returns a function that withdraws it (only if it is still the one waiting).
 */
export function onceLeftMouseUp(fn: () => void): () => void {
  leftUp = fn
  return () => { if (leftUp === fn) leftUp = null }
}

/**
 * Is the primary mouse button physically held right now? null when it can't be read.
 * GetAsyncKeyState reads physical buttons, so swapped buttons (SM_SWAPBUTTON) read VK_RBUTTON.
 */
export function isPrimaryButtonDown(): boolean | null {
  const api = getWinApi()
  if (!api) return null
  try {
    const swapped = api.GetSystemMetrics(23) !== 0
    return (api.GetAsyncKeyState(swapped ? 0x02 : 0x01) & 0x8000) !== 0
  } catch {
    return null
  }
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
  lastEventAt = Date.now()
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
  if (copilotKey && copilotKey.kind === k.kind && copilotKey.code === k.code && !copilotDown) {
    copilotDown = true
    fireCopilotToggle()
  }
}

function release(k: TalkKey): void {
  lastEventAt = Date.now()
  if (key && key.kind === k.kind && key.code === k.code && down) {
    down = false
    clearStuckTimer()
    onUp()
  }
  if (copilotKey && copilotKey.kind === k.kind && copilotKey.code === k.code && copilotDown) {
    copilotDown = false
  }
}

function pollSingleKey(api: Win32AsyncApi, target: TalkKey | null, isDown: boolean, onEdgeDown: () => void, onEdgeUp?: () => void): boolean {
  if (!target) return false
  const vk = talkKeyToVk(target)
  if (vk === null) return false
  let isPressed = false
  try {
    isPressed = (api.GetAsyncKeyState(vk) & 0x8000) !== 0
  } catch {
    isPressed = false
  }
  if (isPressed && !isDown) {
    onEdgeDown()
    return true
  }
  if (!isPressed && isDown) {
    onEdgeUp?.()
    return false
  }
  return isDown
}

function ensureWin32Poll(): void {
  if (pollTimer) return
  const api = getWinApi()
  if (!api) return
  pollTimer = setInterval(() => {
    lastPollAt = Date.now()
    if (capture) return
    down = pollSingleKey(
      api,
      key,
      down,
      () => { if (key) press(key, true) },
      () => { if (key && Date.now() - lastEventAt >= 40) release(key) },
    )
    win32CopilotDown = pollSingleKey(
      api,
      copilotKey,
      win32CopilotDown,
      () => { fireCopilotToggle() },
    )
  }, 35)
}

export function startHotkey(handlers: { down: Handler; up: Handler; copilotToggle?: Handler }): void {
  onDown = handlers.down
  onUp = handlers.up
  onCopilotToggle = handlers.copilotToggle ?? (() => {})
  const uIOhook = loadHook()
  if (!uIOhook) {
    // Hook blocked (e.g. Smart App Control): fall back to the Win32 key poll if it loads.
    ensureWin32Poll()
    return
  }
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
    if (button === 1 && guideTarget && !isGuideClickSuppressed()) {
      const r = guideTarget.rect
      guideMouseDownInside = e.x >= r.x && e.x <= r.x + r.width && e.y >= r.y && e.y <= r.y + r.height
    }
    if (!MOUSE_NAMES[button]) return
    press({ kind: 'mouse', code: button, label: MOUSE_NAMES[button] })
  })
  uIOhook.on('mouseup', (e: UiohookMouseEvent) => {
    if (Number(e.button) === 1) {
      if (guideTarget && !isGuideClickSuppressed()) {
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
      } else {
        guideMouseDownInside = false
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
  ensureWin32Poll()
}

export function setTalkKey(next: TalkKey | null): void {
  clearStuckTimer()
  if (down) {
    down = false
    onUp()
  }
  key = next
  if (started) ensureWin32Poll()
}

export function setCopilotKey(next: TalkKey | null): void {
  copilotDown = false
  win32CopilotDown = false
  copilotKey = next
  if (started) ensureWin32Poll()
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
  copilotDown = false
  win32CopilotDown = false
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (down) {
    down = false
    onUp()
  }
  if (started) loadHook()?.stop()
  started = false
}

export function hotkeyAvailable(): boolean {
  return started || Boolean(getWinApi())
}

export interface HookDiagnostics {
  uiohookStarted: boolean
  uiohookBlocked: string
  win32FallbackActive: boolean
  boundKey: TalkKey | null
  copilotKey: TalkKey | null
  uipiBlocked: boolean
  lastEventAt: number
  lastPollAt: number
  isDown: boolean
}

export function getHookDiagnostics(): HookDiagnostics {
  uipiBlocked = checkForegroundUipi()
  return {
    uiohookStarted: started,
    uiohookBlocked: hookLoadError,
    win32FallbackActive: Boolean(getWinApi() && (talkKeyToVk(key) !== null || talkKeyToVk(copilotKey) !== null)),
    boundKey: key,
    copilotKey,
    uipiBlocked,
    lastEventAt,
    lastPollAt,
    isDown: down,
  }
}
