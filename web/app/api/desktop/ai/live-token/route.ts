import { desktopUser } from "@/lib/desktopAuth";
import { geminiApiKeys } from "@/lib/cloudAi";
import { isLivePlanAllowed, mintGeminiLiveToken } from "@/lib/liveToken";
import { planOf } from "@/lib/plans";
import { consumeQuota, quotaDenialMessage, refundQuota, todayKey } from "@/lib/quota";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ ok: false, error: "Not signed in." }, { status: 401 });

  const plan = await planOf(userId);
  if (!isLivePlanAllowed(plan)) {
    return Response.json(
      {
        ok: false,
        code: "PLAN_REQUIRED",
        error: "Live Copilot requires KALKI Pro or Ultra (Push-to-Talk and offline commands work on Free).",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const limited = await rateLimit(request, "ai_live_token", 12, 60_000, userId);
  if (limited) return limited;

  if (geminiApiKeys().length === 0) {
    return Response.json(
      {
        ok: false,
        code: "NOT_CONFIGURED",
        error: "Hosted Gemini Live is not configured on the server yet.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const day = todayKey();
  let gate: Awaited<ReturnType<typeof consumeQuota>>;
  try {
    gate = await consumeQuota(userId, "voice", plan, day);
  } catch {
    return Response.json({ ok: false, error: "Usage tracking is unavailable right now." }, { status: 503 });
  }
  if (!gate.ok) {
    return Response.json(
      { ok: false, code: "QUOTA_EXCEEDED", error: quotaDenialMessage(gate.quota, "voice"), quota: gate.quota },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const minted = await mintGeminiLiveToken();
  if (!minted.ok) {
    await refundQuota(userId, "voice", day);
    return Response.json(
      { ok: false, code: minted.code, error: minted.error },
      { status: minted.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    {
      ...minted,
      plan,
      quota: gate.quota,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
