import type { ComponentProps } from "react";
import { headers } from "next/headers";
import { requestGeo } from "@/lib/billing/razorpay";
import { UpgradeClient } from "./upgrade/UpgradeClient";

// Use the same request geography as checkout, even before account data loads.
export async function RegionalPlans(props: Omit<ComponentProps<typeof UpgradeClient>, "initialCurrency">) {
  const { currency } = requestGeo(await headers());
  return <UpgradeClient {...props} initialCurrency={currency} />;
}

export function PlansPlaceholder() {
  return <div aria-busy="true" className="grid gap-4 lg:grid-cols-3">
    {["free", "pro", "ultra"].map(plan =>
      <div key={plan} className="min-h-80 rounded-3xl border border-white/10 bg-white/[0.03]" />
    )}
  </div>;
}
