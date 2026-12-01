/**
 * KALKI's interface sounds, synthesised on the fly: no audio files. Quiet by design.
 * The audio context is created on first use and closed after a few idle seconds.
 */
let ctx: AudioContext | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null
let enabled = true
let quietMode = false
const chimeTimes: number[] = []

export function setSoundsEnabled(on: boolean): void {
  enabled = on
}

export function setQuietMode(quiet: boolean): void {
  quietMode = quiet
}

function audio(): AudioContext {
  if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'interactive' })
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => { ctx?.close(); ctx = null }, 6000)
  return ctx
}

function tone(freq: number, start: number, length: number, gain: number, type: OscillatorType = 'sine', endFreq?: number): void {
  const a = audio()
  const t0 = a.currentTime + start
  const osc = a.createOscillator()
  const amp = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + length)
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
  band.frequency.exponentialRampToValueAtTime(to, t0 + length)
  const amp = a.createGain()
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(gain, t0 + length * 0.3)
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  src.connect(band).connect(amp).connect(a.destination)
  src.start(t0)
}

const SOUNDS = {
  /** Microphone opens: two soft notes going up. */
  listenStart: () => { tone(660, 0, 0.09, 0.06); tone(990, 0.07, 0.12, 0.05) },
  /** Microphone closes: one note coming down. */
  listenStop: () => tone(880, 0, 0.14, 0.05, 'sine', 560),
  /** An answer is ready. */
  done: () => { tone(784, 0, 0.18, 0.04, 'triangle'); tone(1175, 0.09, 0.26, 0.03, 'triangle') },
  /** Something went wrong, gently. */
  error: () => { tone(330, 0, 0.16, 0.05, 'triangle'); tone(247, 0.12, 0.22, 0.05, 'triangle') },
  tick: () => tone(1800, 0, 0.03, 0.025, 'square'),
  pop: () => tone(520, 0, 0.08, 0.06, 'sine', 900),
  /** The pet lands after a drop. */
  thud: () => { tone(120, 0, 0.16, 0.12, 'sine', 60); noise(0, 0.08, 0.03, 400, 200) },
  /** The pet appears or leaves. */
  whooshIn: () => { noise(0, 0.5, 0.04, 1200, 4800); tone(300, 0, 0.5, 0.025, 'sine', 1000) },
  whooshOut: () => { noise(0, 0.45, 0.04, 4800, 1200); tone(1000, 0, 0.45, 0.025, 'sine', 300) },
  step: () => tone(180 + Math.random() * 40, 0, 0.05, 0.035, 'triangle'),
  snore: () => noise(0, 1.2, 0.015, 300, 500),
}

export type Sound = keyof typeof SOUNDS

export function play(sound: Sound): void {
  if (!enabled) return
  if (quietMode && sound !== 'listenStart' && sound !== 'listenStop') return
  if (sound === 'done' || sound === 'error') {
    const now = performance.now()
    while (chimeTimes.length && now - chimeTimes[0] > 60_000) chimeTimes.shift()
    if (chimeTimes.length >= 6) return
    chimeTimes.push(now)
  }
  try { SOUNDS[sound]() } catch { /* Sound is a nicety; never break the app for it. */ }
}
