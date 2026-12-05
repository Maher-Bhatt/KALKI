import Link from "next/link";
import { Suspense } from "react";
import { currentAccount, longDate, PLAN_NAME, planSentence } from "@/lib/account";
import { PageTitle, SignInPrompt } from "./SignInPrompt";

export default function AccountOverviewPage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-white/[0.02]" />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const a = await currentAccount();
  if (!a) return <SignInPrompt what="your account" />;
  return (
    <>
      <PageTitle title={`Hi, ${a.name.split(" ")[0]}`} sub={`${a.email} · member since ${longDate(a.createdAt)}`} />

      <section aria-label="Your plan" className="border-b border-white/[0.07] pb-8">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-neutral-500">Your plan</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-3xl font-semibold tracking-tight text-white">KALKI {PLAN_NAME[a.plan]}</p>
            <p className="mt-1 max-w-xl text-sm text-neutral-400">{planSentence(a)}</p>
          </div>
          <Link href="/account/billing" className="rounded-xl border border-white/[0.12] px-4 py-2 text-sm font-medium text-neutral-100 transition hover:border-white/30">
            {a.plan === "free" ? "See plans" : "Manage plan"}
          </Link>
        </div>
      </section>

      <section aria-label="Shortcuts" className="grid gap-x-10 gap-y-6 py-8 sm:grid-cols-2">
        <Shortcut href="/download" title="Get the desktop app" text="KALKI runs on Windows 10 and 11. Sign in there with this account." />
        <Shortcut href="/account/profile" title="Profile & security" text="Name, photo, email, password, signed-in devices and account deletion." />
        <Shortcut href="/account/billing#history" title="Payments & receipts" text="Every payment for your plan, with a receipt you can print or save." />
        <Shortcut href="/support" title="Help" text="Answers to common questions, and how to reach us." />
      </section>
    </>
  );
}

function Shortcut({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link href={href} className="group block">
      <p className="text-[15px] font-medium text-neutral-100 transition group-hover:text-orange-300">{title} →</p>
      <p className="mt-1 text-sm leading-relaxed text-neutral-400">{text}</p>
    </Link>
  );
}
