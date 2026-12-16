import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { FunnelEvent } from "@/lib/funnelCore";
import { PixelVista, PixelSigil, type Vista } from "./PixelVista";
import { PixelType } from "./PixelType";
import type { SiteLocale } from "@/lib/localeDetect";
import { TrackedLink } from "./FunnelBeacon";

/**
 * Building blocks for the public pages. Type first, generous space, hairlines and a few lit
 * surfaces. Entrances use `kl-rise` (page load) and `data-reveal` (scroll), see globals.css.
 */

/** Stagger index for an entrance (capped at 8 by the CSS). */
export const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-[11px] uppercase tracking-[0.24em] text-sun ${className}`}>{children}</p>;
}

export function Hero({ eyebrow, title, intro, children, aside, center = false, world="summit", locale="en" }: { world?: Vista; locale?: SiteLocale; eyebrow?: ReactNode; title: ReactNode; intro?: ReactNode; children?: ReactNode; aside?: ReactNode; center?: boolean }) {
  return (
    <section className={`page-lead vista-frame${aside ? " vista-product" : ""}${center ? " vista-plans" : ""}`}>
      <PixelVista world={world} locale={locale}/>
      <div className={`dk-width lead-grid${aside ? " lead-split" : ""}${center ? " lead-centered" : ""}`}>
        <div className="lead-text">
          {eyebrow && <div className="kl-rise vista-kicker" style={stagger(0)}><PixelSigil/>{typeof eyebrow === "string" ? <Eyebrow>{eyebrow}</Eyebrow> : eyebrow}</div>}
          <h1 className="lead-title" style={stagger(1)}>{title}</h1>
          {intro && <p className={`lead-description ${center ? "mx-auto" : ""}`} style={stagger(2)}>{intro}</p>}
          {children && <div className={`kl-rise mt-8 flex flex-wrap items-center gap-3 ${center ? "justify-center" : ""}`} style={stagger(3)}>{children}</div>}
        </div>
        {aside && <div className="lead-art" style={stagger(3)}>{aside}</div>}
      </div>
    </section>
  );
}

/** Section number and label, "01 — Voice", with a rule that draws in. */
export function SectionMark({ index, children, center = false }: { index?: number; children: ReactNode; center?: boolean }) {
  return (
    <div className={`mb-5 flex items-center gap-4 ${center ? "justify-center" : ""}`}>
      {index !== undefined && <span className="vista-index"><PixelType text={String(index).padStart(2, "0")}/></span>}
      <Eyebrow className="!text-neutral-400">{children}</Eyebrow>
      {!center && <span className="kl-rule h-px max-w-40 flex-1 bg-gradient-to-r from-sun/60 to-transparent" aria-hidden="true" />}
    </div>
  );
}

export function Band({ id, index, eyebrow, title, intro, children, className = "", center = false }: { id?: string; index?: number; eyebrow?: string; title?: ReactNode; intro?: ReactNode; children: ReactNode; className?: string; center?: boolean }) {
  return (
    <section id={id} className={`page-band relative border-t border-[var(--hairline)] ${className}`}>
      <div className="dk-width py-14 sm:py-20">
        {(eyebrow || title || intro) && (
          <div data-reveal className={center ? "mx-auto max-w-3xl text-center" : "map-title max-w-3xl"}>
            {eyebrow && <SectionMark index={index} center={center}>{eyebrow}</SectionMark>}
            {title && <h2 className="kl-display text-balance text-[38px] text-white sm:text-[58px]">{title}</h2>}
            {intro && <p className="mt-4 text-pretty text-[16px] leading-relaxed text-neutral-400">{intro}</p>}
          </div>
        )}
        <div className={title || intro ? "mt-10" : ""}>{children}</div>
      </div>
    </section>
  );
}

/** A feature in a list of features: a short title and a sentence, on a quiet card. */
export function FeatureGrid({ items }: { items: { title: string; text: ReactNode; icon?: ReactNode }[] }) {
  return (
    <dl className="map-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((f, i) => (
        <div key={f.title} data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift rounded-2xl p-6">
          {f.icon && <div className="mb-4 grid size-9 place-items-center rounded-xl bg-sun/10 text-sun">{f.icon}</div>}
          <dt className="font-medium text-neutral-100">{f.title}</dt>
          <dd className="mt-2 text-[17px] leading-relaxed text-neutral-400">{f.text}</dd>
        </div>
      ))}
    </dl>
  );
}

const PRIMARY = "dk-primary group";
const SECONDARY = "outline-link";

export function Arrow() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
      <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PrimaryLink({ href, children, track }: { href: string; children: ReactNode; track?: FunnelEvent }) {
  if (track) {
    return (
      <TrackedLink href={href} event={track} className={PRIMARY}>
        {children}
        <Arrow />
      </TrackedLink>
    );
  }
  return href.startsWith("http")
    ? <a href={href} className={PRIMARY} target="_blank" rel="noopener noreferrer">{children}<Arrow /></a>
    : <Link href={href} className={PRIMARY}>{children}<Arrow /></Link>;
}

export function SecondaryLink({ href, children, track }: { href: string; children: ReactNode; track?: FunnelEvent }) {
  if (track) {
    return <TrackedLink href={href} event={track} className={SECONDARY}>{children}</TrackedLink>;
  }
  return href.startsWith("http")
    ? <a href={href} className={SECONDARY} target="_blank" rel="noopener noreferrer">{children}</a>
    : <Link href={href} className={SECONDARY}>{children}</Link>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-1.5 text-sm font-medium text-sun-soft transition-colors hover:text-white">
      {children}<Arrow />
    </Link>
  );
}

/** Question-and-answer list using native disclosure (works without JavaScript, keyboard friendly). */
export function Faq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
      {items.map((f, i) => (
        <details key={f.q} data-reveal style={stagger(i)} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-medium text-neutral-100 transition-colors hover:text-white">
            {f.q}
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full border border-white/10 text-neutral-400 transition-transform duration-300 group-open:rotate-45">+</span>
          </summary>
          <div className="mt-3 max-w-3xl text-[17px] leading-relaxed text-neutral-400">{f.a}</div>
        </details>
      ))}
    </div>
  );
}

export function Prose({ children }: { children: ReactNode }) {
  return <div className="reading space-y-5 pb-20 text-[18px] leading-relaxed text-neutral-300 [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_a]:text-sun-soft [&_a:hover]:underline [&_li]:ml-5 [&_li]:list-disc [&_code]:rounded [&_code]:bg-white/[0.06] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13.5px]">{children}</div>;
}

/** A closing call to action over one of the app's scenes. */
export function CtaBand({ title, intro, children, scene = "campfire" }: { title: ReactNode; intro?: ReactNode; children: ReactNode; scene?: string }) {
  return (
    <section className="px-6 pb-24 pt-4">
      <div data-reveal="scale" className="vista-close kl-glow-border relative mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-[var(--hairline)]">
        <picture>
          <source srcSet={`/art/scenes/${scene}-still.svg`} media="(prefers-reduced-motion: reduce)" />
          <img src={`/art/scenes/${scene}.svg`} alt="" loading="lazy" decoding="async" className="kl-scene-drift absolute inset-0 size-full object-cover object-[50%_78%]" />
        </picture>
        <div className="absolute inset-0 bg-[linear-gradient(100deg,rgb(11_9_8/0.92)_0%,rgb(11_9_8/0.7)_50%,rgb(11_9_8/0.25)_100%)]" />
        <div className="relative px-8 py-16 sm:px-14 sm:py-20">
          <h2 className="kl-display max-w-2xl text-balance text-[44px] text-white sm:text-[72px]">{title}</h2>
          {intro && <p className="mt-4 max-w-lg text-pretty text-[16px] leading-relaxed text-neutral-300">{intro}</p>}
          <div className="mt-8 flex flex-wrap items-center gap-3">{children}</div>
        </div>
      </div>
    </section>
  );
}
