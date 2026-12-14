import Link from "next/link";
import { Suspense } from "react";
import { currentAccount, longDate, money, PLAN_NAME, planSentence, type AccountView } from "@/lib/account";
import { getFounderMember } from "@/lib/billing/founders";
import { fetchSubscriptionSummary, listInvoices, razorpayConfig, toPaymentRow, type PaymentRow } from "@/lib/billing/razorpay";
import { FoundersMeetCard } from "../FoundersMeetCard";
import { PixelPlanCard, pixelFont, pixelStep } from "./PixelPlanCard";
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
  const canCancel = a.plan !== "free" && a.state !== "trial" && b?.status !== "cancelled";
  // Server-rendered per request: "now" is when this page was made.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const [summary, founder] = await Promise.all([
    a.plan !== "free" ? fetchSubscriptionSummary(b).catch(() => null) : Promise.resolve(null),
    getFounderMember(a.userId),
  ]);

  return (
    <>
      <PageTitle title="Plan & billing" sub="Payments are handled by Razorpay. KALKI never sees your card or UPI details." />

      <PixelPlanCard a={a} s={summary} now={now} />
      <div className="border-b border-white/[0.07] pb-8 pt-6">
        <p className="max-w-2xl text-sm text-neutral-400">{planSentence(a)}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {(a.plan !== "ultra" || a.state === "trial") && (
            <Link
              href="/pricing"
              className={`${pixelFont.className} bg-[#f97316] px-5 py-3 text-[13px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c] hover:-translate-y-0.5`}
              style={{ clipPath: pixelStep }}
            >
              {a.state === "trial" ? "CHOOSE PRO OR ULTRA" : a.plan === "free" ? "LEVEL UP: SEE PRO AND ULTRA" : a.state === "gift" ? "KEEP PRO: SUBSCRIBE" : "GO ULTRA"}
            </Link>
          )}
          <Link href="/account/invoices" className={`${pixelFont.className} bg-white/[0.06] px-5 py-3 text-[13px] tracking-[0.08em] text-neutral-200 ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.1]`} style={{ clipPath: pixelStep }}>
            RECEIPTS
          </Link>
          {canCancel && b && <CancelSubscription planName={PLAN_NAME[a.plan]} until={longDate(b.until)} />}
        </div>
        {a.plan !== "free" && a.state !== "gift" && a.state !== "trial" && <ChangeNote a={a} />}
      </div>

      {founder && (
        <FoundersMeetCard
          initial={{
            memberNumber: founder.memberNumber,
            meetStatus: founder.meetStatus,
            userNote: founder.userNote,
            meetUrl: founder.meetUrl,
            bookingUrl: founder.bookingUrl,
          }}
        />
      )}

      <section id="history" aria-labelledby="history-title" className="pt-8">
        <h2 id="history-title" className="text-lg font-semibold text-neutral-100">Payments</h2>
        <Suspense fallback={<div className="mt-4 h-24 animate-pulse rounded-xl bg-white/[0.02]" />}>
          <History subscriptionId={b?.provider === "razorpay" ? b.subscriptionId : ""} />
        </Suspense>
      </section>
    </>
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
    paid: ["PAID", "text-[#052e1c] bg-emerald-400"],
    failed: ["FAILED", "text-red-200 bg-red-500/20"],
    pending: ["DUE", "text-[#3a2600] bg-amber-300"],
    other: ["—", "text-neutral-400 bg-white/[0.04]"],
  } as const;
  const [label, cls] = map[status];
  return (
    <span className={`${pixelFont.className} inline-block px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] ${cls}`} style={{ clipPath: pixelStep }}>
      {label}
    </span>
  );
}

