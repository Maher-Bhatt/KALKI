/**
 * Fetch KALKI's voice for a line and play it with broadcast loudness normalization,
 * dynamics compression (preventing quiet neural TTS), device routing, and real-time metering.
 */
import { kalki } from '@/lib/bridge'

export interface Playback {
  done: Promise<void>
  stop(): void
}

export interface SpeechOptions {
  muted?: boolean
  volume?: number
  outputDeviceId?: string
  texture?: 'natural' | 'electronic'
  playbackRate?: number
  onError?: (reason: string) => void
}

const INTER_SENTENCE_PAUSE_MS = 150

/** Text that reads well aloud: no Markdown symbols, emojis, or code blocks, while preserving paragraph/line-break pauses. */
export function speakable(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/```[\s\S]*?```/g, ' (code is on screen) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[*_#>]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/([^\s.!?।॥。！？,;:\n])\n{2,}/g, '$1.\n\n')
    .trim()
}

let cachedSaturatorCurve: Float32Array<ArrayBuffer> | null = null
function getWarmSaturatorCurve(): Float32Array<ArrayBuffer> {
  if (cachedSaturatorCurve) return cachedSaturatorCurve
  const n = 1024
  const curve = new Float32Array(new ArrayBuffer(n * 4))
  const k = 1.45
  const norm = Math.tanh(k)
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1
    curve[i] = Math.tanh(x * k) / norm
  }
  cachedSaturatorCurve = curve
  return curve
}

/** Measure buffer RMS/peak and return safe makeup gain to reach ~ -14 dBFS RMS without clipping. */
function computeMakeupGain(buffer: AudioBuffer): number {
  let sumSq = 0
  let count = 0
  let peak = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < data.length; i++) {
      const s = data[i]
      const abs = s < 0 ? -s : s
      if (abs > peak) peak = abs
      if (abs > 0.005) {
        sumSq += s * s
        count++
      }
    }
  }
  if (count === 0 || peak < 1e-4) return 1.5
  const activeRms = Math.sqrt(sumSq / count)
  const desiredRms = 0.17
  const rmsGain = desiredRms / activeRms
  const peakSafeGain = 0.94 / peak
  return Math.max(1.0, Math.min(3.4, rmsGain, peakSafeGain))
}

async function fetchSpeechRaw(text: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const spoken = speakable(text)
  if (!spoken) return null
  try {
    const raw = await kalki().voice.speak?.(spoken)
    if (raw && raw.byteLength > 0) {
      const mime = raw[0] === 0x52 && raw[1] === 0x49 && raw[2] === 0x46 && raw[3] === 0x46 ? 'audio/wav' : 'audio/mpeg'
      return { bytes: raw.slice(), mime }
    }
  } catch {
    /* Fall back to JSON base64 route if binary channel is unavailable. */
  }
  const r = await kalki().post<{ ok: boolean; audio?: string; mime?: string }>('/api/voice/speak', { text: spoken })
  if (!r.ok || !r.data?.audio) return null
  const bytes = Uint8Array.from(atob(r.data.audio), (c) => c.charCodeAt(0))
  return bytes.byteLength > 0 ? { bytes, mime: r.data.mime || 'audio/mpeg' } : null
}

type DecodedSpeech =
  | { kind: 'buffer'; buffer: AudioBuffer }
  | { kind: 'blob'; url: string }

/** Fetch and decode one TTS line, falling back to an <audio> Blob if AudioContext decode or resume fails. */
async function fetchDecodedSpeech(ctx: AudioContext | null, text: string): Promise<DecodedSpeech | null> {
  const raw = await fetchSpeechRaw(text)
  if (!raw) return null
  if (ctx) {
    try {
      const copy = raw.bytes.slice()
      const buffer = await ctx.decodeAudioData(copy.buffer)
      return { kind: 'buffer', buffer }
    } catch {
      /* Fall back to HTML5 Audio element below. */
    }
  }
  const blobBytes = raw.bytes.slice()
  return { kind: 'blob', url: URL.createObjectURL(new Blob([blobBytes.buffer], { type: raw.mime })) }
}

