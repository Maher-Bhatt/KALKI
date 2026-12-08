import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { JsonLd } from "../JsonLd";
import { Icon, PetImg } from "../SiteArt";
import { Band, Hero, PrimaryLink, SecondaryLink, stagger } from "../SiteUI";
import { StoreButton } from "../StoreButton";

export const metadata: Metadata = pageMetadata({
  path: "/download",
  title: "Download KALKI for Windows",
  description: "Download the KALKI desktop assistant for Windows 10 and 11 (64-bit). Free to install and use, via the Windows installer or Microsoft Store.",
  keywords: ["download KALKI", "KALKI exe download", "KALKI Microsoft Store"],
});

const STEPS: { title: string; text: ReactNode }[] = [
  { title: "Run the installer", text: <>Open <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[13px]">KALKI-{SITE.version}-win-x64.exe</code> and follow the steps. KALKI starts when it&apos;s done.</> },
  { title: "Sign in", text: "Sign in with Google, Microsoft, GitHub or email in your browser. You can create an account in the same step." },
  { title: "Meet Bolt", text: "Bolt walks you through setup: your name, a personality, how KALKI looks, and your talk key, captured live." },
  { title: "Hold the key and talk", text: <>Say &ldquo;what can you do?&rdquo;. Everything after that is up to you.</> },
];

const NOTES: { icon: Parameters<typeof Icon>[0]["name"]; title: string; text: ReactNode }[] = [
  { icon: "windows", title: "System requirements", text: "Windows 10 or 11, 64-bit. About 1 GB of free space. A microphone for voice; speakers or headphones for spoken replies." },
  { icon: "windows", title: "Microsoft Store (recommended)", text: SITE.storeUrl ? <>Live now on <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[13px]">v{SITE.version}</code>: <a href={SITE.storeUrl} target="_blank" rel="noopener noreferrer" className="text-sun-soft hover:underline">Get KALKI from the Microsoft Store</a>. It is signed by Microsoft, updates automatically via Windows, and skips SmartScreen warnings.</> : "KALKI is coming to the Microsoft Store, signed by Microsoft and updated by Windows." },
  { icon: "download", title: "Direct GitHub installer", text: <>Prefer standalone setup? Download <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[13px]">KALKI-…-win-x64.exe</code> or the <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[13px]">.msi</code> for managed installs.</> },
  { icon: "shield", title: "SmartScreen on direct .exe", text: "The standalone GitHub .exe isn't code-signed yet, so Windows SmartScreen may ask for confirmation (More info → Run anyway). Installing via the Microsoft Store avoids this completely." },
  { icon: "lock", title: "Smart App Control", text: "On PCs with Smart App Control turned on, the Microsoft Store package is recommended because it is signed by Microsoft; since 2.2 the standalone installer also starts safely." },
  { icon: "spark", title: "Updates", text: "KALKI checks for new versions and installs them when you close the app. Your settings, chats, pets and memories are kept." },
  { icon: "user", title: "Your data", text: <>Everyday commands run on your PC. The <Link href="/privacy" className="text-sun-soft hover:underline">privacy policy</Link> lists exactly what goes to the cloud and why.</> },
];

export default function DownloadPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Download", path: "/download" }])} />
      <Hero
        eyebrow={`Download · version ${SITE.version}`}
        title={<>KALKI for <span className="kl-gradient-text">Windows</span></>}
        intro="Free to download and use. The installer sets KALKI up in a minute and keeps it up to date by itself."
        aside={
          <div className="relative mx-auto max-w-md">
            <div className="absolute inset-0 -z-10 rounded-full bg-[radial-gradient(closest-side,rgb(240_162_79/0.25),transparent)] blur-2xl" aria-hidden="true" />
            <div className="kl-card rounded-3xl p-7">
              <div className="flex items-center gap-4">
                <div className="kl-float w-24 shrink-0"><PetImg id="bolt" size={160} priority className="h-auto w-full" /></div>
                <div>
                  <p className="text-[13px] text-neutral-500">Latest release</p>
                  <p className="text-[22px] font-semibold tracking-tight text-white">KALKI {SITE.version}</p>
                  <p className="text-[13px] text-neutral-400">Windows 10 and 11 · 64-bit</p>
                </div>
              </div>
              <ul className="mt-6 space-y-2.5 border-t border-white/[0.07] pt-5 text-[14px] text-neutral-300">
                {["Faster local engine cold start & resilient onboarding", "Music by app, smart link check & spoken app tour", "Store sign-in handback, self-recovering notch & pet", "Pixel billing cards & downloadable PDF receipts"].map((t) => (
                  <li key={t} className="flex gap-2.5"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-sun" />{t}</li>
                ))}
              </ul>
              <p className="mt-5 text-[13px]"><Link href="/changelog" className="text-sun-soft hover:underline">Full changelog</Link></p>
            </div>
          </div>
        }
      >
        <StoreButton />
        <PrimaryLink href={SITE.downloadUrl} track="download_click">Direct installer (.exe)</PrimaryLink>
        <SecondaryLink href="/docs">Setup guide</SecondaryLink>
        <span className="w-full text-[13px] text-neutral-500">Recommended: Microsoft Store (v{SITE.version}, signed by Microsoft, auto-updates globally) or the direct GitHub release. Free · no card needed.</span>
      </Hero>

      <Band eyebrow="Setup" title="Up and talking in four steps">
        <ol className="relative grid gap-4 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} data-reveal style={stagger(i)} className="kl-card kl-spot rounded-2xl p-6">
              <span className="grid size-8 place-items-center rounded-full bg-sun/15 font-mono text-sm font-semibold text-sun">{i + 1}</span>
              <p className="mt-4 font-medium text-neutral-100">{s.title}</p>
              <p className="mt-2 text-[14px] leading-relaxed text-neutral-400">{s.text}</p>
            </li>
          ))}
        </ol>
      </Band>

      <Band eyebrow="Before you install" title="Good to know">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NOTES.map((f, i) => (
            <div key={f.title} data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift rounded-2xl p-6">
              <div className="grid size-9 place-items-center rounded-xl bg-sun/10 text-sun"><Icon name={f.icon} /></div>
              <dt className="mt-4 font-medium text-neutral-100">{f.title}</dt>
              <dd className="mt-2 text-[14px] leading-relaxed text-neutral-400">{f.text}</dd>
            </div>
          ))}
        </dl>
        <p data-reveal className="mt-10 text-sm text-neutral-400">Stuck? See the <Link href="/docs" className="text-sun-soft hover:underline">getting started guide</Link> or the <Link href="/support" className="text-sun-soft hover:underline">support page</Link>.</p>
      </Band>
    </main>
  );
}
