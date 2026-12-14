/**
 * Persistence layer for Marketplace orders & entitlements:
 *  - Mirrors active owned SKUs into Clerk `privateMetadata.kalkiOwnedSkus` so both Next.js and
 *    `/api/desktop/me` have fast, zero-extra-roundtrip entitlement awareness.
 *  - Paid checkout requires the Neon order ledger. Free claims can use Clerk alone.
 */
import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { getNeonDb } from "@/lib/db";
import { expandOwnedSkus, marketplaceItemById } from "@/lib/marketplace";

export interface OwnedSkuRecord {
  skuId: string;
  orderId: string;
  paymentId: string;
  amount: number;
  currency: string;
  grantedAt: number;
  status: "active" | "revoked";
  revokedAt?: number;
}

export interface MarketplaceOrderRecord {
  id: string;
  userId: string;
  skuId: string;
  itemName: string;
  kind: string;
  provider: "razorpay" | "free";
  providerOrderId: string;
  providerPaymentId: string;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "refunded" | "failed";
  createdAt: number;
  paidAt: number | null;
}

let tablesReady: Promise<void> | undefined;

async function ensureMarketplaceTables() {
  const sql = getNeonDb();
  if (!sql) return null;
  tablesReady ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS marketplace_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      sku_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_order_id TEXT UNIQUE,
      provider_payment_id TEXT,
      amount DOUBLE PRECISION NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at TIMESTAMPTZ
    )`;
    await sql`CREATE INDEX IF NOT EXISTS marketplace_orders_user_idx ON marketplace_orders (user_id, created_at DESC)`;
    await sql`CREATE TABLE IF NOT EXISTS marketplace_entitlements (
      user_id TEXT NOT NULL,
      sku_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      status TEXT NOT NULL,
      granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revoked_at TIMESTAMPTZ,
      PRIMARY KEY (user_id, sku_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS marketplace_webhook_events (
      event_id TEXT PRIMARY KEY,
      event_name TEXT NOT NULL,
      order_id TEXT,
      seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
  })().catch((err) => {
    tablesReady = undefined;
    throw err;
  });
  await tablesReady;
  return sql;
}

function cleanOwnedRecords(raw: unknown): OwnedSkuRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: OwnedSkuRecord[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const obj = r as Record<string, unknown>;
    const skuId = typeof obj.skuId === "string" ? obj.skuId.trim().toLowerCase() : "";
    if (!skuId || seen.has(skuId)) continue;
    seen.add(skuId);
    out.push({
      skuId,
      orderId: typeof obj.orderId === "string" ? obj.orderId : "",
      paymentId: typeof obj.paymentId === "string" ? obj.paymentId : "",
      amount: typeof obj.amount === "number" && Number.isFinite(obj.amount) ? obj.amount : 0,
      currency: typeof obj.currency === "string" ? obj.currency : "INR",
      grantedAt: typeof obj.grantedAt === "number" && Number.isFinite(obj.grantedAt) ? obj.grantedAt : Date.now(),
      status: obj.status === "revoked" ? "revoked" : "active",
      ...(typeof obj.revokedAt === "number" ? { revokedAt: obj.revokedAt } : {}),
    });
  }
  return out;
}

export function extractOwnedSkusFromMeta(privateMetadata: Record<string, unknown> | undefined | null): {
  activeIds: string[];
  expandedIds: string[];
  revokedIds: string[];
  records: OwnedSkuRecord[];
} {
  const records = cleanOwnedRecords(privateMetadata?.kalkiOwnedSkus);
  const activeIds = records.filter((r) => r.status === "active").map((r) => r.skuId);
  const revokedIds = records.filter((r) => r.status === "revoked").map((r) => r.skuId);
  const expandedIds = expandOwnedSkus(activeIds);
  return { activeIds, expandedIds, revokedIds, records };
}

export async function readUserMarketplaceOwnership(userId: string): Promise<{
  activeIds: string[];
  expandedIds: string[];
  revokedIds: string[];
  records: OwnedSkuRecord[];
}> {
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  return extractOwnedSkusFromMeta(user.privateMetadata as Record<string, unknown>);
}

export async function createPendingMarketplaceOrder(params: {
  id: string;
  userId: string;
  skuId: string;
  kind: string;
  provider: "razorpay" | "free";
  providerOrderId: string;
  amount: number;
  currency: string;
}): Promise<void> {
  const sql = await ensureMarketplaceTables();
  if (!sql) throw new Error("Order ledger unavailable");
  await sql`
    INSERT INTO marketplace_orders (id, user_id, sku_id, kind, provider, provider_order_id, amount, currency, status)
    VALUES (${params.id}, ${params.userId}, ${params.skuId}, ${params.kind}, ${params.provider}, ${params.providerOrderId}, ${params.amount}, ${params.currency}, 'pending')
    ON CONFLICT (provider_order_id) DO NOTHING
  `;
}

