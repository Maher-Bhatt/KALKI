import { desktopUser } from "@/lib/desktopAuth";
import { cloudAiConfigured, startCloudChatStream, type ChatMessage } from "@/lib/cloudAi";
import { consumeQuota, recordTokens, refundQuota, todayKey } from "@/lib/quota";
import { rateLimit } from "@/lib/rateLimit";

const MAX_MESSAGES = 40;
const MAX_TOTAL_CHARS = 48_000;
const ROLES = new Set(["system", "user", "assistant"]);

function parseMessages(raw: unknown): ChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return null;
  let total = 0;
  const out: ChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if (typeof role !== "string" || !ROLES.has(role) || typeof content !== "string") return null;
    const trimmed = content.slice(0, 16_000);
    total += trimmed.length;
    if (total > MAX_TOTAL_CHARS) return null;
    out.push({ role: role as ChatMessage["role"], content: trimmed });
  }
  return out;
}

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });

  const limited = await rateLimit(request, "ai_chat", 30, 60_000, userId);
  if (limited) return limited;

  if (!cloudAiConfigured()) {
    return Response.json(
      { error: "KALKI Cloud AI isn't configured on the server yet.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  let body: { messages?: unknown; fast?: unknown; maxTokens?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  const messages = parseMessages(body.messages);
  if (!messages) {
    return Response.json({ error: "Valid messages are required." }, { status: 400 });
  }

  const day = todayKey();
  const quota = await consumeQuota(userId, "chat");
  if (!quota.ok) {
    return Response.json(
      {
        error: `You've reached today's free limit (${quota.quota.messagesLimit} messages). Add your own Groq or Gemini key in Settings, or come back tomorrow.`,
        code: "QUOTA_EXCEEDED",
        quota: quota.quota,
      },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const maxTokens =
    typeof body.maxTokens === "number" && Number.isFinite(body.maxTokens)
      ? Math.min(2048, Math.max(64, Math.floor(body.maxTokens)))
      : 1024;

  const started = await startCloudChatStream(messages, {
    fast: body.fast === true,
    maxTokens,
    onDone: (tokens) => recordTokens(userId, tokens, day),
  });

  if (!started) {
    await refundQuota(userId, "chat", day);
    return Response.json(
      { error: "KALKI Cloud is busy right now. Please try again in a moment." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return new Response(started.stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache",
    },
  });
}
