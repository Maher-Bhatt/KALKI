import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Icon } from "../SiteArt";
import { Band, Hero, SecondaryLink, stagger } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/support",
  title: "Support for installation, accounts and billing",
  description: "Get help with KALKI: account, payments, refunds, bugs, feature requests and security reports.",
});

const mail = (subject: string) => `mailto:${LEGAL.email}?subject=${encodeURIComponent(subject)}`;

const TOPICS: { icon: Parameters<typeof Icon>[0]["name"]; title: string; text: string; href: string; cta: string }[] = [
  { icon: "card", title: "Payments and billing", text: "A charge you don't recognise, a failed payment, a refund, or a plan that didn't update. Include the date and the Razorpay payment ID from your receipt.", href: mail("KALKI billing"), cta: "Email billing support" },
  { icon: "user", title: "Account", text: "Signing in, changing your email, deleting your account or your synced data. Write from your account's email address.", href: mail("KALKI account"), cta: "Email account support" },
  { icon: "bug", title: "Bugs", text: "In KALKI: Help Centre → Report a bug. It attaches logs and system details with keys, passwords and your Windows user name removed.", href: "/docs#trouble", cta: "Troubleshooting guide" },
  { icon: "spark", title: "Feature requests", text: "Tell us what you'd like KALKI to do next. Every request is read.", href: mail("KALKI feature request"), cta: "Suggest a feature" },
  { icon: "lock", title: "Security", text: "Found a vulnerability? Please report it privately by email, not in a public issue. We'll confirm we received it and keep you updated.", href: mail("KALKI security report"), cta: "Report privately" },
  { icon: "receipt", title: "Your plan and receipts", text: "See your plan, next billing date, payment history and printable receipts, or cancel, in your account. The app's Plan page shows the same details.", href: "/account", cta: "Open your account" },
];

const QUICK = [
  { href: "/docs", label: "Getting started" },
  { href: "/faq", label: "FAQ" },
  { href: "/refunds", label: "Cancellation & refunds" },
  { href: "/changelog", label: "What's new" },
];

export default function SupportPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Support", path: "/support" }])} />
      <Hero world="arcade"
        eyebrow="Support"
        title="How can we help?"
        intro="Most answers are in the FAQ and the getting started guide. For everything else, write to us: we reply within 2 working days, Monday to Saturday, and payment problems come first."
      >
        {QUICK.map((q) => <SecondaryLink key={q.href} href={q.href}>{q.label}</SecondaryLink>)}
      </Hero>
      <Band eyebrow="Get in touch" title="Pick a topic">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map((t, i) => {
            const inner = (
              <>
                <div className="grid size-9 place-items-center rounded-xl bg-sun/10 text-sun"><Icon name={t.icon} /></div>
                <p className="mt-4 font-medium text-neutral-100">{t.title}</p>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-neutral-400">{t.text}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-sun-soft">{t.cta}<span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span></span>
              </>
            );
            const cls = "topic-tile kl-card kl-spot kl-lift group flex flex-col rounded-2xl p-6";
            return t.href.startsWith("/")
              ? <Link key={t.title} href={t.href} data-reveal style={stagger(i)} className={cls}>{inner}</Link>
              : <a key={t.title} href={t.href} data-reveal style={stagger(i)} className={cls}>{inner}</a>;
          })}
        </div>
      </Band>
      <Band eyebrow="Contact" title="Contact details">
        <div data-reveal className="kl-card flex flex-wrap items-center justify-between gap-6 rounded-2xl p-6">
          <div>
            <p className="text-neutral-300">Email <a href={`mailto:${LEGAL.email}`} className="text-sun-soft hover:underline">{LEGAL.email}</a>{LEGAL.phone && <> · Phone {LEGAL.phone}</>}</p>
            <p className="mt-1.5 text-sm text-neutral-500">Replies within 2 working days, Monday to Saturday.</p>
          </div>
          <Link href="/contact" className="text-sm text-neutral-300 transition-colors hover:text-white">Full business details →</Link>
        </div>
      </Band>
    </main>
  );
}
