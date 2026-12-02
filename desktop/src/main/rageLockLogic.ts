/**
 * Pure deterministic logic for KALKI's deliberate-tap rage escalation and PC lock verification.
 * Kept platform-free so both Electron main and unit tests can import and verify every transition.
 */

export type RagePhase =
  | 'idle'
  | 'countdown'
  | 'locking'
  | 'locked'
  | 'unconfirmed'
  | 'cancelled'
  | 'error'

export type TapStage = 'ignored' | 'notice' | 'annoyed' | 'warning' | 'rage'

export type GuardReason =
  | 'already_locked'
  | 'cooling_down'
  | 'already_active'
  | 'not_armed'
  | 'voice'
  | 'drag'
  | 'meeting'
  | 'fullscreen'
  | 'onboarding'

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

export interface TapDecision {
  stage: TapStage
  count: number
  threshold: number
  remainingToLock: number
}

export const RAGE_THRESHOLD_MIN = 5
export const RAGE_THRESHOLD_MAX = 10
export const RAGE_THRESHOLD_DEFAULT = 6
export const RAGE_WINDOW_MS = 12_000
export const RAGE_COUNTDOWN_SEC = 3
export const RAGE_COOLDOWN_MS = 60_000
export const RAGE_LOCK_VERIFY_MS = 4_000

export function clampRageThreshold(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : RAGE_THRESHOLD_DEFAULT
  return Math.max(RAGE_THRESHOLD_MIN, Math.min(RAGE_THRESHOLD_MAX, n))
}

export class DeliberateTapCounter {
  private taps: number[] = []

  reset(): void {
    this.taps = []
  }

  /** Record non-deliberate interaction (drag, double-click, menu, dock): explicitly ignored. */
  recordNonTap(): void {
    // Deliberately a no-op so accidental gestures never increment the escalation counter.
  }

  /** Record a deliberate single tap on the companion and return the current escalation stage. */
  recordTap(opts: {
    now: number
    threshold?: number
    windowMs?: number
    activePhase: RagePhase
    coolingDown?: boolean
  }): TapDecision {
    const cap = clampRageThreshold(opts.threshold)
    if (opts.activePhase !== 'idle' || opts.coolingDown) {
      return { stage: 'ignored', count: 0, threshold: cap, remainingToLock: cap }
    }
    const win = opts.windowMs ?? RAGE_WINDOW_MS
    this.taps = [...this.taps.filter((t) => opts.now - t < win && opts.now >= t), opts.now]
    const count = this.taps.length
    const warningAt = Math.max(3, cap - 2)
    if (count >= cap) {
      this.taps = []
      return { stage: 'rage', count, threshold: cap, remainingToLock: 0 }
    }
    if (count >= warningAt) {
      return { stage: 'warning', count, threshold: cap, remainingToLock: cap - count }
    }
    if (count >= 2) {
      return { stage: 'annoyed', count, threshold: cap, remainingToLock: cap - count }
    }
    return { stage: 'notice', count, threshold: cap, remainingToLock: cap - count }
  }
}

export class RageLockStateMachine {
  state: RageState = {
    phase: 'idle',
    remainingSec: 0,
    preview: false,
    cooldownUntil: 0,
    lastOutcome: '',
    lastErrorCode: null,
    reason: '',
    lockRequestedAt: null,
    lockObservedAt: null,
  }

  snapshot(): RageState {
    return { ...this.state }
  }

  canStart(opts: {
    now: number
    preview: boolean
    armed: boolean
    alreadyLocked: boolean
    guard?: GuardReason | null
  }): { ok: true } | { ok: false; block: GuardReason } {
    if (this.state.phase === 'countdown' || this.state.phase === 'locking' || this.state.phase === 'locked') {
      return { ok: false, block: 'already_active' }
    }
    if (opts.alreadyLocked) return { ok: false, block: 'already_locked' }
    if (opts.guard) return { ok: false, block: opts.guard }
    if (!opts.preview) {
      if (!opts.armed) return { ok: false, block: 'not_armed' }
      if (opts.now < this.state.cooldownUntil) return { ok: false, block: 'cooling_down' }
    }
    return { ok: true }
  }

  startCountdown(opts: {
    now: number
    preview: boolean
    armed: boolean
    alreadyLocked: boolean
    guard?: GuardReason | null
  }): { started: boolean; block?: GuardReason; state: RageState } {
    const check = this.canStart(opts)
    if (!check.ok) {
      return { started: false, block: check.block, state: this.snapshot() }
    }
    this.state = {
      ...this.state,
      phase: 'countdown',
      remainingSec: RAGE_COUNTDOWN_SEC,
      preview: opts.preview,
      reason: opts.preview ? 'Previewing companion rage lock' : 'Poked repeatedly',
      lastErrorCode: null,
      lockRequestedAt: null,
      lockObservedAt: null,
    }
    return { started: true, state: this.snapshot() }
  }

