// USD per million tokens equals micro-USD per token. Estimate at published non-cached rates.
const TOKEN_RATES: Record<string, readonly [number, number]> = {
  "groq:openai/gpt-oss-20b": [0.17, 0.36],
  "groq:openai/gpt-oss-120b": [0.33, 0.71],
  "groq:qwen/qwen3.8-27b": [0.80, 4.00],
  "gemini:gemini-3.5-flash-lite": [0.30, 2.50],
  "openai:gpt-4o-mini": [0.15, 0.60],
};

export interface TokenUsage {
  totalTokens?: number;
  inputTokens?: number;
}

export function tokenCostMicroUsd(provider: string, model: string, total: number, input?: number): number {
  // Custom models have an estimate until their exact pricing is on the rate card.
  const [inputRate, outputRate] = TOKEN_RATES[`${provider}:${model}`] ?? [5, 20];
  const inputTokens = input === undefined ? 0 : Math.max(0, Math.min(total, input));
  return Math.ceil(inputTokens * inputRate + (total - inputTokens) * outputRate);
}

export function pcmWavInfo(wav: Uint8Array) {
  if (wav.length < 12) return null;
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  if (view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57415645) return null;
  const limit = view.getUint32(4, true) + 8;
  if (limit !== wav.length) return null;
  let format: { channels: number; sampleRate: number; bitsPerSample: number; frameBytes: number } | undefined;
  const chunks: Uint8Array[] = [];
  let offset = 12;
  while (offset + 8 <= limit) {
    const tag = view.getUint32(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + size > limit) return null;
    if (tag === 0x666d7420) {
      if (format || size < 16) return null;
      const channels = view.getUint16(start + 2, true);
      const rate = view.getUint32(start + 4, true);
      const width = view.getUint16(start + 14, true);
      if (view.getUint16(start, true) !== 1 || !channels || !rate || ![8, 16, 24, 32].includes(width)) return null;
      const frameBytes = channels * width / 8;
      if (view.getUint32(start + 8, true) !== frameBytes * rate || view.getUint16(start + 12, true) !== frameBytes) return null;
      format = { channels, sampleRate: rate, bitsPerSample: width, frameBytes };
    }
    if (tag === 0x64617461 && size) chunks.push(wav.subarray(start, start + size));
    offset = start + size + (size % 2);
  }
  if (offset !== limit || !format || !chunks.length) return null;
  const frameBytes = format.frameBytes;
  if (chunks.some((chunk) => chunk.byteLength % frameBytes)) return null;
  return { ...format, chunks };
}

export function wavDurationSeconds(wav: Uint8Array): number | null {
  const info = pcmWavInfo(wav);
  if (!info) return null;
  const dataBytes = info.chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  return dataBytes / (info.sampleRate * info.frameBytes);
}

export function transcriptionCostMicroUsd(model: string, seconds: number): number {
  const dollarsPerHour = model === "whisper-large-v3-turbo" ? 0.04 : 0.111;
  return Math.ceil((Math.max(10, seconds) * dollarsPerHour * 1_000_000) / 3600);
}

export function speechCostMicroUsd(text: string): number {
  return 22 * [...text].length;
}
