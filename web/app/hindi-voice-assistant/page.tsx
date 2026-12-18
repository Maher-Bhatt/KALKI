import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { FunnelView } from "../FunnelBeacon";
import { JsonLd } from "../JsonLd";
import { Icon, VoiceDemo } from "../SiteArt";
import { Band, CtaBand, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";
import { StoreButton } from "../StoreButton";

export const metadata: Metadata = pageMetadata({
  path: "/hindi-voice-assistant",
  title: "Hindi, Hinglish & English Voice Assistant for Windows",
  description:
    "Speak in English, Hinglish, or Hindi on Windows 10 & 11. Control PC volume, brightness, apps, timers, Spotify & YouTube offline, or ask KALKI Cloud.",
  keywords: [
    "Hindi voice assistant for Windows",
    "Hinglish AI voice assistant PC",
    "Windows voice control app",
    "Jarvis alternative for Windows",
    "offline PC voice commands",
  ],
});

const ITEMS = [
  {
    icon: <Icon name="mic" />,
    title: "Hold-to-talk, never always listening",
    text: "Bind any key or mouse button. KALKI listens only while you hold it down — zero background microphone recording.",
  },
  {
    icon: <Icon name="bolt" />,
    title: "Offline Windows commands",
    text: "Say “volume 40”, “awaaz 40 kar do”, “brightness badhao”, “open VS Code”, or “start focus mode” — handled locally without internet.",
  },
  {
    icon: <Icon name="music" />,
    title: "Music where you say",
    text: "Say “Play lo-fi on Spotify”, “…on YouTube”, or “…on Apple Music” and KALKI routes straight to the app you asked for.",
  },
  {
    icon: <Icon name="chat" />,
    title: "English, Hinglish & Hindi",
    text: "Natural everyday mixed speech works alongside full English and Hindi with native free edge voices.",
  },
  {
    icon: <Icon name="spark" />,
    title: "Smart screen understanding",
    text: "Hold to ask “what’s on my screen?” and KALKI looks once for that answer, logs the capture, and discards the image.",
  },
  {
    icon: <Icon name="lock" />,
    title: "Cancellable power & Undo",
    text: "Shut down, lock, sleep, or restart with a 20-second voice-cancellable countdown — plus “undo” if you change your mind.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Does KALKI understand Hinglish like “awaaz kam karo”?",
    a: "Yes. Common PC controls work naturally in English, Hinglish, and Hindi directly on your Windows machine.",
  },
  {
    q: "Do I need an OpenAI or Gemini API key to talk to KALKI?",
    a: "No. Offline PC commands work without signing in, and KALKI Cloud works out of the box after sign-in with an automatic 3-day Ultra trial followed by 20 messages and 10 cloud voice turns a day free.",
  },
  {
    q: "Does KALKI listen to my microphone all the time?",
    a: "No. By default KALKI uses hold-to-talk so audio is only captured while you hold your chosen talk key.",
  },
] as const;

export default function HindiVoiceAssistantPage() {
  return (
    <main>
      <FunnelView event="landing_view" />
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Hindi & English Voice Assistant", path: "/hindi-voice-assistant" },
          ]),
          faqJsonLd(FAQ_ITEMS),
        ]}
      />
      <Hero
        eyebrow="Voice Assistant for Windows"
        title={<>Speak in English, Hinglish <span className="kl-gradient-text">or Hindi.</span></>}
        intro="Hold a key, speak naturally, and let go. Everyday Windows controls run locally on your PC; deeper questions use KALKI Cloud with fast spoken replies."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <StoreButton compact />
        <SecondaryLink href="/docs#commands">Command list</SecondaryLink>
      </Hero>

      <Band eyebrow="How it works" title={<>Hold. <span className="kl-shine">Speak.</span> Done.</>} intro="Zero API key setup. Pick any key during Bolt's guided onboarding and start talking in under a minute.">
        <div className="mx-auto max-w-2xl">
          <VoiceDemo />
        </div>
      </Band>

      <Band eyebrow="Capabilities" title="Built for real Indian & global Windows workflows.">
        <FeatureGrid items={ITEMS} />
      </Band>

      <Band eyebrow="Questions" title="Voice assistant FAQ">
        <Faq items={[...FAQ_ITEMS]} />
        <p className="mt-8 text-sm text-neutral-400">
          See also <Link href="/windows-notch" className="text-sun-soft hover:underline">the Windows notch</Link> or <Link href="/desktop-pets" className="text-sun-soft hover:underline">desktop pets &amp; scenes</Link>.
        </p>
      </Band>

      <CtaBand title={<>Give your PC a voice <span className="kl-shine">that understands you.</span></>} intro="Free on Windows 10 and 11 with offline commands and daily cloud voice turns." scene="golden">
        <PrimaryLink href="/download">Download free</PrimaryLink>
        <SecondaryLink href="/pricing">View plan limits</SecondaryLink>
      </CtaBand>
    </main>
  );
}
