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
}

/** Text that reads well aloud: no Markdown symbols or code. */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' (code is on screen) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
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
  const desiredRms = 0.21
  const rmsGain = desiredRms / activeRms
  const peakSafeGain = 0.94 / peak
  return Math.max(1.0, Math.min(3.4, rmsGain, peakSafeGain))
}

/** null when muted or when KALKI's voice isn't available; the caller just shows text. */
export async function speak(
  text: string,
  onLevel: (level: number) => void,
  opts: SpeechOptions = {},
): Promise<Playback | null> {
  if (opts.muted || (opts.volume ?? 100) <= 0) return null
  const r = await kalki().post<{ ok: boolean; audio?: string }>('/api/voice/speak', { text: speakable(text) })
  if (!r.ok || !r.data?.audio) return null

  const bytes = Uint8Array.from(atob(r.data.audio), (c) => c.charCodeAt(0))
  const ctx = new AudioContext()
  if (opts.outputDeviceId && 'setSinkId' in ctx) {
    try {
      await (ctx as AudioContext & { setSinkId: (id: string) => Promise<void> }).setSinkId(opts.outputDeviceId)
    } catch {
      /* Fallback to default output if selected device is unavailable. */
    }
  }
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => undefined)
  }

  let buffer: AudioBuffer
  try {
    buffer = await ctx.decodeAudioData(bytes.buffer)
  } catch {
    ctx.close()
    return null
  }

  const source = ctx.createBufferSource()
  source.buffer = buffer

  // Makeup normalization brings quiet Edge/cloud neural voices up to comfortable speaking loudness.
  const normGain = ctx.createGain()
  normGain.gain.value = computeMakeupGain(buffer)

  // Dynamics compressor smooths quiet syllables and prevents harsh peaks (matched to desktop clarity).
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -14
  compressor.knee.value = 6
  compressor.ratio.value = 5
  compressor.attack.value = 0.003
  compressor.release.value = 0.18

  const masterGain = ctx.createGain()
  masterGain.gain.value = Math.max(0, Math.min(1.5, ((opts.volume ?? 100) / 100) * 1.15))

  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512

  source
    .connect(normGain)
    .connect(compressor)
    .connect(masterGain)
    .connect(analyser)
    .connect(ctx.destination)

  const data = new Float32Array(analyser.fftSize)
  let raf = 0
  let stopped = false
  const meter = () => {
    analyser.getFloatTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += v * v
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4.5))
    raf = requestAnimationFrame(meter)
  }

  const done = new Promise<void>((resolve) => {
    source.onended = () => {
      cancelAnimationFrame(raf)
      onLevel(0)
      if (!stopped) ctx.close()
      resolve()
    }
  })

  source.start()
  meter()
  return {
    done,
    stop: () => {
      if (stopped) return
      stopped = true
      try { source.stop() } catch { /* ended */ }
      ctx.close()
    },
  }
}
