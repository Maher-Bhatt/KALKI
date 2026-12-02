/**
 * Coordinates the optional companion rage-lock sequence:
 * tap counting -> guards -> 3s visual glitch countdown -> Escape/Cancel -> OS lock verification -> unlock cooldown.
 */
import type { Prefs } from './prefs'
import {
  DeliberateTapCounter,
  RAGE_LOCK_VERIFY_MS,
  RageLockStateMachine,
  clampRageThreshold,
  type GuardReason,
  type RageState,
  type TapDecision,
} from './rageLockLogic.ts'

export interface NativeLockResult {
  ok: boolean
  initiated: boolean
  winError?: number
  error?: string
}

export interface LockControllerDeps {
  getPrefs: () => Prefs
  isSystemLocked: () => boolean
  getGuard: () => GuardReason | null
  requestNativeLock: () => Promise<NativeLockResult>
  openOverlay: () => void
  closeOverlay: () => void
  setEscapeHandler: (fn: (() => void) | null) => void
  onStateChange: (state: RageState) => void
  onDiagLog?: (code: string, detail: string) => void
  onUnlockedFromRage?: () => void
  now?: () => number
}

export type RageTapResponse = TapDecision & {
  blocked?: GuardReason
  state: RageState
}

export class LockController {
  private readonly deps: LockControllerDeps
  private readonly counter = new DeliberateTapCounter()
  private readonly fsm = new RageLockStateMachine()
  private tickTimer: ReturnType<typeof setInterval> | null = null
  private verifyTimer: ReturnType<typeof setTimeout> | null = null
  private resetTimer: ReturnType<typeof setTimeout> | null = null
  private lockBusy = false
  private readonly now: () => number

  constructor(deps: LockControllerDeps) {
    this.deps = deps
    this.now = deps.now ?? (() => Date.now())
  }

  state(): RageState {
    return this.fsm.snapshot()
  }

  isActive(): boolean {
    const p = this.fsm.state.phase
    return p === 'countdown' || p === 'locking' || p === 'locked'
  }

  /** Clear timers and reset any active preview/countdown cleanly. */
  dispose(): void {
    this.clearCountdownTimer()
    this.clearVerifyTimer()
    this.clearResetTimer()
    this.deps.setEscapeHandler(null)
    this.deps.closeOverlay()
    this.counter.reset()
  }

  private clearCountdownTimer(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
  }

  private clearVerifyTimer(): void {
    if (this.verifyTimer) {
      clearTimeout(this.verifyTimer)
      this.verifyTimer = null
    }
  }

  private clearResetTimer(): void {
    if (this.resetTimer) {
      clearTimeout(this.resetTimer)
      this.resetTimer = null
    }
  }

  private emit(): void {
    this.deps.onStateChange(this.fsm.snapshot())
  }

  private schedulePostCancelReset(): void {
    this.clearResetTimer()
    this.resetTimer = setTimeout(() => {
      this.resetTimer = null
      this.fsm.resetCancelledToIdle()
      this.emit()
    }, 1500)
    this.resetTimer.unref?.()
  }

  private isArmed(p: Prefs): boolean {
    return Boolean(p.rageLockEnabled && p.rageLockConsentAt)
  }

  /** Ignore drag, double-click, docking, and menu interactions. */
  recordNonTap(): void {
    this.counter.recordNonTap()
  }

  /** Process one deliberate single click/tap on the companion. */
  tap(): RageTapResponse {
    const p = this.deps.getPrefs()
    const ts = this.now()
    const armed = this.isArmed(p)
    const coolingDown = ts < this.fsm.state.cooldownUntil
    const threshold = clampRageThreshold(p.rageLockThreshold)

    const decision = this.counter.recordTap({
      now: ts,
      threshold,
      activePhase: this.fsm.state.phase,
      coolingDown,
    })

    if (decision.stage === 'rage') {
      if (!armed) {
        return {
          ...decision,
          stage: 'warning',
          blocked: 'not_armed',
          state: this.fsm.snapshot(),
        }
      }
      const res = this.fsm.startCountdown({
        now: ts,
        preview: false,
        armed: true,
        alreadyLocked: this.deps.isSystemLocked(),
        guard: this.deps.getGuard(),
      })
      if (!res.started) {
        this.deps.onDiagLog?.('rage_blocked', `reason=${res.block || 'unknown'}`)
        return { ...decision, blocked: res.block, state: res.state }
      }
      this.beginCountdownEffects()
      return { ...decision, state: res.state }
    }

    return { ...decision, state: this.fsm.snapshot() }
  }

