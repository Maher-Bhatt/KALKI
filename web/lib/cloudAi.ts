import "server-only";

/**
 * Hosted AI calls (chat, Whisper STT, and TTS fallback) using server-held keys.
 * Supports comma-separated key lists and falls back from Groq to Gemini Flash.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: unknown[];
  tool_call_id?: string;
  name?: string;
}

interface Candidate {
  provider: "groq" | "gemini" | "cerebras" | "openrouter" | "openai";
  url: string;
  model: string;
  key: string;
  disableThinking?: boolean;
  extraHeaders?: Record<string, string>;
}

// Per-worker ephemeral cooldowns so exhausted/429/404 keys are skipped immediately across concurrent requests.
const badUntil = new Map<string, number>();
let rrOffset = 0;

function keyId(provider: string, key: string): string {
  return `${provider}:key:${key.slice(-8)}`;
}

function slotId(provider: string, model: string, key: string): string {
  return `${provider}:${model}:${key.slice(-8)}`;
}

function isCooling(provider: string, model: string, key: string): boolean {
  const now = Date.now();
  return (badUntil.get(keyId(provider, key)) ?? 0) > now || (badUntil.get(slotId(provider, model, key)) ?? 0) > now;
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
  if (status === 400) {
    // Model rejected schema/tools (e.g., 8B tool_use_failed); cool down this model slot briefly so failover picks the next one cleanly.
    badUntil.set(slotId(provider, model, key), now + 60_000);
    return;
  }
  if (status === 429 || status >= 500) {
    const retrySec = Number(retryAfterHdr);
    const ms = Number.isFinite(retrySec) && retrySec > 0 ? Math.min(120_000, retrySec * 1000) : status === 429 ? 45_000 : 12_000;
    badUntil.set(slotId(provider, model, key), now + ms);
  }
}

function parseKeys(...rawValues: Array<string | undefined>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawValues) {
    if (!raw) continue;
    for (const part of raw.split(/[,;\r\n]+/)) {
      const k = part.trim();
      if (!k || /^(PASTE_|YOUR_)/i.test(k) || seen.has(k)) continue;
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

/**
 * Every key for a provider: NAME_API_KEYS (comma-separated), NAME_API_KEY, and numbered
 * NAME_API_KEY_1 ... NAME_API_KEY_20 (one Vercel variable per key). Duplicates count once.
 * Keys take turns, and one that hits a rate limit rests while the others carry on.
 */
function providerKeys(name: string): string[] {
  const numbered: Array<string | undefined> = [];
  for (let i = 1; i <= 20; i++) numbered.push(process.env[`${name}_API_KEY_${i}`]);
  return parseKeys(process.env[`${name}_API_KEYS`], process.env[`${name}_API_KEY`], ...numbered);
}

function rotated<T>(items: T[]): T[] {
  if (items.length <= 1) return items;
  const start = rrOffset++ % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}

export function groqKeys(): string[] {
  return providerKeys("GROQ");
}

export function geminiKeys(): string[] {
  return providerKeys("GEMINI");
}

export function cerebrasKeys(): string[] {
  return providerKeys("CEREBRAS");
}

export function openrouterKeys(): string[] {
  return providerKeys("OPENROUTER");
}

export function openaiKeys(): string[] {
  return parseKeys(process.env.OPENAI_API_KEYS, process.env.OPENAI_API_KEY);
}

export function cloudAiConfigured(): boolean {
  return (
    groqKeys().length > 0 ||
    geminiKeys().length > 0 ||
    cerebrasKeys().length > 0 ||
    openrouterKeys().length > 0 ||
    openaiKeys().length > 0
  );
}

