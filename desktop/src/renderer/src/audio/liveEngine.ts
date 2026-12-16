/**
 * Opt-in Live Copilot audio & screen streamer for Gemini 3.8 Live.
 *
 * - Captures 16 kHz mono PCM16 frames cleanly when explicitly enabled by the user.
 * - Plays incoming 24 kHz mono PCM16 chunks seamlessly through Web Audio AudioContext.
 * - Drops queued AudioBufferSourceNodes immediately on barge-in clear signal.
 * - Leaves Push-to-Talk (`voiceEngine.ts`) untouched when inactive.
 */
import { kalki } from '@/lib/bridge'
import { resampleToTarget } from './pcmUtils'

const OUT_RATE = 24_000
const IN_TARGET_RATE = 16_000
const SCREEN_INTERVAL_MS = 1200

let running = false
let screenGeneration = 0
let sessionGeneration = 0
let sharing = false
let micStream: MediaStream | null = null
let inCtx: AudioContext | null = null
let inSource: MediaStreamAudioSourceNode | null = null
let inProc: ScriptProcessorNode | null = null
let inZero: GainNode | null = null

let outCtx: AudioContext | null = null
let nextPlayTime = 0
const activeSources = new Set<AudioBufferSourceNode>()
let screenTimer: ReturnType<typeof setInterval> | null = null
let screenBusy = false
let unsubAudio: (() => void) | null = null
let unsubClear: (() => void) | null = null

function floatToPcm16Base64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0))
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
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
      outCtx = new AudioContext({ sampleRate: OUT_RATE })
      nextPlayTime = outCtx.currentTime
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
    src.connect(outCtx.destination)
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
  screenTimer = setInterval(() => {
    if (!running || screenBusy) return
    screenBusy = true
    void kalki().bugs?.captureScreen?.().then((res) => {
      if (generation !== screenGeneration || !running || !res?.ok || !res.dataUrl) return
      const comma = res.dataUrl.indexOf(',')
      const b64 = comma >= 0 ? res.dataUrl.slice(comma + 1) : res.dataUrl
      if (b64) kalki().live?.sendScreen(b64)
    }).catch(() => undefined).finally(() => { if (generation === screenGeneration) screenBusy = false })
  }, SCREEN_INTERVAL_MS)
}

export async function startLiveAudioAndScreen(opts: { mic: boolean; screen: boolean }): Promise<void> {
  if (running) {
    setLiveScreenStreaming(opts.screen)
    return
  }
  running = true
  const session = ++sessionGeneration
  setLiveScreenStreaming(opts.screen)
  const k = kalki()
  unsubAudio = k.live?.onAudio((ev) => {
    if (ev?.data) enqueuePcm24k(ev.data)
  }) ?? null
  unsubClear = k.live?.onClear(() => {
    clearLivePlaybackQueue()
  }) ?? null

  if (opts.mic) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: IN_TARGET_RATE,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      if (!running || session !== sessionGeneration) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      micStream = stream
      inCtx = new AudioContext()
      inSource = inCtx.createMediaStreamSource(micStream)
      inProc = inCtx.createScriptProcessor(2048, 1, 1)
      inZero = inCtx.createGain()
      inZero.gain.value = 0
      const srcRate = inCtx.sampleRate || 48_000
      inProc.onaudioprocess = (ev) => {
        if (!running) return
        const ch0 = ev.inputBuffer.getChannelData(0)
        if (!ch0 || !ch0.length) return
        const resampled = resampleToTarget([new Float32Array(ch0)], srcRate, IN_TARGET_RATE)
        const b64 = floatToPcm16Base64(resampled)
        kalki().live?.sendAudio(b64)
      }
      inSource.connect(inProc)
      inProc.connect(inZero)
      inZero.connect(inCtx.destination)
    } catch {
      if (session === sessionGeneration) {
        stopLiveAudioAndScreen()
        void k.live?.stop()
        window.dispatchEvent(new Event('kalki-live-mic-error'))
      }
    }
  }

}

export function stopLiveAudioAndScreen(): void {
  running = false
  sessionGeneration++
  stopScreenLoop()
  unsubAudio?.()
  unsubAudio = null
  unsubClear?.()
  unsubClear = null
  clearLivePlaybackQueue()

  try { inProc?.disconnect() } catch { /* ignore */ }
  try { inSource?.disconnect() } catch { /* ignore */ }
  try { inZero?.disconnect() } catch { /* ignore */ }
  inProc = null
  inSource = null
  inZero = null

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
