import Link from "next/link";
import type { ReactNode } from "react";

/** Building blocks for the public pages: open layouts with type and rules, not boxes. */

export function Hero({ eyebrow, title, intro, children }: { eyebrow?: string; title: ReactNode; intro?: ReactNode; children?: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-6xl px-6 pb-14 pt-16 sm:pt-24">
      {eyebrow && <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-orange-400">{eyebrow}</p>}
      <h1 className="mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-tight text-white sm:text-[52px] sm:leading-[1.05]">{title}</h1>
      {intro && <p className="mt-5 max-w-2xl text-pretty text-[17px] leading-relaxed text-neutral-400">{intro}</p>}
      {children && <div className="mt-8 flex flex-wrap items-center gap-3">{children}</div>}
    </section>
  );
}

export function Band({ id, title, intro, children, className = "" }: { id?: string; title?: ReactNode; intro?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`border-t border-white/[0.06] ${className}`}>
      <div className="mx-auto w-full max-w-6xl px-6 py-16">
        {title && <h2 className="max-w-2xl text-balance text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h2>}
        {intro && <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-neutral-400">{intro}</p>}
        <div className={title || intro ? "mt-10" : ""}>{children}</div>
      </div>
    </section>
  );
}

/** A feature in a list of features: a short title and a sentence, separated by a hairline. */
export function FeatureGrid({ items }: { items: { title: string; text: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((f) => (
        <div key={f.title} className="border-t border-white/[0.08] pt-4">
          <dt className="font-medium text-neutral-100">{f.title}</dt>
          <dd className="mt-1.5 text-[14.5px] leading-relaxed text-neutral-400">{f.text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  const cls = "rounded-xl bg-[#f97316] px-5 py-2.5 text-sm font-semibold text-[#090a0d] shadow-[0_8px_24px_rgba(249,115,22,0.22)] transition hover:bg-[#fb923c]";
  return href.startsWith("http")
    ? <a href={href} className={cls} target="_blank" rel="noopener noreferrer">{children}</a>
    : <Link href={href} className={cls}>{children}</Link>;
}

export function SecondaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-xl border border-white/[0.12] px-5 py-2.5 text-sm font-medium text-neutral-100 transition hover:border-white/30">
      {children}
    </Link>
  );
}

/** Question-and-answer list using native disclosure (works without JavaScript, keyboard friendly). */
export function Faq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
      {items.map((f) => (
        <details key={f.q} className="group py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-medium text-neutral-100">
            {f.q}
            <span aria-hidden="true" className="text-neutral-500 transition group-open:rotate-45">+</span>
          </summary>
          <div className="mt-3 max-w-3xl text-[14.5px] leading-relaxed text-neutral-400">{f.a}</div>
        </details>
      ))}
    </div>
  );
}

export function Prose({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl space-y-5 px-6 pb-20 text-[15.5px] leading-relaxed text-neutral-300 [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_a]:text-orange-300 [&_a:hover]:underline [&_li]:ml-5 [&_li]:list-disc [&_code]:rounded [&_code]:bg-white/[0.06] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13.5px]">{children}</div>;
}
