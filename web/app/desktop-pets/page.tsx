import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { PLAN_LOOKS, SCENES } from "@/lib/site";
import { FunnelView } from "../FunnelBeacon";
import { Crew } from "../HomeArt";
import { JsonLd } from "../JsonLd";
import { Icon, PetRow, SceneCard } from "../SiteArt";
import { Band, CtaBand, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";
import { StoreButton } from "../StoreButton";

export const metadata: Metadata = pageMetadata({
  path: "/desktop-pets",
  title: "Interactive Desktop Pets & Live Scenes for Windows",
  description:
    "Meet Bolt, Cat, Dog, Fox, Bunny, and Panda: animated desktop pets for Windows 10 and 11 that walk your taskbar, dance to Spotify or YouTube music, dock in the notch, and live over 12 atmospheric scenes.",
  keywords: [
    "desktop pet for Windows",
    "animated Windows desktop companion",
    "music dancing desktop pet",
    "Windows 11 desktop pet",
    "live scenes Windows app",
  ],
});

const ITEMS = [
  {
    icon: <Icon name="paw" />,
    title: "Walks, drags & docks in the notch",
    text: "Pick up Bolt or your animal companion anywhere on screen, or drop them onto the top notch to dock cleanly out of your way.",
  },
  {
    icon: <Icon name="music" />,
    title: "Dances to live music beats",
    text: "Every pet dances in sync when music plays on Spotify, YouTube, or Apple Music — with customizable hoodies, goggles, watches, and sneakers.",
  },
  {
    icon: <Icon name="clock" />,
    title: "Corner naps & quiet idle",
    text: "Step away for a couple of minutes and your companion curls up to nap in the corner, then wakes right back up when you return.",
  },
  {
    icon: <Icon name="palette" />,
    title: `${SCENES.length} live animated scenes`,
    text: `Campfire Night is free for everyone. Pro and Ultra add Pookie Pink, Midnight Rain, Northern Lights, Deep Space, and ${PLAN_LOOKS.ultra.palettes} matching dark palettes.`,
  },
];

const FAQ_ITEMS = [
  {
    q: "Which desktop pets come free with KALKI?",
    a: "Bolt the robot companion, Campfire Night live scene, and 3 dark palettes are completely free forever. Pro unlocks Cat and Dog; Ultra adds Fox, Bunny, and Panda.",
  },
  {
    q: "Do desktop pets slow down my Windows PC or games?",
    a: "No. KALKI hides the notch and companion gracefully during fullscreen apps and keeps idle animations lightweight.",
  },
  {
    q: "Can I hide the pet whenever I want to focus?",
    a: "Yes. Toggle your companion on or off in one click from Settings or the notch.",
  },
] as const;

export default function DesktopPetsPage() {
  const previewScenes = ["campfire", "pookie", "rain", "aurora", "sakura", "space"];
  return (
    <main>
      <FunnelView event="landing_view" />
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Desktop Pets", path: "/desktop-pets" },
          ]),
          faqJsonLd(FAQ_ITEMS),
        ]}
      />
      <Hero
        eyebrow="Desktop Companions"
        title={<>Desktop pets that <span className="kl-gradient-text">dance and dock.</span></>}
        intro="Bolt and the crew live right by your Windows taskbar, dock into the top notch, groove to whatever song is playing, and pair with 12 atmospheric scenes."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <StoreButton compact />
        <SecondaryLink href="/pricing">Compare pets by plan</SecondaryLink>
      </Hero>

      <Band eyebrow="The crew" title={<>Six companions, <span className="kl-shine">ready to move.</span></>} intro="Animated directly from KALKI's desktop companion poses.">
        <Crew />
        <div className="mt-8">
          <PetRow />
        </div>
      </Band>

      <Band eyebrow="What they do" title="Built to feel alive, never noisy.">
        <FeatureGrid items={ITEMS} />
      </Band>

      <Band eyebrow="Live scenes" title="Twelve worlds behind your window." intro="Hover any scene card to preview its motion; reduced motion shows a still illustration.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {previewScenes.map((id, i) => (
            <SceneCard key={id} id={id} i={i} />
          ))}
        </div>
        <p className="mt-8 text-sm text-neutral-400">
          See <Link href="/features#looks" className="text-sun-soft hover:underline">all {SCENES.length} scenes and {PLAN_LOOKS.ultra.palettes} palettes</Link> or check <Link href="/windows-notch" className="text-sun-soft hover:underline">the Windows notch</Link>.
        </p>
      </Band>

      <Band eyebrow="Questions" title="Desktop pets FAQ">
        <Faq items={[...FAQ_ITEMS]} />
      </Band>

      <CtaBand title={<>Meet Bolt on your <span className="kl-shine">desktop today.</span></>} intro="Bolt and Campfire Night are free forever on Windows 10 and 11." scene="aurora">
        <PrimaryLink href="/download">Download free</PrimaryLink>
        <SecondaryLink href="/pricing">See Pro &amp; Ultra</SecondaryLink>
      </CtaBand>
    </main>
  );
}
