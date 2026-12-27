import type { ComponentProps } from "react";
import { headers } from "next/headers";
import { requestGeo } from "@/lib/billing/razorpay";
import { UpgradeClient } from "./upgrade/UpgradeClient";

// Use the same request geography as checkout, even before account data loads.
export async function RegionalPlans(props: Omit<ComponentProps<typeof UpgradeClient>, "initialCurrency">) {
  const { currency } = requestGeo(await headers());
  return <UpgradeClient {...props} initialCurrency={currency} />;
}

export { PlansPlaceholder } from "./PlansPlaceholder";
