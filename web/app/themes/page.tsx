import type { Metadata } from "next";
import { ThemesGallery } from "@/components/themes/ThemesGallery";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Band, CtaBand, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/themes",
  title: "Themes — 15 Curated Dark & Light Packs",
  description: "Explore 15 curated dark and light themes for KALKI 2.4.2 on Windows across Free, Pro and Ultra plans with 1-click install.",
});

export default function ThemesPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Themes", path: "/themes" }])} />
      <Hero
        eyebrow="Appearance · 15 curated packs"
        title="Themes designed for real desktop focus"
        intro="Five crisp Free dark and light essentials, five expressive Pro palettes, and five signature Ultra glass packs — downloadable directly into KALKI 2.4.2."
      >
        <PrimaryLink href="/download">Download KALKI 2.4.2</PrimaryLink>
        <SecondaryLink href="/pricing">Compare plans</SecondaryLink>
      </Hero>
      <Band
        eyebrow="Free · Pro · Ultra"
        title="Preview and sync to your desktop"
        intro="Click Install in KALKI to apply via kalki:// deep link, or download the signed .kalkitheme.json pack directly."
      >
        <ThemesGallery />
      </Band>
      <CtaBand
        title="Ready to customize your desktop?"
        intro="Every Free install includes Obsidian Core, Alabaster Daylight, Nordic Slate, Warm Parchment, and Mocha Studio."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/features">Explore features</SecondaryLink>
      </CtaBand>
    </>
  );
}