  /** Safe Settings test: runs full glitch + countdown UI but NEVER invokes LockWorkStation. */
  startPreview(): { started: boolean; block?: GuardReason; state: RageState } {
    this.clearResetTimer()
    const res = this.fsm.startCountdown({
      now: this.now(),
      preview: true,
      armed: false,
      alreadyLocked: this.deps.isSystemLocked(),
      guard: this.deps.getGuard(),
    })
    if (!res.started) return res
    this.deps.onDiagLog?.('rage_preview', 'started')
    this.beginCountdownEffects()
    return res
  }

  /** Cancel an active countdown (Escape, UI button, drag, voice activation). */
  cancel(reason = 'Cancelled by user'): { cancelled: boolean; state: RageState } {
    const res = this.fsm.cancel(reason)
    if (!res.cancelled) return res
    this.clearCountdownTimer()
    this.clearVerifyTimer()
    this.counter.reset()
    this.deps.setEscapeHandler(null)
    this.deps.closeOverlay()
    this.deps.onDiagLog?.('rage_cancelled', reason)
    this.emit()
    this.schedulePostCancelReset()
    return res
  }

  resetCooldown(): RageState {
    const st = this.fsm.resetCooldown()
    this.emit()
    return st
  }

  notifyOsLocked(): void {
    this.clearVerifyTimer()
    this.clearCountdownTimer()
    this.deps.setEscapeHandler(null)
    this.deps.closeOverlay()
    const st = this.fsm.onOsLockObserved(this.now())
    this.deps.onDiagLog?.('rage_locked', st.lastOutcome)
    this.emit()
  }

  notifyOsUnlocked(): void {
    this.clearVerifyTimer()
    const res = this.fsm.onOsUnlockObserved(this.now())
    if (res.wasLocked) {
      this.counter.reset()
      this.deps.onDiagLog?.('rage_unlocked', 'cooldown=60s')
      this.emit()
      this.deps.onUnlockedFromRage?.()
    }
  }

  private beginCountdownEffects(): void {
    this.clearResetTimer()
    this.clearCountdownTimer()
    this.deps.setEscapeHandler(() => {
      this.cancel('Cancelled with Escape')
    })
    this.deps.openOverlay()
    this.emit()

    this.tickTimer = setInterval(() => {
      // Continuously enforce cancellation guards while counting down.
      const guard = this.deps.getGuard()
      if (guard === 'drag' || guard === 'voice' || guard === 'meeting') {
        this.cancel(`Cancelled (${guard})`)
        return
      }
      const tick = this.fsm.tickSecond()
      if (tick.action === 'finish_preview') {
        this.clearCountdownTimer()
        this.deps.setEscapeHandler(null)
        this.deps.closeOverlay()
        this.deps.onDiagLog?.('rage_preview', 'completed')
        this.emit()
        return
      }
      if (tick.action === 'invoke_lock') {
        this.clearCountdownTimer()
        this.deps.setEscapeHandler(null)
        this.emit()
        void this.executeLockRequest()
        return
      }
      this.emit()
    }, 1000)
  }

  private async executeLockRequest(): Promise<void> {
    if (this.lockBusy) return
    this.lockBusy = true
    try {
      const p = this.deps.getPrefs()
      if (!this.isArmed(p)) {
        this.cancel('Not armed')
        return
      }
      const res = await this.deps.requestNativeLock()
      const after = this.fsm.onNativeLockResult({ ...res, now: this.now() })
      if (after.phase === 'error') {
        this.deps.closeOverlay()
        this.deps.onDiagLog?.('rage_lock_error', `winError=${after.lastErrorCode ?? -1}`)
        this.emit()
        this.schedulePostCancelReset()
        return
      }
      this.emit()
      this.clearVerifyTimer()
      this.verifyTimer = setTimeout(() => {
        this.verifyTimer = null
        if (this.deps.isSystemLocked()) {
          this.notifyOsLocked()
          return
        }
        const unconfirmed = this.fsm.onOsLockTimeout()
        this.deps.closeOverlay()
        this.deps.onDiagLog?.('rage_lock_unconfirmed', unconfirmed.lastOutcome)
        this.emit()
        this.schedulePostCancelReset()
      }, RAGE_LOCK_VERIFY_MS)
      this.verifyTimer.unref?.()
    } finally {
      this.lockBusy = false
    }
  }
}
