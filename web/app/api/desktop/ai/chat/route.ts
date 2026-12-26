import { after } from "next/server";
import { desktopUser } from "@/lib/desktopAuth";
import { cloudAiConfigured, startCloudChatStream, type ChatMessage } from "@/lib/cloudAi";
import { consumeQuota, getQuota, quotaDenialMessage, recordTokens, refundQuota, todayKey } from "@/lib/quota";
import { dailyToolContinuationLimit, isValidToolContinuationMessages } from "@/lib/chatQuota";
import { limitMessage, planOf } from "@/lib/plans";
import { rateLimit } from "@/lib/rateLimit";

const MAX_MESSAGES = 40;
const MAX_TOTAL_CHARS = 48_000;
const ROLES = new Set(["system", "user", "assistant", "tool"]);

function parseMessages(raw: unknown): ChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return null;
  let total = 0;
  const out: ChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const msgObj = item as {
      role?: unknown;
      content?: unknown;
      tool_calls?: unknown;
      tool_call_id?: unknown;
      name?: unknown;
    };
    const role = msgObj.role;
    const content = typeof msgObj.content === "string" ? msgObj.content : "";
    if (typeof role !== "string" || !ROLES.has(role)) return null;
    if (typeof msgObj.content !== "string" && !Array.isArray(msgObj.tool_calls)) return null;
    const trimmed = content.slice(0, 16_000);
    total += trimmed.length;
    if (total > MAX_TOTAL_CHARS) return null;
    const entry: ChatMessage = { role: role as ChatMessage["role"], content: trimmed };
    if (Array.isArray(msgObj.tool_calls)) entry.tool_calls = msgObj.tool_calls.slice(0, 16);
    if (typeof msgObj.tool_call_id === "string") entry.tool_call_id = msgObj.tool_call_id.slice(0, 128);
    if (typeof msgObj.name === "string") entry.name = msgObj.name.slice(0, 64);
    out.push(entry);
  }
  return out;
}

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const plan = await planOf(userId);

  const limited = await rateLimit(request, "ai_chat", 60, 60_000, userId);
  if (limited) return limited;

  if (!cloudAiConfigured()) {
    return Response.json(
      { error: "KALKI Cloud AI isn't configured on the server yet.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  let body: { messages?: unknown; fast?: unknown; maxTokens?: unknown; temperature?: unknown; tools?: unknown; tool_choice?: unknown; toolContinuation?: unknown; supportsGeminiSignatures?: unknown };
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
  const isToolContinuation = body.toolContinuation === true && isValidToolContinuationMessages(messages);
  try {
    if (isToolContinuation) {
      const q = await getQuota(userId, plan, day);
      if (q.tokensUsed >= q.tokensLimit || q.costMicroUsd >= q.costLimitMicroUsd) {
        return Response.json(
          {
            error: quotaDenialMessage(q),
            code: "QUOTA_EXCEEDED",
            quota: q,
          },
          { status: 429, headers: { "Cache-Control": "no-store" } },
        );
      }
      const contLimit = dailyToolContinuationLimit(q.messagesLimit);
      const contLimited = await rateLimit(request, `ai_tool_cont:${day}`, contLimit, 24 * 60 * 60_000, userId);
      if (contLimited) {
        return Response.json(
          {
            error: limitMessage(plan, contLimit, "tool continuations"),
            code: "QUOTA_EXCEEDED",
            quota: q,
          },
          { status: 429, headers: { "Cache-Control": "no-store" } },
        );
      }
    } else {
      const quota = await consumeQuota(userId, "chat", plan, day);
      if (!quota.ok) {
        return Response.json(
          {
            error: quotaDenialMessage(quota.quota),
            code: "QUOTA_EXCEEDED",
            quota: quota.quota,
          },
          { status: 429, headers: { "Cache-Control": "no-store" } },
        );
      }
    }
  } catch (err) {
    console.error("chat quota lookup failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Quota service is temporarily unavailable." }, { status: 503 });
  }

  const maxTokens =
    typeof body.maxTokens === "number" && Number.isFinite(body.maxTokens)
      ? Math.min(4096, Math.max(64, Math.floor(body.maxTokens)))
      : (body.fast === true ? 2048 : 4096);
  const tools = Array.isArray(body.tools) ? body.tools.slice(0, 32) : undefined;

  const temperature =
    typeof body.temperature === "number" && Number.isFinite(body.temperature)
      ? Math.min(1.0, Math.max(0.2, body.temperature))
      : undefined;

  const started = await startCloudChatStream(messages, {
    fast: body.fast === true,
    maxTokens,
    temperature,
    tools,
    supportsGeminiSignatures: body.supportsGeminiSignatures === true,
    toolChoice: tools ? (body.tool_choice ?? "auto") : undefined,
    onDone: (tokens, cost) => recordTokens(userId, tokens, day, cost),
    trackModelRefresh: after,
  });

  if (!started) {
    if (!isToolContinuation) await refundQuota(userId, "chat", day);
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
