import { currentPlan } from './accountUtils'
import type { Sidecar } from './sidecar'

export interface LiveCopilotControllerDeps {
  sidecar: Sidecar
  broadcast: (channel: string, payload: unknown) => void
  onUpgradeRequired?: (message: string) => void
  onScreenSharingChanged?: (active: boolean) => void
}

export function createLiveCopilotController(deps: LiveCopilotControllerDeps) {
  const { sidecar, broadcast, onUpgradeRequired, onScreenSharingChanged } = deps
  let revision = 0
  let opening = false
  let stopped = true
  let closing: ReturnType<Sidecar['request']> | undefined
  const cancelled = { ok: false, status: 409, error: 'Live Copilot start cancelled.' }
  const idle = { active: false, phase: 'off', modality: 'AUDIO', streamingMic: false, streamingScreen: false, generation: 0 }
  const eligible = () => ['pro', 'ultra'].includes(currentPlan())

  function reset() {
    ++revision
    stopped = true
    sidecar.disconnectLiveStream()
    onScreenSharingChanged?.(false)
    broadcast('live:state', idle)
  }

  function requestStop() {
    if (!closing) {
      closing = sidecar.request('POST', '/api/live/stop').finally(() => { closing = undefined })
    }
    return closing
  }

  // Late active notifications must never turn microphone or screen capture back on.
  function acceptState(state: { active?: boolean; streamingScreen?: boolean }) {
    if (stopped || typeof state.active !== 'boolean') return false
    if (state.active && !eligible()) {
      void stop()
      return false
    }
    if (state.active === false) {
      stopped = true
      sidecar.disconnectLiveStream()
      onScreenSharingChanged?.(false)
    } else if (typeof state.streamingScreen === 'boolean') {
      onScreenSharingChanged?.(state.streamingScreen)
    }
    return true
  }

  async function getState() {
    const id = revision
    const res = await sidecar.request('GET', '/api/live/state')
    if (id !== revision) return cancelled
    return stopped || !eligible() ? { ok: true, status: 200, data: idle } : res
  }

  function connectStream(): void {
    sidecar.connectLiveStream((ev) => {
      if (ev.type === 'audio') broadcast('live:audio', ev)
      else if (ev.type === 'clear') broadcast('live:clear', ev)
    })
  }

  async function start(opts?: { modality?: 'AUDIO' | 'TEXT'; screen?: boolean; mic?: boolean }) {
    if (!eligible()) {
      const msg = 'Live Copilot requires Pro or Ultra.'
      broadcast('live:state', {
        active: false,
        phase: 'error',
        modality: 'AUDIO',
        streamingMic: false,
        streamingScreen: false,
        generation: 0,
        lastError: msg,
      })
      onUpgradeRequired?.(msg)
      return { ok: false, status: 403, error: msg }
    }
    if (opening || closing) return { ok: false, status: 409, error: 'Live Copilot is changing state. Try again in a moment.' }
    const id = ++revision
    opening = true
    stopped = false
    const modality = opts?.modality === 'TEXT' ? 'TEXT' : 'AUDIO'
    const wantScreen = opts?.screen !== false
    onScreenSharingChanged?.(wantScreen)
    try {
      const res = await sidecar.request('POST', '/api/live/start', {
        modality,
        screen: wantScreen,
        mic: opts?.mic !== false,
      })
      if (id !== revision || !eligible()) {
        // Stop can reach Python before a slow start. Confirm shutdown once start returns.
        reset()
        await requestStop()
        return cancelled
      }
      if (!res.ok || stopped || (res.data as { active?: boolean } | null)?.active !== true) {
        // Even a lost HTTP response can follow a successful start in the engine.
        await stop()
        return res.ok ? cancelled : res
      }
      connectStream()
      return res
    } catch (err) {
      reset()
      // The engine may have started capture before the local stream failed to open.
      await requestStop().catch(() => undefined)
      throw err
    } finally {
      opening = false
    }
  }

  async function stop() {
    reset()
    return requestStop()
  }

  async function toggle() {
    // Capture & streaming must stop immediately when turning off, never blocked on status checks.
    if (opening || !stopped || closing) return stop()
    if (sidecar.state.phase !== 'ready') {
      return { ok: false, status: 503, error: 'KALKI engine is still starting.' }
    }
    const id = ++revision
    const cur = await sidecar.request('GET', '/api/live/state')
    if (id !== revision) return cancelled
    const active = (cur.data as { active?: boolean } | undefined)?.active
    if (!cur.ok || typeof active !== 'boolean') return { ok: false, status: 503, error: 'Cannot read Live Copilot state.' }
    if (active) return stop()
    return start({
      modality: 'AUDIO',
      screen: true,
      mic: true,
    })
  }

  return { start, stop, toggle, getState, acceptState, reset }
}

export type LiveCopilotController = ReturnType<typeof createLiveCopilotController>
