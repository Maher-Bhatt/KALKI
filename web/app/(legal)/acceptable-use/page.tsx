import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/acceptable-use",
  title: "Acceptable Use Policy",
  description: "What you may not use KALKI or KALKI Cloud for.",
});

export default function AcceptableUsePage() {
  return (
    <LegalPage
      title="Acceptable Use Policy"
      intro="KALKI is for running your own PC and getting your own work done. This page lists what isn't allowed, mainly to protect other people and the shared cloud service."
    >
      <Section title="Don't use KALKI to">
        <List items={[
          "Break the law, or help someone else do so.",
          "Harass, threaten, impersonate or deceive other people, or create content that sexualises minors.",
          "Write or spread malware, phishing pages or scams, or attack computers and networks you don't own or have permission to test.",
          "Control, record or monitor someone else's PC or screen without their knowledge and consent.",
          "Get around plan limits: sharing one account between many people, automating requests to KALKI Cloud outside the app, or reselling access.",
          "Probe, overload or reverse engineer KALKI's servers, or try to reach other people's data.",
        ]} />
      </Section>

      <Section title="AI answers">
        <p>
          KALKI Cloud answers come from third-party AI models and can be wrong. Check anything important, especially
          medical, legal, financial or safety matters, with a qualified person.
        </p>
      </Section>

      <Section title="What we do about misuse">
        <p>
          We may limit or suspend KALKI Cloud for an account that breaks this policy, and close it for serious or repeated
          misuse. Where we can, we tell you first and give you a chance to explain. Features that run only on your PC keep working.
        </p>
      </Section>

      <Section title="Report misuse or a security problem">
        <p>Write to <Mail /> with what you saw. Please report security issues privately rather than publicly.</p>
      </Section>
    </LegalPage>
  );
}
