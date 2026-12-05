/**
 * When does a cursor-following pet drag end?
 *
 * The global mouse hook reports the release most of the time, but not always: the app can be
 * running on the win32 polling fallback (no hook at all), Windows can drop a slow low-level
 * hook, and a quick tap can be released before the drag even starts. Any of those used to leave
 * the pet glued to the cursor forever, so a later drag fought the stuck one ("can't move him").
 * The drag loop therefore also polls the real button state and ends on whichever comes first.
 */
export interface DragPoll {
  /** Real left-button state, or null when it can't be read. */
  buttonDown: boolean | null
  /** Whether the button has been seen down since the drag started. */
  seenDown: boolean
  /** Milliseconds since the drag started. */
  elapsedMs: number
}

/** A tap released before the drag loop saw the button down still ends promptly. */
export const DRAG_TAP_GRACE_MS = 250
/** Even with no button state at all, a drag never outlives this. */
export const DRAG_MAX_MS = 60_000

export function dragShouldEnd({ buttonDown, seenDown, elapsedMs }: DragPoll): boolean {
  if (elapsedMs >= DRAG_MAX_MS) return true
  if (buttonDown === null) return false // only the hook (or the cap) can end it
  if (buttonDown) return false
  return seenDown || elapsedMs >= DRAG_TAP_GRACE_MS
}

export interface DropInfo {
  /** The cursor is over the notch's dock zone at release. */
  inDock: boolean
  /** The drag began by pulling the pet out of the notch. */
  fromNotch: boolean
  /** The cursor left the dock zone at some point during the drag. */
  leftDock: boolean
}

/**
 * Where a released pet goes. A pull from the notch that never left it (a click on "Pop out")
 * pops the pet out below the notch; it used to dock straight back, so a click did nothing.
 */
export function dropAction({ inDock, fromNotch, leftDock }: DropInfo): 'dock' | 'popOut' | 'stay' {
  if (fromNotch && !leftDock) return 'popOut'
  return inDock ? 'dock' : 'stay'
}
