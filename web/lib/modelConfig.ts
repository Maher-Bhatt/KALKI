import "server-only";

const providers = ["groq", "gemini", "openai"] as const;
type Provider = (typeof providers)[number];

export interface ModelRoute {
  provider: Provider;
  model: string;
  reasoningEffort?: "low" | "medium";
}

export type TrackModelRefresh = (refresh: Promise<void>) => void;

interface ModelConfig {
  fast: ModelRoute[];
  reasoning: ModelRoute[];
  vision: ModelRoute[];
  stt: string;
}

const defaults: ModelConfig = {
  fast: [
    { provider: "groq", model: "openai/gpt-oss-20b", reasoningEffort: "low" },
    { provider: "gemini", model: "gemini-3.5-flash-lite" },
  ],
  reasoning: [
    { provider: "groq", model: "openai/gpt-oss-120b", reasoningEffort: "medium" },
    { provider: "gemini", model: "gemini-3.5-flash-lite", reasoningEffort: "medium" },
  ],
  vision: [
    { provider: "gemini", model: "gemini-3.5-flash-lite" },
    { provider: "groq", model: "qwen/qwen3.8-27b" },
    { provider: "openai", model: "gpt-4o-mini" },
  ],
  stt: "whisper-large-v3-turbo",
};

const retiredGroqModels = new Set([
  "llama-3.1-8b-instant",
  "llama-3.3-70b-versatile",
  "qwen/qwen3-32b",
  "qwen/qwen3.6-27b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
]);

const refreshMs = 5 * 60_000;
const retryMs = 60_000;
const maxManifestBytes = 16_384;
let cache: { url: string; config?: ModelConfig; refreshAt: number; pending?: Promise<void> } | undefined;

export function isModelId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 128 &&
    value.split("/").every((segment) => /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(segment));
}

function isRetiredGroqModel(model: string): boolean {
  return retiredGroqModels.has(model.toLowerCase());
}

function parseRoutes(value: unknown): ModelRoute[] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const routes: ModelRoute[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { provider, model, reasoningEffort } = item as Record<string, unknown>;
    if (typeof provider !== "string" || !providers.includes(provider as Provider) || !isModelId(model)) return null;
    if (provider === "groq" && isRetiredGroqModel(model)) return null;
    if (reasoningEffort !== undefined && reasoningEffort !== "low" && reasoningEffort !== "medium") return null;
    const id = `${provider}:${model}`;
    if (seen.has(id)) return null;
    seen.add(id);
    routes.push({ provider: provider as Provider, model, reasoningEffort });
  }
  return routes;
}

export function manifestUrl(source: string): URL {
  const url = URL.parse(source.trim());
  if (!url || url.protocol !== "https:" || url.username || url.password) {
    throw new Error("The manifest must use HTTPS without embedded credentials.");
  }
  return url;
}

export async function readRemoteModelConfig(source: string): Promise<ModelConfig> {
  const url = manifestUrl(source);
  const signal = AbortSignal.timeout(1500);
  try {
    const response = await fetch(url.href, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) throw new Error(`Manifest endpoint returned HTTP ${response.status}.`);
    if (!response.body) throw new Error("The manifest response has no body.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let json = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxManifestBytes) {
        await reader.cancel();
        throw new Error(`The manifest exceeds ${maxManifestBytes} bytes.`);
      }
      json += decoder.decode(value, { stream: true });
    }
    let manifest: Record<string, unknown>;
    try {
      manifest = JSON.parse(json + decoder.decode()) as Record<string, unknown>;
    } catch {
      throw new Error("The manifest response is not valid JSON.");
    }
    if (manifest?.version !== 1 || !isModelId(manifest.stt) || isRetiredGroqModel(manifest.stt)) {
      throw new Error("The manifest must specify version 1 and a valid STT model ID.");
    }
    const fast = parseRoutes(manifest.fast);
    const reasoning = parseRoutes(manifest.reasoning);
    const vision = parseRoutes(manifest.vision);
    if (!fast?.length || !reasoning?.length || !vision) {
      throw new Error("The manifest must define valid fast, reasoning, and vision routes using current model IDs.");
    }
    return { fast, reasoning, vision, stt: manifest.stt };
  } catch (error) {
    if (signal.aborted) throw new Error("The manifest request timed out.");
    if (error instanceof TypeError) throw new Error("The manifest request failed. Check HTTPS access and redirects.");
    throw error;
  }
}

export async function getModelConfig(trackRefresh?: TrackModelRefresh): Promise<ModelConfig> {
  const rawUrl = process.env.KALKI_MODEL_CONFIG_URL?.trim();
  if (!rawUrl) {
    cache = undefined;
    return defaults;
  }
  let url: URL;
  try {
    url = manifestUrl(rawUrl);
  } catch {
    cache = undefined;
    return defaults;
  }
  if (cache?.url !== url.href) cache = { url: url.href, refreshAt: 0 };
  const entry = cache;
  if (!entry.pending && Date.now() >= entry.refreshAt) {
    entry.pending = readRemoteModelConfig(entry.url).catch(() => null).then((config) => {
      if (config) entry.config = config;
      entry.refreshAt = Date.now() + (config ? refreshMs : retryMs);
      entry.pending = undefined;
    });
  }
  if (!entry.config) await entry.pending;
  else if (entry.pending) trackRefresh?.(entry.pending);
  return entry.config ?? defaults;
}