function candidates(fast: boolean, hasTools = false): Candidate[] {
  const out: Candidate[] = [];
  // Tool-calling & multi-turn conversations choke small 8B models quickly; keep 70B/20B ahead whenever tools are active.
  const groqModels = fast
    ? (hasTools
        ? ["llama-3.3-70b-versatile", "openai/gpt-oss-20b", "qwen/qwen3-32b", "llama-3.1-8b-instant"]
        : ["llama-3.1-8b-instant", "llama-3.3-70b-versatile", "openai/gpt-oss-20b", "qwen/qwen3-32b"])
    : ["llama-3.3-70b-versatile", "qwen/qwen3-32b", "openai/gpt-oss-120b", "llama-3.1-8b-instant"];
  const rGroq = rotated(groqKeys());
  for (const model of groqModels) {
    for (const key of rGroq) {
      if (isCooling("groq", model, key)) continue;
      out.push({
        provider: "groq",
        url: "https://api.groq.com/openai/v1/chat/completions",
        model,
        key,
        disableThinking: fast && model.includes("qwen"),
      });
    }
  }

  const cerebrasModels = fast && !hasTools ? ["llama3.1-8b", "llama-3.3-70b"] : ["llama-3.3-70b", "llama3.1-8b"];
  const rCerebras = rotated(cerebrasKeys());
  for (const model of cerebrasModels) {
    for (const key of rCerebras) {
      if (isCooling("cerebras", model, key)) continue;
      out.push({
        provider: "cerebras",
        url: "https://api.cerebras.ai/v1/chat/completions",
        model,
        key,
      });
    }
  }

  const rGemini = rotated(geminiKeys());
  for (const model of ["gemini-2.5-flash", "gemini-2.5-flash-lite"]) {
    for (const key of rGemini) {
      if (isCooling("gemini", model, key)) continue;
      out.push({
        provider: "gemini",
        url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        model,
        key,
        disableThinking: fast,
      });
    }
  }

  const customOr = process.env.OPENROUTER_MODEL?.trim();
  const orModels = customOr
    ? [customOr, "meta-llama/llama-3.3-70b-instruct:free"]
    : ["meta-llama/llama-3.3-70b-instruct:free", "google/gemini-2.0-flash-exp:free"];
  const rOr = rotated(openrouterKeys());
  for (const model of orModels) {
    for (const key of rOr) {
      if (isCooling("openrouter", model, key)) continue;
      out.push({
        provider: "openrouter",
        url: "https://openrouter.ai/api/v1/chat/completions",
        model,
        key,
        extraHeaders: { "HTTP-Referer": "https://www.getkalki.xyz", "X-Title": "KALKI" },
      });
    }
  }

  for (const key of rotated(openaiKeys())) {
    if (isCooling("openai", "gpt-4o-mini", key)) continue;
    out.push({
      provider: "openai",
      url: "https://api.openai.com/v1/chat/completions",
      model: "gpt-4o-mini",
      key,
    });
  }
  return out;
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

function buildGeminiStreamPayload(
  messages: ChatMessage[],
  opts: { maxTokens?: number; tools?: unknown[]; toolChoice?: unknown },
  temp: number,
  disableThinking: boolean,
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
          const fn = (tc as { function?: { name?: string; arguments?: string } })?.function;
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
          parts.push({ functionCall: { name: fn.name, args } });
        }
      }
      if (parts.length > 0) contents.push({ role: "model", parts });
      continue;
    }
    if (m.role === "tool") {
      contents.push({
        role: "user",
        parts: [
          {
            functionResponse: {
              name: m.name || "tool",
              response: { result: m.content },
            },
          },
        ],
      });
    }
  }

  const generationConfig: Record<string, unknown> = {
    temperature: temp,
    maxOutputTokens: opts.maxTokens ?? 1024,
  };
  if (disableThinking) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const payload: Record<string, unknown> = {
    contents,
    generationConfig,
    safetySettings: SAVAGE_GEMINI_SAFETY_SETTINGS,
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

function extractGeminiSseContent(rawEvent: string): {
  token: string;
  toolCalls: Array<Record<string, unknown>>;
  done: boolean;
  totalTokens?: number;
} {
  let token = "";
  const toolCalls: Array<Record<string, unknown>> = [];
  let done = false;
  let totalTokens: number | undefined;
  let toolIdx = 0;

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
              functionCall?: { name?: string; args?: Record<string, unknown> };
            }>;
          };
          finishReason?: string;
        }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const candidate = parsed.candidates?.[0];
      const parts = candidate?.content?.parts;
      if (Array.isArray(parts)) {
        for (const part of parts) {
          if (typeof part.text === "string" && part.text) token += part.text;
          if (part.functionCall?.name) {
            toolCalls.push({
              index: toolIdx++,
              id: `call_gemini_${Date.now()}_${toolIdx}`,
              type: "function",
              function: {
                name: part.functionCall.name,
                arguments: JSON.stringify(part.functionCall.args ?? {}),
              },
            });
          }
        }
      }
      if (candidate?.finishReason) done = true;
      if (typeof parsed.usageMetadata?.totalTokenCount === "number") {
        totalTokens = parsed.usageMetadata.totalTokenCount;
      }
    } catch {
      // Skip malformed chunk.
    }
  }
  return { token, toolCalls, done, totalTokens };
}

