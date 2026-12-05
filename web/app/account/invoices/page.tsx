import Link from "next/link";
import { Suspense } from "react";
import { currentAccount, longDate, money } from "@/lib/account";
import { listInvoices, razorpayConfig, toPaymentRow, type PaymentRow } from "@/lib/billing/razorpay";
import { planLine, receiptNumbersFor } from "@/lib/billing/receiptStore";
import { PageTitle, SignInPrompt } from "../SignInPrompt";

/** Every paid receipt of the signed-in account, numbered, each viewable and downloadable as a PDF. */
export default function InvoicesPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.02]" />}>
      <Invoices />
    </Suspense>
  );
}

async function Invoices() {
  const a = await currentAccount();
  if (!a) return <SignInPrompt what="your invoices" />;
  const subId = a.billing?.provider === "razorpay" ? a.billing.subscriptionId : "";
  const cfg = razorpayConfig();
  let rows: PaymentRow[] | null = [];
  if (subId && cfg) rows = await listInvoices(cfg, subId).then((l) => l.map(toPaymentRow)).catch(() => null);
  const paid = (rows ?? []).filter((r) => r.status === "paid");
  const numbers = paid.length ? await receiptNumbersFor(paid, a.userId) : {};
  const { planName } = planLine(a.billing);
  const totals = new Map<string, number>();
  for (const r of paid) totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.amount);

  return (
    <>
      <PageTitle title="Invoices" sub="A numbered receipt for every payment, ready to download as a PDF." />

      <section aria-label="Summary" className="mb-8 grid gap-3 sm:grid-cols-3">
        <Tile label="Total paid" value={totals.size ? [...totals].map(([c, v]) => money(v, c)).join(" + ") : "—"} />
        <Tile label="Receipts" value={String(paid.length)} />
        <Tile label="Last payment" value={paid[0]?.paidAt ? longDate(paid[0].paidAt) : "—"} />
      </section>

      {rows === null ? (
        <Note>
          Your receipts can&apos;t be loaded right now. Razorpay also emails a receipt for every payment. Try again later, or write to us from the{" "}
          <Link href="/support" className="text-orange-300 underline-offset-4 hover:underline">support page</Link>.
        </Note>
      ) : paid.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.1] px-6 py-14 text-center">
          <p className="font-medium text-neutral-100">No receipts yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-400">When you subscribe to Pro or Ultra, a numbered receipt for every payment appears here.</p>
          <Link href="/pricing" className="mt-5 inline-block rounded-xl bg-[#f97316] px-4 py-2 text-sm font-semibold text-[#090a0d] transition hover:bg-[#fb923c]">See plans</Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/[0.03] text-[10.5px] uppercase tracking-[0.14em] text-neutral-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Receipt</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">Plan</th>
                <th scope="col" className="px-4 py-3 font-semibold">Date</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Amount</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {paid.map((r) => (
                <tr key={r.id} className="transition hover:bg-white/[0.02]">
                  <td className="px-4 py-3.5">
                    <span className="font-mono text-[12.5px] text-neutral-100">{numbers[r.id]}</span>
                    <span className="ml-2 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-300">Paid</span>
                  </td>
                  <td className="hidden px-4 py-3.5 text-neutral-400 md:table-cell">{planName}</td>
                  <td className="px-4 py-3.5 text-neutral-300">{r.paidAt ? longDate(r.paidAt) : "—"}</td>
                  <td className="px-4 py-3.5 text-right font-medium tabular-nums text-neutral-100">{money(r.amount, r.currency)}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <Link href={`/account/receipts/${r.id}`} className="mr-3 text-neutral-300 underline-offset-4 hover:text-white hover:underline">View</Link>
                    <a href={`/api/account/receipts/${r.id}/pdf`} className="rounded-lg border border-white/[0.12] px-2.5 py-1 text-xs font-medium text-orange-200 transition hover:border-orange-300/50">PDF</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-neutral-500">Receipts are for payments made through Razorpay. They are not GST tax invoices.</p>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5 py-4">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-500">{label}</p>
      <p className="mt-1.5 text-lg font-semibold tabular-nums text-neutral-100">{value}</p>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-neutral-400">{children}</p>;
}
