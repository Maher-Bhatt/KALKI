import { desktopUser } from "@/lib/desktopAuth";
import { cloudAiConfigured } from "@/lib/cloudAi";
import { getQuota } from "@/lib/quota";
import { billingOf } from "@/lib/plans";
import { effectivePlan } from "@/lib/billing/core";
import { fetchSubscriptionSummary } from "@/lib/billing/razorpay";
import { ensureUserTrial } from "@/lib/billing/trial";
import { rateLimit } from "@/lib/rateLimit";

export async function GET(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  // Retain the shared limit for old desktop clients. A configuration check must
  // never look up subscriptions, grant trials or consume a cloud turn.
  const limited = await rateLimit(request, "ai_usage", 60, 60_000, userId);
  if (limited) return limited;

  const url = new URL(request.url);
  if (url.searchParams.get("health") === "1") {
    return Response.json(
      { ok: true, configured: cloudAiConfigured() },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const existing = await billingOf(userId);
    const billing = existing ?? (await ensureUserTrial(userId, "desktop", null));
    const plan = effectivePlan(billing);
    const [quota, billingSummary] = await Promise.all([
      getQuota(userId, plan),
      fetchSubscriptionSummary(billing),
    ]);
    return Response.json(
      {
        ok: true,
        configured: cloudAiConfigured(),
        quota,
        billing: billingSummary,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Usage is unavailable right now." }, { status: 503 });
  }
}
