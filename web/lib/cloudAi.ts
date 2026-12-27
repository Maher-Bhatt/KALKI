import "server-only";
import { createHash } from "node:crypto";
import { pcmWavInfo, speechCostMicroUsd, tokenCostMicroUsd, type TokenUsage } from "./cloudCost.ts";
import { getModelConfig, isModelId, manifestUrl, type ModelRoute, type TrackModelRefresh } from "./modelConfig.ts";

/**
 * Hosted chat, vision, Whisper STT, and TTS using server-held keys.
 */

// A malformed counter must not replace a prior valid reading or suppress the estimate.
function validatedUsage(total: unknown, input: unknown): { totalTokens: number; inputTokens?: number } | undefined {
  if (typeof total !== "number" || !Number.isSafeInteger(total) || total <= 0) return;
  const inputTokens = typeof input === "number" && Number.isSafeInteger(input) && input >= 0 && input <= total
    ? input : undefined;
  return { totalTokens: total, inputTokens };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: unknown[];
  tool_call_id?: string;
  name?: string;
}

const completionUrls = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  cerebras: "https://api.cerebras.ai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
};
type Provider = keyof typeof completionUrls;
type Route = Omit<ModelRoute, "provider"> & { provider: Provider };
type Candidate = Route & { key: string };
const LONG_CONTEXT_CHARS = 12_000;

// Per-worker ephemeral cooldowns so exhausted/429/404 keys are skipped immediately across concurrent requests.
const badUntil = new Map<string, number>();

function keyId(provider: string, key: string): string {
  return provider + ":key:" + createHash("sha256").update(key).digest("hex");
}

function slotId(provider: string, model: string, key: string): string {
  return keyId(provider, key) + ":" + model;
}

function rateId(provider: string, model: string): string {
  // Scope the wait to the configured provider/model, independent of which standby failed.
  return keyId(provider, providerKeys(provider as Provider)[0] ?? "") + ":rate:" + model;
}

function isCooling(provider: string, model: string, key: string): boolean {
  const now = Date.now();
  return (badUntil.get(rateId(provider, model)) ?? 0) > now || (badUntil.get(keyId(provider, key)) ?? 0) > now || (badUntil.get(slotId(provider, model, key)) ?? 0) > now;
}

function markFailure(provider: string, model: string, key: string, status: number, retryAfterHdr: string | null): void {
  const now = Date.now();
  if (status === 401 || status === 403 || status === 402) {
    badUntil.set(keyId(provider, key), now + 10 * 60_000);
    return;
  }
  if (status === 404) {
    badUntil.set(slotId(provider, model, key), now + 15 * 60_000);
    return;
  }
  // A malformed or oversized turn says nothing about the next user's request.
  if (status === 429 || status >= 500) {
    const seconds = Number(retryAfterHdr);
    const delay = seconds > 0 && Number.isFinite(seconds)
      ? seconds * 1000 : Date.parse(retryAfterHdr || "") - now;
    const wait = delay > 0 ? delay : status === 429 ? 45_000 : 12_000;
    const id = status === 429 ? rateId(provider, model) : slotId(provider, model, key);
    badUntil.set(id, Math.max(badUntil.get(id) ?? 0, now + wait));
  }
}

