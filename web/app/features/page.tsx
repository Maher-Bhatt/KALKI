import { Reel } from "../fx/Reel";
import { BookSpotlight } from "../ProductBook";
import type { Metadata } from "next";
import { sectionAlternates, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { PLAN_LOOKS, SCENES } from "@/lib/site";
import { FeatureProofDemo } from "../FeatureProofDemo";
import { JsonLd } from "../JsonLd";
import { NotchDemo } from "../NotchDemo";
import { Icon, PetRow, SceneCard, VoiceDemo } from "../SiteArt";
import { Band, CtaBand, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  languages: sectionAlternates("features"),
  path: "/features",
  title: "KALKI Features | Live Copilot, Voice Control & Desktop Pets",
  description: "Explore KALKI for Windows 10 and 11. Try voice commands in seven languages plus Hinglish, Live Copilot screen help, the desktop notch, pets and focus tools.",
});

type IconName = Parameters<typeof Icon>[0]["name"];
const GROUPS: { id: string; icon: IconName; title: string; intro: string; items: { title: string; text: string }[]; visual?: "voice" | "notch" }[] = [
  {
    id: "voice",
    icon: "mic",
    title: "Voice and chat",
    intro: "Hold your talk key, speak, let go. Many commands run locally. Cloud chat answers questions and Live Copilot can work with you across several steps.",
    visual: "voice",
    items: [
      { title: "Hold-to-talk", text: "Any keyboard key or mouse button can be your talk key. Release it and KALKI acts." },
      { title: "Faster spoken replies", text: "KALKI gets its voice ready while you're still talking, so answers start sooner, and every sentence is spoken." },
      { title: "Music where you say", text: "“Play lo-fi on Spotify”, “…on YouTube” or “…on Apple Music”: KALKI opens that app, not just any player." },
      { title: "Offline commands", text: "Volume, brightness, media, apps, timers, notes, focus mode and power commands work without the internet." },
      { title: "Seven languages plus Hinglish", text: "Speaks naturally with regional neural voices across US/UK/Indian English, Spanish (Spain & Mexico), French, German, Japanese, Dutch/Flemish, Hindi, and Hinglish (“awaaz 40 kar do”)." },
      { title: "Chat", text: "Type or talk with KALKI in the Chat page. Pick a personality (buddy, savage or calm) and how long replies should be." },
      { title: "Live Copilot · Pro and Ultra", text: "Ask about a spreadsheet, follow up as you change filters or ask KALKI to click a control. Live can act without another prompt. Stop sharing hides your screen. Stop Live ends the conversation." },
      { title: "Vision · Pro and Ultra", text: "Ask “what's on my screen?” and KALKI looks once to answer. Hide sensitive details before sending the screenshot for cloud analysis." },
    ],
  },
  {
    id: "notch",
    icon: "notch",
    title: "The notch",
    intro: "A small pill at the top of your screen that opens into a panel of the things you reach for all day.",
    visual: "notch",
    items: [
      { title: "Now playing", text: "Artwork, controls, a seek bar and synced lyrics for Spotify, YouTube and other players, with an EQ that moves to the beat. The song that's playing always shows; videos only peek." },
      { title: "In your colours", text: "The notch follows your palette, accent and live scene, so it matches the rest of KALKI." },
      { title: "Timers", text: "Voice timers count down in the notch and ring when they're done." },
      { title: "Quick toggles", text: "Volume, brightness, Wi-Fi, focus mode and more, without opening Settings." },
      { title: "Clipboard history and file shelf", text: "Your last 10 copied items, ready to paste again, and a shelf to park files and drag them out where you need them." },
      { title: "App scenes and fullscreen", text: "A short animation when you switch to apps like your code editor or a game, and the notch hides itself while something is fullscreen." },
    ],
  },
  {
    id: "productivity",
    icon: "calendar",
    title: "Planner and productivity",
    intro: "Keep your day in one place and let KALKI take care of the repetitive parts.",
    items: [
      { title: "Planner", text: "Tasks, notes and reminders from one quick-capture bar, and “plan my day” to lay out your schedule." },
      { title: "Focus mode", text: "Timed focus sessions that turn on Windows do-not-disturb and note distractions." },
      { title: "Routines", text: "Chains of actions that run on a schedule or when you ask." },
      { title: "Memory", text: "KALKI remembers what you tell it to, and you can see, edit and delete every memory, with where it came from." },
      { title: "Screen time", text: "Time per app and category, kept on your PC. Window titles are never recorded." },
      { title: "Integrations", text: "Connect Spotify and your calendar so KALKI can play and plan with them." },
    ],
  },
  {
    id: "shield",
    icon: "shield",
    title: "Shield",
    intro: "Security check-ups built on Windows' own protection, explained in plain words.",
    items: [
      { title: "Defender scans", text: "Run quick and file scans with Microsoft Defender and see the result in KALKI." },
      { title: "Link check", text: "Check a link before you open it: unencrypted pages, lookalike domains, raw IP addresses and bad certificates. It also spots fake brand names, short links that hide where they go and brand-new domains. If a site can't be reached, KALKI says so instead of calling it dangerous." },
      { title: "Clipboard guard", text: "Warns when you copy a command that downloads and runs code, or a wallet address that was swapped." },
      { title: "Quarantine", text: "Move a suspicious file into an encrypted vault, then restore or delete it. Nothing is deleted without you choosing it." },
    ],
  },
  {
    id: "pc",
    icon: "bolt",
    title: "Control your PC",
    intro: "The things you'd otherwise click through Settings for.",
    items: [
      { title: "Power", text: "Shut down, restart, sleep or lock by voice, with a 20-second countdown you can cancel." },
      { title: "Undo", text: "Changed the volume or closed an app by mistake? Say “undo”." },
      { title: "A tour with your pet", text: "New to KALKI? Your pet walks you through every page out loud. Replay it any time from Settings." },
      { title: "Updates that explain themselves", text: "See what's new, watch the download bar and get one notification when the update is ready." },
      { title: "Activities", text: "Review recent actions, check failures and undo supported changes." },
    ],
  },
  {
    id: "sync",
    icon: "user",
    title: "Your account",
    intro: "Sign in once and KALKI follows you to your next PC.",
    items: [
      { title: "Sync across PCs", text: "Chats, memories and preferences sync to your account, encrypted with a key unique to you (AES-256-GCM). You can turn sync off." },
      { title: "Sign in your way", text: "Google, Microsoft, GitHub or email." },
      { title: "Your plan, in plain view", text: "The Plan page shows months paid, total paid, start date, current period, next billing date and every payment." },
    ],
  },
];

