import { desktopUser } from "@/lib/desktopAuth";
import { cloudSpeak, groqKeys } from "@/lib/cloudAi";
import { consumeQuota, refundQuota, todayKey } from "@/lib/quota";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });

  const limited = await rateLimit(request, "ai_tts", 20, 60_000, userId);
  if (limited) return limited;

  if (groqKeys().length === 0) {
    return Response.json(
      { error: "Hosted voice isn't configured on the server yet.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  let body: { text?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim().slice(0, 1500) : "";
  if (!text) return Response.json({ error: "text is required." }, { status: 400 });

  const day = todayKey();
  let quota: Awaited<ReturnType<typeof consumeQuota>>;
  try {
    quota = await consumeQuota(userId, "voice");
  } catch (err) {
    console.error("tts quota lookup failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Quota service is temporarily unavailable." }, { status: 503 });
  }
  if (!quota.ok) {
    return Response.json(
      {
        error: `You've reached today's free voice limit (${quota.quota.voiceLimit} turns).`,
        code: "QUOTA_EXCEEDED",
        quota: quota.quota,
      },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const wav = await cloudSpeak(text);
  if (!wav) {
    await refundQuota(userId, "voice", day);
    return Response.json(
      { error: "Hosted voice is unavailable right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    {
      ok: true,
      audio: Buffer.from(wav).toString("base64"),
      mime: "audio/wav",
      provider: "kalki-cloud",
      quota: quota.quota,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
