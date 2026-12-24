import { auth } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { planOf, type Plan } from "@/lib/plans";
import {
  buildMarketplacePackage, includedWithUltra,
  MARKETPLACE_CATALOG,
  marketplaceInstallUri,
  marketplaceItemById,
} from "@/lib/marketplace";
import {
  readUserMarketplaceOwnership,
  reconcileUserPendingMarketplaceOrders,
} from "@/lib/marketplaceDb";
import { rateLimit } from "@/lib/rateLimit";

async function resolveSessionUserId(request: Request): Promise<string | null> {
  const desktop = desktopUser(request.headers.get("authorization"));
  if (desktop) return desktop;
  try {
    const session = await auth();
    return session.userId ?? null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const userId = await resolveSessionUserId(request);
  if (!userId) {
    return Response.json({ error: "Not signed in." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const limited = await rateLimit(request, "marketplace_entitlements", 60, 60_000, userId);
  if (limited) return limited;

  await reconcileUserPendingMarketplaceOrders(userId).catch(() => 0);

  const [plan, ownership] = await Promise.all([
    planOf(userId).catch(() => "free" as Plan),
    readUserMarketplaceOwnership(userId),
  ]);

  const packages = ownership.expandedIds
    .map((id) => marketplaceItemById(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      name: item.name,
      installUri: marketplaceInstallUri(item),
      manifest: buildMarketplacePackage(item, userId),
    }));

  const planUnlockedThemeIds =
    plan === "ultra"
      ? MARKETPLACE_CATALOG.filter((item) => includedWithUltra(item, plan) && !ownership.expandedIds.includes(item.id)).map((item) => item.id)
      : [];

  return Response.json(
    {
      userId,
      plan,
      ownedIds: ownership.activeIds,
      expandedOwnedIds: ownership.expandedIds,
      planUnlockedThemeIds,
      revokedIds: ownership.revokedIds,
      packages,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
