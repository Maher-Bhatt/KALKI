import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/cookies",
  title: "Cookie Policy",
  description: "The cookies getkalki.xyz uses: only the ones needed to keep you signed in.",
});

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie Policy"
      intro="getkalki.xyz uses only the cookies it needs to sign you in and keep your account secure. There are no advertising or analytics cookies, so there is nothing to opt out of."
    >
      <Section title="Cookies we use">
        <List items={[
          <><strong className="text-neutral-100">Sign-in cookies</strong> set by Clerk, our sign-in provider, so you stay signed in and your session can&apos;t be taken over. They are needed for your account to work.</>,
          <><strong className="text-neutral-100">Payment cookies</strong> set by Razorpay inside its checkout window while you pay, to process the payment and prevent fraud.</>,
        ]} />
      </Section>

      <Section title="The desktop app">
        <p>The KALKI app doesn&apos;t use browser cookies. It stores its sign-in encrypted on your PC.</p>
      </Section>

      <Section title="Controlling cookies">
        <p>
          You can clear or block cookies in your browser&apos;s settings. If you block sign-in cookies you won&apos;t be able to sign in
          to your account on the website.
        </p>
      </Section>

      <Section title="Questions">
        <p>Write to <Mail />.</p>
      </Section>
    </LegalPage>
  );
}
