import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/delivery",
  title: "Delivery Policy",
  description: "KALKI is software delivered online. Nothing is shipped.",
});

export default function DeliveryPage() {
  return (
    <LegalPage
      title="Delivery Policy"
      intro="KALKI is software. Everything is delivered online; nothing is shipped to an address."
    >
      <Section title="The app">
        <p>
          You download KALKI for Windows from getkalki.xyz (or the Microsoft Store) and it installs in a minute.
          The download is free.
        </p>
      </Section>

      <Section title="Paid plans">
        <List items={[
          "Pro and Ultra switch on right after a successful payment, on the account you paid from.",
          "The KALKI app on your PC picks up the new plan within a minute. Signing out and back in makes it immediate.",
          "Razorpay emails you a receipt for every payment.",
        ]} />
      </Section>

      <Section title="If it doesn't arrive">
        <p>
          If you paid and your plan hasn&apos;t switched on within 30 minutes, write to <Mail /> with the
          payment date. We&apos;ll switch it on or refund you.
        </p>
      </Section>
    </LegalPage>
  );
}