// Comma/newline-separated or numbered variables are ordered replacements for a failed credential.
// Never fan out requests across keys or use a different key to retry a 429.
function providerKeys(provider: Provider): string[] {
  const prefix = provider.toUpperCase();
  const base = prefix + "_API_KEY";
  const names = [base, base + "_FALLBACK"];
  const slots = provider === "groq" ? 5 : provider === "gemini" ? 4 : 0;
  for (let i = 1; i <= slots; i++) {
    names.push(base + "_" + i, base + i, prefix + "_API_" + i + "_KEY", prefix + "_KEY_" + i, prefix + "_KEY" + i,
      prefix + "_API_" + i + "KEY", prefix + "_" + i + "KEY", prefix + "_" + i + "_KEY");
  }
  const keys = new Set<string>();
  for (const name of names) {
    const raw = process.env[name]?.trim();
    if (!raw) continue;
    if (name.endsWith("_FALLBACK") && !keys.size) continue;
    for (const part of raw.split(/[,;\r\n]+/)) {
      const value = part.trim().replace(/^["']|["']$/g, "");
      if (!value || /\s|^(PASTE_|YOUR_)/i.test(value)) continue;
      keys.add(value);
    }
  }
  return [...keys];
}

function providerKey(provider: Provider): string | undefined {
  return providerKeys(provider)[0];
}

export function releaseProviders() {
  return [
    { name: "Gemini", url: completionUrls.gemini, key: providerKey("gemini"), model: process.env.RELEASE_GEMINI_MODEL || "gemini-3.5-flash-lite" },
    { name: "Grok", url: "https://api.x.ai/v1/chat/completions", key: process.env.XAI_API_KEY, model: process.env.RELEASE_GROK_MODEL },
    { name: "Groq", url: completionUrls.groq, key: providerKey("groq"), model: process.env.RELEASE_GROQ_MODEL || "openai/gpt-oss-20b" },
  ];
}

function optionalModel(provider: "cerebras" | "openrouter"): string | undefined {
  const model = process.env[`${provider.toUpperCase()}_MODEL`]?.trim();
  if (!model) return;
  const [id, ...variants] = model.split(":");
  if (!isModelId(id)) return;
  // OpenRouter variants (including :free) must be explicitly selected.
  if (variants.length && (provider !== "openrouter" || !variants.every((v) => /^[a-zA-Z0-9_-]+$/.test(v)))) return;
  return model;
}

/** Report configuration problems without returning credentials or contacting providers. */
export function providerConfigurationIssues(): string[] {
  const issues: string[] = [];
  const source = process.env.KALKI_MODEL_CONFIG_URL?.trim();
  if (source) {
    try {
      manifestUrl(source);
    } catch {
      issues.push("KALKI_MODEL_CONFIG_URL: expected an HTTPS URL without embedded credentials.");
    }
  }
  for (const provider of Object.keys(completionUrls) as Provider[]) {
    const prefix = `${provider.toUpperCase()}_API_KEY`;
    const keys = providerKeys(provider);
    const primary = keys[0];
    if (!primary && (process.env[prefix]?.trim() || provider === "groq" || provider === "gemini")) {
      issues.push(`${prefix}: expected one primary key.`);
    }
    const rawPrimary = process.env[prefix]?.trim();
    const rawFallback = process.env[`${prefix}_FALLBACK`]?.trim();
    if (rawFallback && (!primary || (rawPrimary && rawFallback === rawPrimary))) {
      issues.push(`${prefix}_FALLBACK: expected a distinct secondary key and a valid primary.`);
    }
    if (process.env[`${prefix}S`]?.trim()) {
      issues.push(`${prefix}: remove legacy pooled credentials (${prefix}S).`);
    }
    if (provider === "cerebras" || provider === "openrouter") {
      const setting = `${provider.toUpperCase()}_MODEL`;
      const configured = process.env[setting]?.trim();
      if (configured && !primary && !process.env[prefix]?.trim()) issues.push(`${prefix}: missing primary key for ${setting}.`);
      if ((primary || configured) && !optionalModel(provider)) issues.push(`${setting}: specify one valid model ID.`);
    }
  }
  return issues;
}

export function groqConfigured(): boolean {
  return Boolean(providerKey("groq"));
}

export function geminiApiKeys(): string[] {
  return providerKeys("gemini");
}

export function cloudAiConfigured(): boolean {
  return (
    groqConfigured() ||
    Boolean(providerKey("gemini")) ||
    Boolean(optionalModel("cerebras") && providerKey("cerebras")) ||
    Boolean(optionalModel("openrouter") && providerKey("openrouter")) ||
    Boolean(providerKey("openai"))
  );
}

function availableCandidates(routes: Route[]): Candidate[] {
  return routes.flatMap((route) => {
    const key = providerKeys(route.provider).find(k => !isCooling(route.provider, route.model, k));
    return key ? [{ ...route, key }] : [];
  });
}

function chatCandidates(routes: ModelRoute[], usesTools: boolean, messages: ChatMessage[], supportsGeminiSignatures?: boolean): Candidate[] {
  // Gemini tool traffic remains opt-in for staging until the provider round trip is verified.
  const pendingSteps = messages.slice(messages.findLastIndex((message) => message.role === "user") + 1)
    .filter((message) => message.role === "assistant" && message.tool_calls?.length);
  const canUseGemini = (model: string) => supportsGeminiSignatures && process.env.KALKI_GEMINI_TOOL_FALLBACK === "1" &&
    pendingSteps.every((step) => {
      const call = step.tool_calls?.[0] as GeminiToolCall | undefined;
      return Boolean(call?.geminiThoughtSignature && call.geminiModel === model);
    });
  const ordered: Route[] = routes.filter(({ provider, model }) => !usesTools || provider !== "gemini" || canUseGemini(model));
  const pendingModel = (pendingSteps[0]?.tool_calls?.[0] as GeminiToolCall | undefined)?.geminiModel;
  if (pendingModel) {
    const index = ordered.findIndex((route) => route.provider === "gemini" && route.model === pendingModel);
    if (index > 0) ordered.unshift(...ordered.splice(index, 1));
  }
  const cerebrasModel = optionalModel("cerebras");
  const openrouterModel = optionalModel("openrouter");
  if (cerebrasModel) ordered.push({ provider: "cerebras", model: cerebrasModel });
  if (openrouterModel) ordered.push({ provider: "openrouter", model: openrouterModel });
  if (!ordered.some(({ provider }) => provider === "openai")) {
    ordered.push({ provider: "openai", model: "gpt-4o-mini" });
  }
  return availableCandidates(ordered);
}

async function requestProvider(
  { provider, model, key }: Candidate,
  request: (key: string) => Promise<Response>,
): Promise<{ response: Response; key: string }> {
  const primary = await request(key);
  if (primary.ok) return { response: primary, key };

  const fallback = primary.status >= 500
    ? providerKeys(provider).find(k => k !== key && !isCooling(provider, model, k)) : undefined;
  if (!fallback) {
    markFailure(provider, model, key, primary.status, primary.headers.get("retry-after"));
    await primary.body?.cancel().catch(() => {});
    return { response: primary, key };
  }

  await primary.body?.cancel().catch(() => {});
  markFailure(provider, model, key, primary.status, primary.headers.get("retry-after"));
  const response = await request(fallback);
  if (!response.ok) {
    markFailure(provider, model, fallback, response.status, response.headers.get("retry-after"));
    await response.body?.cancel().catch(() => {});
  }
  return { response, key: fallback };
}

const SAVAGE_GEMINI_SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
] as const;

function isSavagePrompt(messages: ChatMessage[]): boolean {
  return messages.some(
    (m) =>
      m.role === "system" &&
      /personality:\s*savage|badass pro max|mood:\s*aggressive/i.test(m.content),
  );
}

function sanitizeGeminiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitizeGeminiSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === "additionalProperties" || k === "$schema") continue;
    out[k] = sanitizeGeminiSchema(v);
  }
  return out;
}

