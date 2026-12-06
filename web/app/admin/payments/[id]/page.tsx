import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { invoiceById, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { adminReceiptParty, receiptNumberFor } from "@/lib/billing/receiptStore";
import { ReceiptDocument } from "../../../ReceiptDocument";
import { PIXEL_STEP_SM, pixelFont } from "../../../pixelBilling";
import { PrintButton } from "../../../account/receipts/[id]/PrintButton";
import { AdminGate } from "../../AdminGate";

export default function AdminReceiptPage({ params }: PageProps<"/admin/payments/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const { id } = await params;
          const cfg = razorpayConfig();
          const inv = cfg ? await invoiceById(cfg, id) : null;
          if (!inv || !inv.subscription_id || inv.status !== "paid") notFound();
          const row = toPaymentRow(inv);
          const number = await receiptNumberFor(inv.id, inv.subscription_id, row.paidAt);
          const party = await adminReceiptParty(inv);
          const who = [party.billedName, party.billedEmail].filter(Boolean).join(" · ") || inv.subscription_id;
          return (
            <div className="mx-auto max-w-2xl">
              <div className="mb-6 flex items-center justify-between print:hidden">
                <Link href="/admin/payments" className="text-sm text-neutral-400 hover:text-white">← Payments</Link>
                <div className="flex gap-2">
                  <PrintButton />
                  <a
                    href={`/api/admin/receipts/${inv.id}/pdf`}
                    className={`${pixelFont.className} bg-[#f97316] px-4 py-2 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
                    style={{ clipPath: PIXEL_STEP_SM }}
                  >
                    DOWNLOAD PDF
                  </a>
                </div>
              </div>
              <ReceiptDocument row={row} number={number} planName={party.planName} billedTo={who} />
              <p className="mt-4 text-xs text-neutral-500 print:hidden">Razorpay invoice {inv.id} · subscription {inv.subscription_id}</p>
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
