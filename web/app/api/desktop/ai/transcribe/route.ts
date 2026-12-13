import { after } from "next/server";
import { desktopUser } from "@/lib/desktopAuth";
import { cloudTranscribe, groqConfigured } from "@/lib/cloudAi";
import { transcriptionCostMicroUsd, wavDurationSeconds } from "@/lib/cloudCost";
import { consumeQuota, quotaDenialMessage, recordTokens, refundQuota, todayKey } from "@/lib/quota";
import { planOf } from "@/lib/plans";
import { rateLimit } from "@/lib/rateLimit";

const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const plan = await planOf(userId);

  const limited = await rateLimit(request, "ai_stt", 20, 60_000, userId);
  if (limited) return limited;

  if (!groqConfigured()) {
    return Response.json(
      { error: "Hosted speech isn't configured on the server yet.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  let body: { audio?: unknown; prompt?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  const audioB64 = typeof body.audio === "string" ? body.audio : "";
  if (!audioB64 || audioB64.length > MAX_AUDIO_BYTES * 1.4) {
    return Response.json({ error: "Audio is missing or too large." }, { status: 400 });
  }

  const wav = Buffer.from(audioB64, "base64");
  const seconds = wav.length <= MAX_AUDIO_BYTES ? wavDurationSeconds(wav) : null;
  if (seconds === null) {
    return Response.json({ error: "Audio must be a valid WAV recording." }, { status: 400 });
  }

  const day = todayKey();
  let quota: Awaited<ReturnType<typeof consumeQuota>>;
  try {
    quota = await consumeQuota(userId, "voice", plan, day);
  } catch (err) {
    console.error("transcribe quota lookup failed:", err instanceof Error ? err.message : err);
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

  const prompt = typeof body.prompt === "string" ? body.prompt.slice(0, 120) : "KALKI";
  const language = typeof body.language === "string" ? body.language.trim().slice(0, 20) : "";
  const result = await cloudTranscribe(wav, prompt, language, after);
  if (result === null) {
    await refundQuota(userId, "voice", day);
    return Response.json(
      { error: "Hosted speech couldn't reach Whisper right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  await recordTokens(userId, 0, day, transcriptionCostMicroUsd(result.model, seconds));

  return Response.json(
    { ok: true, text: result.text, engine: "kalki-cloud", quota: quota.quota },
    { headers: { "Cache-Control": "no-store" } },
  );
}