function sseLine(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function extractSseContent(rawEvent: string): {
  token: string;
  toolCalls: Array<Record<string, unknown>>;
  done: boolean;
  totalTokens?: number;
} {
  let token = "";
  const toolCalls: Array<Record<string, unknown>> = [];
  let done = false;
  let totalTokens: number | undefined;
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
        usage?: { total_tokens?: number };
      };
      const delta = parsed.choices?.[0]?.delta;
      if (typeof delta?.content === "string" && delta.content) token += delta.content;
      if (Array.isArray(delta?.tool_calls) && delta.tool_calls.length > 0) toolCalls.push(...delta.tool_calls);
      if (typeof parsed.usage?.total_tokens === "number") totalTokens = parsed.usage.total_tokens;
    } catch {
      // Skip malformed chunk.
    }
  }
  return { token, toolCalls, done, totalTokens };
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
    onDone?: (tokensUsed: number) => Promise<void> | void;
  },
): Promise<{ model: string; stream: ReadableStream<Uint8Array> } | null> {
  const hasTools = Array.isArray(opts.tools) && opts.tools.length > 0;
  const list = candidates(!!opts.fast, hasTools);
  if (list.length === 0) return null;

  const promptChars = messages.reduce((sum, m) => sum + m.content.length, 0);
  const temp = typeof opts.temperature === "number" && Number.isFinite(opts.temperature)
    ? Math.min(1.0, Math.max(0.2, opts.temperature))
    : 0.78;
  const savageMode = isSavagePrompt(messages);

  for (const cand of list) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), opts.fast ? 12_000 : 22_000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      const useGeminiNative = cand.provider === "gemini" && savageMode;
      const reqUrl = useGeminiNative
        ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cand.model)}:streamGenerateContent?alt=sse`
        : cand.url;
      const reqHeaders: Record<string, string> = useGeminiNative
        ? {
            "Content-Type": "application/json",
            "x-goog-api-key": cand.key,
          }
        : {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cand.key}`,
            ...(cand.extraHeaders ?? {}),
          };
      const reqBody: Record<string, unknown> = useGeminiNative
        ? buildGeminiStreamPayload(messages, opts, temp, !!cand.disableThinking)
        : {
            model: cand.model,
            messages,
            max_tokens: opts.maxTokens ?? 1024,
            temperature: temp,
            stream: true,
          };
      if (!useGeminiNative) {
        if (cand.disableThinking) reqBody.reasoning_effort = "none";
        if (Array.isArray(opts.tools) && opts.tools.length > 0) {
          reqBody.tools = opts.tools;
          if (opts.toolChoice !== undefined) reqBody.tool_choice = opts.toolChoice;
        }
      }
      const parseEvent = useGeminiNative ? extractGeminiSseContent : extractSseContent;

      const res = await fetch(reqUrl, {
        method: "POST",
        headers: reqHeaders,
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        markFailure(cand.provider, cand.model, cand.key, res.status, res.headers.get("retry-after"));
        clearTimeout(timeout);
        continue;
      }

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let firstToken = "";
      const firstTools: Array<Record<string, unknown>> = [];
      let upstreamDone = false;
      let reportedTokens: number | undefined;

      // Read until we get real non-whitespace content or tool calls so silent/whitespace completions fail over cleanly.
      while (!firstToken.trim() && firstTools.length === 0 && !upstreamDone) {
        const { value, done } = await reader.read();
        if (done) {
          upstreamDone = true;
          break;
        }
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let cut: number;
        while ((cut = buffer.indexOf("\n\n")) !== -1) {
          const ev = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const parsed = parseEvent(ev);
          if (parsed.totalTokens !== undefined) reportedTokens = parsed.totalTokens;
          if (parsed.token) firstToken += parsed.token;
          if (parsed.toolCalls.length > 0) firstTools.push(...parsed.toolCalls);
          if (parsed.done) upstreamDone = true;
        }
      }

      if (!firstToken.trim() && firstTools.length === 0) {
        markFailure(cand.provider, cand.model, cand.key, 502, null);
        clearTimeout(timeout);
        await reader.cancel().catch(() => {});
        continue;
      }

      clearTimeout(timeout);
      const activeReader = reader;
      let replyChars = firstToken.length;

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
                buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
                let cut: number;
                while ((cut = buffer.indexOf("\n\n")) !== -1) {
                  const ev = buffer.slice(0, cut);
                  buffer = buffer.slice(cut + 2);
                  const parsed = parseEvent(ev);
                  if (parsed.totalTokens !== undefined) reportedTokens = parsed.totalTokens;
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
            streamCtrl.close();
          } catch (err) {
            streamCtrl.enqueue(sseLine({ error: err instanceof Error ? err.message : "Upstream stream interrupted", done: true }));
            streamCtrl.close();
          } finally {
            const estTokens = reportedTokens ?? Math.ceil((promptChars + replyChars) / 4);
            await opts.onDone?.(estTokens);
          }
        },
        cancel() {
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

export async function cloudTranscribe(wav: Uint8Array, prompt = "KALKI", language = ""): Promise<string | null> {
  const keys = rotated(groqKeys());
  const { lang: wLang, prompt: wPrompt } = whisperParamsForLanguage(language, prompt);
  for (const key of keys) {
    if (isCooling("groq", "whisper-large-v3-turbo", key)) continue;
    try {
      const form = new FormData();
      const copy = new Uint8Array(wav.byteLength);
      copy.set(wav);
      form.append("file", new Blob([copy.buffer], { type: "audio/wav" }), "speech.wav");
      form.append("model", "whisper-large-v3-turbo");
      form.append("response_format", "json");
      form.append("temperature", "0");
      if (wLang) form.append("language", wLang);
      if (wPrompt) form.append("prompt", wPrompt.slice(0, 120));

      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        markFailure("groq", "whisper-large-v3-turbo", key, res.status, res.headers.get("retry-after"));
        continue;
      }
      const data = (await res.json()) as { text?: unknown };
      return typeof data.text === "string" ? data.text.trim() : "";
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

export async function cloudSpeak(
  text: string,
  opts: { voice?: string; persona?: string; language?: string } = {},
): Promise<ArrayBuffer | null> {
  // Groq Orpheus is English-only; avoid garbling Devanagari/Japanese text if non-Latin characters exist.
  if (/[\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) {
    return null;
  }
  const requested = opts.voice?.trim() || "";
  const voice = GROQ_VOICE_BY_EDGE[requested] ?? (opts.persona === "savage" || opts.persona === "calm" ? "daniel" : "troy");
  const keys = rotated(groqKeys());
  for (const key of keys) {
    if (isCooling("groq", "canopylabs/orpheus-v1-english", key)) continue;
    try {
      const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "canopylabs/orpheus-v1-english",
          voice,
          input: text,
          response_format: "wav",
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        markFailure("groq", "canopylabs/orpheus-v1-english", key, res.status, res.headers.get("retry-after"));
        continue;
      }
      return await res.arrayBuffer();
    } catch {
      // Try next key.
    }
  }
  return null;
}

export async function cloudVision(
  imageBase64: string,
  prompt: string,
  opts: { system?: string; mimeType?: string; jsonMode?: boolean; maxTokens?: number } = {},
): Promise<{ content: string; model: string; totalTokens?: number } | null> {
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

  const visionCandidates: Candidate[] = [];
  for (const key of rotated(geminiKeys())) {
    if (isCooling("gemini", "gemini-2.5-flash", key)) continue;
    visionCandidates.push({
      provider: "gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      model: "gemini-2.5-flash",
      key,
      disableThinking: true,
    });
  }
  for (const key of rotated(groqKeys())) {
    for (const vm of ["meta-llama/llama-4-scout-17b-16e-instruct", "meta-llama/llama-4-maverick-17b-128e-instruct"]) {
      if (isCooling("groq", vm, key)) continue;
      visionCandidates.push({
        provider: "groq",
        url: "https://api.groq.com/openai/v1/chat/completions",
        model: vm,
        key,
      });
    }
  }
  for (const key of rotated(openaiKeys())) {
    if (isCooling("openai", "gpt-4o-mini", key)) continue;
    visionCandidates.push({
      provider: "openai",
      url: "https://api.openai.com/v1/chat/completions",
      model: "gpt-4o-mini",
      key,
    });
  }

  for (const cand of visionCandidates) {
    try {
      const payload: Record<string, unknown> = {
        model: cand.model,
        messages,
        max_tokens: maxTokens,
        temperature: opts.jsonMode ? 0.15 : 0.35,
      };
      if (cand.disableThinking) payload.reasoning_effort = "none";
      if (opts.jsonMode) payload.response_format = { type: "json_object" };

      const res = await fetch(cand.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cand.key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        markFailure(cand.provider, cand.model, cand.key, res.status, res.headers.get("retry-after"));
        continue;
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { total_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content;
      if (typeof text === "string" && text.trim()) {
        return {
          content: text.trim(),
          model: `kalki-cloud (${cand.model})`,
          totalTokens: typeof data.usage?.total_tokens === "number" ? data.usage.total_tokens : undefined,
        };
      }
    } catch {
      // Try next vision candidate.
    }
  }
  return null;
}
