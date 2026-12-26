/**
 * Opt-in Live Copilot audio & screen streamer for Gemini Live.
 *
 * - Captures 16 kHz mono PCM16 frames cleanly via AudioWorklet (`pcm-worklet.js`, ScriptProcessor fallback).
 * - Plays incoming 24 kHz mono PCM16 chunks seamlessly through Web Audio AudioContext with GainNode
 *   volume/mute control and output device routing (`setSinkId`).
 * - Applies gentle echo-gate hysteresis while speaker playback is active so room echo never retriggers VAD,
 *   while genuine user voice barge-in cuts through cleanly.
 * - Drops queued AudioBufferSourceNodes immediately on barge-in clear signal.
 * - Leaves Push-to-Talk (`voiceEngine.ts`) cleanly isolated.
 */
import { kalki, type Prefs } from '@/lib/bridge'
import { resampleToTarget } from './pcmUtils'

const OUT_RATE = 24_000
const IN_TARGET_RATE = 16_000
const SCREEN_INTERVAL_MS = 1200
const PLAYBACK_ECHO_GATE_RMS = 0.024

let running = false
let micRequested = false
let screenGeneration = 0
let sessionGeneration = 0
let sharing = false
let micStream: MediaStream | null = null
let inCtx: AudioContext | null = null
let inSource: MediaStreamAudioSourceNode | null = null
let inWorklet: AudioWorkletNode | null = null
let inProc: ScriptProcessorNode | null = null
let inZero: GainNode | null = null

let outCtx: (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null = null
let outGain: GainNode | null = null
let nextPlayTime = 0
const activeSources = new Set<AudioBufferSourceNode>()
let screenTimer: ReturnType<typeof setInterval> | null = null
let screenBusy = false
let lastScreenSig = ''
let unsubAudio: (() => void) | null = null
let unsubClear: (() => void) | null = null
let unsubPrefs: (() => void) | null = null
let currentMuted = false
let currentVolume = 100
let currentOutputId = ''
let currentInputId = ''

export function isLiveAudioRunning(): boolean {
  return running
}

function applyOutputPrefs(p?: Partial<Prefs> | null): void {
  if (p) {
    if (typeof p.speechMuted === 'boolean') currentMuted = p.speechMuted
    if (typeof p.speechVolume === 'number' && Number.isFinite(p.speechVolume)) {
      currentVolume = Math.max(0, Math.min(100, p.speechVolume))
    }
    if (typeof p.outputDeviceId === 'string') currentOutputId = p.outputDeviceId
    if (typeof p.inputDeviceId === 'string') currentInputId = p.inputDeviceId
  }
  if (outGain && outCtx) {
    const targetGain = currentMuted ? 0 : currentVolume / 100
    try {
      outGain.gain.setTargetAtTime(targetGain, outCtx.currentTime, 0.015)
    } catch {
      outGain.gain.value = targetGain
    }
  }
  if (outCtx && typeof outCtx.setSinkId === 'function' && currentOutputId) {
    void outCtx.setSinkId(currentOutputId).catch(() => undefined)
  }
}

function frameSignature(b64: string): string {
  const n = b64.length
  if (n <= 48) return `${n}:${b64}`
  const step = Math.max(1, Math.floor(n / 20))
  let sig = `${n}:`
  for (let i = 0; i < n; i += step) sig += b64[i]
  return sig
}

function floatToPcm16Base64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0))
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  const CHUNK = 8192
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)))
  }
  return btoa(parts.join(''))
}

function base64ToPcm16Floats(b64: string): Float32Array {
  const raw = atob(b64)
  const len = Math.floor(raw.length / 2)
  const out = new Float32Array(len)
  const buf = new ArrayBuffer(len * 2)
  const u8 = new Uint8Array(buf)
  for (let i = 0; i < len * 2; i++) u8[i] = raw.charCodeAt(i)
  const dv = new DataView(buf)
  for (let i = 0; i < len; i++) {
    out[i] = dv.getInt16(i * 2, true) / 32768
  }
  return out
}

function forwardMicFrame(samples: Float32Array, rms: number, srcRate: number): void {
  if (!running || !samples.length) return
  if (activeSources.size > 0 && !currentMuted && rms < PLAYBACK_ECHO_GATE_RMS) {
    return
  }
  const resampled = resampleToTarget([new Float32Array(samples)], srcRate, IN_TARGET_RATE)
  const b64 = floatToPcm16Base64(resampled)
  kalki().live?.sendAudio(b64)
}

