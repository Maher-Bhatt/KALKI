import { money } from "@/lib/account";
import { NO_GST_CHARGED, pdfDate, RECEIPT_UNAVAILABLE, type ReceiptDoc } from "@/lib/billing/receipt";
import { Logo } from "./Logo";

export function ReceiptUnavailable() {
  return <p role="status" className="rounded-xl border border-white/10 px-5 py-4 text-sm text-ink">{RECEIPT_UNAVAILABLE}</p>;
}

export function ReceiptDocument({ doc }: { doc: ReceiptDoc }) {
  const amount = money(doc.amount, doc.currency);
  const coverage = doc.periodStart && doc.periodEnd
    ? `${doc.cadence} · ${pdfDate(doc.periodStart)} to ${pdfDate(doc.periodEnd)}`
    : doc.cadence === "One-time purchase" ? "One-time purchase · Lifetime unlock" : doc.cadence;

  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-coal text-ink print:overflow-visible print:rounded-none print:border-0 print:bg-white print:text-black">
      <header
        className="grid gap-12 rounded-t-2xl border-b border-sun/25 bg-cover bg-center px-5 py-6 sm:px-8 print:gap-6 print:border-black/20 print:bg-[none]!"
        style={{ backgroundImage: "url('/art/receipt-afterglow.jpg')" }}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xl font-semibold text-sun-soft print:text-black">
            <Logo className="size-[30px]" /><span className="font-mono tracking-wider">KALKI</span>
          </div>
          <span className="rounded-full border border-sage/60 bg-night px-3 py-1 text-xs font-semibold text-sage print:border-black/40 print:bg-white print:text-black">PAID</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Payment receipt</h1>
          <p className="mt-2 font-mono text-sm text-sun-soft print:text-black">{doc.number}</p>
        </div>
      </header>

      <div className="space-y-7 px-5 py-6 sm:px-8 print:space-y-5">
        <section className="grid gap-4 sm:grid-cols-3 print:grid-cols-3" aria-label="Seller, buyer and dates">
          <div className="min-w-0 break-words">
            <h2 className="mb-1 text-sm text-ink/75 print:text-black/70">Sold by</h2>
            <p className="text-sm font-semibold">{doc.seller.name}</p>
            <p className="whitespace-pre-line text-sm text-ink/75 print:text-black/70">{doc.seller.address}</p>
          </div>
          <div className="min-w-0 break-words">
            <h2 className="mb-1 text-sm text-ink/75 print:text-black/70">Billed to</h2>
            <p className="text-sm font-semibold">{doc.billedName}</p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1 text-sm sm:justify-self-end print:justify-self-end">
            <dt className="text-ink/75 print:text-black/70">Issued</dt><dd>{pdfDate(doc.issuedAt)}</dd>
            <dt className="text-ink/75 print:text-black/70">Paid</dt><dd>{pdfDate(doc.paidAt)}</dd>
          </dl>
        </section>

        <section aria-label="Price breakdown">
          <table className="w-full text-sm">
            <thead className="bg-ash text-sun-soft print:bg-white print:text-black">
              <tr><th scope="col" className="px-2 py-2 text-left">Description</th><th scope="col" className="px-2 py-2 text-right">Amount</th></tr>
            </thead>
            <tbody>
              <tr className="border-b border-white/10 print:border-black/20">
                <th scope="row" className="break-words px-2 py-3 text-left font-semibold">
                  {doc.planName}<span className="block font-normal text-ink/75 print:text-black/70">{coverage}</span>
                </th>
                <td className="whitespace-nowrap px-2 py-3 text-right align-top tabular-nums">{amount}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-sun/25 bg-sun/10 px-4 py-3 print:border-black/20 print:bg-white">
            <strong className="text-sm">Total paid</strong>
            <span className="text-2xl font-bold tabular-nums text-sun-soft print:text-black">{amount}</span>
          </div>
        </section>

        <section aria-label="Payment details">
          <h2 className="mb-2 text-sm font-semibold">Payment details</h2>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt className="text-ink/75 print:text-black/70">Paid via</dt><dd>Razorpay</dd>
            <dt className="text-ink/75 print:text-black/70">Payment ID</dt><dd className="break-all font-mono">{doc.paymentId || "-"}</dd>
            <dt className="text-ink/75 print:text-black/70">Order / invoice ref.</dt><dd className="break-all font-mono">{doc.invoiceId}</dd>
          </dl>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-sm text-ink/75 print:border-black/20 print:text-black/70">
          <p>{NO_GST_CHARGED}</p>
          <a className="break-all text-sun underline underline-offset-2 print:text-black" href={`mailto:${doc.seller.email}`}>{doc.seller.email}</a>
        </footer>
      </div>
    </article>
  );
}
