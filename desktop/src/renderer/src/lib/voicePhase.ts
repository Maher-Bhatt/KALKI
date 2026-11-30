/** One word for what KALKI's voice is doing right now, from real service state only. */
import type { Status } from '@/state/store'

export type VoicePhase = 'offline' | 'off' | 'muted' | 'ready' | 'listening' | 'thinking' | 'speaking'

export function voicePhase(status: Status | null, streaming: boolean): VoicePhase {
  if (!status) return 'offline'
  if (streaming || status.listenerState === 'thinking') return 'thinking'
  if (status.speaking) return 'speaking'
  if (!status.listenerOnline) return 'off'
  if (status.listenerPaused || status.listenerMicMuted || status.listenerState === 'asleep') return 'muted'
  if (status.listenerState === 'listening') return 'listening'
  return 'ready'
}

export function phaseLine(phase: VoicePhase, status: Status | null): string {
  switch (phase) {
    case 'offline': return "Connecting to KALKI's service…"
    case 'off': return "Voice isn't running. Type below, or start voice from classic KALKI."
    case 'muted': return 'Microphone is off.'
    case 'listening': return 'Listening…'
    case 'thinking': return 'Thinking…'
    case 'speaking': return 'Speaking…'
    case 'ready':
      return status?.listenMode === 'push' ? 'Push-to-talk is on. Press the mic in classic KALKI to talk.' : 'Say “Hey KALKI”'
  }
}