export function clearLivePlaybackQueue(): void {
  for (const src of activeSources) {
    try { src.stop() } catch { /* already stopped */ }
    try { src.disconnect() } catch { /* ignore */ }
  }
  activeSources.clear()
  if (outCtx) {
    nextPlayTime = outCtx.currentTime
  } else {
    nextPlayTime = 0
  }
}

function enqueuePcm24k(b64: string): void {
  if (!running || !b64) return
  try {
    if (!outCtx || outCtx.state === 'closed') {
      outCtx = new AudioContext({ sampleRate: OUT_RATE }) as AudioContext & { setSinkId?: (id: string) => Promise<void> }
      outGain = outCtx.createGain()
      outGain.gain.value = currentMuted ? 0 : currentVolume / 100
      outGain.connect(outCtx.destination)
      nextPlayTime = outCtx.currentTime
      if (typeof outCtx.setSinkId === 'function' && currentOutputId) {
        void outCtx.setSinkId(currentOutputId).catch(() => undefined)
      }
    }
    if (outCtx.state === 'suspended') {
      void outCtx.resume()
    }
    const floats = base64ToPcm16Floats(b64)
    if (!floats.length) return
    const audioBuf = outCtx.createBuffer(1, floats.length, OUT_RATE)
    audioBuf.copyToChannel(new Float32Array(floats), 0)

    const src = outCtx.createBufferSource()
    src.buffer = audioBuf
    src.connect(outGain || outCtx.destination)
    const startAt = Math.max(outCtx.currentTime + 0.015, nextPlayTime)
    nextPlayTime = startAt + audioBuf.duration
    activeSources.add(src)
    src.onended = () => {
      activeSources.delete(src)
    }
    src.start(startAt)
  } catch {
    // Ignore transient decode/playback issues while user stops stream
  }
}

function stopScreenLoop(): void {
  screenGeneration++
  sharing = false
  lastScreenSig = ''
  if (screenTimer) {
    clearInterval(screenTimer)
    screenTimer = null
  }
  screenBusy = false
}

export function setLiveScreenStreaming(enabled: boolean): void {
  if (enabled === sharing) return
  stopScreenLoop()
  if (!running || !enabled) return
  sharing = true
  const generation = screenGeneration
  const captureAndSend = () => {
    if (!running || generation !== screenGeneration || screenBusy) return
    screenBusy = true
    void kalki().bugs?.captureScreen?.().then((res) => {
      if (generation !== screenGeneration || !running || !res?.ok || !res.dataUrl) return
      const comma = res.dataUrl.indexOf(',')
      const b64 = comma >= 0 ? res.dataUrl.slice(comma + 1) : res.dataUrl
      if (!b64) return
      const sig = frameSignature(b64)
      if (sig === lastScreenSig) return
      lastScreenSig = sig
      kalki().live?.sendScreen(b64)
    }).catch(() => undefined).finally(() => { if (generation === screenGeneration) screenBusy = false })
  }
  screenTimer = setInterval(captureAndSend, SCREEN_INTERVAL_MS)
}

