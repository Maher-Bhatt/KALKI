import { desktopUser } from "@/lib/desktopAuth";
import { cloudAiConfigured } from "@/lib/cloudAi";
import { getQuota } from "@/lib/quota";
import { billingOf } from "@/lib/plans";
import { effectivePlan } from "@/lib/billing/core";
import { fetchSubscriptionSummary } from "@/lib/billing/razorpay";
import { rateLimit } from "@/lib/rateLimit";

export async function GET(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const billing = await billingOf(userId);
  const plan = effectivePlan(billing);

  const limited = await rateLimit(request, "ai_usage", 60, 60_000, userId);
  if (limited) return limited;

  try {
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
