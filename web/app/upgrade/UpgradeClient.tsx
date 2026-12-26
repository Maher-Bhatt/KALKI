"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { LocaleCode, LocalizedPageContent } from "@/lib/i18n/types";
import type { sections } from "@/lib/i18n/sections";
import type { StudioCopy } from "@/lib/i18n/studio";
import { sendFunnelEvent } from "@/app/FunnelBeacon";
import { DEFAULT_LIMITS, PLAN_COPY, PRICES } from "@/lib/billing/core";

type Plan = "free" | "pro" | "ultra";
const RANK: Record<Plan, number> = { free: 0, pro: 1, ultra: 2 };
type Paid = Exclude<Plan, "free">;
type Period = "monthly" | "yearly";
type Currency = "INR" | "USD";
interface Limits { messages: number; voice: number; tokens: number }

interface FounderMemberView {
  memberNumber: number;
  meetStatus: string;
  userNote?: string;
  meetUrl: string;
  bookingUrl: string;
}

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
  billing?: { plan: Plan; period: Period; status: string; until: number; provider?: "razorpay" | "manual" | "trial" } | null;
  founders?: { total: number; claimed: number; remaining: number; available?: boolean };
  founderMember?: FounderMemberView | null;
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
const perMonth = (yearly: number, c: Currency) => (c === "INR" ? Math.round(yearly / 12) : Math.round((yearly / 12) * 100) / 100);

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

const DEFAULT_STATUS: Omit<Status, "currency"> = {
  signedIn: false,
  plan: "free",
  open: ["INR", "USD"],
  test: false,
  prices: PRICES,
  copy: PLAN_COPY,
  limits: DEFAULT_LIMITS,
  billing: null,
};

/** `defaultPeriod` picks the first billing period shown. `extras` adds the daily-limits table and the billing FAQ (for /upgrade; /pricing has its own). */
interface TranslatedPlans {
  locale: LocaleCode;
  words: typeof sections[LocaleCode];
  studio: StudioCopy;
  prices: LocalizedPageContent["pricingCardCopy"];
  signIn: string;
}