type GeminiToolCall = {
  function?: { name?: string; arguments?: string };
  geminiThoughtSignature?: string;
  geminiModel?: string;
};

function withoutGeminiMetadata(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => message.tool_calls ? {
    ...message,
    tool_calls: message.tool_calls.map((call) => {
      if (!call || typeof call !== "object") return call;
      const clean = { ...call } as GeminiToolCall;
      delete clean.geminiThoughtSignature;
      delete clean.geminiModel;
      return clean;
    }),
  } : message);
}

function buildGeminiStreamPayload(
  messages: ChatMessage[],
  opts: { maxTokens?: number; tools?: unknown[]; toolChoice?: unknown },
  temp: number,
  thinkingLevel?: "low" | "medium",
  savageMode = false,
): Record<string, unknown> {
  const systemParts: Array<{ text: string }> = [];
  const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];

  for (const m of messages) {
    if (m.role === "system") {
      if (m.content.trim()) systemParts.push({ text: m.content });
      continue;
    }
    if (m.role === "user") {
      contents.push({ role: "user", parts: [{ text: m.content }] });
      continue;
    }
    if (m.role === "assistant") {
      const parts: Array<Record<string, unknown>> = [];
      if (m.content) parts.push({ text: m.content });
      if (Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          const call = tc as GeminiToolCall | null;
          const fn = call?.function;
          if (!fn?.name) continue;
          let args: Record<string, unknown> = {};
          if (typeof fn.arguments === "string" && fn.arguments.trim()) {
            try {
              const parsed = JSON.parse(fn.arguments);
              if (parsed && typeof parsed === "object") args = parsed as Record<string, unknown>;
            } catch {
              // Ignore malformed tool args in history.
            }
          }
          const signature = call?.geminiThoughtSignature;
          parts.push({
            functionCall: { name: fn.name, args },
            ...(typeof signature === "string" && signature ? { thoughtSignature: signature } : {}),
          });
        }
      }
      if (parts.length > 0) contents.push({ role: "model", parts });
      continue;
    }
    if (m.role === "tool") {
      const response = { functionResponse: { name: m.name || "tool", response: { result: m.content } } };
      const previous = contents.at(-1);
      if (previous?.parts.every((part) => "functionResponse" in part)) previous.parts.push(response);
      else contents.push({ role: "user", parts: [response] });
    }
  }

  const generationConfig: Record<string, unknown> = {
    temperature: temp,
    maxOutputTokens: opts.maxTokens ?? 4096,
  };
  if (thinkingLevel) {
    generationConfig.thinkingConfig = { thinkingLevel: thinkingLevel.toUpperCase() };
  }

  const payload: Record<string, unknown> = {
    contents,
    generationConfig,
    ...(savageMode ? { safetySettings: SAVAGE_GEMINI_SAFETY_SETTINGS } : {}),
  };
  if (systemParts.length > 0) {
    payload.systemInstruction = { parts: systemParts };
  }
  if (Array.isArray(opts.tools) && opts.tools.length > 0) {
    const declarations = opts.tools
      .map((t) => {
        const fn = (t as { type?: string; function?: { name?: string; description?: string; parameters?: unknown } })?.function;
        if (!fn?.name) return null;
        return {
          name: fn.name,
          ...(fn.description ? { description: fn.description } : {}),
          ...(fn.parameters ? { parameters: sanitizeGeminiSchema(fn.parameters) } : {}),
        };
      })
      .filter((d): d is NonNullable<typeof d> => d !== null);
    if (declarations.length > 0) {
      payload.tools = [{ functionDeclarations: declarations }];
    }
  }
  return payload;
}

