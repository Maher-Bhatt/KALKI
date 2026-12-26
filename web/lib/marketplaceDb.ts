import { confirmedCapture } from "./marketplaceCapture";
/**
 * Persistence layer for Marketplace orders & entitlements:
 *  - Mirrors active owned SKUs into Clerk `privateMetadata.kalkiOwnedSkus` so both Next.js and
 *    `/api/desktop/me` have fast, zero-extra-roundtrip entitlement awareness.
 *  - Paid checkout requires the Neon order ledger. Free claims can use Clerk alone.
 */
import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { fallbackOrderFromRazorpayPayment } from "@/lib/adminPolicy";
import { withBillingLock } from "@/lib/billing/ledger";
import {
  fetchRazorpayOrder,
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  razorpayConfig,
  type RazorpayConfig,
  type RazorpayPaymentEntity,
} from "@/lib/billing/razorpay";
import { cancelUnpaidCheckout, expiredCheckout } from "./orderExpiry";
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
  status: "pending" | "paid" | "refunded" | "failed" | "cancelled";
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
    await sql`CREATE INDEX IF NOT EXISTS marketplace_orders_created_idx ON marketplace_orders (created_at DESC)`;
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
  paidAtMs?: number;
}): Promise<{ activeIds: string[]; expandedIds: string[]; revokedIds: string[] }> {
  const item = marketplaceItemById(params.skuId);
  if (!item) throw new Error("Unknown marketplace SKU.");

  const sql = await ensureMarketplaceTables();
  const amountPaise = Math.round(params.amount * 100);
  if (params.provider === "razorpay") {
    if (!sql || !params.paymentId || !params.orderId) throw new Error("Order ledger or payment reference unavailable");
    const match = await sql`
      SELECT status FROM marketplace_orders
      WHERE provider_order_id = ${params.orderId} AND user_id = ${params.userId}
        AND sku_id = ${item.id} AND provider = 'razorpay' AND currency = ${params.currency}
        AND ROUND(amount * 100) = ${amountPaise} AND amount > 0 AND status IN ('pending','paid','cancelled')
        AND (COALESCE(provider_payment_id,'') = '' OR provider_payment_id = ${params.paymentId})
    `;
    if (!match.length) throw new Error("Payment does not match an eligible order");
  }
  const now = Date.now();
  const effectivePaidAtMs = params.paidAtMs && Number.isFinite(params.paidAtMs) && params.paidAtMs > 0 ? params.paidAtMs : now;
  const paidAtIso = new Date(effectivePaidAtMs).toISOString();
  const client = await clerkClient();
  const user = await client.users.getUser(params.userId);
  const meta = user.privateMetadata as Record<string, unknown>;
  const existing = cleanOwnedRecords(meta?.kalkiOwnedSkus);
  const previous = existing.find((r) => r.skuId === item.id && r.orderId === params.orderId);
  if (previous?.status === "revoked") throw new Error("Order refunded");
  const filtered = existing.filter((r) => r.skuId !== item.id);
  const nextRecords: OwnedSkuRecord[] = [
    ...filtered,
    {
      skuId: item.id,
      orderId: params.orderId,
      paymentId: params.paymentId || previous?.paymentId || "",
      amount: params.amount,
      currency: params.currency,
      grantedAt: previous?.grantedAt ?? effectivePaidAtMs,
      status: "active",
    },
  ];
  await client.users.updateUserMetadata(params.userId, {
    privateMetadata: { kalkiOwnedSkus: nextRecords },
  });

  if (sql) {
    const localId = params.provider === "free" && params.orderId.startsWith("welcome250_")
      ? params.orderId
      : `ord_${item.id}_${effectivePaidAtMs}`;
    await sql`
      INSERT INTO marketplace_orders (id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at)
      VALUES (${localId}, ${params.userId}, ${item.id}, ${item.kind}, ${params.provider}, ${params.orderId}, ${params.paymentId}, ${params.amount}, ${params.currency}, 'paid', ${paidAtIso}::timestamptz, ${paidAtIso}::timestamptz)
      ON CONFLICT (provider_order_id) DO UPDATE
      SET status = 'paid',
          provider_payment_id = COALESCE(NULLIF(${params.paymentId}, ''), marketplace_orders.provider_payment_id),
          paid_at = COALESCE(marketplace_orders.paid_at, ${paidAtIso}::timestamptz)
    `;
    await sql`
      INSERT INTO marketplace_entitlements (user_id, sku_id, order_id, status, granted_at, revoked_at)
      VALUES (${params.userId}, ${item.id}, ${params.orderId}, 'active', ${paidAtIso}::timestamptz, NULL)
      ON CONFLICT (user_id, sku_id) DO UPDATE
      SET order_id = ${params.orderId}, status = 'active', granted_at = COALESCE(marketplace_entitlements.granted_at, ${paidAtIso}::timestamptz), revoked_at = NULL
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
  }
  if (!targetUserId || !targetSkuId || !sql) return { revoked: false };
  return withBillingLock(targetUserId, async () => {
    const updated = await sql`
      UPDATE marketplace_orders SET status = 'refunded'
      WHERE user_id = ${targetUserId} AND sku_id = ${targetSkuId} AND provider = 'razorpay'
        AND provider_order_id = ${matchedOrder}
        AND (${params.paymentId || ""} = '' OR COALESCE(provider_payment_id,'') = '' OR provider_payment_id = ${params.paymentId || ""})
      RETURNING provider_order_id
    `;
    if (!updated.length) return { revoked: false };
    await sql`
      UPDATE marketplace_entitlements SET status = 'revoked', revoked_at = NOW()
      WHERE user_id = ${targetUserId} AND sku_id = ${targetSkuId} AND order_id = ${matchedOrder}
    `;
    const client = await clerkClient();
    const user = await client.users.getUser(targetUserId).catch(() => null);
    if (!user) return { revoked: false };

    const meta = user.privateMetadata as Record<string, unknown>;
    const records = cleanOwnedRecords(meta?.kalkiOwnedSkus);
    let changed = false;
    const next = records.map((r) => {
      if (r.skuId === targetSkuId && r.orderId === matchedOrder && r.status === "active") {
        changed = true;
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
  });
}

function mapOrderRow(row: Record<string, unknown>): MarketplaceOrderRecord {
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
}

function recordToOrder(userId: string, r: OwnedSkuRecord): MarketplaceOrderRecord {
  const item = marketplaceItemById(r.skuId);
  return {
    id: r.orderId || `claim_${userId}_${r.skuId}`,
    userId,
    skuId: r.skuId,
    itemName: item?.name ?? r.skuId,
    kind: item?.kind ?? "pack",
    provider: r.amount <= 0 ? "free" : "razorpay",
    providerOrderId: r.orderId,
    providerPaymentId: r.paymentId,
    amount: r.amount,
    currency: r.currency || "INR",
    status: r.status === "revoked" ? "refunded" : "paid",
    createdAt: r.grantedAt,
    paidAt: r.grantedAt,
  };
}

function mergeOrders(primary: MarketplaceOrderRecord[], extra: MarketplaceOrderRecord[]): MarketplaceOrderRecord[] {
  const seen = new Set<string>();
  const out: MarketplaceOrderRecord[] = [];
  for (const row of [...primary, ...extra]) {
    const key = `${row.userId}:${row.providerOrderId || row.id}:${row.skuId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out.sort((a, b) => (b.paidAt ?? b.createdAt) - (a.paidAt ?? a.createdAt));
}

export async function listUserMarketplaceOrders(userId: string): Promise<MarketplaceOrderRecord[]> {
  const sql = await ensureMarketplaceTables().catch(() => null);
  const dbRows: MarketplaceOrderRecord[] = sql
    ? (
        await sql`
          SELECT id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at
          FROM marketplace_orders
          WHERE user_id = ${userId} AND status IN ('paid', 'refunded')
          ORDER BY COALESCE(paid_at, created_at) DESC
          LIMIT 50
        `
      ).map((row) => mapOrderRow(row as Record<string, unknown>))
    : [];

  const ownership = await readUserMarketplaceOwnership(userId).catch(() => null);
  const clerkRows = ownership ? ownership.records.map((r) => recordToOrder(userId, r)) : [];
  const merged = mergeOrders(dbRows, clerkRows);
  return merged.slice(0, 50);
}

// Called after the admin report has matched existing captures. Inspect at most
// eight stale orders per refresh. Rotate the starting point to avoid starvation.
export async function expireMarketplaceOrders(cfg: RazorpayConfig, orders: MarketplaceOrderRecord[], now: number) {
  const stale = orders.filter(order => expiredCheckout(order, now));
  if (!stale.length) return;
  const sql = await ensureMarketplaceTables();
  if (!sql) throw new Error("Order ledger unavailable");
  const offset = Math.floor(now / 60_000) % stale.length;
  const batch = [...stale.slice(offset), ...stale.slice(0, offset)].slice(0, 8);
  const results = await Promise.allSettled(batch.map(async order => {
    const remote = await fetchRazorpayOrder(cfg, order.providerOrderId);
    if (await cancelUnpaidCheckout(sql, order, now, remote,
      () => fetchRazorpayOrderPayments(cfg, order.providerOrderId))) {
      order.status = "cancelled";
    }
  }));
  if (results.some(r => r.status === "rejected")) throw new Error("Checkout status unavailable");
}

export async function listAllMarketplaceOrders(limit = 400, onMissing?: (source: "ledger" | "ownership") => void): Promise<MarketplaceOrderRecord[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
  let dbRows: MarketplaceOrderRecord[] = [];
  try {
    const sql = await ensureMarketplaceTables();
    if (!sql) throw new Error("Ledger unavailable");
    dbRows = (
        await sql`
          SELECT id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at
          FROM marketplace_orders
          WHERE status IN ('paid', 'refunded', 'pending', 'failed', 'cancelled')
          ORDER BY COALESCE(paid_at, created_at) DESC
          LIMIT ${safeLimit}
        `
      ).map((row) => mapOrderRow(row as Record<string, unknown>));
  } catch {
    onMissing?.("ledger");
  }

  // Merge any paid/claimed records stored only in Clerk metadata (e.g., prior to ledger table creation)
  const clerkRows: MarketplaceOrderRecord[] = [];
  try {
    const client = await clerkClient();
    for (let offset = 0; offset < 2500; offset += 500) {
      const page = await client.users.getUserList({ limit: 500, offset, orderBy: "-created_at" });
      for (const u of page.data) {
        const owned = extractOwnedSkusFromMeta(u.privateMetadata as Record<string, unknown>);
        for (const r of owned.records) clerkRows.push(recordToOrder(u.id, r));
      }
      if (page.data.length < 500) break;
    }
  } catch {
    onMissing?.("ownership");
  }
  return mergeOrders(dbRows, clerkRows).slice(0, safeLimit);
}

export async function findMarketplaceOrderById(idOrOrderId: string): Promise<MarketplaceOrderRecord | null> {
  const key = decodeURIComponent(String(idOrOrderId || "")).trim();
  if (!key) return null;
  const sql = await ensureMarketplaceTables().catch(() => null);
  if (sql) {
    const rows = await sql`
      SELECT id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at
      FROM marketplace_orders
      WHERE id = ${key} OR provider_order_id = ${key} OR provider_payment_id = ${key}
      ORDER BY COALESCE(paid_at, created_at) DESC
      LIMIT 1
    `;
    if (rows[0]) return mapOrderRow(rows[0] as Record<string, unknown>);
  }
  const all = await listAllMarketplaceOrders(1000).catch(() => []);
  return all.find((o) => o.id === key || o.providerOrderId === key || o.providerPaymentId === key) ?? null;
}

export async function findUserMarketplaceOrderById(userId: string, idOrOrderId: string): Promise<MarketplaceOrderRecord | null> {
  const key = decodeURIComponent(String(idOrOrderId || "")).trim();
  if (!key || !userId) return null;
  const sql = await ensureMarketplaceTables().catch(() => null);
  if (sql) {
    const rows = await sql`
      SELECT id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at
      FROM marketplace_orders
      WHERE user_id = ${userId} AND (id = ${key} OR provider_order_id = ${key} OR provider_payment_id = ${key})
      ORDER BY COALESCE(paid_at, created_at) DESC
      LIMIT 1
    `;
    if (rows[0]) return mapOrderRow(rows[0] as Record<string, unknown>);
  }
  const list = await listUserMarketplaceOrders(userId).catch(() => []);
  return list.find((o) => o.id === key || o.providerOrderId === key || o.providerPaymentId === key) ?? null;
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

/**
 * Reconcile a signed-in user's pending Razorpay marketplace orders when they open their account
 * or refresh entitlements (covers UPI QR payments if the browser closed before /verify or webhook).
 */
export async function reconcileUserPendingMarketplaceOrders(userId: string): Promise<number> {
  const cfg = razorpayConfig();
  if (!cfg || !userId) return 0;
  const sql = await ensureMarketplaceTables().catch(() => null);
  if (!sql) return 0;

  const pendingRows = (
    await sql`
      SELECT id, user_id, sku_id, kind, provider, provider_order_id, provider_payment_id, amount, currency, status, created_at, paid_at
      FROM marketplace_orders
      WHERE user_id = ${userId} AND status = 'pending' AND provider = 'razorpay' AND COALESCE(provider_order_id, '') <> ''
      ORDER BY created_at DESC
      LIMIT 10
    `
  ).map((row) => mapOrderRow(row as Record<string, unknown>));

  if (!pendingRows.length) return 0;

  let reconciled = 0;
  for (const ord of pendingRows) {
    if (!/^order_[A-Za-z0-9]+$/.test(ord.providerOrderId)) continue;
    const rOrder = await fetchRazorpayOrder(cfg, ord.providerOrderId).catch(() => null);
    if (!rOrder) continue;
    if (rOrder.status !== "paid") {
      await cancelUnpaidCheckout(sql, ord, Date.now(), rOrder,
        () => fetchRazorpayOrderPayments(cfg, ord.providerOrderId)).catch(() => false);
      continue;
    }
    const notesUser = String(rOrder.notes?.kalki_user_id || "");
    const notesSku = String(rOrder.notes?.kalki_sku_id || "").trim().toLowerCase();
    if (notesUser && notesUser !== userId) continue;
    if (notesSku && notesSku !== ord.skuId) continue;

    const rPayments = await fetchRazorpayOrderPayments(cfg, ord.providerOrderId).catch(() => []);
    const captured = rPayments.find((p) => p.status === "captured");
    if (!captured || !confirmedCapture(rOrder, captured, {
      userId, skuId: ord.skuId, orderId: ord.providerOrderId, paymentId: captured.id,
    }) ||
        captured.amount !== Math.round(ord.amount * 100) || captured.currency !== ord.currency ||
        captured.refund_status === "full") continue;
    const paidAtMs = captured.created_at ? captured.created_at * 1000 : Date.now();
    const granted = await withBillingLock(userId, () =>
      grantMarketplaceEntitlement({
        userId,
        skuId: ord.skuId,
        orderId: ord.providerOrderId,
        paymentId: captured?.id || ord.providerPaymentId || "",
        provider: "razorpay",
        amount: ord.amount,
        currency: ord.currency,
        paidAtMs,
      }),
    ).catch(() => null);
    if (granted) reconciled += 1;
  }
  return reconciled;
}

/**
 * Resolve & reconcile a single Razorpay one-time capture into a MarketplaceOrderRecord.
 * Used both by Admin reconciliation and direct Receipt fallback lookups (`order_...` or `pay_...`).
 */
export async function reconcileCapturedRazorpayPayment(
  cfg: RazorpayConfig,
  payment: RazorpayPaymentEntity,
  opts: { userIdByEmail?: Map<string, string>; expectedUserId?: string; persist?: boolean } = {},
): Promise<MarketplaceOrderRecord | null> {
  if (payment.invoice_id) return null;
  if (payment.status !== "captured" && payment.status !== "refunded" && payment.refund_status !== "full") return null;

  const orderId = payment.order_id || "";
  const order = orderId && /^order_[A-Za-z0-9]+$/.test(orderId)
    ? await fetchRazorpayOrder(cfg, orderId).catch(() => null)
    : null;

  const notes = { ...(order?.notes ?? {}), ...(payment.notes ?? {}) };
  let resolvedUserId = String(notes.kalki_user_id || "").trim();
  const emailKey = (payment.email || "").trim().toLowerCase();
  if (!resolvedUserId && emailKey && opts.userIdByEmail) {
    resolvedUserId = opts.userIdByEmail.get(emailKey) || "";
  }
  if (opts.expectedUserId && resolvedUserId !== opts.expectedUserId) {
    return null;
  }

  const skuId = String(notes.kalki_sku_id || "").trim().toLowerCase();
  const item = skuId ? marketplaceItemById(skuId) : undefined;
  const amount = Math.round(payment.amount || order?.amount_paid || order?.amount || 0) / 100;
  const currency = (payment.currency || order?.currency || "INR").toUpperCase();
  const paidAtMs = payment.created_at && payment.created_at > 0
    ? payment.created_at * 1000
    : order?.created_at && order.created_at > 0
      ? order.created_at * 1000
      : Date.now();

  if (opts.persist !== false && resolvedUserId && item && order &&
      confirmedCapture(order, payment, { userId: resolvedUserId, skuId: item.id, orderId, paymentId: payment.id })) {
    await withBillingLock(resolvedUserId, () =>
      grantMarketplaceEntitlement({
        userId: resolvedUserId,
        skuId: item.id,
        orderId,
        paymentId: payment.id,
        provider: "razorpay",
        amount,
        currency,
        paidAtMs,
      }),
    ).catch(() => null);
  }

  return fallbackOrderFromRazorpayPayment(
    {
      id: payment.id,
      orderId: payment.order_id,
      invoiceId: payment.invoice_id,
      amountSmallest: payment.amount,
      currency,
      status: payment.status,
      refundStatus: payment.refund_status,
      method: payment.method,
      description: payment.description || order?.receipt || null,
      email: payment.email,
      createdAtSec: payment.created_at || order?.created_at || null,
    },
    {
      userId: resolvedUserId,
      skuId: item?.id ?? (skuId || "razorpay-direct"),
      itemName: item?.name || payment.description || undefined,
      kind: item?.kind || (notes.kalki_kind ? String(notes.kalki_kind) : "pack"),
      now: paidAtMs,
    },
  );
}

export async function findRazorpayFallbackOrderById(idOrOrderId: string, expectedUserId?: string): Promise<MarketplaceOrderRecord | null> {
  const key = decodeURIComponent(String(idOrOrderId || "")).trim();
  const cfg = razorpayConfig();
  if (!cfg || !key) return null;

  if (/^pay_[A-Za-z0-9]+$/.test(key)) {
    const pay = await fetchRazorpayPayment(cfg, key).catch(() => null);
    if (!pay) return null;
    return reconcileCapturedRazorpayPayment(cfg, pay, { expectedUserId, persist: true });
  }

  if (/^order_[A-Za-z0-9]+$/.test(key)) {
    const payments = await fetchRazorpayOrderPayments(cfg, key).catch(() => []);
    const cap = payments.find((p) => p.status === "captured" || p.status === "refunded" || p.refund_status === "full");
    if (!cap) return null;
    return reconcileCapturedRazorpayPayment(cfg, cap, { expectedUserId, persist: true });
  }

  return null;
}
