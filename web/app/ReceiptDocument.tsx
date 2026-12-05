import { longDate, money } from "@/lib/account";
import type { PaymentRow } from "@/lib/billing/razorpay";
import { LEGAL } from "@/lib/legal";

/**
 * The payment receipt as a page, shared by the customer's account pages and the admin console.
 * The same receipt downloads as a PDF built on the server (lib/billing/receipt.ts).
 * It is deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are
 * shown or invented (set one up with a CA before changing this).
 */
export function ReceiptDocument({ row, planName, billedTo, number }: { row: PaymentRow; planName: string; billedTo: string; number: string }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0f1014] shadow-[0_30px_80px_-40px_rgba(0,0,0,0.8)] print:border-0 print:bg-white print:text-black print:shadow-none">
      <header className="relative flex flex-wrap items-start justify-between gap-4 bg-[#111218] px-8 pb-7 pt-8 print:bg-white print:px-0">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[10px] bg-[#f0a24f] font-bold text-[#111218]" aria-hidden="true">K</span>
          <div>
            <p className="text-lg font-bold tracking-[0.08em]">KALKI</p>
            <p className="text-xs text-neutral-400 print:text-black/60">AI desktop companion for Windows</p>
          </div>
        </div>
        <div className="text-right">
          <h1 className="text-2xl font-bold tracking-[0.12em]">RECEIPT</h1>
          <p className="mt-1 font-mono text-xs text-neutral-400 print:text-black/60">No. {number}</p>
          <span className="mt-2 inline-block rounded-full bg-emerald-500/90 px-3 py-0.5 text-[11px] font-bold tracking-wider text-white">PAID</span>
        </div>
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#f0a24f] via-[#f5b86a] to-[#c77429]" aria-hidden="true" />
      </header>

      <div className="px-8 pb-8 print:px-0">
        <div className="grid gap-6 py-7 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-neutral-500">From</p>
            <p className="mt-2 font-semibold text-neutral-100 print:text-black">{LEGAL.operator}</p>
            <p className="text-neutral-400 print:text-black/70">{LEGAL.address}</p>
            <p className="text-neutral-400 print:text-black/70">{LEGAL.email}</p>
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Billed to</p>
            <p className="mt-2 break-words font-semibold text-neutral-100 print:text-black">{billedTo}</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-white/[0.06] text-sm sm:grid-cols-4 print:bg-black/10">
          <Item label="Receipt no." value={number} mono />
          <Item label="Date paid" value={row.paidAt ? longDate(row.paidAt) : "—"} />
          <Item label="Payment ref." value={row.paymentId || "—"} mono />
          <Item label="Paid via" value="Razorpay" />
        </dl>

        <table className="mt-7 w-full text-sm">
          <thead className="text-left text-[10.5px] uppercase tracking-[0.14em] text-neutral-500 print:text-black/60">
            <tr className="border-b border-white/[0.08] print:border-black/20">
              <th scope="col" className="pb-2 font-semibold">Description</th>
              <th scope="col" className="pb-2 font-semibold">Service period</th>
              <th scope="col" className="pb-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-white/[0.06] print:border-black/10">
              <td className="py-4 font-medium text-neutral-100 print:text-black">{planName}</td>
              <td className="py-4 text-neutral-400 print:text-black/70">{row.periodStart && row.periodEnd ? `${longDate(row.periodStart)} – ${longDate(row.periodEnd)}` : "—"}</td>
              <td className="py-4 text-right tabular-nums text-neutral-100 print:text-black">{money(row.amount, row.currency)}</td>
            </tr>
          </tbody>
        </table>

        <div className="mt-5 ml-auto max-w-xs space-y-2 text-sm">
          <div className="flex justify-between text-neutral-400 print:text-black/70"><span>Subtotal</span><span className="tabular-nums">{money(row.amount, row.currency)}</span></div>
          <div className="flex items-center justify-between rounded-xl border-l-[3px] border-[#f0a24f] bg-[#f0a24f]/[0.08] px-4 py-3">
            <span className="font-semibold">Total paid</span>
            <span className="text-lg font-bold tabular-nums text-[#f5b86a] print:text-[#a75d1c]">{money(row.amount, row.currency)}</span>
          </div>
        </div>

        <p className="mt-8 text-sm font-semibold">Thank you for supporting KALKI.</p>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500 print:text-black/60">
          This is a receipt for a subscription payment made through Razorpay. It is not a GST tax invoice: no tax has been charged or shown.
          Questions about this payment: {LEGAL.email}.
        </p>
      </div>
    </article>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="bg-[#14151b] px-4 py-3 print:bg-white">
      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-500 print:text-black/60">{label}</dt>
      <dd className={`mt-1 truncate font-medium text-neutral-100 print:text-black ${mono ? "font-mono text-[12.5px]" : ""}`} title={value}>{value}</dd>
    </div>
  );
}
