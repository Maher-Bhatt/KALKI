import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/terms",
  title: "Terms & Conditions",
  description: "The terms for using KALKI and its paid plans.",
});

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      intro={`These terms are an agreement between you and ${LEGAL.operator}, who makes ${LEGAL.brand} ("we"). By installing KALKI or creating an account, you agree to them.`}
    >
      <Section title="The service">
        <p>
          KALKI is a desktop assistant for Windows. Basic offline PC commands are included on Free. KALKI Cloud (AI answers,
          cloud voice and sync) comes with daily limits that depend on your plan: Free, Pro or Ultra. Current
          plans, prices and limits are on the <Link href="/upgrade" className="text-sun-soft underline-offset-4 hover:underline">plans page</Link>.
        </p>
      </Section>

      <Section title="Your account">
        <List items={[
          "You need to be at least 13 to use KALKI, and at least 18 (or have a parent's permission) to buy a plan.",
          "Keep your sign-in secure. You're responsible for what happens under your account.",
          "One person per account. Plans can't be shared or resold.",
        ]} />
      </Section>

      <Section title="Paid plans">
        <List items={[
          "Pro and Ultra are subscriptions, billed monthly or yearly in advance through Razorpay. Prices in India are in rupees; outside India they are in US dollars. The price shown at checkout is the full amount charged, with nothing added on top.",
          "They renew automatically until you cancel. You can cancel any time from the plans page; you keep the plan until the end of the period you paid for.",
          "If a renewal payment fails, we keep your plan for a few days while it's retried, then move you to Free.",
          <>Refunds are covered by the <Link href="/refunds" className="text-sun-soft underline-offset-4 hover:underline">Cancellation & Refunds policy</Link>.</>,
          "We may change prices for future periods. We'll tell you at least 7 days before a change applies to you, and you can cancel before then.",
        ]} />
      </Section>

      <Section title="Trial and theme access"><p>Eligible accounts get one 3-day Ultra trial. It ends automatically without a charge. Ultra includes all marketplace themes while access lasts. When Ultra ends, free themes and themes purchased separately remain available. The first 100 verified paid subscribers qualify for a Founders Circle meeting. Trials do not reserve a place.</p></Section>
      <Section title="Fair use">
        <p>Daily limits are part of each plan. You agree not to:</p>
        <List items={[
          "get around the limits (for example with scripts or several accounts),",
          "use KALKI to break the law, harm others, or create content that is illegal or abusive,",
          "attack, overload, copy or reverse-engineer KALKI's servers.",
        ]} />
        <p>We may suspend accounts that do, after a warning where possible.</p>
      </Section>

      <Section title="PC control">
        <p>
          KALKI can change things on your PC when you ask (volume, apps, shutdown and more). Actions that could
          lose work, like shutting down, always ask you first. You are responsible for the commands you confirm.
        </p>
      </Section>

      <Section title="AI answers">
        <p>
          KALKI&apos;s answers come from AI models and can be wrong. Don&apos;t rely on them for medical, legal,
          financial or safety decisions without checking.
        </p>
      </Section>

      <Section title="Ownership">
        <p>
          KALKI, its name, design and code belong to us. What you write and create with KALKI is yours.
        </p>
      </Section>

      <Section title="Availability and liability">
        <p>
          We work to keep KALKI Cloud running, but it may sometimes be unavailable. KALKI is provided &quot;as
          is&quot;. As far as the law allows, we aren&apos;t liable for indirect losses, and our total liability
          to you is limited to what you paid us in the 3 months before the claim.
        </p>
      </Section>

      <Section title="Ending">
        <p>
          You can stop using KALKI and delete your account any time. We may end the service with 30 days&apos;
          notice and a refund of any unused paid period.
        </p>
      </Section>

      <Section title="Law">
        <p>These terms are governed by the laws of India. Disputes go to the courts of {LEGAL.jurisdiction}.</p>
      </Section>

      <Section title="Contact">
        <p>Questions about these terms: <Mail />.</p>
      </Section>
    </LegalPage>
  );
}
