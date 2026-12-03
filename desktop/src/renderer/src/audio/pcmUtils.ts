/** Pure PCM/WAV/RMS helpers shared between voice capture and Node unit tests. */

export const TARGET_SAMPLE_RATE = 16_000

export function resampleToTarget(
  samples: Float32Array[],
  sourceRate: number,
  targetRate = TARGET_SAMPLE_RATE,
): Float32Array {
  const totalLen = samples.reduce((n, s) => n + s.length, 0)
  const merged = new Float32Array(totalLen)
  let offset = 0
  for (const c of samples) {
    merged.set(c, offset)
    offset += c.length
  }
  if (!sourceRate || Math.abs(sourceRate - targetRate) < 1 || totalLen === 0) return merged
  const ratio = sourceRate / targetRate
  const outLen = Math.max(1, Math.floor(totalLen / ratio))
  const out = new Float32Array(outLen)
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio
    const idx = Math.floor(pos)
    const frac = pos - idx
    const s0 = merged[idx] ?? 0
    const s1 = merged[Math.min(idx + 1, totalLen - 1)] ?? s0
    out[i] = s0 + (s1 - s0) * frac
  }
  return out
}

export function wavBytesFromSamples(
  samples: Float32Array[],
  sourceRate = TARGET_SAMPLE_RATE,
  targetRate = TARGET_SAMPLE_RATE,
): Uint8Array {
  const pcm = resampleToTarget(samples, sourceRate, targetRate)
  const length = pcm.length
  const buffer = new ArrayBuffer(44 + length * 2)
  const view = new DataView(buffer)
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, targetRate, true)
  view.setUint32(28, targetRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, length * 2, true)
  let at = 44
  for (let i = 0; i < length; i++, at += 2) {
    const v = Math.max(-1, Math.min(1, pcm[i]))
    view.setInt16(at, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  return new Uint8Array(buffer)
}

export function recordingRms(samples: Float32Array[]): number {
  let sumSq = 0
  let count = 0
  for (const chunk of samples) {
    for (let i = 0; i < chunk.length; i++) {
      const s = chunk[i]
      sumSq += s * s
      count++
    }
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0
}

/** Max RMS across short speech windows so long PTT holds with pauses still trigger accurately. */
export function peakChunkRms(samples: Float32Array[], windowSamples = 800): number {
  const step = Math.max(64, windowSamples)
  let peak = 0
  let sumSq = 0
  let count = 0
  for (const chunk of samples) {
    for (let i = 0; i < chunk.length; i++) {
      const s = chunk[i]
      sumSq += s * s
      count++
      if (count >= step) {
        const rms = Math.sqrt(sumSq / count)
        if (rms > peak) peak = rms
        sumSq = 0
        count = 0
      }
    }
  }
  if (count > 0) {
    const rms = Math.sqrt(sumSq / count)
    if (rms > peak) peak = rms
  }
  return peak
}
