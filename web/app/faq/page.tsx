import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { sectionAlternates, breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Band, Faq, Hero } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  languages: sectionAlternates("faq"),
  path: "/faq",
  title: "FAQs on setup, privacy and plans",
  description: "Learn about KALKI for Windows, the Mac and Linux betas, voice commands, privacy controls, subscription plans and troubleshooting.",
});

const L = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="text-sun-soft hover:underline">{children}</Link>;

const SECTIONS: { title: string; items: { q: string; a: React.ReactNode }[] }[] = [
  {
    title: "About KALKI",
    items: [
      { q: "What is KALKI?", a: "A desktop AI assistant for Windows. It combines a voice assistant, a notch for music, timers and quick toggles, Bolt the desktop pet, a planner, screen time and Shield security check-ups." },
      { q: "Is it related to the Kalki film?", a: "No. KALKI at getkalki.xyz is independent Windows software and has no connection to any film." },
      { q: "Does it work on Mac or Linux?", a: <>Yes. Windows is stable. Public betas are available for <L href="/download/macos">Apple Silicon and Intel Macs</L> and <L href="/download/linux">x86-64 Linux</L>. Some desktop integrations are still in testing.</> },
      { q: "What is in the public GitHub repository?", a: "KALKI is proprietary. The public kalki-releases repository hosts installers, checksums, update files and setup guides." },
      { q: "Does it need the internet?", a: "After sign-in, many commands such as volume and timers run locally. Online speech, cloud chat, Screen Vision, Live Copilot and sync need the internet." },
    ],
  },
  {
    title: "Privacy and security",
    items: [
      { q: "Does KALKI record everything I say?", a: "Hold-to-talk uses the microphone while you hold your key. The optional wake word listens for its trigger. Live Copilot can stream microphone audio until you end the session with Stop Live." },
      { q: "Does it watch my screen?", a: "Screen Vision sends one screenshot for an answer. Live Copilot can share your primary screen throughout a session. Select Stop sharing to turn off the screen feed or Stop Live to end the session." },
      { q: "Are my chats private?", a: <>Chat history and memories can sync while signed in. You can turn sync off. Cloud requests still send the content needed for an answer. Synced data is encrypted with a key unique to your account. See the <L href="/privacy">privacy policy</L>.</> },
      { q: "Is KALKI antivirus?", a: "No. Shield runs Microsoft Defender scans and adds link and clipboard checks on top. Keep Windows Security turned on." },
    ],
  },
  {
    title: "Plans and payments",
    items: [
      { q: "What's free?", a: "Local commands, Bolt, the notch and built-in palettes, plus 30 cloud AI messages and 15 voice turns every day." },
      { q: "What do Pro and Ultra add?", a: <>Bigger daily cloud limits, Screen Vision, Live Copilot, extra pets and live scenes. The <L href="/pricing">pricing page</L> compares them.</> },
      { q: "How do I cancel?", a: <>Account → <L href="/account/billing">Plan &amp; billing</L> → Cancel subscription. You keep the plan until the end of the period you paid for.</> },
      { q: "Can I get a refund?", a: <>Only for your first payment for a plan, and only if you ask within {LEGAL.refundHours} hours of paying. Renewals aren&apos;t refundable, so cancel before your renewal date if you don&apos;t want to continue. A charge made in error is always corrected. See <L href="/refunds">cancellation &amp; refunds</L>.</> },
      { q: "I paid but the app still shows Free.", a: "Switch back to KALKI (or restart it) and it checks your plan again. If it still shows Free after a few minutes, write to us with your payment ID." },
      { q: "Do you give GST invoices?", a: "You get a payment receipt for every payment, from Razorpay by email and in your account. These are receipts, not tax invoices." },
    ],
  },
  {
    title: "Troubleshooting",
    items: [
      { q: "Windows says it doesn't recognise the installer.", a: "Windows may warn about the unsigned standalone installer. If you see that warning or Windows blocks the file, install KALKI from the Microsoft Store." },
      { q: "KALKI doesn't hear me.", a: "Check Settings → Voice in KALKI, then Windows Settings → Privacy & security → Microphone, and make sure desktop apps are allowed." },
      { q: "How do I report a bug?", a: "In KALKI, open Help Centre → Report a bug. It attaches the technical details we need with keys and passwords removed." },
    ],
  },
];

