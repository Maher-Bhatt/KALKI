import "server-only";
import { neon } from "@neondatabase/serverless";
import { LEGAL } from "@/lib/legal";
import { fallbackReceiptNumber, receiptNumber, type ReceiptDoc } from "@/lib/billing/receipt";
import type { PaymentRow, RazorpayInvoice } from "@/lib/billing/razorpay";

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

/** Plan line and cadence for the signed-in account's subscription. */
export function planLine(billing: { plan: string; period: string } | null | undefined): { planName: string; cadence: string } {
  if (!billing) return { planName: "KALKI subscription", cadence: "Billed monthly" };
  const name = billing.plan === "ultra" ? "Ultra" : billing.plan === "pro" ? "Pro" : "";
  const yearly = billing.period === "yearly";
  return { planName: name ? `KALKI ${name} (${yearly ? "yearly" : "monthly"})` : "KALKI subscription", cadence: yearly ? "Billed yearly" : "Billed monthly" };
}
