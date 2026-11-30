import "server-only";

/**
 * Hosted AI calls (chat, Whisper STT, and TTS fallback) using server-held keys.
 * Supports comma-separated key lists and falls back from Groq to Gemini Flash.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface Candidate {
  provider: "groq" | "gemini";
  url: string;
  model: string;
  key: string;
}

function parseKeys(...rawValues: Array<string | undefined>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawValues) {
    if (!raw) continue;
    for (const part of raw.split(",")) {
      const k = part.trim();
      if (!k || /^(PASTE_|YOUR_)/i.test(k) || seen.has(k)) continue;
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

export function groqKeys(): string[] {
  return parseKeys(process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY);
}

export function geminiKeys(): string[] {
  return parseKeys(process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY);
}

export function cloudAiConfigured(): boolean {
  return groqKeys().length > 0 || geminiKeys().length > 0;
}

function candidates(fast: boolean): Candidate[] {
  const out: Candidate[] = [];
  const groqModel = fast ? "llama-3.1-8b-instant" : "llama-3.3-70b-versatile";
  for (const key of groqKeys()) {
    out.push({
      provider: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: groqModel,
      key,
    });
  }
  for (const key of geminiKeys()) {
    out.push({
      provider: "gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      model: "gemini-2.5-flash",
      key,
    });
  }
  return out;
}

function sseLine(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function extractSseContent(rawEvent: string): { token: string; done: boolean; totalTokens?: number } {
  let token = "";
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
        choices?: Array<{ delta?: { content?: string } }>;
        usage?: { total_tokens?: number };
      };
      const delta = parsed.choices?.[0]?.delta?.content;
      if (typeof delta === "string" && delta) token += delta;
      if (typeof parsed.usage?.total_tokens === "number") totalTokens = parsed.usage.total_tokens;
    } catch {
      // Skip malformed chunk.
    }
  }
  return { token, done, totalTokens };
}

/**
 * Connect to upstream providers in order until one emits at least one token, then
 * return a clean SSE ReadableStream for the desktop client.
 */
export async function startCloudChatStream(
  messages: ChatMessage[],
  opts: { fast?: boolean; maxTokens?: number; onDone?: (tokensUsed: number) => Promise<void> | void },
): Promise<{ model: string; stream: ReadableStream<Uint8Array> } | null> {
  const list = candidates(!!opts.fast);
  if (list.length === 0) return null;

  const promptChars = messages.reduce((sum, m) => sum + m.content.length, 0);

  for (const cand of list) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      const res = await fetch(cand.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cand.key}`,
        },
        body: JSON.stringify({
          model: cand.model,
          messages,
          max_tokens: opts.maxTokens ?? 1024,
          temperature: 0.7,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        clearTimeout(timeout);
        continue;
      }

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let firstToken = "";
      let upstreamDone = false;
      let reportedTokens: number | undefined;

      // Read until we get our first real token so provider failovers stay invisible.
      while (!firstToken && !upstreamDone) {
        const { value, done } = await reader.read();
        if (done) {
          upstreamDone = true;
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        let cut: number;
        while ((cut = buffer.indexOf("\n\n")) !== -1) {
          const ev = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const parsed = extractSseContent(ev);
          if (parsed.totalTokens !== undefined) reportedTokens = parsed.totalTokens;
          if (parsed.token) firstToken += parsed.token;
          if (parsed.done) upstreamDone = true;
        }
      }

      if (!firstToken) {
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
            streamCtrl.enqueue(sseLine({ token: firstToken }));
            if (!upstreamDone) {
              for (;;) {
                const { value, done } = await activeReader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                let cut: number;
                while ((cut = buffer.indexOf("\n\n")) !== -1) {
                  const ev = buffer.slice(0, cut);
                  buffer = buffer.slice(cut + 2);
                  const parsed = extractSseContent(ev);
                  if (parsed.totalTokens !== undefined) reportedTokens = parsed.totalTokens;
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
          } catch {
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

export async function cloudTranscribe(wav: Uint8Array, prompt = "KALKI"): Promise<string | null> {
  const keys = groqKeys();
  for (const key of keys) {
    try {
      const form = new FormData();
      const copy = new Uint8Array(wav.byteLength);
      copy.set(wav);
      form.append("file", new Blob([copy.buffer], { type: "audio/wav" }), "speech.wav");
      form.append("model", "whisper-large-v3-turbo");
      form.append("response_format", "json");
      form.append("temperature", "0");
      if (prompt) form.append("prompt", prompt.slice(0, 120));

      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { text?: unknown };
      return typeof data.text === "string" ? data.text.trim() : "";
    } catch {
      // Try next key.
    }
  }
  return null;
}

export async function cloudSpeak(text: string): Promise<ArrayBuffer | null> {
  const keys = groqKeys();
  for (const key of keys) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "canopylabs/orpheus-v1-english",
          voice: "troy",
          input: text,
          response_format: "wav",
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) continue;
      return await res.arrayBuffer();
    } catch {
      // Try next key.
    }
  }
  return null;
}
