import { DeskPreview } from "../DeskPreview";
import { featured } from "../FeaturedScenes";
import { studio } from "@/lib/i18n/studio";
import type { Metadata } from "next";
import { ThemesGallery } from "@/components/themes/ThemesGallery";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Band, CtaBand, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/themes",
  title: "Themes — 15 Curated Dark & Light Packs",
  description: "Explore 15 curated dark and light themes for KALKI on Windows, included in the Free plan with 1-click install.",
});

export default function ThemesPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Themes", path: "/themes" }])} />
      <Hero world="afterglow" aside={<DeskPreview t={studio.en} scenes={[...featured].reverse()}/>}
        eyebrow="Appearance · 15 free palettes"
        title="Pick your palette."
        intro="All 15 palettes are included for free. Choose a light or dark look for your windows and notch."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/marketplace?kind=theme">See live themes</SecondaryLink>
      </Hero>
      <Band
        eyebrow="Included with KALKI"
        title="Preview and sync to your desktop"
        intro="Choose Install in KALKI to open the desktop app, or download a palette as a JSON file."
      >
        <ThemesGallery />
      </Band>
      <CtaBand
        title="Ready to customize your desktop?"
        intro="Select a palette in Settings or browse the live artwork in the marketplace."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/features">Explore features</SecondaryLink>
      </CtaBand>
    </main>
  );
}
