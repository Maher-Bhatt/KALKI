import { withBillingLock } from "@/lib/billing/ledger";
import { auth } from "@clerk/nextjs/server";
import { createRazorpayOrder, razorpayConfig, requestGeo } from "@/lib/billing/razorpay";
import { computeMarketplacePrice, includedWithUltra, expandOwnedSkus, marketplaceItemById } from "@/lib/marketplace";
import {
  createPendingMarketplaceOrder,
  grantMarketplaceEntitlement,
  readUserMarketplaceOwnership,
} from "@/lib/marketplaceDb";
import { planOf } from "@/lib/plans";
import { rateLimit } from "@/lib/rateLimit";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;

  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in first to claim or purchase items." }, { status: 401 });

  const limited = await rateLimit(request, "marketplace_checkout", 12, 60_000, userId);
  if (limited) return limited;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const itemId = String(body.itemId || "").trim().toLowerCase();
  const item = marketplaceItemById(itemId);
  if (!item) return Response.json({ error: "Marketplace item not found." }, { status: 404 });

  const [plan, ownership] = await Promise.all([planOf(userId), readUserMarketplaceOwnership(userId)]);
  if (ownership.expandedIds.includes(item.id)) {
    return Response.json({
      ok: true,
      alreadyOwned: true,
      itemId: item.id,
      ownedIds: ownership.expandedIds,
    });
  }
  if (includedWithUltra(item, plan)) {
    return Response.json({
      ok: true,
      unlockedByPlan: true,
      itemId: item.id,
      ownedIds: ownership.expandedIds,
    });
  }

  const { currency } = requestGeo(request.headers);
  const pricing = computeMarketplacePrice(item, currency, plan);

  if (pricing.isFree) {
    if (!process.env.DATABASE_URL && process.env.NODE_ENV === "production") {
      return Response.json({ error: "Claim ledger unavailable." }, { status: 503 });
    }
    return withBillingLock(userId, async () => {
      const latest = await readUserMarketplaceOwnership(userId);
      if (latest.expandedIds.includes(item.id)) {
        return Response.json({ ok: true, alreadyOwned: true, itemId: item.id, ownedIds: latest.expandedIds });
      }
      const orderId = `free_${item.id}_${crypto.randomUUID()}`;
      const updated = await grantMarketplaceEntitlement({
        userId,
        skuId: item.id,
        orderId,
        paymentId: orderId,
        provider: "free",
        amount: 0,
        currency,
      });
      return Response.json({
        ok: true,
        freeClaimed: true,
        itemId: item.id,
        ownedIds: updated.expandedIds,
      });
    }).catch(() => Response.json({ error: "Claim pending. Please retry." }, { status: 503 }));
  }

  const cfg = razorpayConfig();
  if (!process.env.DATABASE_URL || !cfg || (cfg.live && !cfg.webhookSecret)) {
    return Response.json({ error: "Marketplace payments aren't open yet. Try Starter Free packs for now!" }, { status: 503 });
  }

  const receipt = `mk_${item.id.slice(0, 14)}_${Date.now().toString(36)}`;
  try {
    const order = await createRazorpayOrder(cfg, {
      amountSmallest: pricing.smallestUnitAmount,
      currency,
      receipt,
      notes: {
        kalki_user_id: userId,
        kalki_sku_id: item.id,
        kalki_kind: item.kind,
        kalki_plan: plan,
        kalki_currency: currency,
      },
    });
    await createPendingMarketplaceOrder({
      id: receipt,
      userId,
      skuId: item.id,
      kind: item.kind,
      provider: "razorpay",
      providerOrderId: order.id,
      amount: pricing.finalAmount,
      currency,
    });
    return Response.json({
      ok: true,
      orderId: order.id,
      amountSmallest: pricing.smallestUnitAmount,
      amount: pricing.finalAmount,
      currency,
      keyId: cfg.keyId,
      test: !cfg.live,
      item: { id: item.id, name: item.name, subtitle: item.subtitle, kind: item.kind },
      expandedPreviewIds: expandOwnedSkus([item.id]),
    });
  } catch (err) {
    console.error("[marketplace] order creation failed:", (err as Error).message);
    return Response.json({ error: "Could not start checkout right now. Please try again shortly." }, { status: 502 });
  }
}
