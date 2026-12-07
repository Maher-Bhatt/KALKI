import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/contact",
  title: "Contact",
  description: "How to reach the people behind KALKI.",
});

export default function ContactPage() {
  return (
    <LegalPage title="Contact" intro="Questions, problems with a payment, or ideas for KALKI: we read everything.">
      <dl className="obsidian-card grid gap-x-8 gap-y-5 rounded-2xl p-6 sm:grid-cols-[160px_1fr]">
        <dt className="text-neutral-500">Email</dt>
        <dd><Mail /></dd>
        {LEGAL.phone && (
          <>
            <dt className="text-neutral-500">Phone</dt>
            <dd><a href={`tel:${LEGAL.phone.replace(/\s/g, "")}`} className="text-neutral-200">{LEGAL.phone}</a></dd>
          </>
        )}
        <dt className="text-neutral-500">Business</dt>
        <dd className="text-neutral-200">{LEGAL.brand}, run by {LEGAL.operator}</dd>
        <dt className="text-neutral-500">Address</dt>
        <dd className="text-neutral-200">{LEGAL.address}</dd>
      </dl>

      <Section title="When we reply">
        <p>Within 2 working days, Monday to Saturday. Payment problems come first.</p>
      </Section>

      <Section title="Inside the app">
        <p>You can also report a problem from KALKI itself: Help Centre, then Report a bug. It attaches the details we need, with keys and passwords removed.</p>
      </Section>
    </LegalPage>
  );
}