function extractGeminiSseContent(rawEvent: string, model: string, nextToolIndex: () => number): {
  token: string;
  toolCalls: Array<Record<string, unknown>>;
  done: boolean;
  usage?: TokenUsage;
} {
  let token = "";
  const toolCalls: Array<Record<string, unknown>> = [];
  let done = false;
  let usage: TokenUsage | undefined;

  for (const line of rawEvent.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const body = line.slice(5).trim();
    if (!body) continue;
    if (body === "[DONE]") {
      done = true;
      continue;
    }
    try {
      const parsed = JSON.parse(body) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              text?: string;
              thought?: boolean;
              thoughtSignature?: string;
              functionCall?: { name?: string; args?: Record<string, unknown> };
            }>;
          };
          finishReason?: string;
        }>;
        usageMetadata?: { totalTokenCount?: number; promptTokenCount?: number };
      };
      const candidate = parsed.candidates?.[0];
      const parts = candidate?.content?.parts;
      if (Array.isArray(parts)) {
        for (const part of parts) {
          if (!part.thought && typeof part.text === "string" && part.text) token += part.text;
          if (part.functionCall?.name) {
            const index = nextToolIndex();
            toolCalls.push({
              index,
              id: `call_gemini_${crypto.randomUUID()}`,
              type: "function",
              ...(part.thoughtSignature ? { geminiThoughtSignature: part.thoughtSignature, geminiModel: model } : {}),
              function: {
                name: part.functionCall.name,
                arguments: JSON.stringify(part.functionCall.args ?? {}),
              },
            });
          }
        }
      }
      if (candidate?.finishReason) done = true;
      usage = validatedUsage(parsed.usageMetadata?.totalTokenCount, parsed.usageMetadata?.promptTokenCount) ?? usage;
    } catch {
      // Skip malformed chunk.
    }
  }
  return { token, toolCalls, done, usage };
}

