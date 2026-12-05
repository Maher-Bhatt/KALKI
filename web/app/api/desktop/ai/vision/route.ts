import { desktopUser } from "@/lib/desktopAuth";
import { cloudAiConfigured, cloudVision } from "@/lib/cloudAi";
import { consumeQuota, recordTokens, refundQuota, todayKey } from "@/lib/quota";
import { planOf } from "@/lib/plans";
import { rateLimit } from "@/lib/rateLimit";

const MAX_IMAGE_B64_CHARS = 8_000_000;

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const plan = await planOf(userId);

  const limited = await rateLimit(request, "ai_vision", 20, 60_000, userId);
  if (limited) return limited;

  if (!cloudAiConfigured()) {
    return Response.json(
      { error: "KALKI Cloud AI isn't configured on the server yet.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  let body: {
    image?: unknown;
    prompt?: unknown;
    system?: unknown;
    mimeType?: unknown;
    jsonMode?: unknown;
    maxTokens?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  let image = typeof body.image === "string" ? body.image.trim() : "";
  let inferredMime = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";
  const dataUrlMatch = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i.exec(image);
  if (dataUrlMatch) {
    inferredMime = dataUrlMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : dataUrlMatch[1].toLowerCase();
    image = dataUrlMatch[2];
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!image || image.length > MAX_IMAGE_B64_CHARS || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return Response.json({ error: "Valid base64 image is required." }, { status: 400 });
  }
  if (!prompt) {
    return Response.json({ error: "prompt is required." }, { status: 400 });
  }

  const day = todayKey();
  let quota: Awaited<ReturnType<typeof consumeQuota>>;
  try {
    quota = await consumeQuota(userId, "chat", plan);
  } catch (err) {
    console.error("vision quota lookup failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Quota service is temporarily unavailable." }, { status: 503 });
  }
  if (!quota.ok) {
    return Response.json(
      {
        error: `You've reached today's ${plan === "pro" ? "Pro" : "free"} limit (${quota.quota.messagesLimit} messages). Add your own Gemini or Groq key in Settings, or come back tomorrow.`,
        code: "QUOTA_EXCEEDED",
        quota: quota.quota,
      },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await cloudVision(image, prompt, {
    system: typeof body.system === "string" ? body.system : undefined,
    mimeType: inferredMime,
    jsonMode: body.jsonMode === true,
    maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : 900,
  });

  if (!result) {
    await refundQuota(userId, "chat", day);
    return Response.json({ error: "Vision models are temporarily busy." }, { status: 502 });
  }

  const estTokens = result.totalTokens ?? Math.ceil((prompt.length + result.content.length) / 4 + 258);
  await recordTokens(userId, estTokens, day);
  return Response.json({ content: result.content, model: result.model });
}