export async function grantMarketplaceEntitlement(params: {
  userId: string;
  skuId: string;
  orderId: string;
  paymentId: string;
  provider: "razorpay" | "free";
  amount: number;
  currency: string;
}): Promise<{ activeIds: string[]; expandedIds: string[]; revokedIds: string[] }> {
  const item = marketplaceItemById(params.skuId);
  if (!item) throw new Error("Unknown marketplace SKU.");

  const sql = await ensureMarketplaceTables();
  if (params.provider === "razorpay") {
    if (!sql) throw new Error("Order ledger unavailable");
    const match = await sql`
      SELECT status FROM marketplace_orders
      WHERE provider_order_id = ${params.orderId} AND user_id = ${params.userId}
        AND sku_id = ${item.id} AND provider = 'razorpay' AND currency = ${params.currency}
        AND amount = ${params.amount} AND amount > 0 AND status IN ('pending','paid')
        AND (COALESCE(provider_payment_id,'') = '' OR provider_payment_id = ${params.paymentId} OR ${params.paymentId}::text = '')
    `;
    if (!match.length) throw new Error("Payment does not match an eligible order");
  }
  const now = Date.now();
  const client = await clerkClient();
  const user = await client.users.getUser(params.userId);
  const meta = user.privateMetadata as Record<string, unknown>;
  const existing = cleanOwnedRecords(meta?.kalkiOwnedSkus);
  const previous = existing.find(r=>r.skuId===item.id && r.orderId===params.orderId)
  if (previous?.status==='revoked') throw new Error('Order refunded')
  const filtered = existing.filter((r) => r.skuId !== item.id);
  const nextRecords: OwnedSkuRecord[] = [
    ...filtered,
    {
      skuId: item.id,
      orderId: params.orderId,
      paymentId: params.paymentId || previous?.paymentId || "",
      amount: params.amount,
      currency: params.currency,
      grantedAt: previous?.grantedAt ?? now,
      status: "active",
    },
  ];
  await client.users.updateUserMetadata(params.userId, {
    privateMetadata: { kalkiOwnedSkus: nextRecords },
  });

  if (sql) {
    const localId = `ord_${item.id}_${now}`;
    await sql`
      INSERT INTO marketplace_orders (id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, paid_at)
      VALUES (${localId}, ${params.userId}, ${item.id}, ${item.kind}, ${params.provider}, ${params.orderId}, ${params.paymentId}, ${params.amount}, ${params.currency}, 'paid', NOW())
      ON CONFLICT (provider_order_id) DO UPDATE
      SET status = 'paid',
          provider_payment_id = COALESCE(NULLIF(${params.paymentId}, ''), marketplace_orders.provider_payment_id),
          paid_at = COALESCE(marketplace_orders.paid_at, NOW())
    `;
    await sql`
      INSERT INTO marketplace_entitlements (user_id, sku_id, order_id, status, granted_at, revoked_at)
      VALUES (${params.userId}, ${item.id}, ${params.orderId}, 'active', NOW(), NULL)
      ON CONFLICT (user_id, sku_id) DO UPDATE
      SET order_id = ${params.orderId}, status = 'active', granted_at = NOW(), revoked_at = NULL
    `;
  }

  const activeIds = nextRecords.filter((r) => r.status === "active").map((r) => r.skuId);
  const revokedIds = nextRecords.filter((r) => r.status === "revoked").map((r) => r.skuId);
  return {
    activeIds,
    expandedIds: expandOwnedSkus(activeIds),
    revokedIds,
  };
}