export function UpgradeClient({ extras = true, defaultPeriod = "yearly", initialCurrency, translated }: {
  initialCurrency: Currency; extras?: boolean; defaultPeriod?: Period; translated?: TranslatedPlans;
}) {
  const { user } = useUser();
  const [loadFailed, setLoadFailed] = useState(false);
  const [liveStatus, setLiveStatus] = useState<Status | null>(null);
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [busy, setBusy] = useState<Paid | "cancel" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ plan: Paid; pending: boolean; founderMember?: FounderMemberView | null } | null>(null);

  const load = useCallback(
    () => fetch("/api/billing/status", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setLiveStatus(d); }),
    [],
  );
  useEffect(() => {
    let alive = true;
    fetch("/api/billing/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!alive) return; if (d) setLiveStatus(d); else setLoadFailed(true); })
      .catch(() => { if (alive) setLoadFailed(true); });
    return () => { alive = false; };
  }, []);

  const status = liveStatus ?? { ...DEFAULT_STATUS, currency: initialCurrency };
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
            setDone({
              plan,
              pending: Boolean(v.data.pending) || v.status === 202,
              founderMember: (v.data.founderMember as FounderMemberView | null | undefined) ?? null,
            });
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
  const onTrial = b?.provider === "trial" && current !== "free";
  const open = status.open.includes(currency);
  const locked = current !== "free" && b?.status !== "cancelled";
  const yearlySave = Math.round((1 - status.prices[currency].pro.yearly / (status.prices[currency].pro.monthly * 12)) * 100);

  // All locales use the same server prices, account status and verified payment handler.
  if (translated) {
    const { locale, studio: t, words: w, prices, signIn } = translated;
    const plans = ["free", "pro", "ultra"] as const;
    const returnTo = "/" + locale + "/pricing";
    const format = (amount: number) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
    if (done) return <section className="plan-confirm" role="status">
      <h2>{NAMES[done.plan]} · {done.pending ? w.paymentPending : w.current}</h2>
      <div className="dk-actions">
        <Link href="/account/billing" className="dk-primary">{t.billing} →</Link>
        <button type="button" className="dk-try" onClick={()=>setDone(null)}>{w.back}</button>
      </div>
    </section>;
    return <section className="local-plans">
      <div className="plan-notes"><p>{w.trial}</p><p>{w.founder}</p></div>
      <div role="group" aria-label={t.billing} className="plan-toggle">
        {(["monthly","yearly"] as const).map(p => <button key={p} type="button" aria-pressed={period===p}
          disabled={busy!==null} onClick={()=>setPeriod(p)}>{p==="monthly" ? w.monthly : w.annual}</button>)}
      </div>
      {error && <p role="alert">{error}</p>}
      {loadFailed && <button className="dk-try" type="button" onClick={()=>window.location.reload()}>{w.retry}</button>}
      {status.test && open && <p role="status">Razorpay · {w.testMode}</p>}
      <div className="plan-grid">
        {plans.map(plan=>{
          const price = plan==="free" ? 0 : status.prices[currency][plan][period];
          const active = status.signedIn && !onTrial && plan===current;
          return <section className="kl-card" key={plan}>
            <h2>{NAMES[plan]}</h2>
            <strong>{format(price)}</strong>
            <p>{plan==="free" ? prices.forever : period==="monthly" ? w.monthly : w.perYear}</p>
            <ul>{prices.planLines[plan].map(line=><li key={line}>{line}</li>)}</ul>
            {active || (locked && RANK[plan] < RANK[current]) ?
              <Link href="/account/billing" className="outline-link">{active ? w.current : w.included} ↗</Link>
            : plan==="free" ? <Link href={"/"+locale+"/download"} className="outline-link">{t.get}</Link>
            : !ready ? <button disabled className="dk-primary">{loadFailed?t.checkout:"…"}</button>
            : !status.signedIn ? <SignInButton forceRedirectUrl={returnTo} signUpForceRedirectUrl={returnTo}>
                <button type="button" className="dk-primary">{signIn} · {NAMES[plan]}</button>
              </SignInButton>
            : locked ? <Link href="/account/billing" className="outline-link">{t.billing} ↗</Link>
            : <button type="button" className="dk-primary" disabled={!open || busy!==null} onClick={()=>void buy(plan)}>
                {busy===plan ? "…" : !open ? t.checkout : w.select+" · "+NAMES[plan]}
              </button>}
          </section>;
        })}
      </div>
      <p className="plan-terms">{w.terms} <Link href="/account/billing">{t.billing} ↗</Link></p>
      <div className="limit-scroll">
        <table><caption>{w.daily}</caption>
          <thead><tr><th scope="col">{w.daily}</th>{plans.map(p=><th key={p} scope="col">{NAMES[p]}</th>)}</tr></thead>
          <tbody>{(["messages","voice","tokens"] as const).map(k=><tr key={k}>
            <th scope="row">{w[k]}</th>
            {plans.map(p=><td key={p}>{status.limits[p][k].toLocaleString(locale)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>;
  }

  if (done) {
    const unlockedPerks = done.plan === "ultra"
      ? ["800 AI messages & 350 voice turns every day", "2 million daily AI tokens", "All 6 desktop pets & all 12 live scenes", "All 71 Marketplace live themes unlocked free"]
      : ["250 AI messages & 100 voice turns every day", "600,000 daily AI tokens", "3 desktop pets (Bolt, Cat, Dog) & 5 live scenes", "Screen Vision & all 15 palettes"];
    const founder = done.founderMember;
    const meetLink = founder?.meetUrl || founder?.bookingUrl || "/account";
    return (
      <div className="kl-card relative mx-auto mt-12 max-w-2xl overflow-hidden rounded-3xl border border-sun/45 bg-gradient-to-b from-sun/[0.14] via-[#120e0b] to-[#0b0908] p-8 text-center shadow-[0_32px_90px_-36px_rgba(240,162,79,0.55)] sm:p-11">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden" aria-hidden="true">
          {[
            { left: "12%", cx: "-18px", cr: "190deg", bg: "#f0a24f", delay: "0ms" },
            { left: "24%", cx: "14px", cr: "-160deg", bg: "#ffd9a8", delay: "70ms" },
            { left: "36%", cx: "-12px", cr: "240deg", bg: "#8fcf9f", delay: "40ms" },
            { left: "48%", cx: "10px", cr: "-210deg", bg: "#f0a24f", delay: "90ms" },
            { left: "60%", cx: "-14px", cr: "170deg", bg: "#ff8f6b", delay: "30ms" },
            { left: "72%", cx: "16px", cr: "-200deg", bg: "#b9a4ff", delay: "60ms" },
            { left: "86%", cx: "-20px", cr: "220deg", bg: "#ffd9a8", delay: "20ms" },
          ].map((c, idx) => (
            <span
              key={idx}
              className="kl-confetti absolute top-2 block h-2.5 w-1.5 rounded-sm"
              style={{ left: c.left, background: c.bg, animationDelay: c.delay, ["--cx" as string]: c.cx, ["--cr" as string]: c.cr }}
            />
          ))}
        </div>

        <div className="relative mx-auto grid size-14 place-items-center rounded-2xl border border-sun/45 bg-sun/20 text-sun shadow-[0_0_28px_-6px_rgba(240,162,79,0.75)]">
          <svg viewBox="0 0 16 16" className="size-7" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>

        <p className="relative mt-5 font-mono text-[11px] uppercase tracking-[0.22em] text-sun-soft">
          {done.pending ? "Payment confirmed" : "Plan unlocked"}
        </p>
        <h2 className="relative kl-display mt-2 text-4xl text-white sm:text-5xl">
          {done.pending ? "Payment received!" : `Welcome to KALKI ${NAMES[done.plan]}!`}
        </h2>
        <p className="relative mx-auto mt-3 max-w-lg text-[15px] leading-relaxed text-neutral-300">
          {done.pending
            ? "Your plan is switching on right now. KALKI on Windows updates automatically in a minute, and Razorpay is emailing your receipt."
            : "Thank you for backing KALKI! Your desktop app picks up your upgrade automatically within a minute, and your receipt is ready in your account."}
        </p>

        {founder && (
          <div className="relative mt-6 rounded-2xl border border-sun/45 bg-sun/[0.11] p-5 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-sun">
                Founders Circle · Member #{founder.memberNumber} / 100
              </span>
              <span className="rounded-full bg-sun/20 px-2.5 py-0.5 text-[11px] font-medium text-sun-soft">
                1-on-1 Meet Unlocked
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-neutral-200">
              You are one of KALKI&apos;s first 100 paid members! That unlocks a private 1-on-1 online meet with founder Maher Bhatt. Share your best time or join directly from your account.
            </p>
            <div className="mt-3.5">
              {meetLink.startsWith("http") ? (
                <a href={meetLink} target="_blank" rel="noopener noreferrer" className="kl-press inline-flex items-center gap-1.5 rounded-xl bg-sun px-4 py-2 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft">
                  Book your Founder Meet →
                </a>
              ) : (
                <Link href="/account#founder-meet-note" className="kl-press inline-flex items-center gap-1.5 rounded-xl bg-sun px-4 py-2 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft">
                  Schedule your 1-on-1 Founder Meet →
                </Link>
              )}
            </div>
          </div>
        )}

        <ul className="relative mt-6 grid gap-2.5 text-left text-sm text-neutral-200 sm:grid-cols-2">
          {unlockedPerks.map((item) => (
            <li key={item} className="flex items-start gap-2 rounded-xl border border-white/[0.08] bg-black/35 px-3.5 py-2.5">
              <Check />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="relative mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link href="/account/billing" className="kl-press rounded-xl bg-sun px-5 py-2.5 text-sm font-semibold text-[#1a0f04] shadow-[0_12px_30px_-10px_rgba(240,162,79,0.6)] hover:bg-sun-soft">
            View Plan Pass &amp; Receipts
          </Link>
          <button type="button" onClick={() => setDone(null)} className="rounded-xl border border-white/[0.12] bg-white/[0.05] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.12]">
            Back to plans
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-10">
      <div className="mb-8 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-sun/30 bg-sun/[0.07] px-5 py-4">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">
            {onTrial && b ? `3-Day Ultra Trial Active · Until ${date(b.until)}` : "3-Day Ultra Trial"}
          </p>
          <p className="mt-1 text-sm text-neutral-200">
            {onTrial
              ? "You are currently enjoying full KALKI Ultra for 3 days free. Pick Pro or Ultra below whenever you are ready."
              : "Every new account starts with 3 days of full KALKI Ultra unlocked — zero card needed."}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.12] bg-white/[0.03] px-5 py-4">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun-soft">
            {status.founderMember
              ? `Founders Circle · Your spot: #${status.founderMember.memberNumber} / 100`
              : status.founders?.available && status.founders.claimed > 0
                ? status.founders.remaining === 0
                  ? "Founders Circle · Full"
                  : `Founders Circle · ${status.founders.remaining} of ${status.founders.total} spots left`
                : "Founders Circle · First 100 Paid Users"}
          </p>
          <p className="mt-1 text-sm text-neutral-200">
            {status.founderMember
              ? "Your 1-on-1 online meet with founder Maher Bhatt is unlocked on your Account page."
              : status.founders?.available && status.founders.remaining === 0
                ? "All 100 places have been claimed. Existing members can book their meeting from Account."
                : "The first 100 paid members unlock a private 1-on-1 online meet with founder Maher Bhatt."}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.03] p-1 text-sm">
          {(["monthly", "yearly"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}
              className={`kl-press flex items-center gap-2 rounded-full px-4 py-1.5 ${period === p ? "bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-neutral-400 hover:text-neutral-200"}`}>
              {p === "monthly" ? "Monthly" : "Yearly"}
              {p === "yearly" && yearlySave > 0 && <span className="rounded-full bg-emerald-500/15 px-1.5 py-px text-[11px] font-medium text-emerald-300">Save ≈{yearlySave}%</span>}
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
          const isPaidCurrent = isCurrent && !onTrial;
          const featured = plan === "pro";
          return (
            <section key={plan} aria-labelledby={`plan-${plan}`}
              className={`kl-card kl-spot kl-lift relative flex flex-col rounded-3xl p-7 ${featured ? "bg-gradient-to-b from-sun/[0.1] to-transparent ring-1 ring-sun/40 shadow-[0_30px_80px_-40px_rgba(240,162,79,0.45)]" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 id={`plan-${plan}`} className="text-[17px] font-semibold text-neutral-100">{copy.name}</h2>
                {isCurrent && onTrial && <span className="rounded-full bg-sun/20 px-2.5 py-0.5 text-[11px] font-medium text-sun-soft">3-day trial</span>}
                {featured && !(isCurrent && onTrial) && <span className="rounded-full bg-sun/15 px-2.5 py-0.5 text-[11px] font-medium text-sun-soft">Most popular</span>}
                {isPaidCurrent && !featured && <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] text-neutral-300">Current</span>}
              </div>
              <p className="mt-1.5 text-sm text-neutral-400">{copy.tagline}</p>
              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="text-4xl font-semibold tracking-tight tabular-nums text-white">
                  {plan === "free" ? money(0, currency) : money(period === "yearly" ? perMonth(price, currency) : price, currency)}
                </span>
                <span className="text-sm text-neutral-400">{plan === "free" ? "Free plan" : "/ month"}</span>
              </div>
              <p className="mt-1 min-h-5 text-sm text-neutral-300">
                {plan !== "free" && (period === "yearly" ? `${money(price, currency)} billed yearly · Save ${money(Math.round((status.prices[currency][plan].monthly * 12 - price) * 100) / 100, currency)}` : "Billed monthly")}
              </p>

              <div className="mt-6">
                {isPaidCurrent ? (
                  <p className="rounded-xl border border-white/[0.1] py-2.5 text-center text-sm text-neutral-300">
                    {plan === "free" ? "Your current plan" : b?.status === "cancelled" ? `Active until ${date(b.until)}` : `Renews ${b ? date(b.until) : ""}`}
                  </p>
                ) : status.signedIn && current !== "free" && !onTrial && RANK[plan] < RANK[current] ? (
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
