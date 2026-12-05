import type { Metadata } from "next";
import Link from "next/link";
import { PLAN_LOOKS, PLAN_PRICE, SCENES, SITE, type SitePlan } from "@/lib/site";
import { NotchDemo } from "./NotchDemo";
import { DesktopStage, Icon, PetRow, PlanBadge, SceneCard, VoiceDemo } from "./SiteArt";
import { Band, CtaBand, Eyebrow, Faq, Hero, PrimaryLink, SecondaryLink, TextLink, stagger } from "./SiteUI";
import { StoreButton } from "./StoreButton";

export const metadata: Metadata = {
  title: { absolute: "KALKI: AI desktop assistant for Windows | GetKalki" },
  alternates: { canonical: "/" },
};

const NEW_IN_22: { icon: Parameters<typeof Icon>[0]["name"]; title: string; text: string }[] = [
  { icon: "mic", title: "Faster speech", text: "KALKI warms up its voice while you're still talking, so spoken replies start sooner, and every sentence gets said." },
  { icon: "spark", title: "Live scenes for everyone", text: "Campfire Night is now free. Pookie Pink is new, and seven scenes were redrawn." },
  { icon: "notch", title: "A notch in your colours", text: "The notch follows your palette, accent and scene, and always shows the song that's playing." },
  { icon: "receipt", title: "Your plan, in plain view", text: "The Plan page shows months paid, total paid, your next billing date and every payment." },
];

const EVERYDAY: { icon: Parameters<typeof Icon>[0]["name"]; title: string; text: string }[] = [
  { icon: "calendar", title: "Plan your day", text: "Tasks, schedule and reminders in one quick-capture bar, focus sessions and routines that run on their own." },
  { icon: "shield", title: "Shield", text: "Defender scans, link checks before you open them, a clipboard guard for pasted scams, and an encrypted quarantine." },
  { icon: "clock", title: "Screen time", text: "Time per app and category, kept on your PC. Window titles are never recorded." },
  { icon: "bolt", title: "Control your PC", text: "Volume, brightness, apps and power by voice, with Undo when you change your mind." },
  { icon: "music", title: "Music that keeps up", text: "Synced lyrics, liked-song playlists, and a pet that dances to the live beat." },
  { icon: "lock", title: "Local first", text: "Everyday commands run on your PC. Only what needs the cloud goes there, and you can see what did." },
];

const FAQ = [
  { q: "Is KALKI free?", a: <>Yes. The app, the notch, Bolt, the Campfire scene, offline voice commands and everything else on your PC are free, with 40 cloud AI messages and 20 voice turns a day. <Link href="/pricing" className="text-sun-soft hover:underline">Pro and Ultra</Link> raise those limits and add pets, palettes and scenes.</> },
  { q: "Which Windows versions does it run on?", a: "Windows 10 and Windows 11, 64-bit." },
  { q: "Do I need my own AI key?", a: "No. KALKI Cloud answers questions for you within your plan's daily limits. There is nothing to set up." },
  { q: "Is KALKI related to the Kalki film?", a: "No. KALKI (getkalki.xyz) is an independent desktop software product for Windows and has no connection to any film." },
  { q: "What leaves my PC?", a: <>Only what&apos;s needed for cloud features: your account, the messages you send to the cloud AI, and synced chats if sync is on (encrypted per account). The <Link href="/privacy" className="text-sun-soft hover:underline">privacy policy</Link> lists everything.</> },
];

const PLAN_LINES: Record<SitePlan, string[]> = {
  free: ["40 AI messages · 20 voice turns a day", `Bolt, Campfire Night, ${PLAN_LOOKS.free.palettes} palettes`],
  pro: ["400 AI messages · 200 voice turns a day", `${PLAN_LOOKS.pro.pets} pets, ${PLAN_LOOKS.pro.scenes} scenes, premium voices`],
  ultra: ["1,500 AI messages · 800 voice turns a day", `All ${PLAN_LOOKS.ultra.pets} pets, ${PLAN_LOOKS.ultra.scenes} scenes, ${PLAN_LOOKS.ultra.palettes} palettes`],
};

