import { auth } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import {
  buildMarketplacePackage,
  hasMarketplaceThemeAccess,
  marketplaceFilename,
  marketplaceItemById,
} from "@/lib/marketplace";
import { readUserMarketplaceOwnership } from "@/lib/marketplaceDb";
import { planOf, type Plan } from "@/lib/plans";

async function resolveUser(request: Request): Promise<string | null> {
  const desktop = desktopUser(request.headers.get("authorization"));
  if (desktop) return desktop;
  try {
    const session = await auth();
    return session.userId ?? null;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const item = marketplaceItemById(String(id || ""));
  if (!item) {
    return Response.json({ error: "Marketplace item not found." }, { status: 404 });
  }

  const isFree = item.priceInr <= 0 && item.priceUsd <= 0;
  const userId = await resolveUser(request);

  if (!isFree) {
    if (!userId) {
      return Response.json(
        { error: `Sign in to download ${item.name}.`, code: "UNAUTHORIZED" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    const [plan, ownership] = await Promise.all([
      planOf(userId).catch(() => "free" as Plan),
      readUserMarketplaceOwnership(userId),
    ]);
    if (!hasMarketplaceThemeAccess(item, plan, new Set(ownership.expandedIds))) {
      return Response.json(
        {
          error: `Purchase ${item.name} on getkalki.xyz/marketplace or upgrade to Ultra to unlock download.`,
          code: "PURCHASE_REQUIRED",
          itemId: item.id,
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  let pkg;
  try {
    pkg = buildMarketplacePackage(item, userId);
  } catch {
    return Response.json({ error: "Package signing is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(JSON.stringify(pkg, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${marketplaceFilename(item)}"`,
      "Cache-Control": "no-store",
    },
  });
}
