import { auth } from "@clerk/nextjs/server";
import { razorpayConfig, requestGeo } from "@/lib/billing/razorpay";
import { planOf, type Plan } from "@/lib/plans";
import {
  computeMarketplacePrice,
  MARKETPLACE_CATALOG,
  marketplaceInstallUri,
} from "@/lib/marketplace";
import { readUserMarketplaceOwnership } from "@/lib/marketplaceDb";

export async function GET(request: Request) {
  const { currency } = requestGeo(request.headers);
  let userId: string | null = null;
  let plan: Plan = "free";
  let expandedOwnedIds: string[] = [];

  try {
    const session = await auth();
    userId = session.userId ?? null;
  } catch {
    userId = null;
  }

  if (userId) {
    const [p, own] = await Promise.all([
      planOf(userId).catch(() => "free" as Plan),
      readUserMarketplaceOwnership(userId).catch(() => ({ expandedIds: [] as string[] })),
    ]);
    plan = p;
    expandedOwnedIds = own.expandedIds;
  }

  const ownedSet = new Set(expandedOwnedIds);
  const paymentsConfigured = Boolean(razorpayConfig());

  const items = MARKETPLACE_CATALOG.map((item) => {
    const pricing = computeMarketplacePrice(item, currency, plan);
    return {
      ...item,
      pricing,
      owned: ownedSet.has(item.id),
      installUri: marketplaceInstallUri(item),
      downloadUrl: `/api/marketplace/items/${encodeURIComponent(item.id)}/download`,
    };
  });

  return Response.json(
    {
      signedIn: Boolean(userId),
      plan,
      currency,
      paymentsConfigured,
      ownedIds: expandedOwnedIds,
      items,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
