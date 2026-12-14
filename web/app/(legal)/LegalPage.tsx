import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL, LEGAL_PAGES } from "@/lib/legal";
import { Hero, Prose } from "../SiteUI";

/** The shared frame for the policy pages: 2.4 display hero, quick policy chips, and readable prose. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main>
      <Hero eyebrow={`Policy · Last updated ${LEGAL.updated}`} title={title} intro={intro} />
      <div className="dk-width guide">
      <nav aria-label="Policies">
        {LEGAL_PAGES.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            aria-current={title === p.title ? "page" : undefined}
            className="kl-press rounded-full border border-white/[0.08] bg-white/[0.02] px-3 py-1 text-[13px] text-neutral-400 transition-colors hover:border-white/25 hover:text-white"
          >
            {p.title}
          </Link>
        ))}
      </nav>
      <Prose>
        <div className="legal-body space-y-10">{children}</div>
      </Prose>
      </div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-white/[0.06] pt-8 first:border-t-0 first:pt-0">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-neutral-600">
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ul>
  );
}

export const Mail = () => <a href={`mailto:${LEGAL.email}`} className="text-sun-soft underline-offset-4 hover:underline">{LEGAL.email}</a>;
