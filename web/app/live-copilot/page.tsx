import Image from "next/image";
import Link from "next/link";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata, productPageJsonLd } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Band, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

const title = "KALKI Live Copilot | AI Screen Help for Windows";
export const metadata = pageMetadata({
  path: "/live-copilot",
  title,
  description: "Ask KALKI about your Windows screen by voice or text. Learn how to start Live Copilot, manage screen sharing and stop a session on Pro or Ultra.",
});

const questions = [
  {
    q: "What is the difference between Screen Vision and Live Copilot?",
    a: "Screen Vision answers a question about one screenshot. Live Copilot keeps a conversation going while you move between steps, so you can ask follow-up questions as the screen changes.",
  },
  {
    q: "Can I talk without showing my screen?",
    a: "Yes. Use Stop sharing to turn off the screen feed while keeping the conversation open. Check the sharing indicator before bringing private information back on screen.",
  },
  {
    q: "Does Live Copilot work offline or on the Free plan?",
    a: "Live Copilot needs an internet connection and a Pro or Ultra plan. Free users can still use everyday offline commands such as opening Calculator or changing the volume.",
  },
];

export default function LiveCopilotPage() {
  return (
    <main>
      <JsonLd data={[
        productPageJsonLd("/live-copilot", "en", title),
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Features", path: "/features" }, { name: "Live Copilot", path: "/live-copilot" }]),
        faqJsonLd(questions),
      ]} />
      <Hero
        eyebrow="Pro and Ultra · Windows 10 and 11"
        title={<>Live Copilot for <span className="kl-gradient-text">Windows</span></>}
        intro="Stuck in an unfamiliar app? Share your screen and ask KALKI what to do next. Speak or type a follow-up as you work."
        aside={<a href="/live-copilot-preview.png">
          <Image src="/live-copilot-preview.png" width={2160} height={1440} sizes="(max-width: 850px) 92vw, 45vw"
            alt="Open the full-size KALKI Live Copilot preview with screen sharing controls" className="rounded-2xl" priority />
        </a>}
      >
        <PrimaryLink href="/pricing">Compare Pro and Ultra</PrimaryLink>
        <SecondaryLink href="/download">Download KALKI</SecondaryLink>
      </Hero>
      <Band eyebrow="First session" title="Try it with a sample spreadsheet">
        <FeatureGrid items={[
          { title: "1. Prepare your screen", text: "Open a sheet with sample data. Close private tabs and silence notifications. Starting Live Copilot can share your primary screen and microphone with the cloud service." },
          { title: "2. Ask a specific question", text: "Select Live Copilot on the Home screen. Check the sharing indicator. Try “Where do I turn on filters?” Then ask “How do I show only the rows marked paid?”" },
          { title: "3. End the session", text: "Select Stop sharing to hide your screen. Select Stop Live to end the conversation. Check that the session has ended before opening sensitive documents." },
        ]} />
        <p className="mt-6 text-neutral-300">
          For a single question, try <Link href="/docs#vision" className="text-sun-soft underline">Screen Vision</Link>.
          For everyday tasks, see <Link href="/docs#commands" className="text-sun-soft underline">Windows voice commands</Link>.
        </p>
      </Band>
      <Band eyebrow="Questions" title="Live Copilot FAQ">
        <Faq items={questions} />
      </Band>
    </main>
  );
}
