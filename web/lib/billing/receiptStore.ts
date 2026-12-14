import "server-only";
import { neon } from "@neondatabase/serverless";
import { LEGAL } from "@/lib/legal";
import { fallbackReceiptNumber, receiptNumber, type ReceiptDoc } from "@/lib/billing/receipt";
import type { PaymentRow, RazorpayInvoice } from "@/lib/billing/razorpay";
import type { MarketplaceOrderRecord } from "@/lib/marketplaceDb";

/**
 * Receipt numbers. Each paid Razorpay invoice gets the next number the first time anyone opens or
 * downloads its receipt (KAL-2026-00001, ...), kept in one small table on the Neon database so
 * the number never changes. Without DATABASE_URL a stable number made from the invoice id is used.
 */
let ready: Promise<void> | null = null;

function db() {
  const url = process.env.DATABASE_URL;
  return url ? neon(url) : null;
}

function ensureTable(): Promise<void> {
  const sql = db();
  if (!sql) return Promise.resolve();
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_receipts (
      invoice_id TEXT PRIMARY KEY,
      seq        BIGSERIAL UNIQUE,
      owner_ref  TEXT NOT NULL,
      issued_at  BIGINT NOT NULL
    )`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** The receipt number for a paid invoice, assigned on first use. */
export async function receiptNumberFor(invoiceId: string, ownerRef: string, paidAt: number | null): Promise<string> {
  const sql = db();
  if (!sql) return fallbackReceiptNumber(invoiceId, paidAt);
  try {
    await ensureTable();
    await sql`INSERT INTO kalki_receipts (invoice_id, owner_ref, issued_at) VALUES (${invoiceId}, ${ownerRef}, ${Date.now()})
              ON CONFLICT (invoice_id) DO NOTHING`;
    const rows = (await sql`SELECT seq FROM kalki_receipts WHERE invoice_id = ${invoiceId}`) as Array<{ seq: string | number }>;
    const seq = Number(rows[0]?.seq);
    return Number.isFinite(seq) && seq > 0 ? receiptNumber(seq, paidAt) : fallbackReceiptNumber(invoiceId, paidAt);
  } catch {
    return fallbackReceiptNumber(invoiceId, paidAt);
  }
}

/** Numbers for many invoices at once (the invoices list), in one round trip where possible. */
export async function receiptNumbersFor(rows: PaymentRow[], ownerRef: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const r of rows.filter((x) => x.status === "paid")) out[r.id] = await receiptNumberFor(r.id, ownerRef, r.paidAt);
  return out;
}

export function receiptDoc(opts: {
  inv: RazorpayInvoice;
  row: PaymentRow;
  number: string;
  planName: string;
  cadence: string;
  billedName: string;
  billedEmail: string;
}): ReceiptDoc {
  const { row } = opts;
  return {
    number: opts.number,
    invoiceId: row.id,
    paymentId: row.paymentId,
    paidAt: row.paidAt,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    issuedAt: Date.now(),
    planName: opts.planName,
    cadence: opts.cadence,
    amount: row.amount,
    currency: row.currency,
    billedName: opts.billedName,
    billedEmail: opts.billedEmail,
    seller: { name: LEGAL.operator, address: LEGAL.address, email: LEGAL.email, site: LEGAL.site },
  };
}

export function pdfResponse(bytes: Uint8Array, filename: string, inline: boolean): Response {
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function marketplaceOrderKey(order: MarketplaceOrderRecord): string {
  return order.providerOrderId || order.id;
}

export function marketplaceKindTitle(kind: string): string {
  if (kind === "theme") return "Live Theme";
  if (kind === "pet") return "Desktop Pet";
  if (kind === "outfit") return "Companion Outfit";
  if (kind === "bundle") return "Collector Bundle";
  return "Marketplace Pack";
}

export function marketplaceRowFromOrder(order: MarketplaceOrderRecord): PaymentRow {
  const ref = marketplaceOrderKey(order);
  return {
    id: ref,
    paymentId: order.providerPaymentId || ref,
    amount: order.amount,
    currency: (order.currency || "INR").toUpperCase(),
    status: order.status === "paid" ? "paid" : order.status === "pending" ? "pending" : "failed",
    paidAt: order.paidAt ?? order.createdAt,
    periodStart: null,
    periodEnd: null,
  };
}

export function marketplaceReceiptDoc(opts: {
  order: MarketplaceOrderRecord;
  number: string;
  billedName: string;
  billedEmail: string;
}): ReceiptDoc {
  const row = marketplaceRowFromOrder(opts.order);
  return {
    number: opts.number,
    invoiceId: row.id,
    paymentId: row.paymentId,
    paidAt: row.paidAt,
    periodStart: null,
    periodEnd: null,
    issuedAt: Date.now(),
    planName: `${opts.order.itemName} · ${marketplaceKindTitle(opts.order.kind)}`,
    cadence: "One-time purchase",
    amount: row.amount,
    currency: row.currency,
    billedName: opts.billedName,
    billedEmail: opts.billedEmail,
    seller: { name: LEGAL.operator, address: LEGAL.address, email: LEGAL.email, site: LEGAL.site },
  };
}

/** Plan line and cadence for the signed-in account's subscription. */
export function planLine(billing: { plan: string; period: string } | null | undefined): { planName: string; cadence: string } {
  if (!billing) return { planName: "KALKI subscription", cadence: "Billed monthly" };
  const name = billing.plan === "ultra" ? "Ultra" : billing.plan === "pro" ? "Pro" : "";
  const yearly = billing.period === "yearly";
  return { planName: name ? `KALKI ${name} (${yearly ? "yearly" : "monthly"})` : "KALKI subscription", cadence: yearly ? "Billed yearly" : "Billed monthly" };
}

/**
 * Plan and customer for a receipt opened from the admin console. The subscription was created
 * with notes naming the KALKI user, plan and period (createSubscription), so the receipt shows
 * "KALKI Ultra (monthly)" and the customer's name instead of "KALKI subscription" / "KALKI customer".
 */
export async function adminReceiptParty(
  inv: RazorpayInvoice,
): Promise<{ planName: string; cadence: string; billedName: string; billedEmail: string }> {
  const fallback = {
    ...planLine(null),
    billedName: inv.customer_details?.name || "",
    billedEmail: inv.customer_details?.email || "",
  };
  try {
    const { fetchSubscription, razorpayConfig } = await import("@/lib/billing/razorpay");
    const cfg = razorpayConfig();
    const sub = cfg && inv.subscription_id ? await fetchSubscription(cfg, inv.subscription_id) : null;
    const notes = sub?.notes && !Array.isArray(sub.notes) ? (sub.notes as Record<string, unknown>) : {};
    const mapped = cfg && sub?.plan_id ? cfg.planIds[sub.plan_id] : undefined;
    const plan = String(notes.kalki_plan || mapped?.plan || "");
    const period = String(notes.kalki_period || mapped?.period || "monthly");
    const line = plan ? planLine({ plan, period }) : fallback;
    let billedName = fallback.billedName;
    let billedEmail = fallback.billedEmail;
    const userId = String(notes.kalki_user || "");
    if (userId) {
      const { clerkClient } = await import("@clerk/nextjs/server");
      const user = await (await clerkClient()).users.getUser(userId).catch(() => null);
      if (user) {
        billedName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || billedName;
        billedEmail = user.primaryEmailAddress?.emailAddress || billedEmail;
      }
    }
    return { planName: line.planName, cadence: line.cadence, billedName, billedEmail };
  } catch {
    return fallback;
  }
}
