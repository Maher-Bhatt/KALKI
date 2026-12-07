import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/refunds",
  title: "Cancellation & Refunds",
  description: "How to cancel a KALKI plan and when you get your money back.",
});

export default function RefundsPage() {
  return (
    <LegalPage
      title="Cancellation & Refunds"
      intro="You can cancel a KALKI plan whenever you like. Here's what happens when you do, and when you get money back."
    >
      <Section title="Cancelling">
        <List items={[
          <>Sign in at getkalki.xyz, open <a href="/account/billing" className="text-sun-soft hover:underline">Account → Plan &amp; billing</a> and choose <strong className="text-neutral-100">Cancel subscription</strong>. The page shows exactly when your plan ends before you confirm.</>,
          "Cancelling stops future payments. You keep Pro or Ultra until the end of the period you already paid for, then move to Free.",
          "There's no cancellation fee.",
        ]} />
      </Section>

      <Section title="Refunds">
        <List items={[
          <><strong className="text-neutral-100">First payment for a plan:</strong> if KALKI isn&apos;t for you, write to us within {LEGAL.refundHours} hours of paying and we&apos;ll refund it in full. After {LEGAL.refundHours} hours the first payment is not refundable.</>,
          <><strong className="text-neutral-100">Renewals and later payments:</strong> not refundable. Cancel any time before the renewal date and you won&apos;t be charged again; the plan stays on until the end of the period you paid for.</>,
          <><strong className="text-neutral-100">Charged in error</strong> (charged twice, the wrong amount, or after you cancelled): always refunded in full. This is a billing correction, not a refund of a payment you made.</>,
        ]} />
      </Section>

      <Section title="How refunds are paid">
        <p>
          Refunds go back to the way you paid (card, UPI or bank), through Razorpay. Once approved they are
          processed within 5 to 7 working days; your bank may take a few more days to show it. Refunds of
          dollar payments are made in the same currency.
        </p>
      </Section>

      <Section title="Ask for a refund">
        <p>
          Write to <Mail /> from your account&apos;s email with the payment date and, if you have it, the
          Razorpay payment ID from your receipt. We reply within 2 working days.
        </p>
      </Section>
    </LegalPage>
  );
}
