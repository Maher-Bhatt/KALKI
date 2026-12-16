import Link from "next/link";
import { Suspense } from "react";
import { currentAccount, longDate, PLAN_NAME, planSentence } from "@/lib/account";
import { getFounderMember } from "@/lib/billing/founders";
import { getEmailPrefs } from "@/lib/emailPrefs";
import { marketplaceInstallUri, marketplaceItemById } from "@/lib/marketplace";
import { readUserMarketplaceOwnership } from "@/lib/marketplaceDb";
import { EmailPrefsCard } from "./EmailPrefsCard";
import { FoundersMeetCard } from "./FoundersMeetCard";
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
  const [founder, ownership, emailPrefs] = await Promise.all([
    getFounderMember(a.userId),
    readUserMarketplaceOwnership(a.userId).catch(() => null),
    getEmailPrefs(a.userId, a.email).catch(() => null),
  ]);
  const ownedItems = (ownership?.expandedIds ?? [])
    .map((id) => marketplaceItemById(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  return (
    <>
      <PageTitle title={`Hi, ${a.name.split(" ")[0]}`} sub={`${a.email} · member since ${longDate(a.createdAt)}`} />

      <section aria-label="Your plan" className="kl-panel rounded-3xl p-6 sm:p-7">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">Your plan</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="kl-display text-[36px] text-white sm:text-[44px]">KALKI {PLAN_NAME[a.plan]}</p>
            <p className="mt-1.5 max-w-xl text-sm text-neutral-400">{planSentence(a)}</p>
          </div>
          <Link href="/account/billing" className="kl-press rounded-xl border border-white/[0.14] bg-white/[0.03] px-4 py-2 text-sm font-medium text-neutral-100 transition hover:border-sun/40 hover:text-white">
            {a.plan === "free" ? "See plans" : "Manage plan"}
          </Link>
        </div>
      </section>

      {founder && (
        <FoundersMeetCard
          initial={{
            memberNumber: founder.memberNumber,
            meetStatus: founder.meetStatus,
            userNote: founder.userNote,
            meetUrl: founder.meetUrl,
            bookingUrl: founder.bookingUrl,
          }}
        />
      )}

      <section aria-label="Marketplace library" className="mt-6 rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">My collection</p>
            <p className="mt-1 text-sm text-neutral-300">
              {!ownership ? "Your collection is temporarily unavailable. Open the marketplace to retry." : ownedItems.length > 0
                ? `${ownedItems.length} unlocked ${ownedItems.length === 1 ? "pack" : "packs"} in your collection.`
                : "Claim free starter themes & pets or unlock collector packs in KALKI Marketplace."}
            </p>
          </div>
          <Link href="/marketplace" className="kl-press rounded-xl border border-white/[0.14] bg-white/[0.03] px-4 py-2 text-xs font-medium text-neutral-100 transition hover:border-sun/40 hover:text-white">
            Browse Marketplace →
          </Link>
        </div>
        {ownedItems.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ownedItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-black/25 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-100">{item.name}</p>
                  <p className="font-mono text-[10.5px] uppercase tracking-wider text-neutral-500">{item.kind}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={marketplaceInstallUri(item)}
                    className="rounded-lg bg-sun px-3 py-1 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft"
                  >
                    Install
                  </a>
                  <a
                    href={`/api/marketplace/items/${encodeURIComponent(item.id)}/download`}
                    download
                    className="rounded-lg border border-white/[0.12] px-2.5 py-1 text-xs text-neutral-300 hover:text-white"
                  >
                    JSON
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {emailPrefs && <EmailPrefsCard initial={emailPrefs} />}

      <section aria-label="Shortcuts" className="grid gap-4 py-8 sm:grid-cols-2">
        <Shortcut href="/download" title="Get the desktop app" text="KALKI runs on Windows 10 and 11. Sign in there with this account." />
        <Shortcut href="/account/profile" title="Profile & security" text="Name, photo, email, password, signed-in devices and account deletion." />
        <Shortcut href="/account/invoices" title="Payments & receipts" text="Every payment for your plan, with a receipt you can print or download as a PDF." />
        <Shortcut href="/support" title="Help" text="Answers to common questions, and how to reach us." />
      </section>
    </>
  );
}

function Shortcut({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link href={href} className="kl-card kl-spot kl-lift group block rounded-2xl p-5">
      <p className="text-[15px] font-medium text-neutral-100 transition group-hover:text-sun-soft">{title} →</p>
      <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">{text}</p>
    </Link>
  );
}