function playBlobFallback(
  url: string,
  onLevel: (level: number) => void,
  opts: SpeechOptions,
): Playback {
  const el = new Audio(url)
  el.volume = Math.max(0, Math.min(1, (opts.volume ?? 100) / 100))
  if (typeof opts.playbackRate === 'number' && Number.isFinite(opts.playbackRate)) {
    el.playbackRate = Math.max(0.85, Math.min(1.25, opts.playbackRate))
  }
  let finished = false
  let pulse: ReturnType<typeof setInterval> | null = null
  let watchdog: ReturnType<typeof setTimeout> | null = null
  let resolveDone: () => void
  const cleanup = () => {
    if (finished) return
    finished = true
    if (pulse) clearInterval(pulse)
    if (watchdog) clearTimeout(watchdog)
    el.pause()
    el.removeAttribute('src')
    el.load()
    URL.revokeObjectURL(url)
    onLevel(0)
    resolveDone()
  }
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve
    el.onended = cleanup
    el.onerror = cleanup
    const armWatchdog = (ms: number) => {
      if (watchdog) clearTimeout(watchdog)
      watchdog = setTimeout(cleanup, ms)
    }
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        const rate = el.playbackRate || 1
        armWatchdog(Math.max(45_000, Math.ceil((el.duration / rate) * 1000) + 8_000))
      }
    }
    armWatchdog(60_000)
    pulse = setInterval(() => onLevel(el.paused ? 0 : 0.32), 70)
    void el.play().catch(cleanup)
  })
  return { done, stop: cleanup }
}

async function openSpeechContext(opts: SpeechOptions): Promise<AudioContext> {
  const wantId = opts.outputDeviceId ?? ''
  const ctx = new AudioContext()
  if (wantId && 'setSinkId' in ctx) {
    try {
      await (ctx as AudioContext & { setSinkId: (id: string) => Promise<void> }).setSinkId(wantId)
    } catch {
      /* Fallback to default output if selected device is unavailable. */
    }
  }
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => undefined)
    if (ctx.state === 'suspended') {
      void ctx.close().catch(() => undefined)
      throw new Error('Audio playback requires clicking or pressing a key first.')
    }
  }
  return ctx
}

function playBufferOnContext(
  ctx: AudioContext,
  buffer: AudioBuffer,
  onLevel: (level: number) => void,
  opts: SpeechOptions,
  closeCtxOnEnd: boolean,
): Playback {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  if (typeof opts.playbackRate === 'number' && Number.isFinite(opts.playbackRate)) {
    source.playbackRate.value = Math.max(0.85, Math.min(1.25, opts.playbackRate))
  }

  // Makeup normalization brings quiet synthesized voices up to comfortable speaking loudness.
  const normGain = ctx.createGain()
  normGain.gain.value = computeMakeupGain(buffer)

  // Dynamics compressor gently smooths quiet syllables without squashing natural vocal dynamics.
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -16
  compressor.knee.value = 6
  compressor.ratio.value = 2.8
  compressor.attack.value = 0.0025
  compressor.release.value = 0.16

  const masterGain = ctx.createGain()
  masterGain.gain.value = Math.max(0, Math.min(1.5, ((opts.volume ?? 100) / 100) * 1.18))

  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512

  if (opts.texture === 'electronic') {
    // Rich cyberpunk studio chain: warm chest body + crisp edge + gentle harmonic drive + clean metallic shimmer.
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 95

    const body = ctx.createBiquadFilter()
    body.type = 'lowshelf'
    body.frequency.value = 185
    body.gain.value = 3.0

    const presence = ctx.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 2300
    presence.Q.value = 1.5
    presence.gain.value = 3.8

    const air = ctx.createBiquadFilter()
    air.type = 'peaking'
    air.frequency.value = 4900
    air.Q.value = 1.1
    air.gain.value = 2.0

    const shaper = ctx.createWaveShaper()
    shaper.curve = getWarmSaturatorCurve()
    shaper.oversample = '2x'

    const delay = ctx.createDelay(0.05)
    delay.delayTime.value = 0.0135
    const wetGain = ctx.createGain()
    wetGain.gain.value = 0.22
    const dryGain = ctx.createGain()
    dryGain.gain.value = 0.82

    source.connect(normGain)
    normGain.connect(hp)
    hp.connect(body)
    body.connect(presence)
    presence.connect(air)
    air.connect(shaper)
    shaper.connect(dryGain)
    shaper.connect(delay)
    delay.connect(wetGain)
    dryGain.connect(compressor)
    wetGain.connect(compressor)
    compressor.connect(masterGain)
    masterGain.connect(analyser)
    analyser.connect(ctx.destination)
  } else {
    source
      .connect(normGain)
      .connect(compressor)
      .connect(masterGain)
      .connect(analyser)
      .connect(ctx.destination)
  }

  const data = new Float32Array(analyser.fftSize)
  let raf = 0
  let finished = false
  let watchdog: ReturnType<typeof setTimeout> | null = null
  let resolveDone: () => void
  const meter = () => {
    analyser.getFloatTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += v * v
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4.5))
    raf = requestAnimationFrame(meter)
  }
  const complete = () => {
    if (finished) return
    finished = true
    if (watchdog) clearTimeout(watchdog)
    cancelAnimationFrame(raf)
    source.disconnect()
    analyser.disconnect()
    if (closeCtxOnEnd) void ctx.close().catch(() => undefined)
    onLevel(0)
    resolveDone()
  }
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve
    source.onended = complete
    const rate = source.playbackRate.value || 1
    const guardMs = Math.max(4500, Math.ceil(((buffer.duration || 3) / rate) * 1000) + 3000)
    watchdog = setTimeout(complete, guardMs)
  })
  try {
    source.start()
    meter()
  } catch {
    complete()
  }
  return {
    done,
    stop: () => {
      if (finished) return
      try { source.stop() } catch { /* ended */ }
      complete()
    },
  }
}

