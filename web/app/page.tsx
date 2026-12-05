import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { Band, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "./SiteUI";

export const metadata: Metadata = {
  title: { absolute: "KALKI: AI desktop assistant for Windows | GetKalki" },
  alternates: { canonical: "/" },
};

const PILLARS = [
  {
    title: "Talk to your PC",
    text: "Hold a key or mouse button and speak. KALKI opens apps, plays music, sets timers, changes volume and brightness, and answers questions. Everyday commands work offline in English, Hinglish and Hindi.",
  },
  {
    title: "A notch at the top of your screen",
    text: "Now playing with live lyrics, timers, quick toggles, clipboard history and a file shelf, one hover away. It steps aside when you watch something fullscreen.",
  },
  {
    title: "Bolt, your desktop pet",
    text: "A small companion who walks along your taskbar, dances to your music, naps when you're idle and introduces KALKI on first run. Drag him anywhere or dock him in the notch.",
  },
  {
    title: "Plan your day",
    text: "Tasks, schedule and reminders in the Planner, focus sessions that pause distractions, and routines that run on their own.",
  },
  {
    title: "Shield",
    text: "Run Windows Defender scans, check a link before you open it, watch your clipboard for pasted scams, and quarantine suspicious files, from one page.",
  },
  {
    title: "Know where your time goes",
    text: "Screen time by app and category, kept on your PC. Window titles are never recorded.",
  },
];

const FAQ = [
  { q: "Is KALKI free?", a: <>Yes. Everything that runs on your PC is free, with 40 cloud AI messages and 20 voice turns a day. <Link href="/pricing" className="text-orange-300 hover:underline">Pro and Ultra</Link> raise those daily limits.</> },
  { q: "Which Windows versions does it run on?", a: "Windows 10 and Windows 11, 64-bit." },
  { q: "Is KALKI related to the Kalki film?", a: "No. KALKI (getkalki.xyz) is an independent desktop software product for Windows and has no connection to any film." },
  { q: "What leaves my PC?", a: <>Only what&apos;s needed for cloud features: your account, the messages you send to the cloud AI, and synced chats if sync is on (encrypted per account). The <Link href="/privacy" className="text-orange-300 hover:underline">privacy policy</Link> lists everything.</> },
];

export default function Home() {
  return (
    <main>
      <Hero
        eyebrow={`KALKI ${SITE.version} for Windows`}
        title={<>The AI assistant that lives on your <span className="text-orange-400">Windows desktop</span>.</>}
        intro="KALKI is a voice assistant, a notch for your music and timers, a desktop pet, a planner and a security check-up in one app. It does the everyday things on your PC itself, and asks the cloud only when it needs to think."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/features">See what it does</SecondaryLink>
        <span className="text-[13px] text-neutral-500">Free · Windows 10 and 11</span>
      </Hero>

      <Band title="Everything in one place on your desktop" intro="No browser tab to keep open. KALKI starts with Windows and stays out of the way until you call it.">
        <FeatureGrid items={PILLARS} />
        <p className="mt-10"><Link href="/features" className="text-sm font-medium text-orange-300 hover:underline">All features →</Link></p>
      </Band>

      <Band title="Local first, cloud when it helps">
        <div className="grid gap-10 md:grid-cols-3">
          <Step n="1" title="Install and sign in">Download the installer, sign in with Google, Microsoft, GitHub or email, and tell KALKI what to call you.</Step>
          <Step n="2" title="Hold to talk">Pick a talk key. Commands like &ldquo;volume 40&rdquo;, &ldquo;open Spotify&rdquo; or &ldquo;timer for 10 minutes&rdquo; run on your PC.</Step>
          <Step n="3" title="Ask anything">Questions, research and &ldquo;what&apos;s on my screen?&rdquo; go to KALKI Cloud. No API keys to set up.</Step>
        </div>
      </Band>

      <Band title="Free on your PC. Pro and Ultra for more cloud." intro="Every plan has every feature on your PC. Paid plans raise how much cloud AI and voice you get each day.">
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <Price name="Free" price="₹0" note="forever" />
          <Price name="Pro" price="₹299" note="a month · $6.99 outside India" />
          <Price name="Ultra" price="₹799" note="a month · $24.99 outside India" />
        </div>
        <p className="mt-8"><Link href="/pricing" className="text-sm font-medium text-orange-300 hover:underline">Compare plans →</Link></p>
      </Band>

      <Band title="Questions">
        <Faq items={FAQ} />
        <p className="mt-8 text-sm text-neutral-400">More in the <Link href="/faq" className="text-orange-300 hover:underline">FAQ</Link> or on the <Link href="/support" className="text-orange-300 hover:underline">support page</Link>.</p>
      </Band>
    </main>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-mono text-sm text-orange-400">{n}</p>
      <p className="mt-2 font-medium text-neutral-100">{title}</p>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-neutral-400">{children}</p>
    </div>
  );
}

function Price({ name, price, note }: { name: string; price: string; note: string }) {
  return (
    <div className="min-w-[10rem]">
      <p className="text-sm text-neutral-400">{name}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-white">{price}</p>
      <p className="text-[13px] text-neutral-500">{note}</p>
    </div>
  );
}
