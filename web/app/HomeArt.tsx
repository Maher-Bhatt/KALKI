/* eslint-disable @next/next/no-img-element -- the dancing pets are animated WebP, served as-is. */
import type { CSSProperties, ReactNode } from "react";
import { PETS } from "@/lib/site";
import { PlanBadge, SceneImg } from "./SiteArt";
import { stagger } from "./SiteUI";

/**
 * Pieces drawn only for the home page: split display type, marquees, count-ups, the day timeline
 * and the dancing crew. Motion is CSS (globals.css, "2.4 motion system") and stops for reduced
 * motion. Every number shown is a real count from lib/site.ts or the app.
 */

/** Display type that rises in letter by letter (one span per letter, read as one word). */
export function Split({ text, className = "", delay = 0 }: { text: string; className?: string; delay?: number }) {
  let i = delay;
  if (/[\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) {
    return (
      <span aria-label={text} role="text">
        {text.split(" ").map((word, w) => (
          <span key={`${w}-${word}`} aria-hidden="true" className={`kl-split-word inline-block whitespace-nowrap ${className}`} style={{ "--i": i++ } as CSSProperties}>
            {w > 0 ? `\u00a0${word}` : word}
          </span>
        ))}
      </span>
    );
  }
  return (
    <span aria-label={text} role="text">
      {text.split(" ").map((word, w) => (
        <span key={w} aria-hidden="true" className={`kl-split inline-block whitespace-nowrap ${className}`}>
          {w > 0 && <span>{" "}</span>}
          {word.split("").map((c) => <span key={i} style={{ "--i": i++ } as CSSProperties}>{c}</span>)}
        </span>
      ))}
    </span>
  );
}

/** Two rows of giant words running in opposite directions. */
export function Marquee({ words }: { words: string[] }) {
  const row = (filled: boolean) => (
    <div className="flex shrink-0 items-center gap-10 pr-10">
      {words.map((w) => (
        <span key={w} className="flex items-center gap-10">
          <span className={`kl-display whitespace-nowrap text-[64px] sm:text-[110px] ${filled ? "kl-shine" : "kl-outline"}`}>{w}</span>
          <svg viewBox="0 0 24 24" className="size-8 shrink-0 text-sun sm:size-12" aria-hidden="true"><path d="M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10Z" fill="currentColor" /></svg>
        </span>
      ))}
    </div>
  );
  return (
    <div className="overflow-x-clip" aria-hidden="true">
      <div className="kl-marquee-wrap relative -rotate-2 select-none overflow-hidden py-6">
        <div className="kl-marquee kl-marquee-fast flex w-max">{row(true)}{row(true)}</div>
        <div className="kl-marquee-rev mt-2 flex w-max">{row(false)}{row(false)}</div>
      </div>
    </div>
  );
}

/** A big real number that counts up on viewport entry (falls back gracefully to `n` without JS). */
export function Fact({ n, label, note, i = 0 }: { n: number; label: string; note: string; i?: number }) {
  return (
    <div data-reveal style={stagger(i)} className="kl-card kl-spot relative overflow-hidden rounded-3xl p-6 sm:p-8">
      <p className="kl-display flex items-start text-[84px] text-white sm:text-[112px]">
        <span className="tabular-nums" data-countup={n} aria-label={String(n)}>{n}</span>
      </p>
      <p className="mt-2 font-medium text-neutral-100">{label}</p>
      <p className="mt-1 text-[13.5px] leading-relaxed text-neutral-400">{note}</p>
      <span className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-sun/10 blur-3xl" aria-hidden="true" />
    </div>
  );
}

export interface Moment { time: string; problem: string; say: string; win: string; scene: string; pet?: string }

/** "A day with KALKI": seven real moments down a line that draws itself as you scroll. */
export function DayTimeline({ moments }: { moments: Moment[] }) {
  return (
    <div className="relative">
      <div className="absolute bottom-0 left-[19px] top-0 w-px bg-white/[0.07] md:left-1/2" aria-hidden="true">
        <div className="kl-day-line h-full w-full bg-gradient-to-b from-sun via-[#ff8f6b] to-dusk shadow-[0_0_14px_rgba(240,162,79,0.8)]" />
      </div>
      <ol className="space-y-10 md:space-y-16">
        {moments.map((m, i) => {
          const right = i % 2 === 1;
          return (
            <li key={m.time} className="relative grid items-center gap-6 pl-14 md:grid-cols-2 md:gap-16 md:pl-0">
              <span className="absolute left-[11px] top-6 grid size-[17px] place-items-center rounded-full bg-night ring-2 ring-sun md:left-1/2 md:top-1/2 md:-ml-[8.5px] md:-mt-[8.5px]" aria-hidden="true"><span className="size-1.5 rounded-full bg-sun" /></span>
              <div data-reveal className={right ? "md:order-2" : "md:text-right"}>
                <p className="kl-display text-[44px] text-sun sm:text-[56px]">{m.time}</p>
                <p className="mt-2 text-[15.5px] text-neutral-400">{m.problem}</p>
                <p className="mt-3 text-[22px] font-semibold italic text-white">&ldquo;{m.say}&rdquo;</p>
                <p className={`mt-4 inline-flex items-center gap-2 rounded-full bg-sage/10 px-3 py-1.5 text-[13px] font-medium text-sage ring-1 ring-inset ring-sage/25`}>
                  <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {m.win}
                </p>
              </div>
              <div data-reveal="scale" className={`relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/10 bg-black ${right ? "md:order-1" : ""}`} aria-hidden="true">
                <SceneImg id={m.scene} className="size-full object-cover" />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.15),transparent_40%,rgb(0_0_0/0.55))]" />
                <div className="absolute left-1/2 top-3 flex h-8 min-w-[52%] -translate-x-1/2 items-center gap-2 rounded-full bg-black/85 px-3.5 text-[12px] text-white/90 shadow-lg ring-1 ring-white/10">
                  <span className="size-2 shrink-0 rounded-full bg-sun shadow-[0_0_8px_#f0a24f]" />
                  <span className="truncate">{m.win}</span>
                </div>
                {m.pet && <img src={`/art/dance/${m.pet}.webp`} alt="" loading="lazy" className="absolute bottom-1 right-3 w-[30%] drop-shadow-[0_10px_16px_rgba(0,0,0,0.5)]" />}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The whole crew dancing on a lit stage, from the app's own animation (with outfits). */
export function Crew({ petNames, planLabels }: { petNames?: Record<string, string>; planLabels?: Record<"free" | "pro" | "ultra", string> } = {}) {
  return (
    <div className="kl-stage-light relative overflow-hidden rounded-[32px] border border-white/[0.07] bg-[#0d0a09] px-4 pb-10 pt-16 sm:px-10">
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-around" aria-hidden="true">
        {[0, 1, 2].map((k) => (
          <span key={k} className="kl-spot-beam block h-[520px] w-40 bg-[linear-gradient(180deg,rgb(255_217_168/0.18),transparent_80%)] [clip-path:polygon(40%_0,60%_0,100%_100%,0_100%)]" style={{ animationDelay: `${k * -2.3}s` }} />
        ))}
      </div>
      <ul className="relative grid grid-cols-3 gap-y-8 sm:grid-cols-6">
        {PETS.map((p, i) => {
          const name = petNames?.[p.id] ?? p.name;
          return (
            <li key={p.id} data-reveal style={stagger(i)} className="kl-crew-pet flex flex-col items-center text-center">
              <img src={`/art/dance/${p.id}.webp`} alt={`${name}, KALKI`} width={280} height={280} loading="lazy" className="h-auto w-full max-w-[170px] drop-shadow-[0_18px_24px_rgba(0,0,0,0.55)]" />
              <span className="mt-1 h-2 w-16 rounded-[50%] bg-black/60 blur-[3px]" aria-hidden="true" />
              <p className="kl-display mt-3 text-[26px] text-white">{name}</p>
              <PlanBadge plan={p.plan} label={planLabels?.[p.plan]} className="mt-2" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A numbered card for the "new in this version" grid. */
export function NewCard({ n, title, children, i, badgePrefix = "New" }: { n: number; title: string; children: ReactNode; i: number; badgePrefix?: string }) {
  return (
    <div data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift group relative overflow-hidden rounded-3xl p-6">
      <span className="kl-display absolute -right-2 -top-6 text-[120px] text-white/[0.04] transition-colors duration-500 group-hover:text-sun/15" aria-hidden="true">{String(n).padStart(2, "0")}</span>
      <p className="kl-mono-label !text-sun">{badgePrefix} · {String(n).padStart(2, "0")}</p>
      <p className="mt-4 text-[18px] font-semibold text-white">{title}</p>
      <p className="mt-2 text-[14.5px] leading-relaxed text-neutral-400">{children}</p>
    </div>
  );
}