export interface SpeechQueue {
  enqueue(text: string): void
  finish(): Promise<void>
  stop(): void
  readonly spokenAny: boolean
}

/**
 * Pipelined sentence speech queue: fetches the next sentence audio in parallel while
 * playing the current sentence gaplessly on one shared AudioContext.
 */
export function createSpeechQueue(
  onLevel: (level: number) => void,
  opts: SpeechOptions = {},
  onFirstAudioStart?: () => void,
): SpeechQueue {
  const muted = Boolean(opts.muted || (opts.volume ?? 100) <= 0)
  let stopped = false
  let closed = false
  let startedAny = false
  let currentPlayback: Playback | null = null
  let ctxPromise: Promise<AudioContext | null> | null = null
  const pending: Array<Promise<DecodedSpeech | null>> = []
  let pumpPromise: Promise<void> | null = null
  let notifyPump: (() => void) | null = null
  let pauseTimer: ReturnType<typeof setTimeout> | null = null
  let pauseResolve: (() => void) | null = null

  const getCtx = (): Promise<AudioContext | null> => {
    ctxPromise ??= openSpeechContext(opts).catch(() => null)
    return ctxPromise
  }

  const closeContext = (): void => {
    // This queue owns the output stream. Leaving it running while idle can hold multipoint audio.
    void ctxPromise?.then((ctx) => ctx?.close()).catch(() => undefined)
    ctxPromise = null
  }

  const waitInterSentencePause = (): Promise<void> => {
    if (stopped) return Promise.resolve()
    return new Promise<void>((resolve) => {
      pauseResolve = () => {
        pauseResolve = null
        resolve()
      }
      pauseTimer = setTimeout(() => {
        pauseTimer = null
        pauseResolve?.()
      }, INTER_SENTENCE_PAUSE_MS)
    })
  }

  const pump = async () => {
    while (!stopped) {
      const next = pending.shift()
      if (!next) break
      const decoded = await next
      if (stopped) {
        if (decoded?.kind === 'blob') URL.revokeObjectURL(decoded.url)
        break
      }
      if (!decoded) continue
      const ctx = decoded.kind === 'buffer' ? await getCtx() : null
      if (stopped) {
        if (decoded.kind === 'blob') URL.revokeObjectURL(decoded.url)
        break
      }
      if (startedAny) {
        await waitInterSentencePause()
        if (stopped) {
          if (decoded.kind === 'blob') URL.revokeObjectURL(decoded.url)
          break
        }
      } else {
        startedAny = true
        onFirstAudioStart?.()
      }
      const pb = decoded.kind === 'buffer' && ctx
        ? playBufferOnContext(ctx, decoded.buffer, onLevel, opts, false)
        : playBlobFallback(decoded.kind === 'blob' ? decoded.url : '', onLevel, opts)
      currentPlayback = pb
      await pb.done
      if (currentPlayback === pb) currentPlayback = null
    }
    pumpPromise = null
    notifyPump?.()
  }

  const ensurePump = () => {
    if (!pumpPromise && !stopped) {
      pumpPromise = pump()
    }
  }

  return {
    get spokenAny() {
      return startedAny
    },
    enqueue(text: string) {
      if (muted || stopped || closed) return
      const clean = speakable(text)
      if (!clean) return
      const bufPromise = getCtx()
        .then((ctx) => (stopped ? null : fetchDecodedSpeech(ctx, clean)))
        .then((decoded) => {
          if (!stopped) return decoded
          if (decoded?.kind === 'blob') URL.revokeObjectURL(decoded.url)
          return null
        })
        .catch((err) => {
          opts.onError?.(err instanceof Error ? err.message : 'Speech playback unavailable.')
          return null
        })
      pending.push(bufPromise)
      ensurePump()
    },
    async finish() {
      closed = true
      while (pending.length > 0 || pumpPromise) {
        if (stopped) break
        if (pumpPromise) await pumpPromise
        else await new Promise<void>((r) => { notifyPump = r })
      }
      closeContext()
    },
    stop() {
      if (stopped) return
      stopped = true
      closed = true
      pending.length = 0
      if (pauseTimer) {
        clearTimeout(pauseTimer)
        pauseTimer = null
      }
      pauseResolve?.()
      currentPlayback?.stop()
      currentPlayback = null
      closeContext()
      onLevel(0)
      notifyPump?.()
    },
  }
}

