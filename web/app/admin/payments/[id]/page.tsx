import { canRenderReceiptPdf } from "@/lib/billing/receipt";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { clerkClient } from "@clerk/nextjs/server";
import { invoiceById, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import {
  adminReceiptParty,
  marketplaceReceiptDoc,
  marketplaceOrderKey,
  receiptDoc,
  receiptIssueFor,
} from "@/lib/billing/receiptStore";
import { findMarketplaceOrderById, findRazorpayFallbackOrderById } from "@/lib/marketplaceDb";
import { ReceiptDocument, ReceiptUnavailable } from "../../../ReceiptDocument";
import { PIXEL_STEP_SM, pixelFont } from "../../../pixelBilling";
import { PrintButton } from "../../../account/receipts/[id]/PrintButton";
import { AdminGate } from "../../AdminGate";
import { EmailReceiptButton } from "../EmailReceiptButton";

export default function AdminReceiptPage({ params }: PageProps<"/admin/payments/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const { id } = await params;
          const cfg = razorpayConfig();
          const inv = cfg ? await invoiceById(cfg, id).catch(() => null) : null;
          if (inv && inv.subscription_id && inv.status === "paid") {
            const row = toPaymentRow(inv);
            const party = await adminReceiptParty(inv);
            const issue = await receiptIssueFor(inv.id, inv.subscription_id, row.paidAt, party.billedName);
            if (!issue) return <ReceiptUnavailable />;
            const doc = receiptDoc({ row, issue, ...party });
            return (
              <div className="mx-auto max-w-2xl">
                <div className="mb-6 flex items-center justify-between print:hidden">
                  <Link href="/admin/payments" className="text-sm text-neutral-400 hover:text-white">← Payments</Link>
                  <div className="flex flex-wrap items-center gap-2">
                    <PrintButton />
                    <EmailReceiptButton receiptId={inv.id} />
                    {canRenderReceiptPdf(doc) && (
                      <a
                        href={`/api/admin/receipts/${inv.id}/pdf`}
                        className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
                        style={{ clipPath: PIXEL_STEP_SM }}
                      >
                        DOWNLOAD PDF
                      </a>
                    )}
                  </div>
                </div>
                <ReceiptDocument doc={doc} />
                <p className="mt-4 text-xs text-neutral-500 print:hidden">Razorpay invoice {inv.id} · subscription {inv.subscription_id}</p>
              </div>
            );
          }

          const order =
            (await findMarketplaceOrderById(id).catch(() => null)) ??
            (await findRazorpayFallbackOrderById(id).catch(() => null));
          if (!order || order.status !== "paid" || order.amount <= 0) notFound();
          const orderKey = marketplaceOrderKey(order);
          const user = order.userId ? await (await clerkClient()).users.getUser(order.userId).catch(() => null) : null;
          const billedName = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
          const billedEmail = user?.primaryEmailAddress?.emailAddress ?? "";
          const issue = await receiptIssueFor(orderKey, order.userId || orderKey, order.paidAt ?? order.createdAt, billedName);
          if (!issue) return <ReceiptUnavailable />;
          const doc = marketplaceReceiptDoc({ order, issue, billedName, billedEmail });

          return (
            <div className="mx-auto max-w-2xl">
              <div className="mb-6 flex items-center justify-between print:hidden">
                <Link href="/admin/payments" className="text-sm text-neutral-400 hover:text-white">← Payments</Link>
                <div className="flex flex-wrap items-center gap-2">
                  <PrintButton />
                  <EmailReceiptButton receiptId={orderKey} />
                  {canRenderReceiptPdf(doc) && (
                    <a
                      href={`/api/admin/receipts/${encodeURIComponent(orderKey)}/pdf`}
                      className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
                      style={{ clipPath: PIXEL_STEP_SM }}
                    >
                      DOWNLOAD PDF
                    </a>
                  )}
                </div>
              </div>
              <ReceiptDocument doc={doc} />
              <p className="mt-4 text-xs text-neutral-500 print:hidden">
                Razorpay order {order.providerOrderId || order.id} · payment {order.providerPaymentId || "—"} · SKU {order.skuId}
              </p>
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
