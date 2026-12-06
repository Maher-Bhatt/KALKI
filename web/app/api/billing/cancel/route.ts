import { auth } from "@clerk/nextjs/server";
import { effectivePlan } from "@/lib/billing/core";
import { cancelSubscription, razorpayConfig, readBilling, writeBilling } from "@/lib/billing/razorpay";
import { rateLimit } from "@/lib/rateLimit";
import { BillingBusy, withBillingLock } from "@/lib/billing/ledger";
import { refuseCrossSite } from "@/lib/sameOrigin";

/** Cancel at the end of the paid period. The plan stays until then; nothing renews. */
export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in first." }, { status: 401 });
  const limited = await rateLimit(request, "billing_cancel", 5, 60_000, userId);
  if (limited) return limited;
  try {
    return await withBillingLock(userId, async () => {
      const current = await readBilling(userId).catch(() => null);
      if (!current || effectivePlan(current) === "free" || current.status === "cancelled") {
        return Response.json({ error: "There's no plan to cancel." }, { status: 400 });
      }
      const cfg = razorpayConfig();
      if (current.provider === "razorpay") {
        if (!cfg) return Response.json({ error: "Payments are offline. Try again later." }, { status: 503 });
        try {
          await cancelSubscription(cfg, current.subscriptionId);
        } catch (err) {
          console.error("[billing] cancel failed:", (err as Error).message);
          return Response.json({ error: "Couldn't cancel right now. Try again in a minute." }, { status: 502 });
        }
      }
      await writeBilling(userId, { ...current, status: "cancelled", eventAt: Date.now() });
      return Response.json({ ok: true, until: current.until });
    });
  } catch (err) {
    if (err instanceof BillingBusy) return Response.json({ error: "Your plan is being updated. Try again in a few seconds." }, { status: 409 });
    throw err;
  }
}
