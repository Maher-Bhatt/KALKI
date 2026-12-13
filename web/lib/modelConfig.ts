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

const refreshMs = 5 * 60_000;
const retryMs = 60_000;
const maxManifestBytes = 16_384;
let cache: { url: string; config?: ModelConfig; refreshAt: number; pending?: Promise<void> } | undefined;

function isModelId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/.test(value);
}

function parseRoutes(value: unknown): ModelRoute[] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const routes: ModelRoute[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { provider, model, reasoningEffort } = item as Record<string, unknown>;
    if (typeof provider !== "string" || !providers.includes(provider as Provider) || !isModelId(model)) return null;
    if (reasoningEffort !== undefined && reasoningEffort !== "low" && reasoningEffort !== "medium") return null;
    const id = `${provider}:${model}`;
    if (seen.has(id)) return null;
    seen.add(id);
    routes.push({ provider: provider as Provider, model, reasoningEffort });
  }
  return routes;
}

async function fetchConfig(url: string): Promise<ModelConfig | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok || !response.body) return null;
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
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
    const manifest = JSON.parse(json + decoder.decode()) as Record<string, unknown>;
    if (manifest?.version !== 1 || !isModelId(manifest.stt)) return null;
    const fast = parseRoutes(manifest.fast);
    const reasoning = parseRoutes(manifest.reasoning);
    const vision = parseRoutes(manifest.vision);
    if (!fast?.length || !reasoning?.length || !vision) return null;
    return { fast, reasoning, vision, stt: manifest.stt };
  } catch {
    return null;
  }
}

export async function getModelConfig(trackRefresh?: TrackModelRefresh): Promise<ModelConfig> {
  const rawUrl = process.env.KALKI_MODEL_CONFIG_URL?.trim();
  if (!rawUrl) return defaults;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return defaults;
  }
  if (url.protocol !== "https:" || url.username || url.password) return defaults;

  if (cache?.url !== url.href) cache = { url: url.href, refreshAt: 0 };
  const entry = cache;
  if (!entry.pending && Date.now() >= entry.refreshAt) {
    entry.pending = fetchConfig(entry.url).then((config) => {
      if (config) entry.config = config;
      entry.refreshAt = Date.now() + (config ? refreshMs : retryMs);
      entry.pending = undefined;
    });
  }
  if (!entry.config) await entry.pending;
  else if (entry.pending) trackRefresh?.(entry.pending);
  return entry.config ?? defaults;
}
