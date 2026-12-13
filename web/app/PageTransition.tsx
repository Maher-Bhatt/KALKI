"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Soft route-entry fade on navigation (`opacity` + `6px` transform via `.kl-page-fade`),
 * automatically disabled when `prefers-reduced-motion: reduce` is active.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="kl-page-fade flex flex-1 flex-col">
      {children}
    </div>
  );
}
