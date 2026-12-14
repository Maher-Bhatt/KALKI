import { longDate, money } from "@/lib/account";
import type { PaymentRow } from "@/lib/billing/razorpay";
import { LEGAL } from "@/lib/legal";
import { Logo } from "./Logo";
import { PIXEL_STEP, PIXEL_STEP_SM, PIXEL_SURFACE_STYLE, pixelFont } from "./pixelBilling";

function planTag(planName: string): string {
  const up = planName.toUpperCase();
  if (up.includes("ULTRA")) return "ULTRA";
  if (up.includes("PRO")) return "PRO";
  if (up.includes("THEME")) return "THEME";
  if (up.includes("PET")) return "PET";
  if (up.includes("OUTFIT")) return "OUTFIT";
  if (up.includes("BUNDLE")) return "BUNDLE";
  return "";
}

/**
 * The payment receipt as a page, shared by the customer's account pages and the admin console.
 * Styled to match PixelPlanCard and the downloadable pixel PDF (lib/billing/receipt.ts).
 * Deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are shown.
 */
export function ReceiptDocument({ row, planName, billedTo, number }: { row: PaymentRow; planName: string; billedTo: string; number: string }) {
  const tag = planTag(planName);
  return (
    <article className="relative">
      <div aria-hidden="true" className="absolute -inset-[2px] bg-[#f97316] opacity-90 print:hidden" style={{ clipPath: PIXEL_STEP }} />
      <div
        className="relative overflow-hidden bg-[#09090b] px-6 py-7 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.8)] sm:px-8 print:!bg-white print:!bg-none print:px-0 print:text-black print:shadow-none"
        style={PIXEL_SURFACE_STYLE}
      >
        <div aria-hidden="true" className="kl-pixel-glow pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-[#f97316]/20 blur-3xl print:hidden" />

        <header className="relative flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#f97316] pb-6 print:border-black/25">
          <div className="flex items-center gap-4">
            <Logo className="size-12 [image-rendering:pixelated]" />
            <div>
              <div className="flex items-center gap-2.5">
                <p className={`${pixelFont.className} text-2xl font-bold leading-none tracking-[0.06em] text-white print:text-black`}>KALKI</p>
                {tag && (
                  <span className={`${pixelFont.className} bg-[#f97316] px-2 py-0.5 text-[11px] font-bold text-[#09090b]`} style={{ clipPath: PIXEL_STEP_SM }}>
                    {tag}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-neutral-400 print:text-black/60">AI desktop companion for Windows</p>
            </div>
          </div>

          <div className="text-right">
            <h1 className={`${pixelFont.className} text-2xl font-bold leading-none tracking-[0.08em] text-[#fb923c] print:text-black`}>RECEIPT</h1>
            <p className="mt-1.5 font-mono text-xs text-neutral-300 print:text-black/70">No. {number}</p>
            <span
              className={`${pixelFont.className} mt-2 inline-block bg-emerald-400 px-3 py-1 text-[10.5px] font-bold tracking-[0.12em] text-[#052e1c]`}
              style={{ clipPath: PIXEL_STEP_SM }}
            >
              PAID
            </span>
          </div>
        </header>

        <div className="relative mt-6 grid gap-3 text-sm sm:grid-cols-2">
          <div className="bg-white/[0.035] px-4 py-3.5 ring-1 ring-inset ring-white/[0.08] print:bg-black/[0.03] print:ring-black/15" style={{ clipPath: PIXEL_STEP_SM }}>
            <p className={`${pixelFont.className} text-[10px] tracking-[0.14em] text-[#fb923c] print:text-black/60`}>FROM</p>
            <p className="mt-2 font-semibold text-white print:text-black">{LEGAL.operator}</p>
            <p className="text-neutral-400 print:text-black/70">{LEGAL.address}</p>
            <p className="text-neutral-400 print:text-black/70">{LEGAL.email}</p>
          </div>
          <div className="bg-white/[0.035] px-4 py-3.5 ring-1 ring-inset ring-white/[0.08] print:bg-black/[0.03] print:ring-black/15" style={{ clipPath: PIXEL_STEP_SM }}>
            <p className={`${pixelFont.className} text-[10px] tracking-[0.14em] text-[#fb923c] print:text-black/60`}>BILLED TO</p>
            <p className="mt-2 break-words font-semibold text-white print:text-black">{billedTo}</p>
          </div>
        </div>

        <dl className="relative mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Item label="Receipt no." value={number} mono />
          <Item label="Date paid" value={row.paidAt ? longDate(row.paidAt) : "—"} />
          <Item label="Payment ref." value={row.paymentId || "—"} mono />
          <Item label="Paid via" value="Razorpay" />
        </dl>

        <div aria-hidden="true" className="relative mt-6 grid grid-cols-24 gap-[3px] print:hidden">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} className={`h-1.5 ${i >= 21 ? "bg-[#fdba74]" : i >= 16 ? "bg-[#fb923c]" : "bg-[#f97316]"}`} />
          ))}
        </div>

        <div className="relative mt-6">
          <div
            className="border border-[#f97316]/60 bg-[#f97316]/[0.11] px-4 py-2.5 print:border-black/25 print:bg-black/[0.05]"
            style={{ clipPath: PIXEL_STEP_SM }}
          >
            <div className={`${pixelFont.className} grid grid-cols-12 gap-2 text-[10px] tracking-[0.12em] text-[#fdba74] print:text-black/70`}>
              <span className="col-span-5">DESCRIPTION</span>
              <span className="col-span-4">SERVICE PERIOD</span>
              <span className="col-span-3 text-right">AMOUNT</span>
            </div>
          </div>
          <div
            className="mt-2 grid grid-cols-12 items-center gap-2 bg-white/[0.035] px-4 py-4 text-sm ring-1 ring-inset ring-white/[0.08] print:bg-white print:ring-black/15"
            style={{ clipPath: PIXEL_STEP_SM }}
          >
            <div className="col-span-5 font-medium text-white print:text-black">{planName}</div>
            <div className="col-span-4 text-xs text-neutral-400 print:text-black/70">
              {row.periodStart && row.periodEnd
                ? `${longDate(row.periodStart)} – ${longDate(row.periodEnd)}`
                : "One-time unlock (Lifetime)"}
            </div>
            <div className="col-span-3 text-right font-semibold tabular-nums text-white print:text-black">{money(row.amount, row.currency)}</div>
          </div>
        </div>

        <div className="relative mt-6 ml-auto max-w-sm space-y-2.5 text-sm">
          <div className="flex justify-between px-1 text-neutral-400 print:text-black/70">
            <span>Subtotal</span>
            <span className="tabular-nums text-neutral-200 print:text-black">{money(row.amount, row.currency)}</span>
          </div>
          <div
            className="flex items-center justify-between border border-[#f97316] border-l-4 bg-[#f97316]/[0.14] px-4 py-3.5 print:border-black/30 print:bg-black/[0.04]"
            style={{ clipPath: PIXEL_STEP_SM }}
          >
            <span className={`${pixelFont.className} text-xs tracking-[0.12em] text-[#fdba74] print:text-black`}>TOTAL PAID</span>
            <span className={`${pixelFont.className} text-xl font-bold tabular-nums text-[#fdba74] print:text-black`}>{money(row.amount, row.currency)}</span>
          </div>
        </div>

        <div className="relative mt-8 border-t border-white/[0.08] pt-5 print:border-black/15">
          <p className={`${pixelFont.className} text-xs tracking-[0.08em] text-white print:text-black`}>THANK YOU FOR SUPPORTING KALKI</p>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400 print:text-black/60">
            This is a receipt for a subscription payment made through Razorpay. It is not a GST tax invoice: no tax has been charged or shown.
            Questions about this payment: {LEGAL.email}.
          </p>
        </div>
      </div>
    </article>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="bg-white/[0.035] px-3.5 py-3 ring-1 ring-inset ring-white/[0.06] print:bg-black/[0.03] print:ring-black/15" style={{ clipPath: PIXEL_STEP_SM }}>
      <dt className={`${pixelFont.className} text-[9.5px] tracking-[0.12em] text-neutral-500 print:text-black/60`}>{label.toUpperCase()}</dt>
      <dd className={`mt-1 truncate font-medium text-neutral-100 print:text-black ${mono ? "font-mono text-[12px]" : ""}`} title={value}>{value}</dd>
    </div>
  );
}
