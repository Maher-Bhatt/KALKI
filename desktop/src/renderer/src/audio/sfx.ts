/**
 * Synthesized sound effects for KALKI's desktop cat companion and discreet voice cues.
 * General navigation remains subtle; respects global `enabled` and `quietMode` (Cinema/Fullscreen Quiet).
 */
let ctx: AudioContext | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null
let enabled = true
let quietMode = false

const ALLOWED_SOUNDS = new Set([
  'poke',
  'angry',
  'rage',
  'rageWarn',
  'glitchBeat',
  'purr',
  'petPop',
  'thud',
  'whooshIn',
  'whooshOut',
  'listenStart',
  'listenStop',
  'done',
  'error',
  'tick',
])

export function setSoundsEnabled(on: boolean): void {
  enabled = on
}

export function setQuietMode(quiet: boolean): void {
  quietMode = quiet
}

function audio(): AudioContext {
  if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'interactive' })
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => { void ctx?.close().catch(() => undefined); ctx = null }, 1500)
  return ctx
}

function tone(freq: number, start: number, length: number, gain: number, type: OscillatorType = 'sine', endFreq?: number): void {
  const a = audio()
  const t0 = a.currentTime + start
  const osc = a.createOscillator()
  const amp = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + length)
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  osc.connect(amp).connect(a.destination)
  osc.start(t0)
  osc.stop(t0 + length + 0.02)
}

function noise(start: number, length: number, gain: number, from: number, to: number): void {
  const a = audio()
  const t0 = a.currentTime + start
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = a.createBufferSource()
  src.buffer = buffer
  const band = a.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 5
  band.frequency.setValueAtTime(from, t0)
  band.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + length)
  const amp = a.createGain()
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(gain, t0 + length * 0.3)
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  src.connect(band).connect(amp).connect(a.destination)
  src.start(t0)
}

const SOUNDS = {
  // Pet-only sound effects
  poke: () => { tone(560, 0, 0.07, 0.08, 'triangle', 320); noise(0, 0.05, 0.04, 1400, 600) },
  angry: () => { tone(210, 0, 0.16, 0.09, 'sawtooth', 145); tone(285, 0.06, 0.14, 0.06, 'sawtooth', 170) },
  rage: () => { noise(0, 0.28, 0.06, 1400, 520); tone(320, 0, 0.24, 0.1, 'sawtooth', 110); tone(820, 0.14, 0.26, 0.05, 'sine', 240) },
  // Safe peak-capped <= 0.14 warning/countdown tones (<= 1400 Hz bandpass).
  rageWarn: () => { tone(260, 0, 0.14, 0.09, 'triangle', 170); tone(390, 0.08, 0.12, 0.07, 'sine', 220) },
  glitchBeat: () => { noise(0, 0.12, 0.05, 1300, 480); tone(190, 0, 0.14, 0.11, 'triangle', 95) },
  purr: () => { tone(420, 0, 0.12, 0.05, 'sine', 640); tone(580, 0.08, 0.14, 0.045, 'sine', 780) },
  petPop: () => tone(520, 0, 0.08, 0.055, 'sine', 880),
  thud: () => { tone(120, 0, 0.16, 0.11, 'sine', 60); noise(0, 0.08, 0.03, 400, 200) },
  whooshIn: () => { noise(0, 0.45, 0.038, 1200, 4800); tone(300, 0, 0.45, 0.022, 'sine', 1000) },
  whooshOut: () => { noise(0, 0.4, 0.038, 4800, 1200); tone(1000, 0, 0.4, 0.022, 'sine', 300) },
  step: () => tone(180 + Math.random() * 40, 0, 0.05, 0.03, 'triangle'),
  snore: () => noise(0, 1.1, 0.015, 300, 500),

  // Discreet voice & confirmation cues (muted during Cinema Quiet / Sounds OFF)
  tick: () => tone(640, 0, 0.032, 0.022, 'sine', 720),
  pop: () => tone(520, 0, 0.055, 0.035, 'sine', 760),
  done: () => { tone(580, 0, 0.07, 0.035, 'sine', 760); tone(760, 0.06, 0.08, 0.03, 'sine', 920) },
  error: () => { tone(240, 0, 0.12, 0.055, 'triangle', 160); tone(180, 0.08, 0.14, 0.045, 'triangle', 130) },
  listenStart: () => { tone(520, 0, 0.065, 0.045, 'sine', 780) },
  listenStop: () => { tone(660, 0, 0.065, 0.04, 'sine', 460) },
}

export type Sound = keyof typeof SOUNDS

export function play(sound: Sound): void {
  if (!enabled || quietMode || !ALLOWED_SOUNDS.has(sound)) return
  try { SOUNDS[sound]() } catch { /* Sound is a nicety; never break the app for it. */ }
}
