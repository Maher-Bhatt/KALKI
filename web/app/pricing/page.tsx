import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { DEFAULT_LIMITS } from "@/lib/billing/core";
import { LEGAL } from "@/lib/legal";
import { sectionAlternates, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { PLAN_LOOKS, SCENES } from "@/lib/site";
import { JsonLd } from "../JsonLd";
import { FunnelView } from "../FunnelBeacon";
import { Icon, PlanBadge, SceneImg } from "../SiteArt";
import { Band, CtaBand, Faq, Hero, PrimaryLink, SecondaryLink, stagger } from "../SiteUI";
import { RegionalPlans, PlansPlaceholder } from "../RegionalPlans";

export const metadata: Metadata = pageMetadata({
  languages: sectionAlternates("pricing"),
  path: "/pricing",
  title: "Pricing: Free, Pro and Ultra",
  description: "KALKI for Windows is free on your PC. Upgrade to Pro ($6.99/mo, ₹299 in India) or Ultra ($24.99/mo, ₹799) for higher cloud limits, pets, and scenes.",
});

const n = (v: number) => v.toLocaleString("en-IN");
const YES = "✓";
const sceneNames = (plan: "free" | "pro") => SCENES.filter((s) => s.plan === plan).map((s) => s.name).join(", ");

const GROUPS: { title: string; rows: { label: ReactNode; free: string; pro: string; ultra: string }[] }[] = [
  {
    title: "Cloud AI",
    rows: [
      { label: "AI messages a day", free: n(DEFAULT_LIMITS.free.messages), pro: n(DEFAULT_LIMITS.pro.messages), ultra: n(DEFAULT_LIMITS.ultra.messages) },
      { label: "Voice turns a day", free: n(DEFAULT_LIMITS.free.voice), pro: n(DEFAULT_LIMITS.pro.voice), ultra: n(DEFAULT_LIMITS.ultra.voice) },
      { label: "AI tokens a day (long chats, research)", free: "60K", pro: "600K", ultra: "2M" },
      { label: "Live Copilot", free: "—", pro: "Included", ultra: "Included" },
      { label: "Screen understanding (Vision)", free: "—", pro: "Included", ultra: "Included" },
      { label: "Research and sync", free: "Within limits", pro: "Within limits", ultra: "Within limits" },
    ],
  },
  {
    title: "Voice",
    rows: [
      { label: "Offline commands in English, Hinglish and Hindi", free: YES, pro: YES, ultra: YES },
      { label: "Spoken replies", free: "Hosted English & local voices", pro: "Hosted English & local voices", ultra: "Hosted English & local voices" },
    ],
  },
  {
    title: "Look and company",
    rows: [
      { label: "Desktop pets you can keep", free: `${PLAN_LOOKS.free.pets} (Bolt)`, pro: `${PLAN_LOOKS.pro.pets} (+ Cat, Dog)`, ultra: `${PLAN_LOOKS.ultra.pets} (+ Fox, Bunny, Panda)` },
      { label: "Colour palettes", free: String(PLAN_LOOKS.free.palettes), pro: String(PLAN_LOOKS.pro.palettes), ultra: String(PLAN_LOOKS.ultra.palettes) },
      { label: <>Live scenes <span className="block text-[12.5px] text-neutral-400">Free: {sceneNames("free")}. Pro adds {sceneNames("pro")}.</span></>, free: String(PLAN_LOOKS.free.scenes), pro: String(PLAN_LOOKS.pro.scenes), ultra: `All ${PLAN_LOOKS.ultra.scenes}` },
      { label: "Marketplace live themes", free: "14 free", pro: "14 free · 20% off", ultra: "All 71 free" },
      { label: "A notch in your palette and scene", free: YES, pro: YES, ultra: YES },
    ],
  },
  {
    title: "On your PC",
    rows: [
      { label: "Notch, Planner, Shield, music, timers, screen time, Undo", free: YES, pro: YES, ultra: YES },
    ],
  },
];

const PLAN_PAGE: { icon: Parameters<typeof Icon>[0]["name"]; title: string; text: string }[] = [
  { icon: "calendar", title: "Start date and current period", text: "When your subscription began, and the dates of the period you've paid for." },
  { icon: "clock", title: "Next billing date", text: "When the next payment is due, or the date your plan ends if you've cancelled." },
  { icon: "receipt", title: "Months and total paid", text: "How many months you've had the plan and what you've paid in all." },
  { icon: "card", title: "Every payment", text: "Your payment history, with a printable receipt for each one on getkalki.xyz." },
];

const BILLING_FAQ = [
  { q: "When am I charged?", a: "When you subscribe, then at the start of every month or year until you cancel. Razorpay emails you a receipt each time, and every payment is listed in your account and on the app's Plan page." },
  { q: "How do I cancel?", a: <>Account → Plan &amp; billing → Cancel subscription. You keep your plan until the end of the period you paid for, and you aren&apos;t charged again. See the <Link href="/subscription-terms" className="text-sun-soft hover:underline">subscription terms</Link>.</> },
  { q: "Can I get a refund?", a: <>If KALKI isn&apos;t for you, ask within {LEGAL.refundHours} hours of your first payment for a full refund. After that, and for renewals, payments aren&apos;t refundable. The <Link href="/refunds" className="text-sun-soft hover:underline">refund policy</Link> has the details.</> },
  { q: "What happens to my pets and scenes if I cancel?", a: "When the paid period ends, KALKI switches back to what Free includes: Bolt, the Campfire Night scene and the free palettes. Extra pets are put away with their names, and your choices come back if you subscribe again." },
  { q: "Can I switch between Pro and Ultra?", a: "Yes: cancel your current plan, keep it until its period ends, then choose the new one. You're never charged for two plans at once." },
  { q: "How do I pay?", a: "In India: UPI or card, in rupees. Outside India: card, in US dollars. Payments are processed by Razorpay; KALKI never sees your card or UPI details." },
  { q: "What happens when I hit a daily limit?", a: "Everything on your PC keeps working. Cloud AI and voice pause until the limit resets at midnight UTC, or until you move to a bigger plan." },
];

export default function PricingPage() {
  return (
    <main className="w-full">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Pricing", path: "/pricing" }])} />
      <FunnelView event="pricing_view" />
      <Hero world="summit"
        center
        eyebrow="Pricing"
        title={<>Free on your PC. <span className="kl-gradient-text">More when you want it.</span></>}
        intro="Every plan runs the whole app on your PC. Pro and Ultra raise how much cloud AI and voice you get each day, and add pets and live scenes."
      />
      <div className="mx-auto -mt-6 w-full max-w-5xl px-6">
        <Suspense fallback={<PlansPlaceholder />}>
          <RegionalPlans extras={false} defaultPeriod="monthly" />
        </Suspense>
        <p className="mt-6 text-center text-[13px] text-neutral-400">Monthly: Pro $6.99 (₹299 in India), Ultra $24.99 (₹799 in India). Yearly plans cost about ten months of the monthly price.</p>
      </div>

      <Band eyebrow="Compare" title="What's in each plan" className="mt-16">
        <div data-reveal className="kl-card overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08]">
                <th scope="col" className="w-[46%] px-5 py-4 font-medium"><span className="sr-only">Feature</span></th>
                {(["free", "pro", "ultra"] as const).map((p) => (
                  <th key={p} scope="col" className={`px-5 py-4 font-medium ${p === "pro" ? "bg-sun/[0.05]" : ""}`}><PlanBadge plan={p} /></th>
                ))}
              </tr>
            </thead>
            {GROUPS.map((g) => (
              <tbody key={g.title} className="divide-y divide-white/[0.05]">
                <tr><th scope="rowgroup" colSpan={4} className="px-5 pb-2 pt-6 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-neutral-400">{g.title}</th></tr>
                {g.rows.map((r, i) => (
                  <tr key={i} className="transition-colors hover:bg-white/[0.02]">
                    <th scope="row" className="sticky left-0 z-10 w-[44%] bg-[#15120f] px-5 py-3.5 font-normal text-neutral-300 md:static md:bg-transparent">{r.label}</th>
                    {(["free", "pro", "ultra"] as const).map((p) => (
                      <td key={p} className={`px-5 py-3.5 tabular-nums ${r[p] === YES ? "text-sun" : "text-neutral-200"} ${p === "pro" ? "bg-sun/[0.05]" : ""}`}>{r[p] === YES ? <span aria-label="Included">{YES}</span> : r[p]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className="mt-4 text-[13px] text-neutral-400"><Link className="text-sun-soft underline" href="/live-copilot">Live Copilot</Link> requires Pro or Ultra and an internet connection. Daily limits reset at midnight UTC.</p>
      </Band>

      <Band eyebrow="Looks" title="Pets and scenes come with your plan" intro="Campfire Night and Bolt are free for everyone. Pro and Ultra unlock more of the app's hand-drawn scenes and animal companions.">
        <div className="grid gap-4 sm:grid-cols-3">
          {(["campfire", "pookie", "aurora"] as const).map((id, i) => {
            const s = SCENES.find((x) => x.id === id)!;
            return (
              <figure key={id} data-reveal style={stagger(i)} className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-[var(--hairline)]">
                <SceneImg id={id} className="absolute inset-0 size-full object-cover" />
                <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 to-transparent p-4 pt-10">
                  <span className="text-[14px] font-medium text-white">{s.name}</span>
                  <PlanBadge plan={s.plan} />
                </figcaption>
              </figure>
            );
          })}
        </div>
      </Band>

      <Band eyebrow="Your plan" title="Your subscription, in plain view" intro="Open Plan in the KALKI app to see exactly where your subscription stands. Nothing to look up in emails.">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLAN_PAGE.map((f, i) => (
            <div key={f.title} data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift rounded-2xl p-6">
              <div className="grid size-9 place-items-center rounded-xl bg-sun/10 text-sun"><Icon name={f.icon} /></div>
              <dt className="mt-4 font-medium text-neutral-100">{f.title}</dt>
              <dd className="mt-2 text-[14px] leading-relaxed text-neutral-400">{f.text}</dd>
            </div>
          ))}
        </dl>
      </Band>

      <Band eyebrow="Billing" title="Billing questions">
        <Faq items={BILLING_FAQ} />
      </Band>

      <CtaBand title="Start free. Upgrade when you're ready." intro="Download KALKI for Windows; you can choose a plan any time from the app or this page." scene="pookie">
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/features">See every feature</SecondaryLink>
      </CtaBand>
    </main>
  );
}