export async function startLiveAudioAndScreen(opts: { mic: boolean; screen: boolean; nativeScreen?: boolean }): Promise<void> {
  // A microphone change invalidates pending device requests and releases the old tracks.
  if (running && micRequested !== opts.mic) stopLiveAudioAndScreen()
  const useRendererScreen = Boolean(opts.screen) && !opts.nativeScreen
  if (running) {
    setLiveScreenStreaming(useRendererScreen)
    return
  }
  running = true
  micRequested = opts.mic
  setLiveScreenStreaming(useRendererScreen)
  const session = ++sessionGeneration
  const k = kalki()
  if (typeof k.prefs?.get === 'function') {
    await k.prefs.get().then((p) => {
      if (running && session === sessionGeneration) applyOutputPrefs(p)
    }).catch(() => undefined)
  }
  if (!running || session !== sessionGeneration) return
  if (typeof k.prefs?.onChange === 'function') {
    unsubPrefs = k.prefs.onChange((p) => applyOutputPrefs(p))
  }
  unsubAudio = k.live?.onAudio((ev) => {
    if (ev?.data) enqueuePcm24k(ev.data)
  }) ?? null
  unsubClear = k.live?.onClear(() => {
    clearLivePlaybackQueue()
  }) ?? null

  if (opts.mic) {
    try {
      void k.voice?.stop?.().catch(() => undefined)
      const baseConstraints: MediaTrackConstraints = {
        channelCount: 1,
        sampleRate: IN_TARGET_RATE,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: currentInputId ? { ...baseConstraints, deviceId: { exact: currentInputId } } : baseConstraints,
        })
      } catch (err) {
        if (!running || session !== sessionGeneration) return
        const name = err instanceof DOMException ? err.name : ''
        if (name === 'NotAllowedError' || name === 'SecurityError' || !currentInputId) throw err
        stream = await navigator.mediaDevices.getUserMedia({ audio: baseConstraints })
      }
      if (!running || session !== sessionGeneration) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      micStream = stream
      for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => {
          if (!running || session !== sessionGeneration) return
          stopLiveAudioAndScreen()
          void k.live?.stop()
          window.dispatchEvent(new Event('kalki-live-mic-error'))
        }, { once: true })
      }
      inCtx = new AudioContext()
      if (inCtx.state === 'suspended') {
        await inCtx.resume().catch(() => undefined)
      }
      if (!running || session !== sessionGeneration) return
      inSource = inCtx.createMediaStreamSource(micStream)
      inZero = inCtx.createGain()
      inZero.gain.value = 0
      const srcRate = inCtx.sampleRate || 48_000

      let workletAttached = false
      try {
        await inCtx.audioWorklet.addModule(new URL('./pcm-worklet.js', document.baseURI).href)
        if (!running || session !== sessionGeneration) return
        const tap = new AudioWorkletNode(inCtx, 'pcm-tap')
        tap.port.onmessage = (e: MessageEvent<{ samples: Float32Array; rms: number }>) => {
          if (!running || session !== sessionGeneration) return
          forwardMicFrame(e.data.samples, e.data.rms, srcRate)
        }
        inSource.connect(tap)
        tap.connect(inZero)
        inWorklet = tap
        workletAttached = true
      } catch {
        // Fallback for older audio worklet contexts
      }

      if (!running || session !== sessionGeneration) return
      if (!workletAttached) {
        inProc = inCtx.createScriptProcessor(2048, 1, 1)
        inProc.onaudioprocess = (ev) => {
          if (!running || session !== sessionGeneration) return
          const ch0 = ev.inputBuffer.getChannelData(0)
          if (!ch0 || !ch0.length) return
          let sum = 0
          for (let i = 0; i < ch0.length; i++) sum += ch0[i] * ch0[i]
          forwardMicFrame(ch0, Math.sqrt(sum / ch0.length), srcRate)
        }
        inSource.connect(inProc)
        inProc.connect(inZero)
      }
      inZero.connect(inCtx.destination)
    } catch {
      if (session === sessionGeneration) {
        stopLiveAudioAndScreen()
        void k.live?.stop()
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('kalki-live-mic-error'))
      }
    }
  }
}

export function stopLiveAudioAndScreen(): void {
  running = false
  micRequested = false
  sessionGeneration++
  stopScreenLoop()
  unsubAudio?.()
  unsubAudio = null
  unsubClear?.()
  unsubClear = null
  unsubPrefs?.()
  unsubPrefs = null
  clearLivePlaybackQueue()

  if (inWorklet) {
    try { inWorklet.port.onmessage = null } catch { /* ignore */ }
    try { inWorklet.disconnect() } catch { /* ignore */ }
    inWorklet = null
  }
  if (inProc) inProc.onaudioprocess = null
  try { inProc?.disconnect() } catch { /* ignore */ }
  try { inSource?.disconnect() } catch { /* ignore */ }
  try { inZero?.disconnect() } catch { /* ignore */ }
  try { outGain?.disconnect() } catch { /* ignore */ }
  inProc = null
  inSource = null
  inZero = null
  outGain = null

  if (micStream) {
    for (const tr of micStream.getTracks()) {
      try { tr.stop() } catch { /* ignore */ }
    }
    micStream = null
  }
  if (inCtx) {
    try { void inCtx.close() } catch { /* ignore */ }
    inCtx = null
  }
  if (outCtx) {
    try { void outCtx.close() } catch { /* ignore */ }
    outCtx = null
  }
}
