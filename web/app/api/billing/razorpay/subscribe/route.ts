import { auth } from "@clerk/nextjs/server";
import { currencyFor, effectivePlan } from "@/lib/billing/core";
import { createSubscription, openCurrencies, parseChoice, razorpayConfig, readBilling } from "@/lib/billing/razorpay";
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
  if (!cfg) return Response.json({ error: "Payments aren't open yet." }, { status: 503 });
  const choice = parseChoice(await request.json().catch(() => null));
  if (!choice) return Response.json({ error: "Pick a plan." }, { status: 400 });

  // The price is set by where the buyer is (Vercel's IP country), never by the page: India pays in
  // rupees, everyone else in dollars, and a buyer can't pick the cheaper one.
  const currency = currencyFor(request.headers.get("x-vercel-ip-country"));
  if (!openCurrencies(cfg).includes(currency)) {
    return Response.json({ error: currency === "USD" ? "Payments in dollars open soon." : "Payments in rupees open soon." }, { status: 503 });
  }

  const current = await readBilling(userId).catch(() => null);
  const now = effectivePlan(current);
  if (current && now !== "free" && current.status !== "cancelled") {
    const until = new Date(current.until).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    return Response.json(
      { error: `You're on ${now === "pro" ? "Pro" : "Ultra"} until ${until}. Cancel it first to switch plans.` },
      { status: 409 },
    );
  }
  try {
    const sub = await createSubscription(cfg, userId, choice.plan, choice.period, currency);
    return Response.json({ ok: true, subscriptionId: sub.id, keyId: cfg.keyId, test: !cfg.live });
  } catch (err) {
    console.error("[billing] subscribe failed:", (err as Error).message);
    return Response.json({ error: "Couldn't start the payment. Try again in a minute." }, { status: 502 });
  }
}
