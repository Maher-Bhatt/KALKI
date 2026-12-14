import { desktopUser } from "@/lib/desktopAuth";
import { cloudSpeak, groqConfigured } from "@/lib/cloudAi";
import { speechCostMicroUsd } from "@/lib/cloudCost";
import { hostedSpeechRestriction } from "@/lib/hostedSpeech";
import { consumeQuota, quotaDenialMessage, recordTokens, refundQuota, todayKey } from "@/lib/quota";
import { planOf } from "@/lib/plans";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const plan = await planOf(userId);

  const limited = await rateLimit(request, "ai_tts", 20, 60_000, userId);
  if (limited) return limited;

  let body: { text?: unknown; voice?: unknown; persona?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim().slice(0, 6000) : "";
  if (!text) return Response.json({ error: "text is required." }, { status: 400 });
  const language = typeof body.language === "string" ? body.language.trim() : "";
  const restriction = hostedSpeechRestriction(plan, text, language);
  if (restriction) {
    const paidPlanRequired = restriction === "PAID_PLAN_REQUIRED";
    const error = paidPlanRequired
      ? "Hosted voice is available on Pro and Ultra. Use a local voice on the Free plan."
      : "Hosted voice requires an English locale and Latin-script text. Use a local voice for other languages.";
    return Response.json({ error, code: restriction }, {
      status: paidPlanRequired ? 403 : 422,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (!groqConfigured()) {
    return Response.json(
      { error: "Hosted voice isn't configured on the server yet.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const day = todayKey();
  let quota: Awaited<ReturnType<typeof consumeQuota>>;
  try {
    quota = await consumeQuota(userId, "voice", plan, day);
  } catch (err) {
    console.error("tts quota lookup failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Quota service is temporarily unavailable." }, { status: 503 });
  }
  if (!quota.ok) {
    return Response.json(
      {
        error: quotaDenialMessage(quota.quota, "voice"),
        code: "QUOTA_EXCEEDED",
        quota: quota.quota,
      },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const voice = typeof body.voice === "string" ? body.voice.trim().slice(0, 80) : "";
  const persona = typeof body.persona === "string" ? body.persona.trim().slice(0, 20) : "";
  const wav = await cloudSpeak(text, { voice, persona, language });
  if (!wav) {
    await refundQuota(userId, "voice", day);
    return Response.json(
      { error: "Hosted voice is unavailable right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  await recordTokens(userId, 0, day, speechCostMicroUsd(text));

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