function sseLine(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function extractSseContent(rawEvent: string): {
  token: string;
  toolCalls: Array<Record<string, unknown>>;
  done: boolean;
  usage?: TokenUsage;
} {
  let token = "";
  const toolCalls: Array<Record<string, unknown>> = [];
  let done = false;
  let usage: TokenUsage | undefined;
  for (const line of rawEvent.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const body = line.slice(5).trim();
    if (!body) continue;
    if (body === "[DONE]") {
      done = true;
      continue;
    }
    try {
      const parsed = JSON.parse(body) as {
        choices?: Array<{ delta?: { content?: string; tool_calls?: Array<Record<string, unknown>> } }>;
        usage?: { total_tokens?: number; prompt_tokens?: number };
        x_groq?: { usage?: { total_tokens?: number; prompt_tokens?: number } };
      };
      const delta = parsed.choices?.[0]?.delta;
      if (typeof delta?.content === "string" && delta.content) token += delta.content;
      if (Array.isArray(delta?.tool_calls) && delta.tool_calls.length > 0) toolCalls.push(...delta.tool_calls);
      usage = validatedUsage(parsed.usage?.total_tokens, parsed.usage?.prompt_tokens)
        ?? validatedUsage(parsed.x_groq?.usage?.total_tokens, parsed.x_groq?.usage?.prompt_tokens)
        ?? usage;
    } catch {
      // Skip malformed chunk.
    }
  }
  return { token, toolCalls, done, usage };
}

/**
 * Connect to upstream providers in order until one emits content or tool calls, then
 * return a clean SSE ReadableStream for the desktop client.
 */
export async function startCloudChatStream(
  messages: ChatMessage[],
  opts: {
    fast?: boolean;
    maxTokens?: number;
    temperature?: number;
    tools?: unknown[];
    toolChoice?: unknown;
    supportsGeminiSignatures?: boolean;
    onDone?: (tokensUsed: number, costMicroUsd: number) => Promise<void> | void;
    trackModelRefresh?: TrackModelRefresh;
  },
): Promise<{ model: string; stream: ReadableStream<Uint8Array> } | null> {
  const promptChars = messages.reduce((sum, m) => sum + m.content.length, 0);
  const usesTools = Boolean(opts.tools?.length) || messages.some((m) => m.role === "tool" || m.tool_calls?.length);
  // The desktop's fast flag sets the voice timeout and token budget. Route by the work in the turn.
  const fast = !usesTools && promptChars < LONG_CONTEXT_CHARS;
  const config = await getModelConfig(opts.trackModelRefresh);
  const list = chatCandidates(fast ? config.fast : config.reasoning, usesTools, messages, opts.supportsGeminiSignatures);
  if (list.length === 0) return null;

  const temp = typeof opts.temperature === "number" && Number.isFinite(opts.temperature)
    ? Math.min(1.0, Math.max(0.2, opts.temperature))
    : 0.78;
  const savageMode = isSavagePrompt(messages);

  for (const cand of list) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), opts.fast ? 12_000 : 22_000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      const useGeminiNative = cand.provider === "gemini" && (savageMode || usesTools);
      const reqUrl = useGeminiNative
        ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cand.model)}:streamGenerateContent?alt=sse`
        : completionUrls[cand.provider];
      const reqBody: Record<string, unknown> = useGeminiNative
        ? buildGeminiStreamPayload(messages, opts, temp, cand.reasoningEffort, savageMode)
        : {
            model: cand.model,
            messages: withoutGeminiMetadata(messages),
            max_tokens: opts.maxTokens ?? 1024,
            temperature: temp,
            stream: true,
          };
      if (!useGeminiNative) {
        if (cand.reasoningEffort) reqBody.reasoning_effort = cand.reasoningEffort;
        if (Array.isArray(opts.tools) && opts.tools.length > 0) {
          reqBody.tools = opts.tools;
          if (opts.toolChoice !== undefined) reqBody.tool_choice = opts.toolChoice;
        }
      }
      let toolIndex = 0;
      const parseEvent = useGeminiNative
        ? (event: string) => extractGeminiSseContent(event, cand.model, () => toolIndex++)
        : extractSseContent;

      if (cand.provider === "openai" || cand.provider === "openrouter") {
        reqBody.stream_options = { include_usage: true };
      }
      const requestBody = JSON.stringify(reqBody);
      const { response: res, key } = await requestProvider(cand, (key) => {
        const headers = new Headers({ "Content-Type": "application/json" });
        if (useGeminiNative) headers.set("x-goog-api-key", key);
        else headers.set("Authorization", `Bearer ${key}`);
        if (cand.provider === "openrouter") {
          headers.set("HTTP-Referer", "https://www.getkalki.xyz");
          headers.set("X-Title", "KALKI");
        }
        return fetch(reqUrl, { method: "POST", headers, body: requestBody, signal: controller.signal });
      });

      if (!res.ok || !res.body) {
        clearTimeout(timeout);
        continue;
      }

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let firstToken = "";
      const firstTools: Array<Record<string, unknown>> = [];
      let upstreamDone = false;
      let reportedUsage: TokenUsage | undefined;

      // Read until we get real non-whitespace content or tool calls so silent/whitespace completions fail over cleanly.
      while (!firstToken.trim() && firstTools.length === 0 && !upstreamDone) {
        const { value, done } = await reader.read();
        if (done) {
          upstreamDone = true;
          break;
        }
        buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
        let cut: number;
        while ((cut = buffer.indexOf("\n\n")) !== -1) {
          const ev = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const parsed = parseEvent(ev);
          if (parsed.usage) reportedUsage = parsed.usage;
          if (parsed.token) firstToken += parsed.token;
          if (parsed.toolCalls.length > 0) firstTools.push(...parsed.toolCalls);
          if (parsed.done) upstreamDone = true;
        }
      }

      if (!firstToken.trim() && firstTools.length === 0) {
        markFailure(cand.provider, cand.model, key, 502, null);
        clearTimeout(timeout);
        await reader.cancel().catch(() => {});
        const tokens = reportedUsage?.totalTokens ?? 0;
        if (tokens > 0) {
          const cost = tokenCostMicroUsd(cand.provider, cand.model, tokens, reportedUsage?.inputTokens);
          await opts.onDone?.(tokens, cost);
        }
        continue;
      }

      clearTimeout(timeout);
      const activeReader = reader;
      let replyChars = firstToken.length;
      let cancelled = false;

      const stream = new ReadableStream<Uint8Array>({
        async start(streamCtrl) {
          try {
            if (firstTools.length > 0) streamCtrl.enqueue(sseLine({ tool_calls: firstTools }));
            if (firstToken) streamCtrl.enqueue(sseLine({ token: firstToken }));
            if (!upstreamDone) {
              for (;;) {
                let chunkTimer: ReturnType<typeof setTimeout> | undefined;
                const nextChunk = await Promise.race([
                  activeReader.read(),
                  new Promise<never>((_, reject) => {
                    chunkTimer = setTimeout(() => {
                      controller.abort();
                      reject(new Error("Upstream stream idle timeout"));
                    }, 20_000);
                  }),
                ]).finally(() => {
                  if (chunkTimer) clearTimeout(chunkTimer);
                });
                const { value, done } = nextChunk;
                if (done) break;
                buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
                let cut: number;
                while ((cut = buffer.indexOf("\n\n")) !== -1) {
                  const ev = buffer.slice(0, cut);
                  buffer = buffer.slice(cut + 2);
                  const parsed = parseEvent(ev);
                  if (parsed.usage) reportedUsage = parsed.usage;
                  if (parsed.toolCalls.length > 0) {
                    streamCtrl.enqueue(sseLine({ tool_calls: parsed.toolCalls }));
                  }
                  if (parsed.token) {
                    replyChars += parsed.token.length;
                    streamCtrl.enqueue(sseLine({ token: parsed.token }));
                  }
                  if (parsed.done) upstreamDone = true;
                }
              }
            }
            streamCtrl.enqueue(sseLine({ done: true, model: `kalki-cloud (${cand.model})` }));
          } catch (err) {
            if (!cancelled) {
              streamCtrl.enqueue(sseLine({ error: err instanceof Error ? err.message : "Upstream stream interrupted", done: true }));
            }
          } finally {
            const estimatedInput = Math.ceil(requestBody.length / 4);
            const tokens = reportedUsage?.totalTokens ?? estimatedInput + Math.ceil(replyChars / 4);
            const costTokens = reportedUsage?.totalTokens ?? estimatedInput + Math.max(Math.ceil(replyChars / 4), opts.maxTokens ?? 1024);
            const cost = tokenCostMicroUsd(
              cand.provider, cand.model, costTokens, reportedUsage ? reportedUsage.inputTokens : estimatedInput,
            );
            try {
              await opts.onDone?.(tokens, cost);
            } finally {
              if (!cancelled) streamCtrl.close();
            }
          }
        },
        cancel() {
          cancelled = true;
          controller.abort();
          void activeReader.cancel().catch(() => {});
        },
      });

      return { model: `kalki-cloud (${cand.model})`, stream };
    } catch {
      clearTimeout(timeout);
      if (reader) await reader.cancel().catch(() => {});
    }
  }

  return null;
}

function whisperParamsForLanguage(language: string, prompt: string): { lang: string; prompt: string } {
  const raw = language.trim().replace(/_/g, "-").toLowerCase();
  const cleanPrompt = prompt.trim();
  const isDefaultPrompt = !cleanPrompt || cleanPrompt.toLowerCase() === "kalki";

  if (raw === "hi-latn" || raw === "hinglish" || raw === "hi-en" || raw === "hi-rom") {
    return { lang: "", prompt: isDefaultPrompt ? "KALKI, bhai, kya haal hai, scene kya hai, sab set hai." : cleanPrompt };
  }
  if (raw.startsWith("hi")) {
    return { lang: "hi", prompt: isDefaultPrompt ? "कल्कि, नमस्ते, क्या हाल है? सब बढ़िया।" : cleanPrompt };
  }
  if (raw.startsWith("es")) {
    return { lang: "es", prompt: isDefaultPrompt ? "KALKI, hola, ¿qué tal?" : cleanPrompt };
  }
  if (raw.startsWith("fr")) {
    return { lang: "fr", prompt: isDefaultPrompt ? "KALKI, salut, ça va ?" : cleanPrompt };
  }
  if (raw.startsWith("de")) {
    return { lang: "de", prompt: isDefaultPrompt ? "KALKI, hallo, wie geht's?" : cleanPrompt };
  }
  if (raw.startsWith("ja")) {
    return { lang: "ja", prompt: isDefaultPrompt ? "KALKI、こんにちは、調子はどう？" : cleanPrompt };
  }
  if (raw.startsWith("en")) {
    return { lang: "en", prompt: raw === "en-in" && isDefaultPrompt ? "KALKI, yaar, acha, theek hai." : (cleanPrompt || "KALKI") };
  }
  const iso = raw.split("-")[0] ?? "";
  return { lang: /^[a-z]{2,3}$/.test(iso) ? iso : "", prompt: cleanPrompt || "KALKI" };
}

export async function cloudTranscribe(
  wav: Uint8Array, prompt = "KALKI", language = "", trackModelRefresh?: TrackModelRefresh,
): Promise<{ text: string; model: string } | null> {
  const { stt: model } = await getModelConfig(trackModelRefresh);
  const { lang: wLang, prompt: wPrompt } = whisperParamsForLanguage(language, prompt);
  for (const cand of availableCandidates([{ provider: "groq", model }])) {
    try {
      const form = new FormData();
      const copy = new Uint8Array(wav.byteLength);
      copy.set(wav);
      form.append("file", new Blob([copy.buffer], { type: "audio/wav" }), "speech.wav");
      form.append("model", model);
      form.append("response_format", "json");
      form.append("temperature", "0");
      if (wLang) form.append("language", wLang);
      if (wPrompt) form.append("prompt", wPrompt.slice(0, 120));

      const { response: res } = await requestProvider(cand, (key) => fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(30_000),
      }));
      if (!res.ok) continue;
      const data = (await res.json()) as { text?: unknown };
      return { text: typeof data.text === "string" ? data.text.trim() : "", model };
    } catch {
      // Try next key.
    }
  }
  return null;
}

const GROQ_VOICE_BY_EDGE: Record<string, string> = {
  "en-US-AndrewNeural": "troy",
  "en-US-AvaMultilingualNeural": "autumn",
  "en-US-BrianMultilingualNeural": "daniel",
  "en-US-EmmaMultilingualNeural": "hannah",
  "en-US-AriaNeural": "diana",
  "en-IN-NeerjaNeural": "autumn",
  "en-US-SteffanNeural": "troy",
};

// Groq's Orpheus endpoint accepts at most 200 input characters per call.
const ORPHEUS_MAX_CHARS = 200;

function splitCloudSpeechChunks(text: string): string[] {
  const remaining = Array.from(text.trim());
  const segments: string[] = [];
  for (let start = 0; start < remaining.length;) {
    let end = Math.min(start + ORPHEUS_MAX_CHARS, remaining.length);
    if (end < remaining.length) {
      const boundary = remaining.slice(start, end).findLastIndex((char) => /\s/.test(char));
      if (boundary > ORPHEUS_MAX_CHARS / 2) end = start + boundary + 1;
    }
    const part = remaining.slice(start, end).join("").trim();
    if (part) segments.push(part);
    start = end;
  }
  return segments;
}

function concatWavBuffers(parts: ArrayBuffer[]): ArrayBuffer | null {
  const parsed = parts.map((part) => pcmWavInfo(new Uint8Array(part)));
  const first = parsed[0];
  if (!first) return null;
  const chunks: Uint8Array[] = [];
  for (const part of parsed) {
    if (!part || part.channels !== first.channels || part.sampleRate !== first.sampleRate ||
        part.bitsPerSample !== first.bitsPerSample) return null;
    chunks.push(...part.chunks);
  }
  if (parts.length === 1) return parts[0];

  const dataSize = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new ArrayBuffer(44 + dataSize + (dataSize % 2));
  const view = new DataView(out);
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, out.byteLength - 8, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, first.channels, true);
  view.setUint32(24, first.sampleRate, true);
  view.setUint32(28, first.sampleRate * first.frameBytes, true);
  view.setUint16(32, first.frameBytes, true);
  view.setUint16(34, first.bitsPerSample, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, dataSize, true);
  const output = new Uint8Array(out);
  let offset = 44;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function cloudSpeak(
  text: string,
  opts: { voice?: string; persona?: string; language?: string } = {},
): Promise<{ wav: ArrayBuffer | null; costMicroUsd: number }> {
  let costMicroUsd = 0;
  // Groq Orpheus is English-only; avoid garbling Devanagari/Japanese text if non-Latin characters exist.
  if (/[\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) {
    return { wav: null, costMicroUsd };
  }
  const requested = opts.voice?.trim() || "";
  const voice = GROQ_VOICE_BY_EDGE[requested] ?? (opts.persona === "savage" || opts.persona === "calm" ? "daniel" : "troy");
  const model = "canopylabs/orpheus-v1-english";
  const segments = splitCloudSpeechChunks(text);
  if (segments.length === 0) return { wav: null, costMicroUsd };
  const audioParts: ArrayBuffer[] = [];
  const signal = AbortSignal.timeout(22_000);

  for (const segment of segments) {
    let part: ArrayBuffer | null = null;
    for (const cand of availableCandidates([{ provider: "groq", model }])) {
      try {
        const { response: res } = await requestProvider(cand, (key) => fetch("https://api.groq.com/openai/v1/audio/speech", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            voice,
            input: segment,
            response_format: "wav",
          }),
          signal,
        }));
        if (!res.ok) continue;
        // A successful upstream response can be billed even if its body is unusable.
        costMicroUsd += speechCostMicroUsd(segment);
        const wav = await res.arrayBuffer();
        if (pcmWavInfo(new Uint8Array(wav)) !== null) part = wav;
        break;
      } catch {
        // Try next key.
      }
    }
    if (!part) return { wav: null, costMicroUsd };
    audioParts.push(part);
  }
  return { wav: concatWavBuffers(audioParts), costMicroUsd };
}

export async function cloudVision(
  imageBase64: string,
  prompt: string,
  opts: {
    system?: string;
    mimeType?: string;
    jsonMode?: boolean;
    maxTokens?: number;
    trackModelRefresh?: TrackModelRefresh;
    onEmptyUsage?: (tokens: number, costMicroUsd: number) => Promise<void> | void;
  } = {},
): Promise<{ content: string; model: string; totalTokens: number; costMicroUsd: number } | null> {
  const mime = opts.mimeType === "image/png" || opts.mimeType === "image/webp" ? opts.mimeType : "image/jpeg";
  const maxTokens = Math.min(2048, Math.max(128, Math.floor(opts.maxTokens ?? 900)));
  const messages: Array<Record<string, unknown>> = [];
  if (opts.system) {
    messages.push({ role: "system", content: opts.system.slice(0, 4000) });
  }
  messages.push({
    role: "user",
    content: [
      { type: "text", text: prompt.slice(0, 4000) },
      { type: "image_url", image_url: { url: `data:${mime};base64,${imageBase64}` } },
    ],
  });

  const { vision } = await getModelConfig(opts.trackModelRefresh);
  for (const cand of availableCandidates(vision)) {
    try {
      const payload: Record<string, unknown> = {
        model: cand.model,
        messages,
        max_tokens: maxTokens,
        temperature: opts.jsonMode ? 0.15 : 0.35,
      };
      if (cand.reasoningEffort) payload.reasoning_effort = cand.reasoningEffort;
      if (opts.jsonMode) payload.response_format = { type: "json_object" };

      const { response: res } = await requestProvider(cand, (key) => fetch(completionUrls[cand.provider], {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      }));
      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { total_tokens?: number; prompt_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content;
      const usage = validatedUsage(data.usage?.total_tokens, data.usage?.prompt_tokens);
      if (typeof text === "string" && text.trim()) {
        // Budget for image tokens conservatively when an upstream response omits usage.
        const estimatedInput = Math.ceil(((opts.system?.length ?? 0) + prompt.length) / 4) + 1_500;
        const totalTokens = usage?.totalTokens ?? estimatedInput + Math.ceil(text.length / 4);
        return {
          content: text.trim(),
          model: `kalki-cloud (${cand.model})`,
          totalTokens,
          costMicroUsd: tokenCostMicroUsd(
            cand.provider, cand.model, usage?.totalTokens ?? estimatedInput + maxTokens,
            usage?.totalTokens === undefined ? estimatedInput : usage.inputTokens,
          ),
        };
      }
      if (usage) {
        await opts.onEmptyUsage?.(
          usage.totalTokens, tokenCostMicroUsd(cand.provider, cand.model, usage.totalTokens, usage.inputTokens),
        );
      }
    } catch {
      // Try next vision candidate.
    }
  }
  return null;
}
