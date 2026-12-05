import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL, LEGAL_PAGES } from "@/lib/legal";

/** The shared frame for the policy pages: a readable column, the date, and links to the others. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14">
      <nav aria-label="Policies" className="mb-10 flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
        {LEGAL_PAGES.map((p) => (
          <Link key={p.href} href={p.href} className="text-neutral-500 transition hover:text-neutral-200">{p.title}</Link>
        ))}
      </nav>
      <h1 className="text-balance text-3xl font-semibold tracking-tight text-neutral-100">{title}</h1>
      <p className="mt-2 text-[13px] text-neutral-500">Last updated {LEGAL.updated}</p>
      <p className="mt-6 text-pretty text-[15px] leading-relaxed text-neutral-300">{intro}</p>
      <div className="legal-body mt-10 space-y-10 text-[15px] leading-relaxed text-neutral-300">{children}</div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-neutral-100">{title}</h2>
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

export const Mail = () => <a href={`mailto:${LEGAL.email}`} className="text-orange-300 underline-offset-4 hover:underline">{LEGAL.email}</a>;
