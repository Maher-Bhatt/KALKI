/**
 * Pure lifecycle & idle-throttling rules for Desktop overlay windows and background timers.
 * Kept free of Electron imports so unit tests can verify lazy-creation, idle teardown,
 * and polling throttle behavior directly.
 */

export function preferLightGraphics(bytes: number): boolean {
  return Number.isFinite(bytes) && bytes > 0 && bytes <= 8 * 1024 ** 3
}

export interface OverlayPrefsSlice {
  onboarded: boolean
  petVisible: boolean
  petDocked: boolean
  companionVisibility: 'always' | 'interaction' | 'hidden'
  notchMode: 'always' | 'hover' | 'off'
  hideInFullscreen?: boolean
  appScenes?: boolean
  lowEndMode?: boolean
}

export function shouldCreateNotchWindow(p: Pick<OverlayPrefsSlice, 'notchMode'>): boolean {
  return p.notchMode !== 'off'
}

export function shouldKeepPetWindow(p: OverlayPrefsSlice, inApp: boolean): boolean {
  if (!inApp) return false
  if (p.companionVisibility === 'hidden') return false
  if (!p.onboarded) return true
  return Boolean(p.petVisible && !p.petDocked)
}

export function shouldPollFullscreen(p: OverlayPrefsSlice, fullscreenAside: boolean): boolean {
  const trackScenes = p.appScenes !== false && p.onboarded && p.notchMode !== 'off' && !fullscreenAside
  const trackFullscreen = p.hideInFullscreen !== false
  return trackFullscreen || trackScenes
}

export function computeHitPollMs(
  lowEndMode: boolean,
  hasVisibleOverlay: boolean,
  anyCatching: boolean,
): number {
  if (!hasVisibleOverlay) return 500
  if (lowEndMode) return anyCatching ? 80 : 100
  return anyCatching ? 40 : 50
}
