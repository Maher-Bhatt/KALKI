/**
 * Single-authority finite state machine for the KALKI Notch open/close lifecycle.
 * Eliminates competing hover/blur/inert/focus/animation-timer races.
 */

export type NotchPhase = 'closed' | 'opening' | 'open' | 'pinned' | 'closing'

export interface NotchPins {
  inputFocused: boolean
  fileDrag: boolean
  shelfDragging: boolean
  petDragSuppressed: boolean
  tourOpen: boolean
  customizing: boolean
  approvalPending: boolean
}

export interface NotchFsmState {
  phase: NotchPhase
  hovering: boolean
  pins: NotchPins
}

export function initialNotchFsmState(): NotchFsmState {
  return {
    phase: 'closed',
    hovering: false,
    pins: {
      inputFocused: false,
      fileDrag: false,
      shelfDragging: false,
      petDragSuppressed: false,
      tourOpen: false,
      customizing: false,
      approvalPending: false,
    },
  }
}

export function hasActiveNotchPin(pins: NotchPins): boolean {
  return Boolean(
    pins.inputFocused ||
    pins.fileDrag ||
    pins.shelfDragging ||
    pins.tourOpen ||
    pins.customizing ||
    pins.approvalPending
  )
}

export function isNotchExpanded(phase: NotchPhase): boolean {
  return phase === 'opening' || phase === 'open' || phase === 'pinned'
}

export function nextNotchCloseDurationMs(reducedMotion: boolean, lowEndMode: boolean): number {
  if (reducedMotion) return 1
  if (lowEndMode) return 180
  return 240
}

export function reduceNotchFsm(
  state: NotchFsmState,
  action:
    | { type: 'pointerEnter' }
    | { type: 'pointerLeave' }
    | { type: 'openDone' }
    | { type: 'closeRequest'; force?: boolean }
    | { type: 'closeDone' }
    | { type: 'setPin'; key: keyof NotchPins; value: boolean }
    | { type: 'escape' },
): NotchFsmState {
  switch (action.type) {
    case 'pointerEnter': {
      if (state.pins.petDragSuppressed) return { ...state, hovering: false }
      const pinned = hasActiveNotchPin(state.pins)
      return {
        ...state,
        hovering: true,
        phase: pinned ? 'pinned' : state.phase === 'open' ? 'open' : 'opening',
      }
    }
    case 'pointerLeave': {
      const next = { ...state, hovering: false }
      if (hasActiveNotchPin(state.pins)) {
        return { ...next, phase: 'pinned' }
      }
      return next
    }
    case 'openDone': {
      if (!isNotchExpanded(state.phase)) return state
      return {
        ...state,
        phase: hasActiveNotchPin(state.pins) ? 'pinned' : 'open',
      }
    }
    case 'closeRequest': {
      if (!action.force && (state.hovering || hasActiveNotchPin(state.pins))) {
        return {
          ...state,
          phase: hasActiveNotchPin(state.pins) ? 'pinned' : state.phase,
        }
      }
      if (state.phase === 'closed' || state.phase === 'closing') return state
      return { ...state, phase: 'closing' }
    }
    case 'closeDone': {
      if (state.phase !== 'closing') return state
      return { ...state, phase: 'closed' }
    }
    case 'setPin': {
      const pins = { ...state.pins, [action.key]: action.value }
      if (action.key === 'petDragSuppressed' && action.value) {
        return {
          phase: state.phase === 'closed' ? 'closed' : 'closing',
          hovering: false,
          pins,
        }
      }
      const nextState = { ...state, pins }
      if (hasActiveNotchPin(pins)) {
        return { ...nextState, phase: 'pinned' }
      }
      if (state.phase === 'pinned') {
        return { ...nextState, phase: state.hovering ? 'open' : 'closing' }
      }
      return nextState
    }
    case 'escape': {
      const pins: NotchPins = {
        ...state.pins,
        inputFocused: false,
        customizing: false,
        tourOpen: false,
        approvalPending: false,
      }
      return {
        phase: state.phase === 'closed' ? 'closed' : 'closing',
        hovering: false,
        pins,
      }
    }
  }
}

export function computeRestSize(p: {
  showRibbon: boolean
  guideActive: boolean
  hasUndo: boolean
  hasBurst: boolean
  sceneOn: boolean
  focusActive: boolean
  hasTimer: boolean
  showMediaPill: boolean
  docked: boolean
  isHoverGhost: boolean
}): { width: number; height: number } {
  if (p.isHoverGhost) return { width: 112, height: 8 }
  if (p.showRibbon) return { width: 312, height: 26 }
  if (p.guideActive) return { width: 256, height: 24 }
  if (p.hasUndo) return { width: 260, height: 26 }
  if (p.hasBurst) return { width: 248, height: 24 }
  if (p.sceneOn) return { width: 256, height: 28 }
  if (p.focusActive) return { width: 236, height: 28 }
  if (p.hasTimer && !p.showMediaPill) return { width: 200, height: 28 }
  if (p.docked) return { width: 156, height: 24 }
  if (p.showMediaPill) return { width: 274, height: 30 }
  return { width: 84, height: 12 }
}
