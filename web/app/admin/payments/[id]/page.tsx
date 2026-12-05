import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { invoiceById, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { receiptNumberFor } from "@/lib/billing/receiptStore";
import { ReceiptDocument } from "../../../ReceiptDocument";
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
          const who = [inv.customer_details?.name, inv.customer_details?.email].filter(Boolean).join(" · ") || inv.subscription_id;
          return (
            <div className="mx-auto max-w-2xl">
              <div className="mb-6 flex items-center justify-between print:hidden">
                <Link href="/admin/payments" className="text-sm text-neutral-400 hover:text-white">← Payments</Link>
                <div className="flex gap-2">
                  <PrintButton />
                  <a href={`/api/admin/receipts/${inv.id}/pdf`} className="rounded-xl bg-[#f0a24f] px-4 py-2 text-sm font-semibold text-[#111218] transition hover:bg-[#f5b86a]">Download PDF</a>
                </div>
              </div>
              <ReceiptDocument row={row} number={number} planName="KALKI subscription" billedTo={who} />
              <p className="mt-4 text-xs text-neutral-500 print:hidden">Razorpay invoice {inv.id} · subscription {inv.subscription_id}</p>
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
