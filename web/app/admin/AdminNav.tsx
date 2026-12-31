"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/founders", label: "Founders 100" },
  { href: "/admin/payments", label: "Payments & receipts" },
  { href: "/admin/email", label: "Email & campaigns" },
  { href: "/admin/feedback", label: "Feedback" },
  { href: "/admin/bugs", label: "Bug reports" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-wrap gap-1">
      {LINKS.map(({href, label}) => {
        const current = path === href || (href !== "/admin" && path.startsWith(href + "/"));
        return (
          <Link key={href} href={href} prefetch={false} aria-current={current ? "page" : undefined}
            className={"rounded-lg px-3 py-2 text-sm " + (current ? "bg-amber-100 font-medium text-black" : "text-neutral-300 hover:bg-white/10")}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