export default function Home() {
  const featured = ["campfire", "pookie", "rain", "synthwave", "aurora", "sakura"];
  return (
    <main>
      <Hero
        eyebrow={
          <Link href="/changelog" className="group inline-flex items-center gap-2 rounded-full border border-sun/25 bg-sun/[0.07] py-1 pl-1 pr-3 text-[12.5px] text-sun-soft transition-colors hover:border-sun/45">
            <span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-semibold text-[#1a0f04]">New</span>
            KALKI {SITE.version}: faster voice and live scenes
            <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
          </Link>
        }
        title={<>The AI assistant that lives on your <span className="kl-gradient-text">Windows desktop</span>.</>}
        intro="Hold a key and talk. KALKI opens apps, plays your music, sets timers and answers questions, with a notch at the top of your screen and a pet by your taskbar. Everyday things run on your PC; the cloud is there when it needs to think."
        aside={<DesktopStage />}
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <StoreButton compact />
        <SecondaryLink href="/features">See what it does</SecondaryLink>
        <span className="w-full text-[13px] text-neutral-500 sm:w-auto">Free · Windows 10 and 11 · No API keys</span>
      </Hero>

      {/* What's new in 2.2 */}
      <section className="border-t border-[var(--hairline)]">
        <div className="mx-auto grid max-w-6xl gap-px overflow-hidden px-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
          {NEW_IN_22.map((n, i) => (
            <div key={n.title} data-reveal style={stagger(i)} className="py-4 pr-6 sm:py-2">
              <div className="flex items-center gap-2.5 text-sun"><Icon name={n.icon} /><span className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-neutral-500">New in {SITE.version}</span></div>
              <p className="mt-3 font-medium text-neutral-100">{n.title}</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-neutral-400">{n.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Voice */}
      <Band className="overflow-hidden">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div data-reveal>
            <Eyebrow>Voice</Eyebrow>
            <h2 className="mt-4 text-balance text-[28px] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[36px]">Hold a key. Say it. Let go.</h2>
            <p className="mt-4 max-w-lg text-pretty leading-relaxed text-neutral-400">Any key or mouse button can be your talk key. Commands like &ldquo;volume 40&rdquo;, &ldquo;open Spotify&rdquo; or &ldquo;timer for 10 minutes&rdquo; run on your PC, in English, Hinglish and Hindi. Questions go to KALKI Cloud, and the answer is spoken in a natural neural voice.</p>
            <ul className="mt-6 space-y-2.5 text-[14.5px] text-neutral-300">
              {["Spoken replies start sooner in 2.2: the voice is ready before you finish talking", "Offline commands for volume, brightness, media, apps, timers and power", "A native voice for Hindi and every language KALKI speaks"].map((t) => (
                <li key={t} className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-sun" />{t}</li>
              ))}
            </ul>
          </div>
          <div data-reveal="scale" style={stagger(1)}><VoiceDemo /></div>
        </div>
      </Band>

      {/* Notch */}
      <Band
        eyebrow="The notch"
        title="Your music, timers and toggles, one hover away."
        intro="A small pill at the top of your screen opens into a panel of the things you reach for all day. It takes on your palette and scene, and steps aside when you watch something fullscreen. Try a look:"
      >
        <div data-reveal="scale"><NotchDemo /></div>
      </Band>

      {/* Scenes */}
      <Band
        eyebrow="Live scenes"
        title="A desktop that feels like a place."
        intro={<>Twelve hand-drawn scenes that move gently behind KALKI&apos;s window. Campfire Night is free for everyone; Pookie Pink, Midnight Rain, Neon Drive and Amber Horizon come with Pro, and Ultra has all twelve. Hover a scene to see it move.</>}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((id, i) => <SceneCard key={id} id={id} i={i} />)}
        </div>
        <p data-reveal className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-neutral-500">
          <span>And {SCENES.length - featured.length} more: {SCENES.filter((s) => !featured.includes(s.id)).map((s) => s.name).join(", ")}.</span>
          <TextLink href="/features#looks">All scenes and palettes</TextLink>
        </p>
      </Band>

      {/* Pets */}
      <Band
        eyebrow="Desktop pets"
        title="Company on your taskbar."
        intro="Bolt walks along your taskbar, dances to the beat of your music, naps when you're away and docks in the notch. Pro adds a cat and a dog; Ultra brings a fox, a bunny and a panda. Every pet knows every move."
      >
        <PetRow />
      </Band>

      {/* Everyday */}
      <Band eyebrow="Every day" title="Everything else, in the same calm window.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EVERYDAY.map((f, i) => (
            <div key={f.title} data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift rounded-2xl p-6">
              <div className="grid size-9 place-items-center rounded-xl bg-sun/10 text-sun"><Icon name={f.icon} /></div>
              <p className="mt-4 font-medium text-neutral-100">{f.title}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-neutral-400">{f.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-8" data-reveal><TextLink href="/features">All features</TextLink></p>
      </Band>

      {/* Pricing teaser */}
      <Band eyebrow="Pricing" title="Free on your PC. More when you want it." intro="Every plan runs the whole app on your PC. Pro and Ultra raise your daily cloud AI and voice, and add pets, palettes and scenes. Cancel any time.">
        <div className="grid gap-4 md:grid-cols-3">
          {(["free", "pro", "ultra"] as const).map((p, i) => (
            <Link key={p} href="/pricing" data-reveal style={stagger(i)} className={`kl-card kl-spot kl-lift group block rounded-2xl p-6 ${p === "pro" ? "ring-1 ring-sun/35" : ""}`}>
              <div className="flex items-center justify-between"><PlanBadge plan={p} />{p === "pro" && <span className="text-[11.5px] text-sun-soft">Most popular</span>}</div>
              <p className="mt-5 flex items-baseline gap-1.5"><span className="text-[34px] font-semibold tracking-tight tabular-nums text-white">{PLAN_PRICE[p].inr}</span><span className="text-sm text-neutral-500">{p === "free" ? "forever" : "/ month"}</span></p>
              <p className="h-5 text-[12.5px] text-neutral-500">{p !== "free" && `${PLAN_PRICE[p].usd} a month outside India`}</p>
              <ul className="mt-5 space-y-2 text-[14px] text-neutral-300">
                {PLAN_LINES[p].map((l) => <li key={l} className="flex gap-2.5"><span className="mt-2 size-1 shrink-0 rounded-full bg-sun" />{l}</li>)}
              </ul>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-sun-soft">Compare plans<span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span></span>
            </Link>
          ))}
        </div>
      </Band>

      <Band eyebrow="Questions" title="Good to know">
        <Faq items={FAQ} />
        <p className="mt-8 text-sm text-neutral-400">More in the <Link href="/faq" className="text-sun-soft hover:underline">FAQ</Link> or on the <Link href="/support" className="text-sun-soft hover:underline">support page</Link>.</p>
      </Band>

      <CtaBand title="Bring KALKI to your desktop." intro="Free for Windows 10 and 11. Sign in, pick a talk key, and say hello." scene="campfire">
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/pricing">See plans</SecondaryLink>
      </CtaBand>
    </main>
  );
}
