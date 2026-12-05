import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { Band, Hero } from "../SiteUI";

export const metadata: Metadata = {
  title: "Support",
  description: "Get help with KALKI: account, payments, refunds, bugs, feature requests and security reports.",
  alternates: { canonical: "/support" },
};

const mail = (subject: string) => `mailto:${LEGAL.email}?subject=${encodeURIComponent(subject)}`;

const TOPICS = [
  { title: "Payments and billing", text: "A charge you don't recognise, a failed payment, a refund, or a plan that didn't update. Include the date and the Razorpay payment ID from your receipt.", href: mail("KALKI billing"), cta: "Email billing support" },
  { title: "Account", text: "Signing in, changing your email, deleting your account or your synced data. Write from your account's email address.", href: mail("KALKI account"), cta: "Email account support" },
  { title: "Bugs", text: "In KALKI: Help Centre → Report a bug. It attaches logs and system details with keys, passwords and your Windows user name removed.", href: "/docs#trouble", cta: "Troubleshooting guide" },
  { title: "Feature requests", text: "Tell us what you'd like KALKI to do next. Every request is read.", href: mail("KALKI feature request"), cta: "Suggest a feature" },
  { title: "Security", text: "Found a vulnerability? Please report it privately by email, not in a public issue. We'll confirm we received it and keep you updated.", href: mail("KALKI security report"), cta: "Report privately" },
];

export default function SupportPage() {
  return (
    <main>
      <Hero
        eyebrow="Support"
        title="How can we help?"
        intro={<>Most answers are in the <Link href="/faq" className="text-orange-300 hover:underline">FAQ</Link> and the <Link href="/docs" className="text-orange-300 hover:underline">getting started guide</Link>. For everything else, write to us: we reply within 2 working days, Monday to Saturday, and payment problems come first.</>}
      />
      <Band>
        <dl className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
          {TOPICS.map((t) => (
            <div key={t.title} className="border-t border-white/[0.08] pt-4">
              <dt className="font-medium text-neutral-100">{t.title}</dt>
              <dd className="mt-1.5 text-[14.5px] leading-relaxed text-neutral-400">{t.text}</dd>
              <dd className="mt-3">
                <a href={t.href} className="text-sm font-medium text-orange-300 hover:underline">{t.cta} →</a>
              </dd>
            </div>
          ))}
        </dl>
      </Band>
      <Band title="Contact details">
        <p className="text-neutral-300">Email <a href={`mailto:${LEGAL.email}`} className="text-orange-300 hover:underline">{LEGAL.email}</a>{LEGAL.phone && <> · Phone {LEGAL.phone}</>}</p>
        <p className="mt-2 text-sm text-neutral-500">Full business details are on the <Link href="/contact" className="text-neutral-300 hover:underline">contact page</Link>.</p>
      </Band>
    </main>
  );
}
