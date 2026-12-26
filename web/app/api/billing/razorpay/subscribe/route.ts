import { withBillingLock, subscriptionIntent, clearSubscriptionIntent } from "@/lib/billing/ledger";
import { auth } from "@clerk/nextjs/server";
import { effectivePlan, checkoutDecision } from "@/lib/billing/core";
import { createSubscription, fetchSubscription, planIdFor, openCurrencies, parseChoice, razorpayConfig, readBilling, requestGeo } from "@/lib/billing/razorpay";
import { rateLimit } from "@/lib/rateLimit";
import { refuseCrossSite } from "@/lib/sameOrigin";

/** Start a Razorpay subscription for the signed-in account; the page then opens Checkout with it. */
export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in first." }, { status: 401 });
  const limited = await rateLimit(request, "billing_subscribe", 10, 60_000, userId);
  if (limited) return limited;
  const cfg = razorpayConfig();
  if (!cfg || (cfg.live && !cfg.webhookSecret)) {
    return Response.json({ error: "Payments aren't open yet." }, { status: 503 });
  }
  const choice = parseChoice(await request.json().catch(() => null));
  if (!choice) return Response.json({ error: "Pick a plan." }, { status: 400 });

  // The price is locked server-side from Vercel's IP country header, never from the client body.
  const { country, currency } = requestGeo(request.headers);
  if (!openCurrencies(cfg).includes(currency)) {
    return Response.json({ error: currency === "USD" ? "Payments in dollars open soon." : "Payments in rupees open soon." }, { status: 503 });
  }

  try {
    return await withBillingLock(userId, async () => {
      const current = await readBilling(userId);
      const now = effectivePlan(current);
      if (current && now !== "free" && current.status !== "cancelled") {
        const until = new Date(current.until).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
        return Response.json(
          { error: `You're on ${now === "pro" ? "Pro" : "Ultra"} until ${until}. Cancel it first to switch plans.` },
          { status: 409 },
        );
      }
      const planId = planIdFor(cfg, choice.plan, choice.period, currency);
      if (!planId) return Response.json({ error: "Plan unavailable." }, { status: 503 });
      const seconds = Math.floor(Date.now() / 1000);
      let intent = await subscriptionIntent(userId, planId, seconds);
      const busy = () => Response.json({ error: "A checkout is pending. Resume the same plan or wait for it to expire." }, { status: 409 });
      if (intent.existing) {
        const prior = intent.id ? await fetchSubscription(cfg, intent.id) : null;
        const decision = checkoutDecision(intent, prior, userId, planId, seconds);
        if (decision === "busy") return busy();
        if (decision === "resume") {
          return Response.json({ ok: true, subscriptionId: intent.id, keyId: cfg.keyId, currency, test: !cfg.live });
        }
        await clearSubscriptionIntent(userId, intent.expires);
        intent = await subscriptionIntent(userId, planId, seconds);
        if (intent.existing) return busy();
      }
      const sub = await createSubscription(cfg, userId, choice.plan, choice.period, currency, country, intent.expires);
      await intent.save(sub.id);
      return Response.json({ ok: true, subscriptionId: sub.id, keyId: cfg.keyId, currency, test: !cfg.live });
    });
  } catch (err) {
    console.error("[billing] subscribe failed:", (err as Error).message);
    return Response.json({ error: "Couldn't start the payment. Try again in a minute." }, { status: 502 });
  }
}
