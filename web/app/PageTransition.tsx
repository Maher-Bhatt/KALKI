"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Soft route-entry fade on navigation (`opacity` + `6px` transform via `.kl-page-fade`),
 * disabled on the homepage and for visitors who prefer reduced motion.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const animation = pathname === "/" ? "" : " kl-page-fade";
  return (
    <div key={pathname} className={`flex flex-1 flex-col${animation}`}>
      {children}
    </div>
  );
}
