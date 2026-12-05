import { longDate, money } from "@/lib/account";
import type { PaymentRow } from "@/lib/billing/razorpay";
import { LEGAL } from "@/lib/legal";

/**
 * The payment receipt document, shared by the customer's account pages and the admin console.
 * It is deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are
 * shown or invented (set one up with a CA before changing this).
 */
export function ReceiptDocument({ row, planName, billedTo }: { row: PaymentRow; planName: string; billedTo: string }) {
  return (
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
          <Item label="Billed to" value={billedTo} />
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
