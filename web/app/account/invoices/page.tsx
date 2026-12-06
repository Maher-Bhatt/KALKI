import Link from "next/link";
import { Suspense } from "react";
import { currentAccount, longDate, money } from "@/lib/account";
import { listInvoices, razorpayConfig, toPaymentRow, type PaymentRow } from "@/lib/billing/razorpay";
import { planLine, receiptNumbersFor } from "@/lib/billing/receiptStore";
import { PIXEL_STEP, PIXEL_STEP_SM, PIXEL_SURFACE_STYLE, pixelFont } from "../../pixelBilling";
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
        <div className="relative">
          <div aria-hidden="true" className="absolute -inset-[2px] bg-[#f97316]/60" style={{ clipPath: PIXEL_STEP }} />
          <div className="relative bg-[#09090b] px-6 py-14 text-center" style={PIXEL_SURFACE_STYLE}>
            <p className={`${pixelFont.className} text-base text-white`}>NO RECEIPTS YET</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-neutral-400">When you subscribe to Pro or Ultra, a numbered receipt for every payment appears here.</p>
            <Link
              href="/pricing"
              className={`${pixelFont.className} mt-5 inline-block bg-[#f97316] px-5 py-2.5 text-[12px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
              style={{ clipPath: PIXEL_STEP_SM }}
            >
              SEE PLANS
            </Link>
          </div>
        </div>
      ) : (
        <div className="relative">
          <div aria-hidden="true" className="absolute -inset-[2px] bg-[#f97316]/75" style={{ clipPath: PIXEL_STEP }} />
          <div className="relative overflow-x-auto bg-[#09090b]" style={{ clipPath: PIXEL_STEP }}>
            <table className="w-full text-left text-sm">
              <thead className={`${pixelFont.className} bg-[#f97316]/[0.1] text-[10px] tracking-[0.14em] text-[#fdba74]`}>
                <tr>
                  <th scope="col" className="px-4 py-3.5 font-normal">RECEIPT</th>
                  <th scope="col" className="hidden px-4 py-3.5 font-normal md:table-cell">PLAN</th>
                  <th scope="col" className="px-4 py-3.5 font-normal">DATE</th>
                  <th scope="col" className="px-4 py-3.5 text-right font-normal">AMOUNT</th>
                  <th scope="col" className="px-4 py-3.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {paid.map((r) => (
                  <tr key={r.id} className="transition hover:bg-white/[0.03]">
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-[12.5px] text-neutral-100">{numbers[r.id]}</span>
                      <span
                        className={`${pixelFont.className} ml-2 inline-block bg-emerald-400 px-2 py-0.5 text-[9.5px] font-bold tracking-[0.08em] text-[#052e1c]`}
                        style={{ clipPath: PIXEL_STEP_SM }}
                      >
                        PAID
                      </span>
                    </td>
                    <td className="hidden px-4 py-3.5 text-neutral-400 md:table-cell">{planName}</td>
                    <td className="px-4 py-3.5 text-neutral-300">{r.paidAt ? longDate(r.paidAt) : "—"}</td>
                    <td className="px-4 py-3.5 text-right font-medium tabular-nums text-neutral-100">{money(r.amount, r.currency)}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <Link href={`/account/receipts/${r.id}`} className="mr-3 text-neutral-300 underline-offset-4 hover:text-[#fdba74] hover:underline">View</Link>
                      <a
                        href={`/api/account/receipts/${r.id}/pdf`}
                        className={`${pixelFont.className} inline-block bg-[#f97316] px-2.5 py-1 text-[10px] tracking-[0.08em] text-[#09090b] transition hover:bg-[#fb923c]`}
                        style={{ clipPath: PIXEL_STEP_SM }}
                      >
                        PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-4 text-xs text-neutral-500">Receipts are for payments made through Razorpay. They are not GST tax invoices.</p>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#09090b] px-5 py-4 ring-1 ring-inset ring-[#f97316]/35" style={{ clipPath: PIXEL_STEP_SM }}>
      <p className={`${pixelFont.className} text-[10px] tracking-[0.14em] text-neutral-500`}>{label.toUpperCase()}</p>
      <p className={`${pixelFont.className} mt-1.5 text-lg font-bold tabular-nums text-[#fdba74]`}>{value}</p>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-neutral-400">{children}</p>;
}
