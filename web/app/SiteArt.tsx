/* eslint-disable @next/next/no-img-element -- scene art is animated SVG served as-is, picked per motion preference with <picture>. */
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { PETS, PLAN_LABEL, SCENES, type SitePlan } from "@/lib/site";
import { stagger } from "./SiteUI";

/**
 * Product art for the public pages. Scenes and pets are exported from the desktop app's own
 * drawings (marketing/website-2.2/source); the notch and window are drawn here in HTML, in the
 * app's look. Every loop stops for prefers-reduced-motion (globals.css).
 */

export function PlanBadge({ plan, label, className = "" }: { plan: SitePlan; label?: string; className?: string }) {
  const tone = plan === "free" ? "bg-sage/15 text-sage ring-sage/25" : plan === "pro" ? "bg-sun/15 text-sun-soft ring-sun/30" : "bg-dusk/15 text-dusk ring-dusk/30";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset ${tone} ${className}`}>{label ?? PLAN_LABEL[plan]}</span>;
}

/** A scene from the app: loops by default, a still picture for reduced motion. */
export function SceneImg({ id, className = "", lazy = true, style }: { id: string; className?: string; lazy?: boolean; style?: CSSProperties }) {
  return (
    <picture>
      <source srcSet={`/art/scenes/${id}-still.svg`} media="(prefers-reduced-motion: reduce)" />
      <img src={`/art/scenes/${id}.svg`} alt="" loading={lazy ? "lazy" : "eager"} decoding="async" className={className} style={style} />
    </picture>
  );
}

export function PetImg({ id, size = 160, className = "", priority = false }: { id: string; size?: number; className?: string; priority?: boolean }) {
  const pet = PETS.find((p) => p.id === id) ?? PETS[0];
  return <Image src={`/art/pets/${pet.id}-${pet.pose}.png`} alt={`${pet.name}, a KALKI desktop pet`} width={size} height={size} priority={priority} className={className} />;
}

function Eq({ className = "" }: { className?: string }) {
  return <span className={`kl-eq flex h-3.5 items-end gap-[3px] ${className}`} aria-hidden="true"><i className="h-full" /><i className="h-full" /><i className="h-full" /><i className="h-full" /></span>;
}

function Wave({ bars = 18, className = "" }: { bars?: number; className?: string }) {
  return (
    <span className={`kl-wave flex items-center gap-[3px] ${className}`} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => <i key={i} className="h-full" style={{ "--d": (i * 7) % 11 } as CSSProperties} />)}
    </span>
  );
}

export interface NotchPillLabels {
  nowPlaying: string;
  listening: string;
  timer: string;
}

/** The closed notch: a black pill that cycles through what it shows in the app. */
export function NotchPill({ accent = "#f0a24f", labels }: { accent?: string; labels?: NotchPillLabels }) {
  const state = "kl-cycle-3 absolute inset-0 flex items-center gap-2.5 px-3.5";
  const nowPlaying = labels?.nowPlaying ?? "Now playing";
  const listening = labels?.listening ?? "Listening…";
  const timer = labels?.timer ?? "Pasta timer";
  return (
    <div className="relative h-9 w-[248px] overflow-hidden rounded-full bg-black/90 text-[12px] text-white shadow-[0_10px_30px_-10px_rgba(0,0,0,0.9),inset_0_0_0_1px_rgba(255,255,255,0.08)]" style={{ color: accent }} aria-hidden="true">
      <div className={state} style={{ "--k": 0 } as CSSProperties} data-first>
        <span className="size-5 shrink-0 rounded-md" style={{ background: `linear-gradient(135deg, ${accent}, #2a1a3a)` }} />
        <span className="min-w-0 flex-1 truncate text-white/90">{nowPlaying}</span>
        <Eq />
      </div>
      <div className={state} style={{ "--k": 1 } as CSSProperties}>
        <span className="relative grid size-5 place-items-center"><span className="kl-pulse-ring absolute inset-0 rounded-full" style={{ background: accent }} /><span className="size-2 rounded-full" style={{ background: accent }} /></span>
        <span className="flex-1 text-white/90">{listening}</span>
        <Wave bars={10} className="h-3.5 w-16" />
      </div>
      <div className={state} style={{ "--k": 2 } as CSSProperties}>
        <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true"><circle cx="8" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 6v3l2 1.5M6.5 1.5h3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        <span className="flex-1 text-white/90">{timer}</span>
        <span className="font-mono tabular-nums text-white/80">09:41</span>
      </div>
    </div>
  );
}

