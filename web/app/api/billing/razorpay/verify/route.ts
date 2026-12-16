import { after } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { applySubscription, effectivePlan, subscriptionOwner, verifyRazorpayCheckout } from "@/lib/billing/core";
import { claimFoundersSpot } from "@/lib/billing/founders";
import { fetchSubscription, razorpayConfig, readBilling, writeBilling } from "@/lib/billing/razorpay";
import { deliverSubscriptionReceipt } from "@/lib/emailReceipts";
import { rateLimit } from "@/lib/rateLimit";
import { withBillingLock } from "@/lib/billing/ledger";
import { refuseCrossSite } from "@/lib/sameOrigin";

/**
 * Checkout finished in the browser. Check Razorpay's signature, then read the subscription from
 * Razorpay itself (never trust the page for the plan or dates) and unlock it right away.
 * The webhook does the same on its own, so a closed tab still ends with the right plan.
 */
export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in first." }, { status: 401 });
  const limited = await rateLimit(request, "billing_verify", 20, 60_000, userId);
  if (limited) return limited;
  const cfg = razorpayConfig();
  if (!cfg) return Response.json({ error: "Payments aren't open yet." }, { status: 503 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const paymentId = String(body.razorpay_payment_id || "");
  const subscriptionId = String(body.razorpay_subscription_id || "");
  const signature = String(body.razorpay_signature || "");
  if (!verifyRazorpayCheckout(paymentId, subscriptionId, signature, cfg.keySecret)) {
    return Response.json({ error: "That payment couldn't be verified." }, { status: 400 });
  }
  try {
    const sub = await fetchSubscription(cfg, subscriptionId);
    if (subscriptionOwner(sub) !== userId) return Response.json({ error: "That payment belongs to another account." }, { status: 403 });
    const next = await withBillingLock(userId, async () => {
      const current = await readBilling(userId);
      const applied = applySubscription(current, sub, cfg.planIds, Date.now());
      if (applied && applied !== current) await writeBilling(userId, applied);
      return applied;
    });
    const plan = effectivePlan(next);
    let founderMember: { memberNumber: number; meetStatus: string; bookingUrl: string; meetUrl: string; userNote: string } | null = null;
    if (next && plan !== "free" && next.provider === "razorpay") {
      const claim = await claimFoundersSpot({
        userId,
        plan: next.plan,
        period: next.period,
        subscriptionId: next.subscriptionId,
        paymentId,
      });
      if (claim) {
        founderMember = {
          memberNumber: claim.member.memberNumber,
          meetStatus: claim.member.meetStatus,
          bookingUrl: claim.member.bookingUrl,
          meetUrl: claim.member.meetUrl,
          userNote: claim.member.userNote,
        };
      }
      after(async () => {
        await deliverSubscriptionReceipt({
          userId,
          paymentId,
          subscriptionId: next.subscriptionId,
          plan: next.plan,
          period: next.period,
          untilMs: next.status === "active" ? next.until : null,
          founderNumber: founderMember?.memberNumber,
        });
      });
    }
    return Response.json({ ok: true, plan, until: next?.until ?? null, pending: plan === "free", founderMember });
  } catch (err) {
    console.error("[billing] verify failed:", (err as Error).message);
    return Response.json({ error: "Payment received. Your plan will switch on in a minute." }, { status: 202 });
  }
}
