"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/founders", label: "Founders 100" },
  { href: "/admin/payments", label: "Payments & receipts" },
  { href: "/admin/bugs", label: "Bug reports" },
];

/** Segmented tabs with a lit pill that slides to the open page. */
export function AdminNav() {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const active = LINKS.findIndex((l) => (l.href === "/admin" ? path === "/admin" || path === "/admin/preview" : path.startsWith(l.href)));

  useLayoutEffect(() => {
    const place = () => {
      const el = nav.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active]);

  return (
    <nav ref={nav} aria-label="Admin" className="relative flex gap-1 overflow-x-auto rounded-2xl border border-white/[0.07] bg-black/40 p-1 backdrop-blur">
      {pill && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 rounded-xl bg-gradient-to-b from-sun/25 to-sun/10 shadow-[0_0_24px_-4px_rgba(240,162,79,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] ring-1 ring-inset ring-sun/40 transition-[left,width] duration-500 ease-[cubic-bezier(.2,.9,.2,1)] motion-reduce:transition-none"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {LINKS.map((l, i) => (
        <Link
          key={l.href}
          href={l.href}
          data-tab={i}
          aria-current={i === active ? "page" : undefined}
          className={`relative whitespace-nowrap rounded-xl px-3.5 py-1.5 text-sm transition-colors ${i === active ? "text-white" : "text-neutral-400 hover:text-white"}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
