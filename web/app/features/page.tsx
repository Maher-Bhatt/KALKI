import type { Metadata } from "next";
import { Band, FeatureGrid, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = {
  title: "Features",
  description: "What the KALKI desktop assistant does on Windows: voice commands, the notch, Bolt the desktop pet, Planner, Shield security checks, music, screen time, memory and routines.",
  alternates: { canonical: "/features" },
};

const GROUPS: { id: string; title: string; intro: string; items: { title: string; text: string }[] }[] = [
  {
    id: "voice",
    title: "Voice and chat",
    intro: "Hold your talk key, speak, let go. Simple commands run on your PC; questions go to KALKI Cloud.",
    items: [
      { title: "Hold-to-talk", text: "Any keyboard key or mouse button can be your talk key. Release it and KALKI acts." },
      { title: "Offline commands", text: "Volume, brightness, media, apps, timers, notes, focus mode and power commands work without the internet." },
      { title: "English, Hinglish and Hindi", text: "“awaaz 40 kar do” and “brightness badhao” work just like the English versions." },
      { title: "Chat", text: "Type or talk with KALKI in the Chat page. Pick a personality (buddy, savage or calm) and how long replies should be." },
      { title: "Screen understanding", text: "Ask “what's on my screen?” and KALKI looks once to answer. Every capture is listed in Activities, and none is kept." },
      { title: "Neural voices", text: "KALKI answers out loud in a natural voice, and switches to a native voice for Hindi and other languages." },
    ],
  },
  {
    id: "notch",
    title: "The notch",
    intro: "A small pill at the top of your screen that opens into a panel of the things you reach for all day.",
    items: [
      { title: "Now playing", text: "Artwork, controls, a seek bar and synced lyrics for Spotify, YouTube and other players, with an EQ that moves to the beat." },
      { title: "Timers", text: "Voice timers count down in the notch and ring when they're done." },
      { title: "Quick toggles", text: "Volume, brightness, Wi-Fi, focus mode and more, without opening Settings." },
      { title: "Clipboard history", text: "Your last 10 copied items, ready to paste again." },
      { title: "File shelf", text: "Drop files on the notch to keep them handy, then drag them out where you need them." },
      { title: "App scenes and fullscreen", text: "A short animation when you switch to apps like your code editor or a game, and the notch hides itself while something is fullscreen." },
    ],
  },
  {
    id: "bolt",
    title: "Bolt, the desktop pet",
    intro: "A small companion who keeps you company on the desktop.",
    items: [
      { title: "Lives on your desktop", text: "Bolt walks along the taskbar, can be dragged anywhere and docks in the notch." },
      { title: "Dances to your music", text: "He moves to the live beat of what you're playing." },
      { title: "Naps when you're away", text: "After a couple of idle minutes he curls up in a corner and wakes when you're back." },
    ],
  },
  {
    id: "productivity",
    title: "Planner and productivity",
    intro: "Keep your day in one place and let KALKI take care of the repetitive parts.",
    items: [
      { title: "Planner", text: "Tasks, a schedule for the day and reminders, with “plan my day” to lay it out for you." },
      { title: "Focus mode", text: "Timed focus sessions that turn on Windows do-not-disturb and note distractions." },
      { title: "Routines", text: "Chains of actions that run on a schedule or when you ask." },
      { title: "Memory", text: "KALKI remembers what you tell it to, and you can see, edit and delete every memory." },
      { title: "Screen time", text: "Time per app and category, kept on your PC. Window titles are never recorded." },
      { title: "Integrations", text: "Connect Spotify and your calendar so KALKI can play and plan with them." },
    ],
  },
  {
    id: "shield",
    title: "Shield",
    intro: "Security check-ups built on Windows' own protection, explained in plain words.",
    items: [
      { title: "Defender scans", text: "Run quick and file scans with Microsoft Defender and see the result in KALKI." },
      { title: "Link check", text: "Check a link before you open it: unencrypted pages, lookalike domains, raw IP addresses and bad certificates. If a site can't be reached, KALKI says so instead of calling it dangerous." },
      { title: "Clipboard guard", text: "Warns when you copy a command that downloads and runs code, or a wallet address that was swapped." },
      { title: "Quarantine", text: "Move a suspicious file into an encrypted vault, then restore or delete it. Nothing is deleted without you choosing it." },
    ],
  },
  {
    id: "pc",
    title: "Control your PC",
    intro: "The things you'd otherwise click through Settings for.",
    items: [
      { title: "Power", text: "Shut down, restart, sleep or lock by voice, with a 20-second countdown you can cancel." },
      { title: "Undo", text: "Changed the volume or closed an app by mistake? Say “undo”." },
      { title: "Activities", text: "A log of what KALKI did and every screen capture it took, so nothing happens out of sight." },
    ],
  },
  {
    id: "sync",
    title: "Your account",
    intro: "Sign in once and KALKI follows you to your next PC.",
    items: [
      { title: "Sync across PCs", text: "Chats, memories and preferences sync to your account, encrypted with a key unique to you (AES-256-GCM). You can turn sync off." },
      { title: "Sign in your way", text: "Google, Microsoft, GitHub or email." },
      { title: "Plans", text: "Free, Pro and Ultra share every feature on your PC; paid plans raise daily cloud limits." },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <main>
      <Hero
        eyebrow="Features"
        title="Everything KALKI does on your PC"
        intro="Every feature here is in the current version for Windows 10 and 11. Everything on your PC is free; Pro and Ultra add more cloud AI and voice each day."
      >
        <PrimaryLink href="/download">Download for Windows</PrimaryLink>
        <SecondaryLink href="/pricing">Compare plans</SecondaryLink>
      </Hero>
      <nav aria-label="Feature sections" className="mx-auto flex w-full max-w-6xl flex-wrap gap-2 px-6 pb-10">
        {GROUPS.map((g) => (
          <a key={g.id} href={`#${g.id}`} className="rounded-full border border-white/[0.08] px-3 py-1 text-[13px] text-neutral-400 transition hover:border-white/25 hover:text-white">{g.title}</a>
        ))}
      </nav>
      {GROUPS.map((g) => (
        <Band key={g.id} id={g.id} title={g.title} intro={g.intro} className="scroll-mt-16">
          <FeatureGrid items={g.items} />
        </Band>
      ))}
    </main>
  );
}