let soloPlayback: Playback | null = null

export function chunkSpeechText(text: string, maxChars = 900): string[] {
  const clean = text.trim()
  if (!clean) return []
  if (clean.length <= maxChars) return [clean]
  const chunks: string[] = []
  let buf = ''
  for (const part of clean.split(/(?<=[.!?।॥。！？\n])\s+/)) {
    const piece = part.trim()
    if (!piece) continue
    if (piece.length > maxChars) {
      if (buf) {
        chunks.push(buf)
        buf = ''
      }
      let cur = ''
      for (const word of piece.split(/\s+/)) {
        const next = cur ? `${cur} ${word}` : word
        if (next.length > maxChars && cur) {
          chunks.push(cur)
          cur = word
        } else {
          cur = next
        }
      }
      if (cur) chunks.push(cur)
      continue
    }
    const candidate = buf ? `${buf} ${piece}` : piece
    if (candidate.length > maxChars && buf) {
      chunks.push(buf)
      buf = piece
    } else {
      buf = candidate
    }
  }
  if (buf) chunks.push(buf)
  return chunks
}

/** null when muted or when KALKI's voice isn't available; the caller just shows text. */
export async function speak(
  text: string,
  onLevel: (level: number) => void,
  opts: SpeechOptions = {},
): Promise<Playback | null> {
  if (opts.muted || (opts.volume ?? 100) <= 0) return null
  const clean = speakable(text)
  if (!clean) return null
  soloPlayback?.stop()
  soloPlayback = null
  const chunks = chunkSpeechText(clean, 900)
  if (chunks.length > 1) {
    const queue = createSpeechQueue(onLevel, opts)
    for (const chunk of chunks) queue.enqueue(chunk)
    const done = queue.finish()
    const pb: Playback = {
      done,
      stop: () => queue.stop(),
    }
    soloPlayback = pb
    void pb.done.finally(() => {
      if (soloPlayback === pb) soloPlayback = null
    })
    return pb
  }
  const ctx = await openSpeechContext(opts).catch(() => null)
  const decoded = await fetchDecodedSpeech(ctx, clean).catch((err) => {
    opts.onError?.(err instanceof Error ? err.message : 'Speech synthesis failed.')
    return null
  })
  if (decoded?.kind !== 'buffer') void ctx?.close().catch(() => undefined)
  if (!decoded) return null
  const pb = decoded.kind === 'buffer' && ctx
    ? playBufferOnContext(ctx, decoded.buffer, onLevel, opts, true)
    : playBlobFallback(decoded.kind === 'blob' ? decoded.url : '', onLevel, opts)
  soloPlayback = pb
  void pb.done.finally(() => {
    if (soloPlayback === pb) soloPlayback = null
  })
  return pb
}
