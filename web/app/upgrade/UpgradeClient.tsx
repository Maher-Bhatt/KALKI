"use client";

import { SignInButton } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";

type Plan = "free" | "pro" | "ultra";
type Period = "monthly" | "yearly";
type Currency = "INR" | "USD";

interface Status {
  signedIn: boolean;
  plan: Plan;
  open: Currency[];
  currency: Currency;
  test: boolean;
  prices: Record<Currency, Record<"pro" | "ultra", Record<Period, number>>>;
  copy: Record<Plan, { name: string; tagline: string; features: string[] }>;
  billing?: { plan: Plan; period: Period; status: string; until: number } | null;
}

interface RazorpayResult { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }
declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open(): void } }
}

const money = (n: number, c: Currency) =>
  c === "INR" ? `₹${n.toLocaleString("en-IN")}` : `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const date = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Checkout didn't load. Check your connection."));
    document.head.appendChild(s);
  });
}

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data } as { ok: boolean; status: number; data: Record<string, unknown> };
}

export function UpgradeClient() {
  const [status, setStatus] = useState<Status | null>(null);
  const [period, setPeriod] = useState<Period>("monthly");
  const [picked, setPicked] = useState<Currency | null>(null);
  const [busy, setBusy] = useState<Plan | "cancel" | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const refresh = useCallback(
    () => fetch("/api/billing/status", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setStatus(d); }),
    [],
  );
  useEffect(() => {
    let alive = true;
    fetch("/api/billing/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d) setStatus(d); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const buy = async (plan: "pro" | "ultra") => {
    setNote(null);
    setBusy(plan);
    try {
      const start = await post("/api/billing/razorpay/subscribe", { plan, period, currency });
      if (!start.ok) throw new Error(String(start.data.error || "Couldn't start the payment."));
      await loadCheckout();
      await new Promise<void>((resolve, reject) => {
        const rz = new window.Razorpay!({
          key: start.data.keyId,
          subscription_id: start.data.subscriptionId,
          name: "KALKI",
          description: `${plan === "pro" ? "Pro" : "Ultra"}, ${period}`,
          theme: { color: "#f97316" },
          modal: { ondismiss: () => reject(new Error("")) },
          handler: async (r: RazorpayResult) => {
            const v = await post("/api/billing/razorpay/verify", r);
            if (v.ok && !v.data.pending) {
              setNote({ tone: "ok", text: `You're on ${plan === "pro" ? "Pro" : "Ultra"}. KALKI on your PC picks it up within a minute.` });
            } else {
              setNote({ tone: v.ok || v.status === 202 ? "ok" : "err", text: String(v.data.error || "Payment received. Your plan switches on in a minute.") });
            }
            resolve();
          },
        });
        rz.open();
      });
      await refresh();
    } catch (err) {
      const text = (err as Error).message;
      if (text) setNote({ tone: "err", text });
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (!window.confirm("Cancel your plan? You keep it until the end of the period you've paid for, and it won't renew.")) return;
    setBusy("cancel");
    const r = await post("/api/billing/cancel");
    setNote(r.ok ? { tone: "ok", text: `Cancelled. Your plan stays until ${date(Number(r.data.until))}.` } : { tone: "err", text: String(r.data.error || "Couldn't cancel.") });
    setBusy(null);
    await refresh();
  };

  if (!status) return <div className="mt-12 h-[420px] animate-pulse rounded-2xl bg-white/[0.02]" />;
  const current = status.plan;
  const b = status.billing;
  const currency: Currency = picked ?? status.currency;
  const payments = status.open.includes(currency);

  return (
    <div className="mt-10 space-y-6">
      <div className="flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.03] p-1 text-sm">
          {(["monthly", "yearly"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}
              className={`rounded-full px-4 py-1.5 transition ${period === p ? "bg-white/[0.1] text-white" : "text-neutral-400 hover:text-neutral-200"}`}>
              {p === "monthly" ? "Monthly" : "Yearly · 2 months free"}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Currency" className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.03] p-1 text-sm">
          {(["INR", "USD"] as const).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={currency === c} onClick={() => setPicked(c)}
              className={`rounded-full px-3 py-1.5 transition ${currency === c ? "bg-white/[0.1] text-white" : "text-neutral-400 hover:text-neutral-200"}`}>
              {c === "INR" ? "₹ India" : "$ Everywhere else"}
            </button>
          ))}
        </div>
        </div>
        {status.test && payments && (
          <span className="rounded-full bg-amber-500/10 px-3 py-1 font-mono text-[11px] text-amber-300">Test mode: no real money is charged</span>
        )}
      </div>

      {note && (
        <p role="status" className={`mx-auto max-w-xl rounded-xl px-4 py-3 text-center text-sm ${note.tone === "ok" ? "bg-emerald-500/10 text-emerald-200" : "bg-red-500/10 text-red-200"}`}>
          {note.text}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {(["free", "pro", "ultra"] as const).map((plan) => {
          const copy = status.copy[plan];
          const price = plan === "free" ? 0 : status.prices[currency][plan][period];
          const isCurrent = current === plan;
          const featured = plan === "pro";
          return (
            <section key={plan} aria-labelledby={`plan-${plan}`}
              className={`obsidian-card relative flex flex-col rounded-2xl p-6 ${featured ? "border-orange-500/40" : ""}`}>
              {featured && <span className="absolute -top-2.5 left-6 rounded-full bg-[#f97316] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#090a0d]">Most picked</span>}
              <h2 id={`plan-${plan}`} className="text-lg font-semibold text-neutral-100">{copy.name}</h2>
              <p className="mt-1 min-h-[40px] text-sm text-neutral-400">{copy.tagline}</p>
              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold tabular-nums text-white">{money(price, currency)}</span>
                <span className="text-sm text-neutral-500">{plan === "free" ? "forever" : period === "monthly" ? "/ month" : "/ year"}</span>
              </p>
              {plan !== "free" && period === "yearly" && (
                <p className="text-xs text-neutral-500">{money(currency === "INR" ? Math.round(price / 12) : Math.round((price / 12) * 100) / 100, currency)} a month, billed yearly</p>
              )}
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-neutral-300">
                {copy.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-orange-400" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                {isCurrent ? (
                  <p className="rounded-xl border border-white/[0.08] py-2.5 text-center text-sm text-neutral-300">
                    {plan === "free" ? "Your plan" : b?.status === "cancelled" ? `Yours until ${date(b.until)}` : `Your plan · renews ${b ? date(b.until) : ""}`}
                  </p>
                ) : plan === "free" ? null : !status.signedIn ? (
                  <SignInButton>
                    <button type="button" className="w-full rounded-xl bg-white/[0.08] py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.14]">Sign in to upgrade</button>
                  </SignInButton>
                ) : (
                  <button type="button" disabled={!payments || busy !== null || (current !== "free" && b?.status !== "cancelled")}
                    onClick={() => void buy(plan)}
                    className={`w-full rounded-xl py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${featured ? "bg-[#f97316] text-[#090a0d] hover:bg-[#fb923c]" : "bg-white/[0.08] text-white hover:bg-white/[0.14]"}`}>
                    {busy === plan ? "Opening checkout…" : payments ? `Get ${copy.name}` : "Opening soon"}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-2 text-center text-sm text-neutral-500">
        <p>
          {currency === "INR"
            ? "Prices include GST. Pay with UPI, cards or netbanking through Razorpay."
            : "Prices in US dollars, paid by card through Razorpay. Your bank may show the charge in rupees."}
          {" "}Every plan has the same features in every country. Cancel any time; you keep the plan until the period ends.
        </p>
        {current !== "free" && b?.status !== "cancelled" && (
          <button type="button" onClick={() => void cancel()} disabled={busy !== null} className="text-neutral-400 underline-offset-4 hover:text-neutral-200 hover:underline">
            {busy === "cancel" ? "Cancelling…" : "Cancel my plan"}
          </button>
        )}
      </div>
    </div>
  );
}
