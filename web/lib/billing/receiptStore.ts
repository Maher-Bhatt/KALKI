import "server-only";
import { getNeonDb } from "@/lib/db";
import { LEGAL } from "@/lib/legal";
import { receiptFinancialYear, receiptNumber, type ReceiptDoc } from "@/lib/billing/receipt";
import type { PaymentRow, RazorpayInvoice } from "@/lib/billing/razorpay";
import type { MarketplaceOrderRecord } from "@/lib/marketplaceDb";

/** Existing rows keep their legacy series. New numbers are allocated in the issue financial year. */
let ready: Promise<void> | null = null;

export interface ReceiptIssue {
  number: string;
  issuedAt: number;
}

type StoredReceipt = { seq: number | string; number: string | null; issued_at: number | string };

function displayedIssue(row: StoredReceipt, paidAt: number | null): ReceiptIssue {
  const issuedAt = Number(row.issued_at);
  return { number: row.number ?? receiptNumber(Number(row.seq), paidAt ?? issuedAt), issuedAt };
}

export function sellerReceiptAddress(): string {
  return (process.env.KALKI_RECEIPT_ADDRESS || process.env.KALKI_LEGAL_ADDRESS || "").trim();
}

export function receiptDetailsReady(billedName: string): boolean {
  const address = sellerReceiptAddress();
  return address.length >= 16 && /\b[1-9]\d{5}\b/.test(address) && Boolean(billedName.trim()) && !billedName.includes("@");
}

function ensureTable(sql: NonNullable<ReturnType<typeof getNeonDb>>): Promise<void> {
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_receipts (
      invoice_id TEXT PRIMARY KEY,
      seq BIGSERIAL UNIQUE,
      owner_ref TEXT NOT NULL,
      issued_at BIGINT NOT NULL
    )`;
    await sql`ALTER TABLE kalki_receipts ADD COLUMN IF NOT EXISTS number TEXT UNIQUE`;
    await sql`CREATE TABLE IF NOT EXISTS kalki_receipt_years (
      financial_year INTEGER PRIMARY KEY,
      last_number INTEGER NOT NULL CHECK (last_number BETWEEN 1 AND 99999)
    )`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Serial allocation and the original issue date commit together. A retry reads the stored row. */
export async function receiptIssueFor(invoiceId: string, ownerRef: string, paidAt: number | null, billedName: string): Promise<ReceiptIssue | null> {
  const sql = getNeonDb();
  if (!sql || !receiptDetailsReady(billedName)) return null;
  try {
    await ensureTable(sql);
    const issuedAt = Date.now();
    const year = receiptFinancialYear(issuedAt);
    const prefix = `KAL-F${year}-`;
    const [, , rows] = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(1262570578)`,
      sql`WITH allocation AS (
        INSERT INTO kalki_receipt_years (financial_year, last_number)
        SELECT ${year}, 1 WHERE NOT EXISTS (SELECT 1 FROM kalki_receipts WHERE invoice_id = ${invoiceId})
        ON CONFLICT (financial_year) DO UPDATE SET last_number = kalki_receipt_years.last_number + 1
        RETURNING last_number
      )
      INSERT INTO kalki_receipts (invoice_id, owner_ref, issued_at, number)
      SELECT ${invoiceId}, ${ownerRef}, ${issuedAt}, ${prefix} || lpad(last_number::text, 5, '0') FROM allocation`,
      sql`SELECT seq, number, issued_at FROM kalki_receipts WHERE invoice_id = ${invoiceId}`,
    ]);
    const row = (rows as StoredReceipt[])[0];
    return row ? displayedIssue(row, paidAt) : null;
  } catch (error) {
    console.error("Receipt issuance unavailable", error instanceof Error ? error.name : "Database error");
    return null;
  }
}

/** The history view shows assigned numbers without issuing receipts in bulk. */
export async function receiptNumbersFor(rows: PaymentRow[]): Promise<Record<string, string>> {
  const sql = getNeonDb();
  if (!sql || !rows.length) return {};
  try {
    await ensureTable(sql);
    const byId = new Map(rows.filter((row) => row.status === "paid").map((row) => [row.id, row]));
    const existing = (await sql`SELECT invoice_id, seq, number, issued_at FROM kalki_receipts
      WHERE invoice_id = ANY(${[...byId.keys()]})`) as (StoredReceipt & { invoice_id: string })[];
    return Object.fromEntries(existing.map((row) => [row.invoice_id, displayedIssue(row, byId.get(row.invoice_id)?.paidAt ?? null).number]));
  } catch {
    return {};
  }
}

export function receiptDoc(opts: {
  row: PaymentRow;
  issue: ReceiptIssue;
  planName: string;
  cadence: string;
  billedName: string;
  billedEmail: string;
}): ReceiptDoc {
  const { row } = opts;
  return {
    ...opts.issue,
    invoiceId: row.id,
    paymentId: row.paymentId,
    paidAt: row.paidAt,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    planName: opts.planName,
    cadence: opts.cadence,
    amount: row.amount,
    currency: row.currency,
    billedName: opts.billedName,
    billedEmail: opts.billedEmail,
    seller: { name: LEGAL.operator, address: sellerReceiptAddress(), email: LEGAL.email, site: LEGAL.site },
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
  issue: ReceiptIssue;
  billedName: string;
  billedEmail: string;
}): ReceiptDoc {
  const row = marketplaceRowFromOrder(opts.order);
  return {
    ...opts.issue,
    invoiceId: row.id,
    paymentId: row.paymentId,
    paidAt: row.paidAt,
    periodStart: null,
    periodEnd: null,
    planName: `${opts.order.itemName} · ${marketplaceKindTitle(opts.order.kind)}`,
    cadence: "One-time purchase",
    amount: row.amount,
    currency: row.currency,
    billedName: opts.billedName,
    billedEmail: opts.billedEmail,
    seller: { name: LEGAL.operator, address: sellerReceiptAddress(), email: LEGAL.email, site: LEGAL.site },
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
        billedName = billedName || [user.firstName, user.lastName].filter(Boolean).join(" ");
        billedEmail = user.primaryEmailAddress?.emailAddress || billedEmail;
      }
    }
    return { planName: line.planName, cadence: line.cadence, billedName, billedEmail };
  } catch {
    return fallback;
  }
}
