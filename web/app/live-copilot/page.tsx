import { TourButton } from "../fx/Reel";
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
    q: "Will KALKI ask before it acts?",
    a: "In Live, supported actions can run immediately. A request to send or reply can submit a message. Ask for a draft only if you want to review it. A short follow-up like “yes” can send a recent draft. Check the recipient and the active window before speaking.",
  },
  {
    q: "What if the wrong window is in view?",
    a: "Stop sharing, move the intended window to your primary display and hide notifications. Select Share primary screen when ready. If the target is unclear, ask for an explanation and perform the step yourself.",
  },
  {
    q: "Why is Live stuck connecting or unable to hear me?",
    a: "Check your connection and signed-in plan. In Settings → Voice, select your microphone. In Windows microphone privacy settings, allow desktop apps to use it. End the session and try again. If the problem continues, contact support with the app version and status you saw.",
  },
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
        intro="Talk or type while you work. Live Copilot can follow changes on your primary screen, explain the next step and use supported controls on your behalf. It can act without a second prompt."
        aside={<a href="/live-copilot-preview.png">
          <Image src="/live-copilot-preview.png" width={2160} height={1440} sizes="(max-width: 850px) 92vw, 45vw"
            alt="Open the full-size KALKI Live Copilot preview with screen sharing controls" className="rounded-2xl" priority />
        </a>}
      >
        <TourButton live />
        <PrimaryLink href="/pricing">Compare Pro and Ultra</PrimaryLink>
        <SecondaryLink href="/download">Download KALKI</SecondaryLink>
      </Hero>
      <Band id="controls" className="scroll-mt-28" eyebrow="Session controls" title="What happens when you start Live?"
        intro="Close private windows and hide notifications before you start. Live can send microphone audio and images of your primary display to Google Gemini Live, including other apps on that display.">
        <FeatureGrid items={[
          { title: "Listening", text: "On Home, select Live Copilot and wait for Listening. Speak normally without holding your talk key, or type a question. Typing does not mute the microphone." },
          { title: "Seeing screen", text: "This badge means screen sharing is on. Select Stop sharing to keep talking without the picture. Choose Share primary screen when you want KALKI to see it again." },
          { title: "Acting or speaking", text: "Watch the active window while KALKI works. Interrupt cuts a spoken answer short. Stop Live ends the session. Neither reverses an action already taken." },
        ]} />
      </Band>
      <Band id="examples" className="scroll-mt-28" eyebrow="Hands-free actions" title="Tell KALKI how far to go">
        <FeatureGrid items={[
          { title: "Explain", text: "“Which column is sorted? Explain only.” Name the window and ask about a visible label. For text too small to read, zoom in and ask again." },
          { title: "Act", text: "“Open File Explorer.” Live can launch apps, click, scroll and type. If a control is protected or the window changes, check the result and complete the step yourself." },
          { title: "Draft", text: "“Draft ‘I’ll be there at four’ in this field. Do not send.” Review the recipient. Asking to send or reply can submit immediately. Even “yes” can send a recent draft." },
        ]} />
        <p className="mt-6 text-neutral-300">For passwords, payments and other sensitive work, end Live first. Read <Link href="/privacy" className="text-sun-soft underline">how KALKI handles cloud requests</Link>.</p>
      </Band>
      <Band id="walkthrough" className="scroll-mt-28" eyebrow="First session" title="Try it with a sample spreadsheet">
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
