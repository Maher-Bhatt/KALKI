import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { faqJsonLd, pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { LiveShaderArt } from "@/components/marketplace/LiveShaderScenes";
import { packs } from "@/lib/workshop.generated";
import { GeoHomePricingGrid, HomePricingGrid } from "./HomePricingCards";
import { JsonLd } from "./JsonLd";
import { NotchDemo } from "./NotchDemo";
import { VoiceDemo } from "./SiteArt";
import { Band, Faq, PrimaryLink, SecondaryLink } from "./SiteUI";
import { StoreButton } from "./StoreButton";

export const metadata: Metadata = pageMetadata({
  path: "/",
  title: "KALKI: AI desktop assistant for Windows | GetKalki",
  description: SITE.description,
  languages: REGIONAL_ALTERNATES,
});

const FAQ = [
  { q: "What can I do for free?", a: "Use the notch, keep Bolt on your desktop, switch between all 15 palettes and run offline PC commands. Cloud AI has daily limits. Some marketplace packs cost extra." },
  { q: "Which computers can run KALKI?", a: "KALKI runs on 64-bit Windows 10 and Windows 11." },
  { q: "What works without internet?", a: "You can open apps and change the volume offline. Account services, new purchases and optional cloud AI need a connection." },
  { q: "Do I need an AI key?", a: "No. KALKI Cloud handles questions within your plan’s limits." },
];

export default function Home() {
  const cover = packs.find(p => p.id === "monsoon-local")!;
  return (
    <main>
      <JsonLd data={faqJsonLd(FAQ)} />
      <section className="relative isolate overflow-hidden bg-[#091222] text-white">
        <LiveShaderArt spec={cover.live} className="absolute inset-0 -z-20 size-full" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#050c19]/95 via-[#050c19]/70 to-[#050c19]/25" />
        <div className="mx-auto flex min-h-[560px] max-w-7xl flex-col justify-center px-6 py-20 sm:min-h-[650px] sm:px-10">
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-amber-200">KALKI &nbsp; / &nbsp; Windows 10 + 11</p>
          <h1 className="mt-6 max-w-3xl text-[clamp(3rem,7.3vw,6.7rem)] leading-[0.99] font-semibold tracking-[-0.065em]">
            A little room<br />at the <em className="font-serif font-normal text-amber-100">top.</em>
          </h1>
          <p className="mt-7 max-w-md text-lg leading-relaxed text-slate-100">Start a focus timer, skip a track or open an app from the notch at the top of your Windows desktop.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <StoreButton compact />
            <SecondaryLink href="/download">Download for Windows</SecondaryLink>
          </div>
        </div>
        <Link className="absolute right-5 bottom-4 rounded-full bg-black/60 px-4 py-2 font-mono text-xs hover:underline" href="/marketplace?item=monsoon-local">Monsoon Local &nbsp; ↗</Link>
      </section>

      <div className="mx-auto max-w-7xl space-y-20 px-6 py-20 sm:px-10">
        <section className="grid items-center gap-10 lg:grid-cols-[2fr_3fr]">
          <div>
            <p className="font-mono text-xs tracking-widest text-amber-200">01 &nbsp; THE NOTCH</p>
            <h2 className="mt-4 text-4xl font-medium tracking-tight sm:text-5xl">Keep your place.</h2>
            <p className="mt-5 max-w-md leading-7 text-neutral-300">When you’re halfway through a chapter, the last thing you need is another window. Check the time left in your session and get straight back to reading.</p>
          </div>
          <NotchDemo />
        </section>
        <section className="grid items-center gap-10 border-t border-white/15 pt-16 lg:grid-cols-2">
          <div className="lg:order-last">
            <p className="font-mono text-xs tracking-widest text-amber-200">02 &nbsp; VOICE</p>
            <h2 className="mt-4 font-serif text-4xl italic sm:text-5xl">“Turn the volume down.”</h2>
            <p className="mt-5 max-w-md leading-7 text-neutral-300">Everyday PC commands work offline. For a longer question, you can choose to use KALKI Cloud.</p>
            <Link className="mt-5 inline-block text-amber-200 underline underline-offset-4" href="/privacy">What gets shared</Link>
          </div>
          <VoiceDemo />
        </section>
      </div>
      <section className="bg-[#eee9de] text-[#1e2426]">
        <div className="mx-auto max-w-7xl px-6 py-16 sm:px-10">
          <p className="font-mono text-xs tracking-widest">03 &nbsp; APPEARANCE</p>
          <h2 className="mt-4 text-4xl font-medium tracking-tight sm:text-5xl">What’s outside your window?</h2>
          <div className="mt-9 grid gap-5 sm:grid-cols-3">
            {[
              ["salt-lake", "Salt Lake"], ["jellyfish-radio", "Jellyfish Radio"], ["kite-festival", "Kite Festival"],
            ].map(([id, title]) => (
              <Link key={id} href={"/marketplace?item=" + id} className="kl-market-card overflow-hidden hover:underline">
                <LiveShaderArt spec={packs.find(p => p.id === id)!.live} mini className="aspect-video w-full overflow-hidden rounded-xl" />
                <div className="mt-3 flex justify-between text-lg font-medium">{title}<span aria-hidden>↗</span></div>
              </Link>
            ))}
          </div>
          <div className="mt-9 flex flex-wrap gap-6 font-medium underline underline-offset-4">
            <Link href="/marketplace?kind=theme">Browse {packs.length} live themes</Link>
            <Link href="/themes">Get all 15 free palettes</Link>
            <Link href="/marketplace?kind=pet">Choose a companion</Link>
          </div>
        </div>
      </section>
      <Band title="Pick a plan" intro="Start free. Upgrade if you need more cloud messages or voice turns.">
        <Suspense fallback={<HomePricingGrid currency="USD" />}><GeoHomePricingGrid /></Suspense>
      </Band>
      <Band title="Before you install">
        <Faq items={FAQ} />
        <div className="mt-10 flex flex-wrap gap-3">
          <PrimaryLink href="/download">Get KALKI</PrimaryLink>
          <SecondaryLink href="/changelog">Release notes</SecondaryLink>
        </div>
      </Band>
    </main>
  );
}
