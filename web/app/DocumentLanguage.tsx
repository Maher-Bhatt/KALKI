"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { pageLocale } from "@/lib/studioRoutes";

/** Render the language during prerendering and update it on client navigation. */
export function DocumentLanguage({ children }: { children: ReactNode }) {
  const locale = pageLocale(usePathname());
  return <html lang={locale} className="h-full antialiased" suppressHydrationWarning>{children}</html>;
}