const NAV = [
  ...GROUPS.slice(0, 2).map((g) => ({ id: g.id, title: g.title })),
  { id: "looks", title: "Pets, scenes and palettes" },
  ...GROUPS.slice(2).map((g) => ({ id: g.id, title: g.title })),
];

export default function FeaturesPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Features", path: "/features" }])} />
      <Hero world="arcade" aside={<Reel/>}
        eyebrow="Features"
        title={<>A closer look at <span className="kl-gradient-text">KALKI.</span></>}
        intro="See the notch in action, try a voice command and meet the companions. Start free on Windows 10 or 11."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/pricing">Compare plans</SecondaryLink>
        <SecondaryLink href="/live-copilot">Explore Live Copilot</SecondaryLink>
      </Hero>
      <nav aria-label="Feature sections" className="feature-jump sticky z-30 border-y border-[var(--hairline)] bg-[#0b0908]/80 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl gap-2 overflow-x-auto px-6 py-3 [scrollbar-width:none]">
          {NAV.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="kl-press shrink-0 rounded-full border border-white/[0.08] px-4 py-2 text-[15px] text-neutral-400 hover:border-white/25 hover:text-white">{g.title}</a>
          ))}
        </div>
      </nav>
      {GROUPS.map((g, gi) => (
        <div key={g.id}>
          <Band id={g.id} title={g.title} intro={g.intro} className="scroll-mt-28">
            {g.visual && <div data-reveal="scale" className="mb-10">{g.visual === "voice" ? <div className="mx-auto max-w-2xl"><VoiceDemo /></div> : <NotchDemo />}</div>}
            {g.id === "shield" && <div data-reveal="scale" className="mb-10 dk-feature-demo"><FeatureProofDemo /></div>}
            <FeatureGrid items={g.items} />
          </Band>
          {gi === 1 && (
            <Band id="looks" eyebrow="Pets, scenes and palettes" title="Make KALKI yours." className="scroll-mt-28"
              intro={`Free comes with Bolt, the Campfire Night scene and ${PLAN_LOOKS.free.palettes} palettes, including Rose Quartz. Pro has ${PLAN_LOOKS.pro.pets} pets, ${PLAN_LOOKS.pro.palettes} palettes and ${PLAN_LOOKS.pro.scenes} scenes; Ultra has all ${PLAN_LOOKS.ultra.pets} pets, ${PLAN_LOOKS.ultra.palettes} palettes and ${PLAN_LOOKS.ultra.scenes} scenes. Hover a scene to see it move.`}>
              <PetRow />
              <div className="mt-6">
                <FeatureGrid items={[
                  { title: "Lives on your desktop", text: "Your pet walks along the taskbar, can be dragged anywhere, and docks in the notch." },
                  { title: "Dances to your music", text: "It moves to the live beat of what you're playing, and every pet knows every move." },
                  { title: "Naps when you're away", text: "After a couple of idle minutes it curls up in a corner and wakes when you're back." },
                ]} />
              </div>
              <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {SCENES.map((s, i) => <SceneCard key={s.id} id={s.id} i={i % 6} />)}
              </div>
            </Band>
          )}
        </div>
      ))}
      <BookSpotlight />
      <CtaBand title="See it on your own desktop." intro="Free for Windows 10 and 11. Your talk key, your pet, your scene." scene="rain">
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/pricing">Compare plans</SecondaryLink>
      </CtaBand>
    </main>
  );
}
