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
          if (!m.available.payments) return <p role="status">The payments report is unavailable. Try again later.</p>;
          const paid = m.payments.filter((p) => p.status === "paid");
          const paidMarket = m.marketplaceOrders.filter((o) => o.status === "paid" && o.amount > 0);
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h1 className="text-2xl font-semibold text-white">Payments & receipts</h1>
                <p className="text-sm text-neutral-400">
                  {paid.length} subscriptions + {paidMarket.length} store orders · {money(m.revenue.INR.allTime, "INR")}
                  {m.revenue.USD.allTime ? ` + ${money(m.revenue.USD.allTime, "USD")}` : ""} in total
                </p>
              </div>
              {m.problems.length > 0 && <p className="text-sm text-amber-200">{m.problems.join(" ")}</p>}
              <section aria-label="Payment charts" className="grid gap-4 lg:grid-cols-2">
                <BarChart title="Revenue per month, rupees (12 months)" points={m.revenueByMonthINR} valueKind="inr" labelKind="month" />
                <BarChart title="Paid invoices per month (12 months)" points={m.paymentsByMonth} labelKind="month" />
                <RankBars title="Invoices by outcome" items={m.paymentOutcomes} color={SERIES.sage} empty="No invoices yet." />
                {m.available.users && <RankBars title="Paying accounts by plan" items={[{ label: "Pro", value: m.totals.pro }, { label: "Ultra", value: m.totals.ultra }, { label: "Cancelling", value: m.totals.cancelling }, { label: "Lapsed", value: m.totals.lapsed }]} color={SERIES.violet} />}
              </section>
              <p className="text-sm text-neutral-500">
                Every Razorpay subscription invoice for the key this site uses. Open a paid one to see or print the
                receipt the customer gets. Refunds are made in the Razorpay Dashboard under Payments.
              </p>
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
                        <td className="px-4 py-3 text-right tabular-nums text-neutral-200">{money(p.amount, p.currency)}</td>
                        <td className="px-4 py-3 text-right">
                          {p.status === "paid"
                            ? <span className="inline-flex gap-3"><Link href={`/admin/payments/${p.id}`} className="text-sun-soft hover:underline">View</Link><a href={`/api/admin/receipts/${p.id}/pdf`} className="text-neutral-300 hover:text-white hover:underline">PDF</a></span>
                            : <span className="text-neutral-600">—</span>}
                        </td>
                      </tr>
                    ))}
                    {!m.payments.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">No subscription payments yet.</td></tr>}
                  </tbody>
                </table>
              </div>

              <section aria-label="Marketplace purchases" className="space-y-3 pt-2">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="text-lg font-semibold text-white">Marketplace orders (Themes, Pets &amp; Bundles)</h2>
                  <p className="text-xs text-neutral-400">
                    {paidMarket.length} paid · {m.marketplaceTotals.freeClaims} free claims ·{" "}
                    {money(m.marketplaceTotals.revenue.INR.allTime, "INR")}
                    {m.marketplaceTotals.revenue.USD.allTime ? ` + ${money(m.marketplaceTotals.revenue.USD.allTime, "USD")}` : ""}
                  </p>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-white/[0.07]">
                  <table className="w-full min-w-[820px] text-sm">
                    <thead className="bg-white/[0.03] text-left text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-medium">Date</th>
                        <th scope="col" className="px-4 py-3 font-medium">Pack</th>
                        <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                        <th scope="col" className="px-4 py-3 font-medium">Status</th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">Amount</th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {m.marketplaceOrders.map((ord) => {
                        const orderRef = ord.providerOrderId || ord.id;
                        return (
                          <tr key={`${ord.id}-${orderRef}`} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 text-neutral-300">{longDate(ord.paidAt ?? ord.createdAt)}</td>
                            <td className="px-4 py-3">
                              <span className="block font-medium text-neutral-100">{ord.itemName}</span>
                              <span className="block font-mono text-[11px] uppercase text-neutral-500">{ord.kind} · {ord.skuId}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="block text-neutral-200">{ord.name || "—"}</span>
                              <span className="block text-xs text-neutral-500">{ord.email || ord.userId}</span>
                            </td>
                            <td className="px-4 py-3 text-neutral-300">{STATUS[ord.status] || ord.status}</td>
                            <td className="px-4 py-3 text-right tabular-nums text-neutral-200">
                              {ord.amount <= 0 ? "Free" : money(ord.amount, ord.currency)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {ord.status === "paid" && ord.amount > 0 ? (
                                <span className="inline-flex gap-3">
                                  <Link href={`/admin/payments/${encodeURIComponent(orderRef)}`} className="text-sun-soft hover:underline">View</Link>
                                  <a href={`/api/admin/receipts/${encodeURIComponent(orderRef)}/pdf`} className="text-neutral-300 hover:text-white hover:underline">PDF</a>
                                </span>
                              ) : (
                                <span className="text-neutral-600">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {!m.marketplaceOrders.length && (
                        <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">No marketplace orders yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
