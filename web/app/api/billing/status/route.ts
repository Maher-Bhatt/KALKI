import { headers } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { effectivePlan, PLAN_COPY, PRICES } from "@/lib/billing/core";
import { getFounderMember, getFoundersClubStats } from "@/lib/billing/founders";
import { openCurrencies, razorpayConfig, readBilling, requestGeo } from "@/lib/billing/razorpay";
import { ensureUserTrial } from "@/lib/billing/trial";
import { planLimits } from "@/lib/plans";

/** The signed-in account's plan, trial state, and Founders Circle availability for /pricing & /upgrade. */
export async function GET() {
  const { userId } = await auth();
  const cfg = razorpayConfig();
  const limits = { free: planLimits("free"), pro: planLimits("pro"), ultra: planLimits("ultra") };
  const { currency } = requestGeo(await headers());
  const founders = await getFoundersClubStats();
  const base = { prices: PRICES, currency, open: openCurrencies(cfg), copy: PLAN_COPY, limits, founders, test: cfg ? !cfg.live : true };
  if (!userId) return Response.json({ ...base, signedIn: false, plan: "free", founderMember: null }, { headers: { "Cache-Control": "no-store" } });
  const rawBilling = await readBilling(userId).catch(() => null);
  const [billing, founderMember] = await Promise.all([
    rawBilling ? Promise.resolve(rawBilling) : ensureUserTrial(userId, "web", null),
    getFounderMember(userId),
  ]);
  return Response.json(
    {
      ...base,
      signedIn: true,
      plan: effectivePlan(billing),
      billing: billing && {
        plan: billing.plan,
        period: billing.period,
        status: billing.status,
        until: billing.until,
        provider: billing.provider,
      },
      founderMember: founderMember && {
        memberNumber: founderMember.memberNumber,
        meetStatus: founderMember.meetStatus,
        userNote: founderMember.userNote,
        meetUrl: founderMember.meetUrl,
        bookingUrl: founderMember.bookingUrl,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
