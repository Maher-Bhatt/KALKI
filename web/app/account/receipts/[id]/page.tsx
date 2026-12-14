import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { currentAccount } from "@/lib/account";
import { invoiceFor, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import {
  marketplaceKindTitle,
  marketplaceOrderKey,
  marketplaceRowFromOrder,
  planLine,
  receiptNumberFor,
} from "@/lib/billing/receiptStore";
import { findRazorpayFallbackOrderById, findUserMarketplaceOrderById } from "@/lib/marketplaceDb";
import { ReceiptDocument } from "../../../ReceiptDocument";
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
    const number = await receiptNumberFor(inv.id, a.userId, row.paidAt);

    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href="/account/invoices" className="text-sm text-neutral-400 hover:text-white">← Invoices</Link>
          <div className="flex gap-2">
            <PrintButton />
            <a
              href={`/api/account/receipts/${inv.id}/pdf`}
              className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
              style={{ clipPath: PIXEL_STEP_SM }}
            >
              DOWNLOAD PDF
            </a>
          </div>
        </div>
        <ReceiptDocument row={row} number={number} planName={planLine(a.billing).planName} billedTo={`${a.name}${a.email ? ` · ${a.email}` : ""}`} />
      </div>
    );
  }

  const order =
    (await findUserMarketplaceOrderById(a.userId, id).catch(() => null)) ??
    (await findRazorpayFallbackOrderById(id, a.userId).catch(() => null));
  if (!order || order.status !== "paid" || order.amount <= 0) notFound();
  const orderKey = marketplaceOrderKey(order);
  const row = marketplaceRowFromOrder(order);
  const number = await receiptNumberFor(orderKey, a.userId, row.paidAt);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/account/invoices" className="text-sm text-neutral-400 hover:text-white">← Invoices</Link>
        <div className="flex gap-2">
          <PrintButton />
          <a
            href={`/api/account/receipts/${encodeURIComponent(orderKey)}/pdf`}
            className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
            style={{ clipPath: PIXEL_STEP_SM }}
          >
            DOWNLOAD PDF
          </a>
        </div>
      </div>
      <ReceiptDocument
        row={row}
        number={number}
        planName={`${order.itemName} · ${marketplaceKindTitle(order.kind)}`}
        billedTo={`${a.name}${a.email ? ` · ${a.email}` : ""}`}
      />
    </div>
  );
}
