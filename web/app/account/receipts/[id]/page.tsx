import { canRenderReceiptPdf } from "@/lib/billing/receipt";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { currentAccount } from "@/lib/account";
import { invoiceFor, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import {
  marketplaceReceiptDoc,
  marketplaceOrderKey,
  planLine,
  receiptDoc,
  receiptIssueFor,
} from "@/lib/billing/receiptStore";
import { findRazorpayFallbackOrderById, findUserMarketplaceOrderById } from "@/lib/marketplaceDb";
import { ReceiptDocument, ReceiptUnavailable } from "../../../ReceiptDocument";
import { PIXEL_STEP_SM, pixelFont } from "../../../pixelBilling";
import { SignInPrompt } from "../../SignInPrompt";
import { PrintButton } from "./PrintButton";

/**
 * A payment receipt for one paid invoice of the signed-in account's own subscription, with a
 * server-made PDF download. Not a GST tax invoice (see ReceiptDocument).
 */
export default function ReceiptPage({ params }: PageProps<"/account/receipts/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.02]" />}>
      <Receipt params={params} />
    </Suspense>
  );
}

async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await currentAccount();
  if (!a) return <SignInPrompt what="this receipt" />;
  const cfg = razorpayConfig();
  const subId = a.billing?.provider === "razorpay" ? a.billing.subscriptionId : "";
  const inv = cfg && subId ? await invoiceFor(cfg, subId, id).catch(() => null) : null;
  if (inv && inv.status === "paid") {
    const row = toPaymentRow(inv);
    const billedName = inv.customer_details?.name?.trim() || a.billingName;
    const issue = await receiptIssueFor(inv.id, a.userId, row.paidAt, billedName);
    if (!issue) return <ReceiptUnavailable />;
    const doc = receiptDoc({ row, issue, ...planLine(a.billing), billedName, billedEmail: a.email });

    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href="/account/invoices" className="text-sm text-neutral-400 hover:text-white">← Invoices</Link>
          <div className="flex gap-2">
            <PrintButton />
            {canRenderReceiptPdf(doc) && (
              <a
                href={`/api/account/receipts/${inv.id}/pdf`}
                className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
                style={{ clipPath: PIXEL_STEP_SM }}
              >
                DOWNLOAD PDF
              </a>
            )}
          </div>
        </div>
        <ReceiptDocument doc={doc} />
      </div>
    );
  }

  const order =
    (await findUserMarketplaceOrderById(a.userId, id).catch(() => null)) ??
    (await findRazorpayFallbackOrderById(id, a.userId).catch(() => null));
  if (!order || order.status !== "paid" || order.amount <= 0) notFound();
  const orderKey = marketplaceOrderKey(order);
  const issue = await receiptIssueFor(orderKey, a.userId, order.paidAt ?? order.createdAt, a.billingName);
  if (!issue) return <ReceiptUnavailable />;
  const doc = marketplaceReceiptDoc({ order, issue, billedName: a.billingName, billedEmail: a.email });

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/account/invoices" className="text-sm text-neutral-400 hover:text-white">← Invoices</Link>
        <div className="flex gap-2">
          <PrintButton />
          {canRenderReceiptPdf(doc) && (
            <a
              href={`/api/account/receipts/${encodeURIComponent(orderKey)}/pdf`}
              className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
              style={{ clipPath: PIXEL_STEP_SM }}
            >
              DOWNLOAD PDF
            </a>
          )}
        </div>
      </div>
      <ReceiptDocument doc={doc} />
    </div>
  );
}
