/** Fetch KALKI's voice for a line and play it, reporting the real loudness as it goes. */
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
      /* Fallback to default output if selected device disappeared. */
    }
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
  const gain = ctx.createGain()
  gain.gain.value = Math.max(0, Math.min(1, (opts.volume ?? 100) / 100))
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  source.connect(gain).connect(analyser).connect(ctx.destination)
  const data = new Float32Array(analyser.fftSize)
  let raf = 0
  let stopped = false
  const meter = () => {
    analyser.getFloatTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += v * v
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 5))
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
