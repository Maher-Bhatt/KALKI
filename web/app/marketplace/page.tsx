import { MARKETPLACE_CATALOG } from "@/lib/marketplace";
import { LiveShaderArt } from "@/components/marketplace/LiveShaderScenes";
import type { Metadata } from "next";
import { MarketplaceClient } from "@/components/marketplace/MarketplaceClient";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Band, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/marketplace",
  title: "Marketplace — Collectible Themes, Pets & Outfits",
  description: "Unlock collectible dark & light themes, custom desktop pets, outfits and bundles for KALKI on Windows. One-time buy, yours forever.",
});

const themes = MARKETPLACE_CATALOG.filter(t => t.kind === "theme");
const pets = MARKETPLACE_CATALOG.filter(t => t.kind === "pet");

export default function MarketplacePage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Marketplace", path: "/marketplace" }])} />
      <section className="mx-auto w-full max-w-7xl px-6 pt-14">
        <p className="font-mono text-xs uppercase tracking-widest text-amber-200">KALKI Marketplace</p>
        <h1 className="mt-4 text-5xl font-medium tracking-tight sm:text-6xl">The desktop collection</h1>
        <p className="mt-4 text-neutral-300">{themes.length} live themes and {pets.length} companions. Start with {themes.filter(t=>!t.priceInr).length} free themes or {pets.filter(t=>!t.priceInr).length} free companions.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {["monsoon-local","lunar-platform","saffron-dunes"].map(id => {
            const item = themes.find(t => t.id === id);
            if (!item?.liveSpec) return null;
            return <figure key={id} className="kl-market-card">
              <LiveShaderArt spec={item.liveSpec} mini className="aspect-video w-full overflow-hidden rounded-xl" />
              <figcaption className="mt-2 text-sm">{item.name}</figcaption>
            </figure>;
          })}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <SecondaryLink href="/themes">15 free palettes</SecondaryLink>
          <SecondaryLink href="/account">Your collection</SecondaryLink>
        </div>
      </section>
      <Band title="Browse the collection" intro="Filter by category or search by name. Paid packs are one-time purchases.">
        <MarketplaceClient previews={MARKETPLACE_CATALOG} />
      </Band>
    </>
  );
}
