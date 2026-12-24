import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/subscription-terms",
  title: "Subscription Terms",
  description: "How KALKI Pro and Ultra subscriptions are billed, renewed, changed and cancelled.",
});

export default function SubscriptionTermsPage() {
  return (
    <LegalPage
      title="Subscription Terms"
      intro={`These terms cover KALKI Pro and KALKI Ultra, the paid plans sold by ${LEGAL.operator} on getkalki.xyz. They sit alongside the Terms & Conditions and the Cancellation & Refunds policy.`}
    >
      <Section title="What you buy">
        <List items={[
          "A paid plan raises your daily limits for KALKI Cloud: AI messages, voice turns and AI tokens. Pro also unlocks every premium neural voice. Ultra includes everything in Pro with higher limits.",
          "Eligible accounts get one 3-day Ultra trial. It ends automatically without a charge. Ultra includes all marketplace themes while access lasts. When Ultra ends, free themes and themes purchased separately remain available. The first 100 verified paid subscribers qualify for a Founders Circle meeting. Trials do not reserve a place.",
          "The current limits are listed on the pricing page. If we lower a paid plan's limits, we tell you first and the change applies from your next billing period.",
        ]} />
      </Section>

      <Section title="Billing and renewal">
        <List items={[
          "Plans are billed in advance, monthly or yearly, through Razorpay. In India prices are in rupees; elsewhere they are in US dollars. The price shown at checkout is the amount charged.",
          "Your plan renews automatically at the end of each period using the payment method you approved (a card mandate or UPI Autopay) until you cancel.",
          "If a renewal payment fails, Razorpay retries it. You keep your plan for up to 3 days past the end of your paid period while it's retried; if it still fails, the account moves to Free.",
          "Price changes never apply to a period you've already paid for. We'll tell you before a new price applies to your renewal, and you can cancel before then.",
        ]} />
      </Section>

      <Section title="Changing or cancelling">
        <List items={[
          <>Cancel any time at <a href="/account/billing" className="text-sun-soft hover:underline">Account → Plan &amp; billing</a>. You keep the plan until the end of the period you paid for and aren&apos;t charged again.</>,
          "To switch between Pro and Ultra, or between monthly and yearly, cancel the current plan and choose the new one once it ends. You're never charged for two plans at once.",
          "Cancelling doesn't delete your account, chats, memories or settings.",
        ]} />
      </Section>

      <Section title="Refunds">
        <p>Refunds follow the Cancellation &amp; Refunds policy: a full refund only if you ask within {LEGAL.refundHours} hours of your first payment for a plan. Renewals and later payments are not refundable. Charges made in error are always corrected.</p>
      </Section>

      <Section title="Receipts">
        <p>Razorpay emails a receipt for every payment, and every payment is listed with a printable receipt in your account. These are payment receipts, not tax invoices.</p>
      </Section>

      <Section title="Questions">
        <p>Write to <Mail />.</p>
      </Section>
    </LegalPage>
  );
}
