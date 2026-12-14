import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { faqJsonLd, pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { PETS, PLAN_LOOKS, SCENES, SITE } from "@/lib/site";
import { TESTIMONIALS } from "@/lib/trustData";
import { Embers } from "./fx/Embers";
import { Reel } from "./fx/Reel";
import { Crew, DayTimeline, Fact, Marquee, NewCard, Split, type Moment } from "./HomeArt";
import { GeoHomePricingGrid, HomePricingGrid } from "./HomePricingCards";
import { JsonLd } from "./JsonLd";
import { NotchDemo } from "./NotchDemo";
import { DesktopStage, Icon, SceneCard, VoiceDemo } from "./SiteArt";
import { Band, CtaBand, Faq, PrimaryLink, SecondaryLink, SectionMark, TextLink, stagger } from "./SiteUI";
import { StoreButton } from "./StoreButton";
import { ComparisonSection, MakerStorySection, PricingPerksStrip, ProofStrip, TestimonialsSection } from "./TrustSections";

export const metadata: Metadata = pageMetadata({
  path: "/",
  title: "KALKI: AI desktop assistant for Windows | GetKalki",
  description: SITE.description,
  languages: REGIONAL_ALTERNATES,
});

/** What's new in 2.4 (the same list as the 2.4 entry on /changelog). */
const NEW_IN_24: { title: string; text: string }[] = [
  { title: "Music goes where you say", text: "“Play lo-fi on Spotify”, “…on YouTube” or “…on Apple Music”: KALKI opens that app, not just any player." },
  { title: "Links that lie get caught", text: "The link check spots fake brand names, short links that hide where they go and brand-new domains, before you click." },
  { title: "A tour with your pet", text: "New to KALKI? Your pet walks you through every page out loud. Replay it any time from Settings." },
  { title: "Updates that explain themselves", text: "See what's new, watch the download bar, get one notification when it's ready. No surprises." },
];

const MOMENTS: Moment[] = [
  { time: "8:00", problem: "Woke up late. What's even on today?", say: "Brief me.", win: "Your day in one look", scene: "golden" },
  { time: "9:30", problem: "Exam in two days. Phone won't stop buzzing.", say: "Focus for 25 minutes.", win: "Do Not Disturb on, timer up top", scene: "blizzard" },
  { time: "11:00", problem: "Ten things to remember. Zero memory left.", say: "Remind me to call Riya.", win: "Task and reminder, one sentence", scene: "sakura" },
  { time: "13:30", problem: "A “friend” sends you a weird link.", say: "Is this link safe?", win: "Checked before you open it", scene: "matrix" },
  { time: "16:00", problem: "Heading out. Hands full.", say: "What's the weather?", win: "Answered out loud, no typing", scene: "rain" },
  { time: "19:00", problem: "Long day. Need a reset.", say: "Play something calm on Spotify.", win: "Music in the notch, pet dancing", scene: "synthwave", pet: "fox" },
  { time: "23:30", problem: "You finally step away.", say: "Lock my PC.", win: "Locked. Your pet naps till you're back.", scene: "space", pet: "cat" },
];

const EVERYDAY: { icon: Parameters<typeof Icon>[0]["name"]; title: string; text: string }[] = [
  { icon: "calendar", title: "Plan your day", text: "Tasks, schedule and reminders in one quick-capture bar, focus sessions and routines that run on their own." },
  { icon: "shield", title: "Shield", text: "Defender scans, a link check that catches lookalike sites, a clipboard guard for pasted scams, and an encrypted quarantine." },
  { icon: "clock", title: "Screen time", text: "Time per app and category, kept on your PC. Window titles are never recorded." },
  { icon: "bolt", title: "Control your PC", text: "Volume, brightness, apps and power by voice, with Undo when you change your mind." },
  { icon: "music", title: "Music that keeps up", text: "Synced lyrics, playlists, “play it on Spotify / YouTube / Apple Music”, and a pet that dances to the beat." },
  { icon: "lock", title: "Local first", text: "Everyday commands run on your PC. Only what needs the cloud goes there, and you can see what did." },
];

const FAQ = [
  { q: "Is KALKI free?", a: <>Yes. The app, the notch, Bolt, the Campfire scene, offline voice commands and everything else on your PC are free, with 30 cloud AI messages and 15 voice turns a day. <Link href="/pricing" className="text-sun-soft hover:underline">Pro and Ultra</Link> raise those limits and add pets, palettes and scenes.</> },
  { q: "Which Windows versions does it run on?", a: "Windows 10 and Windows 11, 64-bit — available on the Microsoft Store (v2.4.1) and via direct installer." },
  { q: "Do I need my own AI key?", a: "No. KALKI Cloud answers questions for you within your plan's daily limits. There is nothing to set up." },
  { q: "Is KALKI related to the Kalki film?", a: "No. KALKI (getkalki.xyz) is an independent desktop software product for Windows and has no connection to any film." },
  { q: "What leaves my PC?", a: <>Only what&apos;s needed for cloud features: your account, the messages you send to the cloud AI, and synced chats if sync is on (encrypted per account). The <Link href="/privacy" className="text-sun-soft hover:underline">privacy policy</Link> lists everything.</> },
];

const FAQ_SCHEMA = [
  { q: "Is KALKI free?", a: "Yes. The app, the notch, Bolt, the Campfire scene, offline voice commands and everything else on your PC are free, with 30 cloud AI messages and 15 voice turns a day. Pro and Ultra raise those limits and add pets, palettes and scenes." },
  { q: "Which Windows versions does it run on?", a: "Windows 10 and Windows 11, 64-bit — available on the Microsoft Store (v2.4.1) and via direct installer." },
  { q: "Do I need my own AI key?", a: "No. KALKI Cloud answers questions for you within your plan's daily limits. There is nothing to set up." },
  { q: "Is KALKI related to the Kalki film?", a: "No. KALKI (getkalki.xyz) is an independent desktop software product for Windows and has no connection to any film." },
  { q: "What leaves my PC?", a: "Only what's needed for cloud features: your account, the messages you send to the cloud AI, and synced chats if sync is on (encrypted per account). The privacy policy lists everything." },
] as const;

export default function Home() {
  const featured = ["campfire", "pookie", "rain", "synthwave", "aurora", "sakura"];
  const hasTestimonials = TESTIMONIALS.length > 0;
  const pricingIndex = hasTestimonials ? 11 : 10;
  const faqIndex = hasTestimonials ? 12 : 11;
  return (
    <main>
      <JsonLd data={faqJsonLd(FAQ_SCHEMA)} />
      {/* ───────── Hero ───────── */}
      <section className="kl-parallax-host relative isolate -mt-16 overflow-hidden pt-16">
        <Embers className="absolute inset-0 -z-10 size-full" />
        <div
          className="kl-parallax absolute inset-0 -z-20 bg-[radial-gradient(70rem_40rem_at_65%_45%,rgb(240_162_79/0.16),transparent_65%),radial-gradient(40rem_30rem_at_10%_10%,rgb(185_164_255/0.08),transparent_70%)]"
          style={{ "--depth": -0.6 } as CSSProperties}
          aria-hidden="true"
        />
        <div className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-7xl flex-col justify-center px-6 pb-8 pt-6 lg:pb-10 lg:pt-8">
          <div className="mb-4 flex items-center justify-between" aria-hidden="true">
            <span className="kl-mono-label kl-rise" style={stagger(0)}>KALKI — v{SITE.version}</span>
            <span className="kl-mono-label kl-rise hidden sm:block" style={stagger(1)}>Windows 10 · 11 · Free</span>
          </div>
          <div className="grid items-center gap-8 lg:grid-cols-[1.12fr_1fr] lg:gap-10">
            <div className="kl-parallax" style={{ "--depth": 0.35 } as CSSProperties}>
              <Link href="/changelog" className="kl-rise group inline-flex items-center gap-2 rounded-full border border-sun/25 bg-sun/[0.07] py-1 pl-1 pr-3 text-[12.5px] text-sun-soft backdrop-blur-md transition-colors hover:border-sun/45" style={stagger(1)}>
                <span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-semibold text-[#1a0f04]">{SITE.version}</span>
                Music by app, smarter link checks, a tour with your pet
                <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
              </Link>
              <h1 className="kl-display mt-4 text-[46px] text-white sm:text-[74px] xl:text-[88px]">
                <Split text="Your desktop," />
                <br />
                <span className="kl-split-word inline-block" style={stagger(13)}><span className="kl-shine">alive.</span></span>
              </h1>
              <p className="kl-rise mt-4 max-w-xl text-pretty text-[16px] leading-relaxed text-neutral-300 sm:text-[17px]" style={stagger(4)}>
                KALKI is the AI assistant that lives on your Windows desktop. Hold a key and talk. Music, timers and toggles wait in a notch at the top of your screen, and a pet keeps you company by the taskbar.
              </p>
              <div className="kl-rise mt-6 flex flex-wrap items-center gap-3" style={stagger(5)}>
                <PrimaryLink href="/download">Download for Windows</PrimaryLink>
                <StoreButton compact />
                <SecondaryLink href="#reel">Watch it move</SecondaryLink>
              </div>
              <p className="kl-rise mt-3 text-[13px] text-neutral-400" style={stagger(6)}>Free · Windows 10 and 11 · No API keys</p>
              <ProofStrip locale="en" />
            </div>
            <div className="kl-rise kl-parallax" style={{ ...stagger(4), "--depth": 0.65 } as CSSProperties}>
              <div className="kl-tilt"><DesktopStage /></div>
            </div>
          </div>
        </div>
        <a href="#reel" className="absolute bottom-3 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1.5 xl:flex" aria-label="Scroll to the showreel">
          <span className="kl-mono-label">Scroll</span>
          <span className="h-7 w-px overflow-hidden bg-white/10"><span className="kl-scroll-cue block h-full w-full bg-sun" /></span>
        </a>
      </section>

      <Marquee words={["Hold to talk", "The notch", "Live scenes", "Desktop pets", "Planner", "Shield"]} />

      {/* ───────── Showreel ───────── */}
      <section id="reel" className="scroll-mt-20 px-4 pb-8 pt-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div data-reveal className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <SectionMark index={0}>Showreel</SectionMark>
              <h2 className="kl-display text-[44px] text-white sm:text-[72px]">Real app. <span className="kl-shine">No mockups.</span></h2>
            </div>
            <p className="max-w-sm text-[15px] leading-relaxed text-neutral-400">Thirty seconds of KALKI recorded straight from the app: voice, the notch, twelve scenes and the whole crew.</p>
          </div>
          <Reel />
        </div>
      </section>

      {/* ───────── Numbers (all real) ───────── */}
      <section className="px-6 py-20">
        <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact i={0} n={SCENES.length} label="Live scenes" note="From Campfire Night to Deep Space. Campfire is free." />
          <Fact i={1} n={PETS.length} label="Desktop pets" note="Bolt, plus a cat, dog, fox, bunny and panda. All dance." />
          <Fact i={2} n={PLAN_LOOKS.ultra.palettes} label="Colour palettes" note="The notch and the window follow the one you pick." />
          <Fact i={3} n={12} label="Notch tiles" note="Music, focus, next event, clipboard, PC stats and more." />
        </div>
      </section>

      {/* ───────── New in {SITE.version} ───────── */}
      <Band index={1} eyebrow={`New in ${SITE.version}`} title={<>Smarter, <span className="kl-shine">safer</span>, friendlier.</>} intro={`The ${SITE.version} update, in four lines. Everything else is on the changelog.`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {NEW_IN_24.map((n, i) => <NewCard key={n.title} n={i + 1} i={i} title={n.title}>{n.text}</NewCard>)}
        </div>
        <p className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2" data-reveal>
          <TextLink href="/changelog">Full changelog</TextLink>
          <TextLink href="/features#shield">Try 2.4.1 Shield &amp; music previews</TextLink>
        </p>
      </Band>

      {/* ───────── Voice ───────── */}
      <Band index={2} className="overflow-hidden" eyebrow="Voice" title={<>Hold a key. <span className="kl-shine">Say it.</span> Let go.</>}>
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div data-reveal>
            <p className="max-w-lg text-pretty text-[16px] leading-relaxed text-neutral-400">Any key or mouse button can be your talk key. Commands like &ldquo;volume 40&rdquo;, &ldquo;open Spotify&rdquo; or &ldquo;timer for 10 minutes&rdquo; run offline on your PC. Questions go to KALKI Cloud with native neural speech across English, Spanish, French, German, Japanese, Dutch, Hindi and Hinglish.</p>
            <ul className="mt-6 space-y-2.5 text-[14.5px] text-neutral-300">
              {["“Play it on Spotify, YouTube or Apple Music” goes to that app", "Offline commands for volume, brightness, media, apps, timers and power", "Native regional voices for 9 languages with zero API keys"].map((t) => (
                <li key={t} className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-sun" />{t}</li>
              ))}
            </ul>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
              <TextLink href="/ai-voice-assistant">Global voice &amp; languages</TextLink>
              <TextLink href="/hindi-voice-assistant">Hindi &amp; Hinglish commands</TextLink>
            </p>
          </div>
          <div data-reveal="scale" style={stagger(1)}><VoiceDemo /></div>
        </div>
      </Band>

      {/* ───────── Notch ───────── */}
      <Band index={3} eyebrow="The notch" title={<>Everything, <span className="kl-shine">one hover</span> away.</>} intro="A small pill at the top of your screen opens into a panel of the things you reach for all day. It takes on your palette and scene, and steps aside when you watch something fullscreen. Try a look:">
        <div data-reveal="scale"><NotchDemo /></div>
        <p className="mt-8" data-reveal><TextLink href="/windows-notch">See how the Windows notch works</TextLink></p>
      </Band>

      {/* ───────── A day with KALKI ───────── */}
      <Band index={4} eyebrow="A day with KALKI" title={<>It doesn&apos;t add to your day. <span className="kl-shine">It takes things off it.</span></>} intro="Seven moments from an ordinary day, and what KALKI does in each one.">
        <DayTimeline moments={MOMENTS} />
      </Band>

      {/* ───────── Scenes ───────── */}
      <Band index={5} eyebrow="Live scenes" title={<>A desktop that feels like <span className="kl-shine">a place.</span></>} intro={<>Twelve hand-drawn scenes that move gently behind KALKI&apos;s window. Campfire Night is free for everyone; Pookie Pink, Midnight Rain, Neon Drive and Amber Horizon come with Pro, and Ultra has all twelve. Hover a scene to see it move.</>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((id, i) => <SceneCard key={id} id={id} i={i} />)}
        </div>
        <p data-reveal className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-neutral-400">
          <span>And {SCENES.length - featured.length} more: {SCENES.filter((s) => !featured.includes(s.id)).map((s) => s.name).join(", ")}.</span>
          <TextLink href="/features#looks">All scenes and palettes</TextLink>
        </p>
      </Band>

      {/* ───────── Pets ───────── */}
      <Band index={6} eyebrow="Desktop pets" title={<>Meet <span className="kl-shine">the crew.</span></>} intro="Bolt walks along your taskbar, dances to the beat of your music, naps when you're away and docks in the notch. Dress them in a hoodie, goggles, a watch and sneakers. Pro adds a cat and a dog; Ultra brings a fox, a bunny and a panda.">
        <div data-reveal="scale"><Crew /></div>
        <p className="mt-8" data-reveal><TextLink href="/desktop-pets">Meet all six desktop pets</TextLink></p>
      </Band>

      {/* ───────── Everyday ───────── */}
      <Band index={7} eyebrow="Every day" title="Everything else, in one calm window.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EVERYDAY.map((f, i) => (
            <div key={f.title} data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift rounded-2xl p-6">
              <div className="grid size-10 place-items-center rounded-xl bg-sun/10 text-sun ring-1 ring-inset ring-sun/20"><Icon name={f.icon} /></div>
              <p className="mt-4 font-medium text-neutral-100">{f.title}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-neutral-400">{f.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-8" data-reveal><TextLink href="/features">All features</TextLink></p>
      </Band>

      {/* ───────── Comparison ───────── */}
      <ComparisonSection index={8} locale="en" />

      {/* ───────── Maker Story & Bolt Peek ───────── */}
      <MakerStorySection index={9} locale="en" />

      {/* ───────── Testimonials (empty-safe) ───────── */}
      <TestimonialsSection index={10} locale="en" />

      {/* ───────── Pricing teaser ───────── */}
      <Band index={pricingIndex} eyebrow="Pricing" title={<>Free on your PC. <span className="kl-shine">More</span> when you want it.</>} intro="Every plan runs the whole app on your PC. Pro and Ultra raise your daily cloud AI and voice, and add pets, palettes and scenes. Cancel any time.">
        <PricingPerksStrip locale="en" />
        <Suspense fallback={<HomePricingGrid currency="USD" />}>
          <GeoHomePricingGrid />
        </Suspense>
      </Band>

      <Band index={faqIndex} eyebrow="Questions" title="Good to know">
        <Faq items={FAQ} />
        <p className="mt-8 text-sm text-neutral-400">More in the <Link href="/faq" className="text-sun-soft hover:underline">FAQ</Link> or on the <Link href="/support" className="text-sun-soft hover:underline">support page</Link>.</p>
      </Band>

      <CtaBand title={<>Bring your desktop <span className="kl-shine">to life.</span></>} intro={`KALKI ${SITE.version} is free for Windows 10 and 11. Sign in, pick a talk key, and say hello.`} scene="campfire">
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/pricing">See plans</SecondaryLink>
      </CtaBand>
    </main>
  );
}
