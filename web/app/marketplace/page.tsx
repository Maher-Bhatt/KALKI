import type { Metadata } from "next";
import { MarketplaceClient } from "@/components/marketplace/MarketplaceClient";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Band, CtaBand, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/marketplace",
  title: "Marketplace — Collectible Themes, Pets & Outfits",
  description: "Unlock collectible dark & light themes, custom desktop pets, outfits and bundles for KALKI on Windows. One-time buy, yours forever.",
});

export default function MarketplacePage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Marketplace", path: "/marketplace" }])} />
      <Hero
        eyebrow="Marketplace · Collector drops"
        title="Collectible themes, pets & outfits for KALKI"
        intro="One-time packs that attach permanently to your KALKI account — sync in one click straight into Windows, with 20% off on Pro and 35% off on Ultra."
      >
        <PrimaryLink href="/download">Download KALKI 2.4.2</PrimaryLink>
        <SecondaryLink href="/themes">15 Built-in Themes</SecondaryLink>
      </Hero>
      <Band
        eyebrow="One-time unlock · Account synced"
        title="Explore packs and bundles"
        intro="Start with Paper & Ink Editorial and Kibo Sprout free today, or unlock limited collectible pets and designer packs via Razorpay."
      >
        <MarketplaceClient />
      </Band>
      <CtaBand
        title="Own your desktop look forever"
        intro="Every Marketplace purchase stays permanently in your KALKI library, even if your subscription plan changes later."
      >
        <PrimaryLink href="/pricing">Pro (20% off) & Ultra (35% off)</PrimaryLink>
        <SecondaryLink href="/account">Open Your Account</SecondaryLink>
      </CtaBand>
    </>
  );
}