const FAQ_SCHEMA = [
  { q: "What is KALKI?", a: "A desktop AI assistant for Windows. It combines a voice assistant, a notch for music, timers and quick toggles, Bolt the desktop pet, a planner, screen time and Shield security check-ups." },
  { q: "Is it related to the Kalki film?", a: "No. KALKI at getkalki.xyz is independent Windows software and has no connection to any film." },
  { q: "Does it work on Mac or Linux?", a: "Yes. Windows is stable. Public betas are available for Apple Silicon and Intel Macs and x86-64 Linux. Some desktop integrations are still in testing." },
  { q: "What is in the public GitHub repository?", a: "KALKI is proprietary. The public kalki-releases repository hosts installers, checksums, update files and setup guides." },
  { q: "Does it need the internet?", a: "After sign-in, many commands such as volume and timers run locally. Online speech, cloud chat, Screen Vision, Live Copilot and sync need the internet." },
  { q: "Does KALKI record everything I say?", a: "Hold-to-talk uses the microphone while you hold your key. The optional wake word listens for its trigger. Live Copilot can stream microphone audio until you end the session with Stop Live." },
  { q: "Does it watch my screen?", a: "Screen Vision sends one screenshot for an answer. Live Copilot can share your primary screen throughout a session. Select Stop sharing to turn off the screen feed or Stop Live to end the session." },
  { q: "Are my chats private?", a: "Chat history and memories can sync while signed in. You can turn sync off. Cloud requests still send the content needed for an answer. Synced data is encrypted with a key unique to your account. See the privacy policy." },
  { q: "Is KALKI antivirus?", a: "No. Shield runs Microsoft Defender scans and adds link and clipboard checks on top. Keep Windows Security turned on." },
  { q: "What's free?", a: "Local commands, Bolt, the notch and built-in palettes, plus 30 cloud AI messages and 15 voice turns every day." },
  { q: "What do Pro and Ultra add?", a: "Bigger daily cloud limits, Screen Vision, Live Copilot, extra pets and live scenes. The pricing page compares them." },
  { q: "How do I cancel?", a: "Account -> Plan & billing -> Cancel subscription. You keep the plan until the end of the period you paid for." },
  { q: "Can I get a refund?", a: `Only for your first payment for a plan, and only if you ask within ${LEGAL.refundHours} hours of paying. Renewals aren't refundable, so cancel before your renewal date if you don't want to continue. A charge made in error is always corrected.` },
  { q: "I paid but the app still shows Free.", a: "Switch back to KALKI (or restart it) and it checks your plan again. If it still shows Free after a few minutes, write to us with your payment ID." },
  { q: "Do you give GST invoices?", a: "You get a payment receipt for every payment, from Razorpay by email and in your account. These are receipts, not tax invoices." },
  { q: "Windows says it doesn't recognise the installer.", a: "Windows may warn about the unsigned standalone installer. If you see that warning or Windows blocks the file, install KALKI from the Microsoft Store." },
  { q: "KALKI doesn't hear me.", a: "Check Settings -> Voice in KALKI, then Windows Settings -> Privacy & security -> Microphone, and make sure desktop apps are allowed." },
  { q: "How do I report a bug?", a: "In KALKI, open Help Centre -> Report a bug. It attaches the technical details we need with keys and passwords removed." },
] as const;

export default function FaqPage() {
  return (
    <main>
      <JsonLd data={[breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }]), faqJsonLd(FAQ_SCHEMA)]} />
      <Hero eyebrow="FAQ" title="Frequently asked questions" intro={<>Can&apos;t find it here? <L href="/support">Contact support</L>.</>} />
      <nav aria-label="Topics" className="dk-width question-links">
        {SECTIONS.map((s,i)=><a key={s.title} href={"#topic-"+i}>{s.title}</a>)}
      </nav>
      {SECTIONS.map((s,i) => (
        <Band id={"topic-"+i} key={s.title} title={s.title}>
          <Faq items={s.items} />
        </Band>
      ))}
    </main>
  );
}
