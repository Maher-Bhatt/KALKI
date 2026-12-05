import { auth } from "@clerk/nextjs/server";
import { effectivePlan, PLAN_COPY, PRICES_INR } from "@/lib/billing/core";
import { razorpayConfig, readBilling } from "@/lib/billing/razorpay";
import { planLimits } from "@/lib/plans";

/** The signed-in account's plan, for the upgrade page. */
export async function GET() {
  const { userId } = await auth();
  const cfg = razorpayConfig();
  const limits = { free: planLimits("free"), pro: planLimits("pro"), ultra: planLimits("ultra") };
  const base = { prices: PRICES_INR, copy: PLAN_COPY, limits, payments: Boolean(cfg), test: cfg ? !cfg.live : true };
  if (!userId) return Response.json({ ...base, signedIn: false, plan: "free" }, { headers: { "Cache-Control": "no-store" } });
  const billing = await readBilling(userId).catch(() => null);
  return Response.json(
    {
      ...base,
      signedIn: true,
      plan: effectivePlan(billing),
      billing: billing && { plan: billing.plan, period: billing.period, status: billing.status, until: billing.until },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
