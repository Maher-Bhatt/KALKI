import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { currentAccount, longDate, money, PLAN_NAME } from "@/lib/account";
import { invoiceFor, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { LEGAL } from "@/lib/legal";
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

      <article className="rounded-2xl border border-white/[0.08] bg-[#0f1014] p-8 print:border-0 print:bg-white print:p-0 print:text-black">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-6 print:border-black/20">
          <div>
            <p className="font-mono text-xs font-bold tracking-[0.26em]">KALKI</p>
            <h1 className="mt-3 text-2xl font-semibold">Payment receipt</h1>
            <p className="mt-1 text-sm text-neutral-400 print:text-black/60">Receipt no. {row.id}</p>
          </div>
          <div className="text-right text-sm text-neutral-400 print:text-black/70">
            <p className="font-medium text-neutral-100 print:text-black">{LEGAL.operator}</p>
            <p className="max-w-[16rem]">{LEGAL.address}</p>
            <p>{LEGAL.email}</p>
          </div>
        </header>

        <dl className="grid gap-x-8 gap-y-4 py-6 text-sm sm:grid-cols-2">
          <Item label="Billed to" value={`${a.name}${a.email ? ` · ${a.email}` : ""}`} />
          <Item label="Date paid" value={row.paidAt ? longDate(row.paidAt) : "—"} />
          <Item label="Payment reference" value={row.paymentId || "—"} />
          <Item label="Status" value="Paid" />
        </dl>

        <table className="w-full text-sm">
          <thead className="border-y border-white/[0.08] text-left text-[11px] uppercase tracking-[0.14em] text-neutral-500 print:border-black/20 print:text-black/60">
            <tr><th scope="col" className="py-2 font-medium">Description</th><th scope="col" className="py-2 text-right font-medium">Amount</th></tr>
          </thead>
          <tbody>
            <tr>
              <td className="py-3">
                {planName}
                {row.periodStart && row.periodEnd && (
                  <span className="block text-neutral-400 print:text-black/60">{longDate(row.periodStart)} – {longDate(row.periodEnd)}</span>
                )}
              </td>
              <td className="py-3 text-right tabular-nums">{money(row.amount, row.currency)}</td>
            </tr>
          </tbody>
          <tfoot className="border-t border-white/[0.08] print:border-black/20">
            <tr><th scope="row" className="py-3 text-left font-semibold">Total paid</th><td className="py-3 text-right font-semibold tabular-nums">{money(row.amount, row.currency)}</td></tr>
          </tfoot>
        </table>

        <p className="mt-6 text-xs leading-relaxed text-neutral-500 print:text-black/60">
          This is a receipt for a payment made through Razorpay. It is not a tax invoice. Questions about this payment:{" "}
          {LEGAL.email}.
        </p>
      </article>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-[0.14em] text-neutral-500 print:text-black/60">{label}</dt>
      <dd className="mt-1 break-words">{value}</dd>
    </div>
  );
}
