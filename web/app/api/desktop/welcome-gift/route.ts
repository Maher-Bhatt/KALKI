import { clerkClient } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { withBillingLock } from "@/lib/billing/ledger";
import { requireNeonDb } from "@/lib/db";
import { extractOwnedSkusFromMeta, grantMarketplaceEntitlement } from "@/lib/marketplaceDb";
import { rateLimit } from "@/lib/rateLimit";
import { canEnroll, initGiftLedger, welcomeGift } from "@/lib/welcomeGift";

let ledger: Promise<void> | undefined;

export async function POST(request: Request) {
  const id = desktopUser(request.headers.get("authorization"));
  if (!id) return Response.json({ state: "unavailable" }, { status: 401 });
  const limited = await rateLimit(request, "welcome-gift", 15, 60_000, id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!["enroll", "status", "claim"].includes(body?.action)) {
    return Response.json({ state: "unavailable" }, { status: 400 });
  }
  const start = process.env.KALKI_WELCOME_GIFT_START;
  if (!start) return Response.json({ state: "none" });
  try {
    const sql = requireNeonDb();
    ledger ??= initGiftLedger(sql).catch(err => { ledger = undefined; throw err; });
    await ledger;
    const run = async () => {
      const user = await (await clerkClient()).users.getUser(id);
      const owned = extractOwnedSkusFromMeta(user.privateMetadata);
      return welcomeGift(sql, id, body.action === "enroll" && canEnroll(start, user.createdAt, Date.now()),
        body.action === "claim", async (skuId, orderId) => {
          // Keep any separate paid order intact. Reconcile our own partial writes.
          if (owned.expandedIds.includes(skuId) && !owned.records.some(r => r.orderId === orderId)) return;
          await grantMarketplaceEntitlement({
            userId: id, skuId, orderId, provider: "free", paymentId: "", amount: 0, currency: "INR",
          });
        });
    };
    const state = body.action === "claim" ? await withBillingLock(id, run) : await run();
    return Response.json({ state }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ state: "unavailable" }, { status: 503 });
  }
}
