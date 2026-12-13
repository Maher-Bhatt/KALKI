"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { sendFunnelEvent } from "@/app/FunnelBeacon";
import { DEFAULT_LIMITS, PLAN_COPY, PRICES } from "@/lib/billing/core";

type Plan = "free" | "pro" | "ultra";
const RANK: Record<Plan, number> = { free: 0, pro: 1, ultra: 2 };
type Paid = Exclude<Plan, "free">;
type Period = "monthly" | "yearly";
type Currency = "INR" | "USD";
interface Limits { messages: number; voice: number; tokens: number }

interface Status {
  signedIn: boolean;
  plan: Plan;
  open: Currency[];
  /** Set by the server from where the visitor is. The page never chooses it. */
  currency: Currency;
  test: boolean;
  prices: Record<Currency, Record<Paid, Record<Period, number>>>;
  copy: Record<Plan, { name: string; tagline: string; features: string[] }>;
  limits: Record<Plan, Limits>;
  billing?: { plan: Plan; period: Period; status: string; until: number } | null;
}

interface RazorpayResult { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }
declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open(): void } }
}

const NAMES: Record<Plan, string> = { free: "Free", pro: "Pro", ultra: "Ultra" };

function money(n: number, c: Currency): string {
  if (c === "INR") return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}
const date = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const perMonth = (yearly: number, c: Currency) => (c === "INR" ? Math.round(yearly / 12) : Math.floor((yearly / 12) * 100) / 100);

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("The payment window didn't load. Check your connection and try again."));
    document.head.appendChild(s);
  });
}

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data } as { ok: boolean; status: number; data: Record<string, unknown> };
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="mt-[3px] size-4 shrink-0 text-sun" aria-hidden="true">
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Lock() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.5 7V5a2.5 2.5 0 015 0v2" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group border-b border-white/[0.07] py-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-neutral-200">
        {q}
        <span className="text-neutral-500 transition group-open:rotate-45" aria-hidden="true">+</span>
      </summary>
      <div className="mt-2 text-[14px] leading-relaxed text-neutral-400">{children}</div>
    </details>
  );
}

const DEFAULT_STATUS: Status = {
  signedIn: false,
  plan: "free",
  open: ["INR", "USD"],
  currency: "USD",
  test: false,
  prices: PRICES,
  copy: PLAN_COPY,
  limits: DEFAULT_LIMITS,
  billing: null,
};

