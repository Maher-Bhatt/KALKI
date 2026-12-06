import { Silkscreen } from "next/font/google";
import type { AccountView } from "@/lib/account";
import { longDate, money, PLAN_NAME } from "@/lib/account";
import type { SubscriptionSummary } from "@/lib/billing/core";
import { Logo } from "../../Logo";

/**
 * The plan as a pixel-art card: KALKI's own mark (its orange pixel cross), stepped pixel
 * corners, a block meter for the current period and every billing fact in its own tile.
 * Server-rendered; the only motion is a slow glow, off under reduced motion.
 */
const pixel = Silkscreen({ weight: ["400", "700"], subsets: ["latin"], display: "swap" });

const STEP = "polygon(0 8px, 8px 8px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) calc(100% - 8px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 8px), 0 calc(100% - 8px))";
const STEP_SM = "polygon(0 4px, 4px 4px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px))";
const DAY = 86_400_000;
const BLOCKS = 24;

const STATUS: Record<AccountView["state"], { text: string; tone: "ok" | "warn" | "muted" }> = {
  free: { text: "FREE", tone: "muted" },
  active: { text: "ACTIVE", tone: "ok" },
  gift: { text: "GIFT", tone: "ok" },
  cancelling: { text: "ENDING", tone: "warn" },
  retrying: { text: "PAYMENT RETRYING", tone: "warn" },
  grace: { text: "PAYMENT FAILED", tone: "warn" },
  ended: { text: "ENDED", tone: "muted" },
};

export function PixelPlanCard({ a, s, now }: { a: AccountView; s: SubscriptionSummary | null; now: number }) {
  const b = a.billing;
  const paid = a.plan !== "free" && !!b;
  const end = b?.until ?? 0;
  const periodLen = b?.period === "yearly" ? 365 * DAY : 30 * DAY;
  const start = s?.currentPeriodStart ?? (end ? end - periodLen : 0);
  const span = Math.max(DAY, end - start);
  const usedFrac = paid ? Math.min(1, Math.max(0, (now - start) / span)) : 0;
  const daysLeft = paid ? Math.max(0, Math.ceil((end - now) / DAY)) : 0;
  const filled = paid ? Math.max(1, Math.round((1 - usedFrac) * BLOCKS)) : 0;
  const status = STATUS[a.state];
  const renews = a.state === "active";
  const currency = s?.currency ?? b?.currency ?? "INR";

  const facts: Array<[string, string]> = paid
    ? [
        ["Plan", `KALKI ${PLAN_NAME[a.plan]}`],
        ["Billing", a.state === "gift" ? "Gift, no charge" : b!.period === "yearly" ? "Yearly" : "Monthly"],
        ["Price", a.state === "gift" ? "Free" : s?.planAmount ? `${money(s.planAmount, currency)} / ${b!.period === "yearly" ? "year" : "month"}` : "—"],
        [renews ? "Next charge" : "Ends on", longDate(end)],
        ["Current period", `${longDate(start)} – ${longDate(end)}`],
        ["Member since", s?.startedAt ? longDate(s.startedAt) : b!.startedAt ? longDate(b!.startedAt) : "—"],
        ["Payments made", a.state === "gift" ? "0" : String(s?.paidCycles ?? b!.cyclesPaid ?? "—")],
        ["Total paid", a.state === "gift" ? "—" : s?.totalPaid ? money(s.totalPaid, currency) : "—"],
        ["Paid via", b!.provider === "manual" ? "Gift from KALKI" : "Razorpay"],
        ["Subscription", b!.subscriptionId ? b!.subscriptionId : "—"],
      ]
    : [];

  return (
    <section aria-label="Current plan" className="relative">
      <div aria-hidden="true" className="absolute -inset-[2px] bg-[#f97316] opacity-90" style={{ clipPath: STEP }} />
      <div
        className="relative overflow-hidden bg-[#09090b] px-6 py-7 sm:px-8"
        style={{
          clipPath: STEP,
          backgroundImage:
            "radial-gradient(rgb(249 115 22 / 0.10) 1px, transparent 1px), repeating-linear-gradient(0deg, rgb(255 255 255 / 0.025) 0 1px, transparent 1px 3px)",
          backgroundSize: "6px 6px, auto",
        }}
      >
        <div aria-hidden="true" className="kl-pixel-glow pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-[#f97316]/20 blur-3xl" />

        <div className="relative flex flex-wrap items-center gap-5">
          <Logo className="size-16 [image-rendering:pixelated]" />
          <div className="min-w-0">
            <p className={`${pixel.className} text-[11px] tracking-[0.2em] text-neutral-500`}>YOUR PLAN</p>
            <h2 className={`${pixel.className} mt-1 flex items-center gap-3 text-3xl font-bold leading-none text-white sm:text-4xl`}>
              KALKI
              <span className="bg-[#f97316] px-2.5 py-1.5 text-[#09090b]" style={{ clipPath: STEP_SM }}>{PLAN_NAME[a.plan].toUpperCase()}</span>
            </h2>
          </div>
          <span
            className={`${pixel.className} ml-auto px-3 py-1.5 text-[11px] tracking-[0.12em] ${status.tone === "ok" ? "bg-emerald-400 text-[#052e1c]" : status.tone === "warn" ? "bg-amber-300 text-[#3a2600]" : "bg-neutral-700 text-neutral-200"}`}
            style={{ clipPath: STEP_SM }}
          >
            {status.text}
          </span>
        </div>

        {paid ? (
          <>
            <div className="relative mt-7">
              <div className={`${pixel.className} mb-2 flex justify-between text-[11px] tracking-[0.1em] text-neutral-400`}>
                <span>{renews ? "UNTIL RENEWAL" : "TIME LEFT"}</span>
                <span className="text-[#fb923c]">{daysLeft} {daysLeft === 1 ? "DAY" : "DAYS"}</span>
              </div>
              <div
                role="meter"
                aria-label="Time left in this period"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((1 - usedFrac) * 100)}
                aria-valuetext={`${daysLeft} days left`}
                className="grid gap-[3px]"
                style={{ gridTemplateColumns: `repeat(${BLOCKS}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: BLOCKS }, (_, i) => (
                  <span key={i} className={`h-4 ${i < filled ? (i >= filled - 2 ? "bg-[#fdba74]" : "bg-[#f97316]") : "bg-white/[0.06]"}`} />
                ))}
              </div>
            </div>

            <dl className="relative mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k} className="bg-white/[0.035] px-4 py-3 ring-1 ring-inset ring-white/[0.06]" style={{ clipPath: STEP_SM }}>
                  <dt className={`${pixel.className} text-[10px] tracking-[0.14em] text-neutral-500`}>{k.toUpperCase()}</dt>
                  <dd className={`mt-1 truncate text-[14.5px] text-neutral-100 ${k === "Subscription" ? "font-mono text-[12.5px]" : ""}`} title={v}>{v}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <div className="relative mt-6 max-w-xl">
            <p className="text-[15px] leading-relaxed text-neutral-300">
              Everything on your PC is free. Pro and Ultra add more cloud AI and voice every day, more pets, every theme and scene, and sync across your PCs.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export { pixel as pixelFont, STEP_SM as pixelStep };
