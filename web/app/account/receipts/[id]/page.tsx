import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { currentAccount, PLAN_NAME } from "@/lib/account";
import { invoiceFor, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { ReceiptDocument } from "../../../ReceiptDocument";
import { SignInPrompt } from "../../SignInPrompt";
import { PrintButton } from "./PrintButton";

/**
 * A payment receipt for one paid invoice of the signed-in account's own subscription.
 * It is deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are
 * shown or invented (set one up with a CA before changing this).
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
  const inv = cfg && subId ? await invoiceFor(cfg, subId, id) : null;
  if (!inv || inv.status !== "paid") notFound();
  const row = toPaymentRow(inv);
  const planName = a.billing ? `KALKI ${PLAN_NAME[a.billing.plan]} (${a.billing.period === "yearly" ? "yearly" : "monthly"})` : "KALKI subscription";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <Link href="/account/billing#history" className="text-sm text-neutral-400 hover:text-white">← Payments</Link>
        <PrintButton />
      </div>

      <ReceiptDocument row={row} planName={planName} billedTo={`${a.name}${a.email ? ` · ${a.email}` : ""}`} />
    </div>
  );
}