export async function revokeMarketplaceByOrderOrPayment(params: {
  userId?: string;
  orderId?: string;
  paymentId?: string;
}): Promise<{ revoked: boolean; userId?: string; skuId?: string }> {
  const sql = await ensureMarketplaceTables();
  let targetUserId = params.userId || "";
  let targetSkuId = "";
  let matchedOrder = params.orderId || "";

  if (sql && (params.orderId || params.paymentId)) {
    const rows = params.orderId
      ? await sql`SELECT provider_order_id, user_id, sku_id FROM marketplace_orders WHERE provider_order_id = ${params.orderId} LIMIT 1`
      : await sql`SELECT provider_order_id, user_id, sku_id FROM marketplace_orders WHERE provider_payment_id = ${params.paymentId!} LIMIT 1`;
    if (rows[0]) {
      matchedOrder = String(rows[0].provider_order_id);
      targetUserId = String(rows[0].user_id);
      targetSkuId ||= String(rows[0].sku_id);
    }
    if (targetUserId && targetSkuId) {
      await sql`
        UPDATE marketplace_orders SET status = 'refunded'
        WHERE user_id = ${targetUserId} AND (provider_order_id = ${params.orderId ?? ""} OR provider_payment_id = ${params.paymentId ?? ""})
      `;
      await sql`
        UPDATE marketplace_entitlements SET status = 'revoked', revoked_at = NOW()
        WHERE user_id = ${targetUserId} AND sku_id = ${targetSkuId} AND order_id IN (SELECT provider_order_id FROM marketplace_orders WHERE status = 'refunded')
      `;
    }
  }

  if (!targetUserId) return { revoked: false };

  const client = await clerkClient();
  const user = await client.users.getUser(targetUserId).catch(() => null);
  if (!user) return { revoked: false };

  const meta = user.privateMetadata as Record<string, unknown>;
  const records = cleanOwnedRecords(meta?.kalkiOwnedSkus);
  let changed = false;
  const next = records.map((r) => {
    const matchesOrder = Boolean(matchedOrder && r.orderId === matchedOrder);
    const matchesPayment = Boolean(params.paymentId && r.paymentId === params.paymentId);
    if ((matchesOrder || matchesPayment) && r.status === "active") {
      changed = true;
      targetSkuId ||= r.skuId;
      return { ...r, status: "revoked" as const, revokedAt: Date.now() };
    }
    return r;
  });

  if (changed) {
    await client.users.updateUserMetadata(targetUserId, {
      privateMetadata: { kalkiOwnedSkus: next },
    });
  }

  return { revoked: changed, userId: targetUserId, skuId: targetSkuId || undefined };
}

export async function listUserMarketplaceOrders(userId: string): Promise<MarketplaceOrderRecord[]> {
  const sql = await ensureMarketplaceTables();
  if (sql) {
    const rows = await sql`
      SELECT id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at
      FROM marketplace_orders
      WHERE user_id = ${userId} AND status IN ('paid', 'refunded')
      ORDER BY created_at DESC
      LIMIT 50
    `;
    return rows.map((row) => {
      const skuId = String(row.sku_id);
      const item = marketplaceItemById(skuId);
      return {
        id: String(row.id),
        userId: String(row.user_id),
        skuId,
        itemName: item?.name ?? skuId,
        kind: String(row.kind),
        provider: row.provider === "free" ? "free" : "razorpay",
        providerOrderId: String(row.provider_order_id ?? ""),
        providerPaymentId: String(row.provider_payment_id ?? ""),
        amount: Number(row.amount ?? 0),
        currency: String(row.currency ?? "INR"),
        status: (row.status as MarketplaceOrderRecord["status"]) || "paid",
        createdAt: new Date(String(row.created_at)).getTime(),
        paidAt: row.paid_at ? new Date(String(row.paid_at)).getTime() : null,
      };
    });
  }

  // Fallback to Clerk metadata when running without DATABASE_URL locally
  const ownership = await readUserMarketplaceOwnership(userId).catch(() => null);
  if (!ownership) return [];
  return ownership.records
    .slice()
    .sort((a, b) => b.grantedAt - a.grantedAt)
    .map((r) => {
      const item = marketplaceItemById(r.skuId);
      return {
        id: r.orderId || `claim_${r.skuId}`,
        userId,
        skuId: r.skuId,
        itemName: item?.name ?? r.skuId,
        kind: item?.kind ?? "pack",
        provider: r.amount <= 0 ? "free" : "razorpay",
        providerOrderId: r.orderId,
        providerPaymentId: r.paymentId,
        amount: r.amount,
        currency: r.currency,
        status: r.status === "revoked" ? "refunded" : "paid",
        createdAt: r.grantedAt,
        paidAt: r.grantedAt,
      };
    });
}

export async function marketplaceEventCompleted(eventId:string):Promise<boolean>{
  if(!eventId) return false
  const sql=await ensureMarketplaceTables()
  if(!sql) return false
  const rows=await sql`SELECT event_id FROM marketplace_webhook_events WHERE event_id = ${eventId} LIMIT 1`
  return rows.length>0
}

export async function markMarketplaceWebhookSeen(eventId: string, eventName: string, orderId?: string): Promise<boolean> {
  if (!eventId) return false;
  const sql = await ensureMarketplaceTables();
  if (!sql) return false;
  const existing = await sql`SELECT event_id FROM marketplace_webhook_events WHERE event_id = ${eventId} LIMIT 1`;
  if (existing.length > 0) return true;
  await sql`
    INSERT INTO marketplace_webhook_events (event_id, event_name, order_id)
    VALUES (${eventId}, ${eventName}, ${orderId ?? null})
    ON CONFLICT (event_id) DO NOTHING
  `;
  return false;
}
