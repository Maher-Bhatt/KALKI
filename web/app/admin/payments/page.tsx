import { EmailReceiptButton } from "./EmailReceiptButton";
import { orderState } from "@/lib/adminPolicy";
import { OrderTable } from "./OrderTable";
import Link from "next/link";
import { Suspense } from "react";
import { longDate, money } from "@/lib/account";
import { loadAdminMetrics } from "@/lib/adminMetrics";
import { AdminGate } from "../AdminGate";
import { BarChart } from "../BarChart";
import { RankBars, SERIES } from "../Charts";

const STATUS: Record<string, string> = { paid: "Paid", failed: "Failed", pending: "Due", refunded: "Refunded", other: "Other" };

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const m = await loadAdminMetrics();
          const show = m.available;
          const complete = show.payments && show.captures && show.ledger && show.ownership;
          const paid = m.payments.filter((p) => p.status === "paid");
          const paidMarket = m.marketplaceOrders.filter((o) => o.status === "paid" && o.amount > 0);
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h1 className="text-2xl font-semibold text-white">Payments & receipts</h1>
                {complete && <p className="text-sm text-neutral-400">
                  {paid.length} paid invoices + {paidMarket.length} store orders · {money(m.revenue.INR.allTime, "INR")}
                  {m.revenue.USD.allTime ? ` + ${money(m.revenue.USD.allTime, "USD")}` : ""} in loaded records
                </p>}
              </div>
              {m.problems.length > 0 && <p className="text-sm text-amber-200">{m.problems.join(" ")}</p>}
              <section aria-label="Payment charts" className="grid gap-4 lg:grid-cols-2">
                {complete && <BarChart title="Revenue per month, rupees (12 months)" points={m.revenueByMonthINR} valueKind="inr" labelKind="month" />}
                {complete && <BarChart title="Paid invoices and store orders per month (12 months)" points={m.paymentsByMonth} labelKind="month" />}
                {show.payments && <RankBars title="Invoices by outcome" items={m.paymentOutcomes} color={SERIES.sage} empty="No invoices yet." />}
                {m.available.users && <RankBars title="Cancellations and expired access" items={[{ label: "Cancelling", value: m.totals.cancelling }, { label: "Lapsed", value: m.totals.lapsed }]} color={SERIES.coral} />}
                {m.available.users && <RankBars title="Paying accounts by plan" items={[{ label: "Pro", value: m.totals.pro }, { label: "Ultra", value: m.totals.ultra }]} color={SERIES.violet} />}
              </section>
              <section id="orders" className="scroll-mt-24 space-y-4 border-t border-white/15 pt-6" aria-label="Marketplace purchases">
                <h2 className="text-xl font-medium text-white">Marketplace orders</h2>
                <p className="text-sm text-neutral-400">Unpaid checkouts are cancelled after 24 hours once verified. Payments awaiting confirmation stay pending. Totals cover loaded records only.</p>
                {m.marketplaceOrders.length > 0 ? <OrderTable rows={m.marketplaceOrders.map(o => ({
                  ref: o.providerOrderId || o.id, name: o.itemName, sku: o.skuId,
                  state: orderState(o), createdAt: o.createdAt, contact: [o.name, o.email || o.userId].filter(Boolean).join(" · "),
                  date: longDate(o.paidAt ?? o.createdAt), amount: o.amount <= 0 ? "Free" : money(o.amount, o.currency),
                }))}/> : <p role="status">{show.ledger && show.ownership && show.captures ? "No marketplace orders yet." : "Store records are unavailable or incomplete."}</p>}
              </section>
              <h2 className="text-xl font-medium text-white">Subscription invoices</h2>
              {show.payments ? (
              <div className="overflow-x-auto rounded-2xl border border-white/[0.07]">
                <table className="w-full min-w-[820px] text-sm">
                  <thead className="bg-white/[0.03] text-left text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Date</th>
                      <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                      <th scope="col" className="px-4 py-3 font-medium">Period</th>
                      <th scope="col" className="px-4 py-3 font-medium">Status</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Amount</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {m.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 text-neutral-300">{p.paidAt ? longDate(p.paidAt) : "—"}</td>
                        <td className="px-4 py-3">
                          <span className="block text-neutral-200">{p.name || "—"}</span>
                          <span className="block text-xs text-neutral-500">{p.email || p.subscriptionId}</span>
                        </td>
                        <td className="px-4 py-3 text-neutral-400">{p.periodStart && p.periodEnd ? `${longDate(p.periodStart)} – ${longDate(p.periodEnd)}` : "—"}</td>
                        <td className="px-4 py-3 text-neutral-300">{STATUS[p.status]}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-neutral-200">{p.currency === "XXX" ? "Unknown currency" : money(p.amount, p.currency)}</td>
                        <td className="px-4 py-3 text-right">
                          {p.status === "paid"
                            ? <span className="inline-flex items-center gap-3"><Link href={`/admin/payments/${p.id}`} className="text-sun-soft hover:underline">View</Link><a href={`/api/admin/receipts/${p.id}/pdf`} className="text-neutral-300 hover:text-white hover:underline">PDF</a><EmailReceiptButton receiptId={p.id} compact /></span>
                            : <span className="text-neutral-600">—</span>}
                        </td>
                      </tr>
                    ))}
                    {!m.payments.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">No subscription payments yet.</td></tr>}
                  </tbody>
                </table>
              </div>

              ) : <p role="status">Subscription invoices are unavailable.</p>}
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
