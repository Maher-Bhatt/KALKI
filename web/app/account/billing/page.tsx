import Link from "next/link";
import { Suspense } from "react";
import { currentAccount, longDate, money, PLAN_NAME, planSentence, type AccountView } from "@/lib/account";
import { listInvoices, razorpayConfig, toPaymentRow, type PaymentRow } from "@/lib/billing/razorpay";
import { PageTitle, SignInPrompt } from "../SignInPrompt";
import { CancelSubscription } from "./CancelSubscription";

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.02]" />}>
      <Billing />
    </Suspense>
  );
}

async function Billing() {
  const a = await currentAccount();
  if (!a) return <SignInPrompt what="your plan and payments" />;
  const b = a.billing;
  const canCancel = a.plan !== "free" && b?.status !== "cancelled";

  return (
    <>
      <PageTitle title="Plan & billing" sub="Payments are handled by Razorpay. KALKI never sees your card or UPI details." />

      <section aria-label="Current plan" className="border-b border-white/[0.07] pb-8">
        <dl className="grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Plan" value={`KALKI ${PLAN_NAME[a.plan]}`} />
          <Fact label="Status" value={STATE_LABEL[a.state]} />
          <Fact label="Billing" value={a.state === "gift" ? "Gift, no charge" : b && a.plan !== "free" ? (b.period === "yearly" ? "Yearly" : "Monthly") : "—"} />
          <Fact
            label={a.state === "cancelling" || a.state === "gift" ? "Ends on" : "Next billing date"}
            value={b && a.plan !== "free" ? longDate(b.until) : "—"}
          />
        </dl>
        <p className="mt-5 max-w-2xl text-sm text-neutral-400">{planSentence(a)}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {a.plan !== "ultra" && (
            <Link href="/pricing" className="rounded-xl bg-[#f97316] px-4 py-2 text-sm font-semibold text-[#090a0d] transition hover:bg-[#fb923c]">
              {a.plan === "free" ? "See Pro and Ultra" : "See Ultra"}
            </Link>
          )}
          {canCancel && b && <CancelSubscription planName={PLAN_NAME[a.plan]} until={longDate(b.until)} />}
        </div>
        {a.plan !== "free" && a.state !== "gift" && <ChangeNote a={a} />}
      </section>

      <section id="history" aria-labelledby="history-title" className="pt-8">
        <h2 id="history-title" className="text-lg font-semibold text-neutral-100">Payments</h2>
        <Suspense fallback={<div className="mt-4 h-24 animate-pulse rounded-xl bg-white/[0.02]" />}>
          <History subscriptionId={b?.provider === "razorpay" ? b.subscriptionId : ""} />
        </Suspense>
      </section>
    </>
  );
}

const STATE_LABEL: Record<AccountView["state"], string> = {
  free: "Free",
  active: "Active",
  gift: "Gift from KALKI",
  cancelling: "Cancelled, active until end of period",
  retrying: "Payment retrying",
  grace: "Payment failed, grace period",
  ended: "Ended",
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-neutral-500">{label}</dt>
      <dd className="mt-1 text-[15px] text-neutral-100">{value}</dd>
    </div>
  );
}

/** How switching works today, stated plainly (in-place plan changes aren't offered yet). */
function ChangeNote({ a }: { a: AccountView }) {
  const until = a.billing ? longDate(a.billing.until) : "";
  return (
    <p className="mt-5 max-w-2xl text-[13px] leading-relaxed text-neutral-500">
      To switch between Pro and Ultra or between monthly and yearly: cancel here, keep your plan until {until}, then pick the
      new plan on the <Link href="/pricing" className="text-neutral-300 underline-offset-4 hover:underline">pricing page</Link>.
      You&apos;re never charged for two plans at once.
    </p>
  );
}

async function History({ subscriptionId }: { subscriptionId: string }) {
  if (!subscriptionId) {
    return <p className="mt-3 text-sm text-neutral-400">No payments yet. When you subscribe, every payment and its receipt appear here.</p>;
  }
  const cfg = razorpayConfig();
  let rows: PaymentRow[] | null = null;
  if (cfg) rows = await listInvoices(cfg, subscriptionId).then((list) => list.map(toPaymentRow)).catch(() => null);
  if (!rows) {
    return (
      <p className="mt-3 text-sm text-neutral-400">
        Your payment history can&apos;t be loaded right now. Razorpay also emails a receipt for every payment. Try again later, or write to us from the{" "}
        <Link href="/support" className="text-orange-300 underline-offset-4 hover:underline">support page</Link>.
      </p>
    );
  }
  if (rows.length === 0) return <p className="mt-3 text-sm text-neutral-400">No payments yet for this subscription.</p>;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">
          <tr>
            <th scope="col" className="py-2 font-medium">Date</th>
            <th scope="col" className="py-2 font-medium">Period</th>
            <th scope="col" className="py-2 font-medium">Amount</th>
            <th scope="col" className="py-2 font-medium">Status</th>
            <th scope="col" className="py-2 font-medium"><span className="sr-only">Receipt</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="py-3 text-neutral-200">{r.paidAt ? longDate(r.paidAt) : "—"}</td>
              <td className="py-3 text-neutral-400">{r.periodStart && r.periodEnd ? `${longDate(r.periodStart)} – ${longDate(r.periodEnd)}` : "—"}</td>
              <td className="py-3 tabular-nums text-neutral-200">{money(r.amount, r.currency)}</td>
              <td className="py-3"><StatusChip status={r.status} /></td>
              <td className="py-3 text-right">
                {r.status === "paid" && (
                  <Link href={`/account/receipts/${r.id}`} className="text-orange-300 underline-offset-4 hover:underline">Receipt</Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusChip({ status }: { status: PaymentRow["status"] }) {
  const map = {
    paid: ["Paid", "text-emerald-300 bg-emerald-400/10"],
    failed: ["Failed", "text-red-300 bg-red-400/10"],
    pending: ["Due", "text-amber-300 bg-amber-400/10"],
    other: ["—", "text-neutral-400 bg-white/[0.04]"],
  } as const;
  const [label, cls] = map[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{label}</span>;
}