  /** Advance countdown by 1s; returns action when countdown hits 0. */
  tickSecond(): { action: 'none' | 'finish_preview' | 'invoke_lock'; state: RageState } {
    if (this.state.phase !== 'countdown') return { action: 'none', state: this.snapshot() }
    const next = Math.max(0, this.state.remainingSec - 1)
    if (next > 0) {
      this.state = { ...this.state, remainingSec: next }
      return { action: 'none', state: this.snapshot() }
    }
    if (this.state.preview) {
      this.state = {
        ...this.state,
        phase: 'idle',
        remainingSec: 0,
        preview: false,
        lastOutcome: 'Preview completed (PC not locked)',
        reason: '',
      }
      return { action: 'finish_preview', state: this.snapshot() }
    }
    this.state = {
      ...this.state,
      phase: 'locking',
      remainingSec: 0,
      lastOutcome: 'Requesting Windows lock…',
    }
    return { action: 'invoke_lock', state: this.snapshot() }
  }

  cancel(reason = 'Cancelled by user'): { cancelled: boolean; state: RageState } {
    if (this.state.phase !== 'countdown' && this.state.phase !== 'locking') {
      return { cancelled: false, state: this.snapshot() }
    }
    if (this.state.lockRequestedAt !== null) {
      return { cancelled: false, state: this.snapshot() }
    }
    this.state = {
      ...this.state,
      phase: 'cancelled',
      remainingSec: 0,
      preview: false,
      reason,
      lastOutcome: reason,
    }
    return { cancelled: true, state: this.snapshot() }
  }

  resetCancelledToIdle(): RageState {
    if (this.state.phase === 'cancelled' || this.state.phase === 'error' || this.state.phase === 'unconfirmed') {
      this.state = { ...this.state, phase: 'idle', remainingSec: 0, preview: false, reason: '' }
    }
    return this.snapshot()
  }

  onNativeLockResult(res: { ok: boolean; initiated: boolean; winError?: number; error?: string; now: number }): RageState {
    if (this.state.phase !== 'locking') return this.snapshot()
    if (!res.ok || !res.initiated) {
      this.state = {
        ...this.state,
        phase: 'error',
        remainingSec: 0,
        preview: false,
        lastErrorCode: typeof res.winError === 'number' ? res.winError : -1,
        lastOutcome: res.error || 'Windows refused to lock the workstation.',
        reason: res.error || 'Lock failed',
      }
      return this.snapshot()
    }
    // Non-zero LockWorkStation() means the OS lock was initiated asynchronously, NOT confirmed yet.
    this.state = {
      ...this.state,
      lockRequestedAt: res.now,
      lastOutcome: 'Lock request sent; waiting for Windows confirmation',
      lastErrorCode: 0,
    }
    return this.snapshot()
  }

  onOsLockObserved(now: number): RageState {
    if (this.state.phase === 'idle' || this.state.phase === 'locked') return this.snapshot()
    this.state = {
      ...this.state,
      phase: 'locked',
      remainingSec: 0,
      preview: false,
      lockObservedAt: now,
      lastOutcome: 'Windows locked',
      reason: '',
    }
    return this.snapshot()
  }

  onOsLockTimeout(): RageState {
    if (this.state.phase !== 'locking') return this.snapshot()
    this.state = {
      ...this.state,
      phase: 'unconfirmed',
      remainingSec: 0,
      preview: false,
      lastOutcome: 'Lock request sent; Windows lock not confirmed',
      reason: 'Lock verification timed out',
    }
    return this.snapshot()
  }

  onOsUnlockObserved(now: number): { wasLocked: boolean; state: RageState } {
    const wasLocked = this.state.phase === 'locked' || this.state.phase === 'unconfirmed' || this.state.phase === 'locking'
    if (!wasLocked) return { wasLocked: false, state: this.snapshot() }
    this.state = {
      ...this.state,
      phase: 'idle',
      remainingSec: 0,
      preview: false,
      cooldownUntil: now + RAGE_COOLDOWN_MS,
      lastOutcome: 'Windows unlocked cleanly',
      reason: '',
    }
    return { wasLocked: true, state: this.snapshot() }
  }

  resetCooldown(): RageState {
    this.state = { ...this.state, cooldownUntil: 0 }
    return this.snapshot()
  }
}