const HERO_SCENES = ["campfire", "pookie", "rain", "synthwave"] as const;

/**
 * The hero picture: a Windows desktop with one of the app's live scenes behind it, the notch at
 * the top and Bolt by the taskbar. Scenes cross-fade every 6 s (reduced motion: Campfire only).
 */
export function DesktopStage({
  ariaLabel = "KALKI on a Windows desktop: the notch at the top of the screen, a live scene and Bolt the desktop pet",
  pillLabels,
  sceneNames,
  planLabels,
}: {
  ariaLabel?: string;
  pillLabels?: NotchPillLabels;
  sceneNames?: Record<string, string>;
  planLabels?: Record<SitePlan, string>;
} = {}) {
  const scenes = HERO_SCENES.map((id) => SCENES.find((s) => s.id === id)!);
  return (
    <figure className="relative" aria-label={ariaLabel}>
      <div className="absolute -inset-8 -z-10 rounded-[48px] bg-[radial-gradient(closest-side,rgb(240_162_79/0.22),transparent)] blur-2xl" aria-hidden="true" />
      <div className="relative aspect-[16/10] overflow-hidden rounded-[22px] border border-white/10 bg-black shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)]">
        {scenes.map((s, k) => (
          <div key={s.id} className="kl-cycle-4 absolute inset-0" style={{ "--k": k } as CSSProperties} {...(k === 0 ? { "data-first": "" } : {})}>
            <SceneImg id={s.id} lazy={k > 0} className="size-full object-cover" />
          </div>
        ))}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.25),transparent_30%,transparent_70%,rgb(0_0_0/0.35))]" aria-hidden="true" />
        <div className="absolute left-1/2 top-3 -translate-x-1/2 scale-[0.82] sm:scale-100"><NotchPill labels={pillLabels} /></div>
        <div className="absolute bottom-7 left-[7%] w-[22%] max-w-[150px]">
          <div className="kl-float"><PetImg id="bolt" size={180} priority className="h-auto w-full drop-shadow-[0_12px_18px_rgba(0,0,0,0.45)]" /></div>
        </div>
        <div className="absolute bottom-10 right-4 h-6 text-right sm:right-5" aria-hidden="true">
          {scenes.map((s, k) => (
            <span key={s.id} className="kl-cycle-4 absolute bottom-0 right-0 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-black/65 px-3 py-1 text-[11px] text-white/95 backdrop-blur-md transition-[transform,opacity] duration-300" style={{ "--k": k } as CSSProperties} {...(k === 0 ? { "data-first": "" } : {})}>
              <span className="size-1.5 rounded-full" style={{ background: s.accent }} />{sceneNames?.[s.id] ?? s.name}<PlanBadge plan={s.plan} label={planLabels?.[s.plan]} className="!px-1.5 !text-[9px]" />
            </span>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex h-7 items-center justify-center gap-1.5 bg-black/55 backdrop-blur-md" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`size-3.5 rounded-[4px] ${i === 2 ? "bg-sun/80" : "bg-white/25"}`} />)}
        </div>
      </div>
      <figcaption className="sr-only">{scenes.map((s) => sceneNames?.[s.id] ?? s.name).join(", ")}</figcaption>
    </figure>
  );
}

const DEFAULT_VOICE_LINES: readonly [string, string][] = [
  ["“Open Spotify”", "Opening Spotify."],
  ["“awaaz 40 kar do”", "Volume is at 40."],
  ["“Set a timer for 10 minutes”", "Timer set for 10 minutes."],
];

/** Hold-to-talk, drawn: a key going down, the live waveform, the words and KALKI's answer. */
export function VoiceDemo({
  holdToTalkLabel = "Hold to talk",
  lines = DEFAULT_VOICE_LINES,
}: {
  holdToTalkLabel?: string;
  lines?: readonly [string, string][];
} = {}) {
  return (
    <div className="kl-card relative overflow-hidden rounded-3xl p-6 sm:p-8" aria-hidden="true">
      <div className="flex items-center gap-5">
        <div className="kl-keypress grid h-14 w-16 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#201b17] font-mono text-sm font-semibold text-neutral-200">F9</div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-[0.2em] text-neutral-400">{holdToTalkLabel}</p>
          <Wave bars={28} className="mt-2 h-8 w-full text-sun" />
        </div>
      </div>
      <div className="relative mt-7 h-[104px]">
        {lines.map(([you, kalki], k) => (
          <div key={you} className="kl-cycle-3 absolute inset-0 space-y-2.5" style={{ "--k": k } as CSSProperties} {...(k === 0 ? { "data-first": "" } : {})}>
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/[0.07] px-4 py-2.5 text-[14px] text-neutral-100">{you}</p>
            <p className="flex w-fit max-w-[85%] items-center gap-2 rounded-2xl rounded-bl-md bg-sun/12 px-4 py-2.5 text-[14px] text-sun-soft ring-1 ring-inset ring-sun/20">
              <Eq className="text-sun" />{kalki}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SceneCard({
  id,
  i = 0,
  size = "md",
  title,
  blurb,
  planLabel,
}: {
  id: string;
  i?: number;
  size?: "md" | "lg";
  title?: string;
  blurb?: string;
  planLabel?: string;
}) {
  const s = SCENES.find((x) => x.id === id)!;
  return (
    <figure data-reveal style={stagger(i)} className={`kl-scene-card group relative overflow-hidden rounded-2xl border border-[var(--hairline)] bg-black ${size === "lg" ? "aspect-[16/10]" : "aspect-[16/11]"}`}>
      <img src={`/art/scenes/${id}-still.svg`} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[var(--ease-out)] group-hover:scale-[1.04]" />
      <img src={`/art/scenes/${id}.svg`} alt="" loading="lazy" decoding="async" className="kl-live absolute inset-0 size-full scale-[1.04] object-cover" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(0_0_0/0.75))]" />
      <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
        <span>
          <span className="flex items-center gap-2 text-[15px] font-medium text-white"><span className="size-2 rounded-full" style={{ background: s.accent }} />{title ?? s.name}</span>
          <span className="mt-0.5 block text-[12.5px] leading-snug text-white/80">{blurb ?? s.blurb}</span>
        </span>
        <PlanBadge plan={s.plan} label={planLabel} className="shrink-0" />
      </figcaption>
    </figure>
  );
}

export function PetRow({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={`grid gap-4 ${compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"}`}>
      {PETS.map((p, i) => (
        <li key={p.id} data-reveal style={stagger(i)} className="kl-card kl-spot kl-hop-on-hover kl-lift flex flex-col items-center rounded-2xl px-3 pb-4 pt-3 text-center">
          <div className="kl-hop-target w-full max-w-[130px]"><PetImg id={p.id} size={180} className="h-auto w-full" /></div>
          <p className="mt-1 font-medium text-neutral-100">{p.name}</p>
          {!compact && <p className="mb-3 mt-1 text-[12.5px] leading-snug text-neutral-400">{p.blurb}</p>}
          <PlanBadge plan={p.plan} className="mt-auto" />
        </li>
      ))}
    </ul>
  );
}

/** A small icon set (stroke icons drawn for this site). */
export function Icon({ name, className = "size-[18px]" }: { name: "mic" | "notch" | "paw" | "calendar" | "shield" | "clock" | "bolt" | "palette" | "receipt" | "card" | "user" | "bug" | "spark" | "lock" | "download" | "windows" | "chat" | "music"; className?: string }) {
  const p: Record<string, ReactNode> = {
    mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
    notch: <><rect x="3" y="4" width="18" height="16" rx="3" /><rect x="8.5" y="4" width="7" height="3" rx="1.5" /></>,
    paw: <><circle cx="7" cy="9" r="1.8" /><circle cx="12" cy="6.5" r="1.8" /><circle cx="17" cy="9" r="1.8" /><path d="M12 12c-3 0-5.5 3.2-5.5 5.2 0 1.6 1.4 2.3 2.8 1.8 1.1-.4 1.8-.6 2.7-.6s1.6.2 2.7.6c1.4.5 2.8-.2 2.8-1.8 0-2-2.5-5.2-5.5-5.2Z" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
    shield: <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6L12 3Zm-3 9 2.2 2.2L15.5 10" />,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
    bolt: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />,
    palette: <><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.7 1.8-1.7h2.2c2 0 3.7-1.6 3.7-3.7C20.5 6.6 16.7 3.5 12 3.5Z" /><circle cx="7.8" cy="11" r="1.2" /><circle cx="10.5" cy="7.3" r="1.2" /><circle cx="15" cy="7.6" r="1.2" /></>,
    receipt: <path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5v-17ZM9 8h6M9 11.5h6M9 15h3.5" />,
    card: <><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 14.5h3" /></>,
    user: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.3-3.5 4.2-5.2 7.5-5.2s6.2 1.7 7.5 5.2" /></>,
    bug: <><rect x="7.5" y="7.5" width="9" height="12" rx="4.5" /><path d="M12 11v8.5M9 7.5a3 3 0 0 1 6 0M4 12h3.5M16.5 12H20M5 17.5l2.8-1.5M19 17.5l-2.8-1.5M5 6.5l2.8 1.8M19 6.5l-2.8 1.8" /></>,
    spark: <path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2L12 3.5Z" />,
    lock: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" /></>,
    download: <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />,
    windows: <path d="M4 5.5 11 4.5v7H4v-6Zm9-1.3L20 3v8.5h-7V4.2ZM4 12.5h7v7L4 18.5v-6Zm9 0h7V21l-7-1.2v-7.3Z" />,
    chat: <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5Z" />,
    music: <><path d="M9 17.5V6l10-2v11.5" /><circle cx="6.5" cy="17.5" r="2.5" /><circle cx="16.5" cy="15.5" r="2.5" /></>,
  };
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[name]}</svg>;
}

/** Line icons for community/social links matching KALKI's 1.6 stroke style. */
export function SocialIcon({ name, className = "size-4" }: { name: "github" | "x" | "instagram" | "youtube" | "discord"; className?: string }) {
  const paths: Record<string, ReactNode> = {
    github: <path d="M9 19c-4.3 1.4-4.3-2.2-6-2.7m12 5.2v-3.5a3 3 0 0 0-.9-2.3c3-.3 6.2-1.5 6.2-6.7a5.2 5.2 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.6s-1.1-.3-3.7 1.4a12.8 12.8 0 0 0-6.8 0C5.7 1.9 4.6 2.2 4.6 2.2a4.8 4.8 0 0 0-.1 3.6A5.2 5.2 0 0 0 3.1 9.4c0 5.2 3.2 6.4 6.2 6.7a3 3 0 0 0-.9 2.3v3.5" />,
    x: <path d="M4.5 4.5 19.5 19.5M19.5 4.5 4.5 19.5" />,
    instagram: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" /></>,
    youtube: <><rect x="2.8" y="5.5" width="18.4" height="13" rx="3.5" /><path d="m10 9.2 5 2.8-5 2.8V9.2Z" /></>,
    discord: <><path d="M8.5 6.5c2.2-.6 4.8-.6 7 0l1.6 1.2c1.4 2 2 4.3 1.9 6.8-.9 1.1-2.3 1.9-3.7 2.3l-.9-1.3M8.5 6.5 6.9 7.7c-1.4 2-2 4.3-1.9 6.8.9 1.1 2.3 1.9 3.7 2.3l.9-1.3" /><circle cx="9.3" cy="12.2" r="1" /><circle cx="14.7" cy="12.2" r="1" /></>,
  };
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
