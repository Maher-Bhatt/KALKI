"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/account", label: "Overview" },
  { href: "/marketplace?view=library", label: "My collection" },
  { href: "/account/billing", label: "Plan & billing" },
  { href: "/account/invoices", label: "Invoices" },
  { href: "/account/profile", label: "Profile & security" },
] as const;

export function AccountNav() {
  const path = usePathname();
  return (
    <nav aria-label="Account" className="flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map((item) => {
        const active = item.href === "/account" ? path === "/account" : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`kl-press whitespace-nowrap rounded-xl border px-3.5 py-2 text-sm transition ${
              active
                ? "border-sun/40 bg-sun/10 font-medium text-sun-soft"
                : "border-transparent text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-100"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
