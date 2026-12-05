import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DEFAULT_LIMITS } from "@/lib/billing/core";
import { LEGAL } from "@/lib/legal";
import { Band, Faq } from "../SiteUI";
import { UpgradeClient } from "../upgrade/UpgradeClient";

export const metadata: Metadata = {
  title: "Pricing: Free, Pro and Ultra",
  description: "KALKI for Windows is free on your PC. Pro (₹299 a month) and Ultra (₹799 a month) raise your daily cloud AI and voice limits. Cancel any time.",
  alternates: { canonical: "/pricing" },
};

const n = (v: number) => v.toLocaleString("en-IN");
const ROWS: { label: string; free: string; pro: string; ultra: string }[] = [
  { label: "Everything on your PC (notch, Bolt, Planner, Shield, music, timers, screen time, offline voice)", free: "✓", pro: "✓", ultra: "✓" },
  { label: "Cloud AI messages a day", free: n(DEFAULT_LIMITS.free.messages), pro: n(DEFAULT_LIMITS.pro.messages), ultra: n(DEFAULT_LIMITS.ultra.messages) },
  { label: "Cloud voice turns a day", free: n(DEFAULT_LIMITS.free.voice), pro: n(DEFAULT_LIMITS.pro.voice), ultra: n(DEFAULT_LIMITS.ultra.voice) },
  { label: "AI tokens a day (long chats, research)", free: "100K", pro: "1M", ultra: "4M" },
  { label: "Screen understanding, research, sync", free: "Within limits", pro: "Within limits", ultra: "Within limits" },
  { label: "Neural voices", free: "Signature voice", pro: "All premium voices", ultra: "All premium voices" },
];

const BILLING_FAQ = [
  { q: "When am I charged?", a: "When you subscribe, then at the start of every month or year until you cancel. Razorpay emails you a receipt each time, and every payment is listed in your account." },
  { q: "How do I cancel?", a: <>Account → Plan &amp; billing → Cancel subscription. You keep your plan until the end of the period you paid for, and you aren&apos;t charged again. See the <Link href="/subscription-terms" className="text-orange-300 hover:underline">subscription terms</Link>.</> },
  { q: "Can I get a refund?", a: <>If KALKI isn&apos;t for you, ask within {LEGAL.refundHours} hours of your first payment for a full refund. After that, and for renewals, payments aren&apos;t refundable. The <Link href="/refunds" className="text-orange-300 hover:underline">refund policy</Link> has the details.</> },
  { q: "Can I switch between Pro and Ultra?", a: "Yes: cancel your current plan, keep it until its period ends, then choose the new one. You're never charged for two plans at once." },
  { q: "How do I pay?", a: "In India: UPI or card, in rupees. Outside India: card, in US dollars. Payments are processed by Razorpay; KALKI never sees your card or UPI details." },
  { q: "What happens when I hit a daily limit?", a: "Everything on your PC keeps working. Cloud AI and voice pause until the limit resets at midnight UTC, or until you move to a bigger plan." },
];

export default function PricingPage() {
  return (
    <main className="w-full">
      <div className="mx-auto w-full max-w-5xl px-6 pt-16">
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-orange-400">Pricing</p>
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-neutral-100 sm:text-4xl">Free on your PC. More cloud when you want it.</h1>
          <p className="text-pretty text-[15px] leading-relaxed text-neutral-400">
            Every plan includes every feature on your PC. Pro and Ultra raise how much of KALKI&apos;s cloud AI and voice you can use each day.
          </p>
        </div>
        <Suspense fallback={<div className="mt-12 h-[420px] animate-pulse rounded-2xl bg-white/[0.02]" />}>
          <UpgradeClient />
        </Suspense>
      </div>

      <Band title="Compare plans">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] text-neutral-400">
                <th scope="col" className="py-3 pr-4 font-medium"><span className="sr-only">Feature</span></th>
                <th scope="col" className="py-3 font-medium">Free</th>
                <th scope="col" className="py-3 font-medium">Pro</th>
                <th scope="col" className="py-3 font-medium">Ultra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="py-3 pr-4 font-normal text-neutral-300">{r.label}</th>
                  <td className="py-3 tabular-nums text-neutral-200">{r.free}</td>
                  <td className="py-3 tabular-nums text-neutral-200">{r.pro}</td>
                  <td className="py-3 tabular-nums text-neutral-200">{r.ultra}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[13px] text-neutral-500">Daily limits reset at midnight UTC. Yearly plans cost about ten months of the monthly price.</p>
      </Band>

      <Band title="Billing questions">
        <Faq items={BILLING_FAQ} />
      </Band>
    </main>
  );
}
