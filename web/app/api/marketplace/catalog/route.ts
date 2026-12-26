import { auth } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { razorpayConfig, requestGeo } from "@/lib/billing/razorpay";
import { planOf, type Plan } from "@/lib/plans";
import {
  computeMarketplacePrice, includedWithUltra,
  MARKETPLACE_CATALOG,
  marketplaceInstallUri, publicListing,
} from "@/lib/marketplace";
import { readUserMarketplaceOwnership } from "@/lib/marketplaceDb";

export async function GET(request: Request) {
  const { currency } = requestGeo(request.headers);
  let userId: string | null = desktopUser(request.headers.get("authorization"));
  let plan: Plan = "free";
  let expandedOwnedIds: string[] = [];

  if (!userId) {
    try {
      const session = await auth();
      userId = session.userId ?? null;
    } catch {
      userId = null;
    }
  }

  if (userId) {
    try {
      const [p, own] = await Promise.all([planOf(userId), readUserMarketplaceOwnership(userId)]);
      plan = p;
      expandedOwnedIds = own.expandedIds;
    } catch {
      return Response.json({ error: "Account catalog unavailable" }, {
        status: 503, headers: { "Cache-Control": "no-store" },
      });
    }
  }

  const ownedSet = new Set(expandedOwnedIds);
  const config = razorpayConfig();
  const paymentsConfigured = Boolean(process.env.DATABASE_URL && config && (!config.live || config.webhookSecret));

  const items = MARKETPLACE_CATALOG.map((item) => {
    const pricing = computeMarketplacePrice(item, currency, plan);
    const owned = ownedSet.has(item.id);
    const includedWithPlan = !owned && includedWithUltra(item, plan);
    return {
      ...publicListing(item),
      pricing,
      owned,
      includedWithPlan,
      entitled: owned || includedWithPlan,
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