/** `defaultPeriod` picks the first billing period shown. `extras` adds the daily-limits table and the billing FAQ (for /upgrade; /pricing has its own). */
export function UpgradeClient({ extras = true, defaultPeriod = "yearly" }: { extras?: boolean; defaultPeriod?: Period } = {}) {
  const { user } = useUser();
  const [liveStatus, setLiveStatus] = useState<Status | null>(null);
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [busy, setBusy] = useState<Paid | "cancel" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ plan: Paid; pending: boolean } | null>(null);

  const load = useCallback(
    () => fetch("/api/billing/status", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setLiveStatus(d); }),
    [],
  );
  useEffect(() => {
    let alive = true;
    fetch("/api/billing/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d) setLiveStatus(d); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const status = liveStatus ?? DEFAULT_STATUS;
  const ready = liveStatus !== null;

  const buy = async (plan: Paid) => {
    sendFunnelEvent("upgrade_start");
    setError("");
    setBusy(plan);
    try {
      const start = await post("/api/billing/razorpay/subscribe", { plan, period });
      if (!start.ok) throw new Error(String(start.data.error || "Couldn't start the payment. Try again in a minute."));
      await loadCheckout();
      await new Promise<void>((resolve, reject) => {
        const rz = new window.Razorpay!({
          key: start.data.keyId,
          subscription_id: start.data.subscriptionId,
          name: "KALKI",
          description: `KALKI ${NAMES[plan]} · ${period === "monthly" ? "Monthly" : "Yearly"}`,
          image: `${window.location.origin}/icon.png`,
          prefill: {
            name: user?.fullName || "",
            email: user?.primaryEmailAddress?.emailAddress || "",
          },
          theme: { color: "#f0a24f", backdrop_color: "#0b0908" },
          modal: { ondismiss: () => reject(new Error("")), confirm_close: true },
          handler: async (r: RazorpayResult) => {
            const v = await post("/api/billing/razorpay/verify", r);
            if (!v.ok && v.status !== 202) { reject(new Error(String(v.data.error || "We couldn't confirm that payment. If money was taken, write to us and we'll sort it out."))); return; }
            setDone({ plan, pending: Boolean(v.data.pending) || v.status === 202 });
            resolve();
          },
        });
        rz.open();
      });
      await load();
    } catch (err) {
      const text = (err as Error).message;
      if (text) setError(text);
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (!window.confirm("Cancel your plan? You keep it until the end of the period you've paid for, and it won't renew.")) return;
    setBusy("cancel");
    const r = await post("/api/billing/cancel");
    if (!r.ok) setError(String(r.data.error || "Couldn't cancel right now."));
    setBusy(null);
    await load();
  };

  const { currency } = status;
  const current = status.plan;
  const b = status.billing;
  const open = status.open.includes(currency);
  const locked = current !== "free" && b?.status !== "cancelled";
  const yearlySave = Math.round((1 - status.prices[currency].pro.yearly / (status.prices[currency].pro.monthly * 12)) * 100);

  if (done) {
    return (
      <div className="kl-card mx-auto mt-12 max-w-lg rounded-3xl p-10 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-500/15 text-emerald-300">
          <svg viewBox="0 0 16 16" className="size-6" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <h2 className="mt-5 text-2xl font-semibold text-white">{done.pending ? "Payment received" : `Welcome to ${NAMES[done.plan]}`}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-neutral-400">
          {done.pending
            ? "Your plan switches on in a minute or two. Razorpay is emailing you the receipt."
            : "KALKI on your PC picks up the new plan within a minute. Razorpay is emailing you the receipt."}
        </p>
        <button type="button" onClick={() => setDone(null)} className="mt-7 rounded-xl bg-white/[0.08] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.14]">
          Back to plans
        </button>
      </div>
    );
  }

  return (
    <div className="mt-10">
      <div className="flex flex-col items-center gap-3">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.03] p-1 text-sm">
          {(["monthly", "yearly"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}
              className={`kl-press flex items-center gap-2 rounded-full px-4 py-1.5 ${period === p ? "bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-neutral-400 hover:text-neutral-200"}`}>
              {p === "monthly" ? "Monthly" : "Yearly"}
              {p === "yearly" && yearlySave > 0 && <span className="rounded-full bg-emerald-500/15 px-1.5 py-px text-[11px] font-medium text-emerald-300">Save {yearlySave}%</span>}
            </button>
          ))}
        </div>
        <p className="text-[13px] text-neutral-400">
          {currency === "INR"
            ? "India pricing in rupees (UPI · Cards · Netbanking). The price shown is what you pay."
            : "International pricing in US dollars (Visa · Mastercard · American Express)."}
          {status.test && open && <span className="ml-2 rounded bg-amber-500/10 px-1.5 py-px font-mono text-[11px] text-amber-300">TEST MODE</span>}
        </p>
      </div>

      {error && (
        <p role="alert" className="mx-auto mt-6 max-w-xl rounded-xl bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">{error}</p>
      )}

      <div className="mt-8 grid items-stretch gap-4 md:grid-cols-3">
        {(["free", "pro", "ultra"] as const).map((plan) => {
          const copy = status.copy[plan];
          const price = plan === "free" ? 0 : status.prices[currency][plan][period];
          const isCurrent = status.signedIn && current === plan;
          const featured = plan === "pro";
          return (
            <section key={plan} aria-labelledby={`plan-${plan}`}
              className={`kl-card kl-spot kl-lift relative flex flex-col rounded-3xl p-7 ${featured ? "bg-gradient-to-b from-sun/[0.1] to-transparent ring-1 ring-sun/40 shadow-[0_30px_80px_-40px_rgba(240,162,79,0.45)]" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 id={`plan-${plan}`} className="text-[17px] font-semibold text-neutral-100">{copy.name}</h2>
                {featured && <span className="rounded-full bg-sun/15 px-2.5 py-0.5 text-[11px] font-medium text-sun-soft">Most popular</span>}
                {isCurrent && !featured && <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] text-neutral-300">Current</span>}
              </div>
              <p className="mt-1.5 text-sm text-neutral-400">{copy.tagline}</p>
              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="text-4xl font-semibold tracking-tight tabular-nums text-white">
                  {plan === "free" ? money(0, currency) : money(period === "yearly" ? perMonth(price, currency) : price, currency)}
                </span>
                <span className="text-sm text-neutral-400">{plan === "free" ? "Free plan" : "/ month"}</span>
              </div>
              <p className="mt-1 h-5 text-[13px] text-neutral-400">
                {plan !== "free" && (period === "yearly" ? `${money(price, currency)} billed once a year` : "Billed monthly")}
              </p>

              <div className="mt-6">
                {isCurrent ? (
                  <p className="rounded-xl border border-white/[0.1] py-2.5 text-center text-sm text-neutral-300">
                    {plan === "free" ? "Your current plan" : b?.status === "cancelled" ? `Active until ${date(b.until)}` : `Renews ${b ? date(b.until) : ""}`}
                  </p>
                ) : status.signedIn && current !== "free" && RANK[plan] < RANK[current] ? (
                  // A paid plan includes every plan below it: Ultra is never offered "Get Pro".
                  <p className="rounded-xl border border-white/[0.06] py-2.5 text-center text-sm text-neutral-500">
                    Included in {current === "ultra" ? "Ultra" : "Pro"}
                  </p>
                ) : plan === "free" ? (
                  <Link href="/download" className="kl-press block rounded-xl border border-white/[0.1] py-2.5 text-center text-sm font-medium text-neutral-200 hover:border-white/25 hover:bg-white/[0.04]">Download free</Link>
                ) : !ready ? (
                  <Link href="/upgrade" className={`kl-press block rounded-xl py-2.5 text-center text-sm font-semibold ${featured ? "bg-sun text-[#1a0f04] shadow-[0_10px_30px_-10px_rgba(240,162,79,0.6)] hover:bg-sun-soft" : "bg-white/[0.08] text-white hover:bg-white/[0.14]"}`}>
                    Get {copy.name}
                  </Link>
                ) : !status.signedIn ? (
                  <SignInButton>
                    <button type="button" className={`kl-press w-full rounded-xl py-2.5 text-sm font-semibold ${featured ? "bg-sun text-[#1a0f04] shadow-[0_10px_30px_-10px_rgba(240,162,79,0.6)] hover:bg-sun-soft" : "bg-white/[0.08] text-white hover:bg-white/[0.14]"}`}>
                      Sign in to get {copy.name}
                    </button>
                  </SignInButton>
                ) : (
                  <button type="button" disabled={!open || busy !== null || locked} onClick={() => void buy(plan)}
                    className={`kl-press w-full rounded-xl py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${featured ? "bg-sun text-[#1a0f04] shadow-[0_10px_30px_-10px_rgba(240,162,79,0.6)] hover:bg-sun-soft" : "bg-white/[0.08] text-white hover:bg-white/[0.14]"}`}>
                    {busy === plan ? "Opening secure checkout…" : !open ? "Opening soon" : `Get ${copy.name}`}
                  </button>
                )}
              </div>

              <ul className="mt-7 space-y-3 text-[14px] text-neutral-300">
                {copy.features.map((f) => (
                  <li key={f} className="flex gap-2.5"><Check />{f}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-neutral-400">
        <span className="flex items-center gap-1.5"><Lock />Secure checkout by Razorpay</span>
        <span>{currency === "INR" ? "UPI · Cards · Netbanking" : "Visa · Mastercard · American Express"}</span>
        <span>Cancel any time</span>
        <span>Full refund if you ask within 24 hours of your first payment</span>
      </div>

      {locked && (
        <p className="mt-4 text-center">
          <button type="button" onClick={() => void cancel()} disabled={busy !== null} className="text-[13px] text-neutral-500 underline-offset-4 transition hover:text-neutral-300 hover:underline">
            {busy === "cancel" ? "Cancelling…" : "Cancel my plan"}
          </button>
        </p>
      )}

      {extras && <>
      <section aria-labelledby="compare" className="mx-auto mt-20 max-w-3xl">
        <h2 id="compare" className="text-center text-xl font-semibold text-neutral-100">Daily cloud limits</h2>
        <p className="mt-1 text-center text-sm text-neutral-400">Everything that runs on your PC has no limit on any plan.</p>
        <div className="kl-card mt-6 overflow-hidden rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.07] text-neutral-400">
                <th scope="col" className="px-5 py-3 font-medium">Per day</th>
                {(["free", "pro", "ultra"] as const).map((p) => <th key={p} scope="col" className="px-5 py-3 text-right font-medium text-neutral-200">{NAMES[p]}</th>)}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {([["AI messages", "messages"], ["Voice turns", "voice"]] as const).map(([label, key]) => (
                <tr key={key} className="border-b border-white/[0.05] last:border-0">
                  <th scope="row" className="px-5 py-3 font-normal text-neutral-400">{label}</th>
                  {(["free", "pro", "ultra"] as const).map((p) => <td key={p} className="px-5 py-3 text-right text-neutral-200">{status.limits[p][key].toLocaleString("en-IN")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="faq" className="mx-auto mt-20 max-w-2xl">
        <h2 id="faq" className="text-xl font-semibold text-neutral-100">Questions</h2>
        <div className="mt-4">
          <Faq q="Can I cancel any time?">Yes, from this page. You keep your plan until the end of the period you paid for, and it never renews after that.</Faq>
          <Faq q="What happens when I reach the daily limit?">KALKI keeps working on your PC: music, timers, the notch, offline voice commands. Cloud answers pause until the limit resets at midnight UTC, or you can move to a bigger plan.</Faq>
          <Faq q="Can I get a refund?">Only your first payment for a plan, and only if you ask within 24 hours of paying. Renewals aren&apos;t refundable; cancel before the renewal date instead. See the <Link href="/refunds" className="text-sun-soft hover:underline">refund policy</Link>.</Faq>
          <Faq q="Is my payment safe?">Payments are handled by Razorpay, a licensed payment company. Your card, UPI or bank details go to Razorpay and never reach us.</Faq>
          <Faq q="Why is the price different in my country?">Prices are set for where you live, so KALKI is affordable everywhere. Every plan has exactly the same features in every country.</Faq>
        </div>
      </section>
      </>}
    </div>
  );
}
