import { DeskPreview } from "../DeskPreview";
import { featured } from "../FeaturedScenes";
import { studio } from "@/lib/i18n/studio";
import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { FunnelView } from "../FunnelBeacon";
import { JsonLd } from "../JsonLd";
import { NotchDemo } from "../NotchDemo";
import { Icon } from "../SiteArt";
import { Band, CtaBand, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";
import { StoreButton } from "../StoreButton";

export const metadata: Metadata = pageMetadata({
  path: "/windows-notch",
  title: "Windows Notch & Dynamic Island for Windows 10 and 11",
  description:
    "Add a Dynamic Island notch to Windows 10 & 11: live Spotify & YouTube lyrics, timers, quick toggles, clipboard history, file shelf & fullscreen auto-hide.",
  keywords: [
    "Windows notch app",
    "Dynamic Island for Windows 11",
    "Windows Dynamic Island",
    "Windows music notch",
    "clipboard history notch Windows",
  ],
});

const ITEMS = [
  {
    icon: <Icon name="music" />,
    title: "Now playing & synced lyrics",
    text: "Album art, playback controls, a seek bar, and scrolling lyrics for Spotify, YouTube, and Apple Music — with a beat-synced EQ.",
  },
  {
    icon: <Icon name="palette" />,
    title: "Matches your palette & scene",
    text: "The notch shifts smoothly with your active palette and animated scene, from free Ember night to Ultra Northern Lights.",
  },
  {
    icon: <Icon name="clock" />,
    title: "Voice & quick timers",
    text: "Ask KALKI for a timer by voice and watch the countdown live in the top pill without switching windows.",
  },
  {
    icon: <Icon name="bolt" />,
    title: "Volume, brightness & focus toggles",
    text: "Adjust volume, brightness, Wi-Fi, and Focus Do Not Disturb directly inside the notch.",
  },
  {
    icon: <Icon name="notch" />,
    title: "Clipboard history & file shelf",
    text: "Your last 10 copied snippets ready to reuse, plus a quick drop shelf to park files and drag them into another app.",
  },
  {
    icon: <Icon name="shield" />,
    title: "Fullscreen auto-hide & self-heal",
    text: "Hides automatically during games and fullscreen videos, and re-applies click-through safely across display changes.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Does the KALKI Windows notch work on Windows 10 and Windows 11?",
    a: "Yes. It runs natively on both Windows 10 and Windows 11 (64-bit), including multi-monitor setups and scaled displays.",
  },
  {
    q: "Will the notch cover games or YouTube fullscreen videos?",
    a: "No. Fullscreen auto-hide detects fullscreen apps and tucks the notch away automatically until you exit fullscreen.",
  },
  {
    q: "Is the Windows notch free?",
    a: "Yes. The notch, music controls, timers, clipboard history, file shelf, and free themes are all included in KALKI Free.",
  },
] as const;

export default function WindowsNotchPage() {
  return (
    <main>
      <FunnelView event="landing_view" />
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Windows Notch", path: "/windows-notch" },
          ]),
          faqJsonLd(FAQ_ITEMS),
        ]}
      />
      <Hero world="launch" aside={<DeskPreview t={studio.en} scenes={featured}/>}
        eyebrow="Windows Notch"
        title={<>One notch for <span className="kl-gradient-text">Windows.</span></>}
        intro="Hover the compact pill at the top of your screen for music, synced lyrics, timers, quick toggles, clipboard history, and a drag-and-drop file shelf — styled in your KALKI palette."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <StoreButton compact />
        <SecondaryLink href="/features#notch">See all notch details</SecondaryLink>
      </Hero>

      <Band eyebrow="Try the look" title={<>Recoloured by <span className="kl-shine">your scene.</span></>} intro="Pick a palette or live scene below to preview how the open notch looks at the top of your monitor.">
        <NotchDemo />
      </Band>

      <Band eyebrow="Inside the notch" title="Everything you reach for all day.">
        <FeatureGrid items={ITEMS} />
      </Band>

      <Band eyebrow="Questions" title="About the Windows notch">
        <Faq items={[...FAQ_ITEMS]} />
        <p className="mt-8 text-sm text-neutral-400">
          Also explore <Link href="/hindi-voice-assistant" className="text-sun-soft hover:underline">Hindi &amp; English voice control</Link> or <Link href="/desktop-pets" className="text-sun-soft hover:underline">interactive desktop pets</Link>.
        </p>
      </Band>

      <CtaBand title={<>Put KALKI at the top of <span className="kl-shine">your screen.</span></>} intro="Free on Windows 10 and 11. Install in under a minute." scene="rain">
        <PrimaryLink href="/download">Download free</PrimaryLink>
        <SecondaryLink href="/pricing">Compare plans</SecondaryLink>
      </CtaBand>
    </main>
  );
}
