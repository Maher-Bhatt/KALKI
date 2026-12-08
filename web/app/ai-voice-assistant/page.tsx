import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { FunnelView } from "../FunnelBeacon";
import { JsonLd } from "../JsonLd";
import { Icon, VoiceDemo } from "../SiteArt";
import { Band, CtaBand, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";
import { StoreButton } from "../StoreButton";

export const metadata: Metadata = pageMetadata({
  path: "/ai-voice-assistant",
  title: "AI Voice Assistant for Windows 11 & 10",
  description:
    "A fast, hold-to-talk AI voice assistant for Windows 10 and 11. Offline PC controls plus cloud AI with native neural voices across US/UK English, Spanish, French, German, Japanese, Dutch, Hindi & Hinglish — no API keys needed.",
  keywords: [
    "AI voice assistant for Windows 11",
    "Jarvis alternative for Windows",
    "Windows voice control software",
    "multilingual AI assistant PC",
    "Spanish German French Japanese voice assistant Windows",
    "offline Windows voice assistant",
  ],
});

const ITEMS = [
  {
    icon: <Icon name="mic" />,
    title: "Hold-to-talk privacy",
    text: "Bind any key or mouse button. Your microphone only activates while you hold it down — zero always-on background listening.",
  },
  {
    icon: <Icon name="chat" />,
    title: "Native voices in 9 languages",
    text: "Speaks with native Microsoft neural voices for US/UK/Indian English, Spanish (Spain & Mexico), French, German, Japanese, Dutch/Flemish, Hindi, and Hinglish.",
  },
  {
    icon: <Icon name="bolt" />,
    title: "Instant offline Windows control",
    text: "Change volume, adjust brightness, launch apps, set timers, start Focus DND, or schedule cancellable power actions with zero internet.",
  },
  {
    icon: <Icon name="music" />,
    title: "Music where you say",
    text: "Say “Play jazz on Spotify”, “…on YouTube”, or “…on Apple Music” and KALKI routes directly to that player with notch lyrics.",
  },
  {
    icon: <Icon name="spark" />,
    title: "Ask about your screen",
    text: "Ask “what’s on my screen?” for a single-capture answer — logged locally in Activities and never stored on servers.",
  },
  {
    icon: <Icon name="shield" />,
    title: "Zero API key setup",
    text: "Works immediately after sign-in via the Microsoft Store or installer. Free includes 40 cloud AI messages and 20 voice turns daily.",
  },
];

const LANGUAGES = [
  { region: "English (US & UK)", voices: "Andrew, Ava, Emma, Brian, Ryan, Sonia, Thomas" },
  { region: "Spanish (Spain & Mexico)", voices: "Álvaro, Elvira, Ximena, Jorge, Dalia" },
  { region: "French (France)", voices: "Yves, Yvette" },
  { region: "German (Germany)", voices: "Christoph, Tanja" },
  { region: "Japanese (Japan)", voices: "Keita, Nanami" },
  { region: "Dutch & Flemish", voices: "Maarten, Fenna, Colette, Arnaud, Dena" },
  { region: "Hindi & Hinglish", voices: "Madhur, Swara, Neerja, Multilingual" },
];

const FAQ_ITEMS = [
  {
    q: "How is KALKI different from Cortana or Windows Copilot?",
    a: "KALKI stays quiet until you hold your talk key, runs everyday volume/app/timer/power commands offline on your PC, supports Spotify, YouTube and Apple Music by name in a top-screen notch, and adds LinkGuard security and desktop companions.",
  },
  {
    q: "Do I need an OpenAI, Anthropic, or Gemini API key?",
    a: "No. KALKI Cloud runs out of the box right after sign-in, with 40 free cloud AI messages and 20 voice turns every day plus unlimited offline PC commands.",
  },
  {
    q: "Which countries and currencies are supported?",
    a: "KALKI is available worldwide on Windows 10 and 11 via the Microsoft Store and GitHub releases. Pro ($6.99/mo) and Ultra ($24.99/mo) accept international Visa, Mastercard, and American Express cards in USD (and INR UPI/cards in India).",
  },
] as const;

export default function AiVoiceAssistantPage() {
  return (
    <main>
      <FunnelView event="landing_view" />
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "AI Voice Assistant", path: "/ai-voice-assistant" },
          ]),
          faqJsonLd(FAQ_ITEMS),
        ]}
      />
      <Hero
        eyebrow="Global Voice Assistant · Windows 10 & 11"
        title={<>An AI voice assistant built for <span className="kl-gradient-text">Windows.</span></>}
        intro="Hold a key, speak naturally, and let go. Instant offline PC commands meet fast cloud answers across English, Spanish, French, German, Japanese, Dutch, and Hindi."
      >
        <StoreButton />
        <PrimaryLink href="/download">Download options</PrimaryLink>
        <SecondaryLink href="/docs#commands">Voice commands</SecondaryLink>
      </Hero>

      <Band eyebrow="In action" title={<>Hold. <span className="kl-shine">Ask.</span> Done.</>} intro="Zero API key setup. Signed and updated automatically through the Microsoft Store.">
        <div className="mx-auto max-w-2xl">
          <VoiceDemo />
        </div>
      </Band>

      <Band eyebrow="Why Windows users switch" title="Local speed with global cloud intelligence.">
        <FeatureGrid items={ITEMS} />
      </Band>

      <Band eyebrow="Multilingual voices" title="Native neural speech across regions." intro="Switch languages in Settings — KALKI automatically picks native-region neural voices instead of speaking foreign languages with an English accent.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LANGUAGES.map((l) => (
            <div key={l.region} className="kl-card rounded-2xl p-5">
              <p className="font-medium text-white">{l.region}</p>
              <p className="mt-1.5 text-[13.5px] text-neutral-400">{l.voices}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-neutral-400">
          Also check <Link href="/windows-notch" className="text-sun-soft hover:underline">the Windows notch</Link>, <Link href="/desktop-pets" className="text-sun-soft hover:underline">desktop pets</Link>, or <Link href="/hindi-voice-assistant" className="text-sun-soft hover:underline">Hindi &amp; Hinglish commands</Link>.
        </p>
      </Band>

      <Band eyebrow="Questions" title="Voice assistant FAQ">
        <Faq items={[...FAQ_ITEMS]} />
      </Band>

      <CtaBand title={<>Ready on Windows <span className="kl-shine">in a minute.</span></>} intro="Available worldwide on the Microsoft Store and direct Windows installer." scene="space">
        <StoreButton />
        <PrimaryLink href="/download">Installer &amp; details</PrimaryLink>
      </CtaBand>
    </main>
  );
}
