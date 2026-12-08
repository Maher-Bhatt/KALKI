"use client";

import { usePathname } from "next/navigation";
import { CHROME_COPY, type ChromeCopy } from "@/lib/i18n-landing";
import { activeLocaleForPath } from "./LanguageSwitcher";

function useChromeCopy(): ChromeCopy {
  const pathname = usePathname();
  return CHROME_COPY[activeLocaleForPath(pathname)];
}

export function ChromeNavLabel({
  k,
  fallback,
}: {
  k: keyof ChromeCopy["nav"];
  fallback: string;
}) {
  const t = useChromeCopy();
  return <>{t.nav[k] ?? fallback}</>;
}

export function ChromeFooterText({
  part,
  fallback,
  version,
}: {
  part: "tagline" | "downloadVersion" | "copyright";
  fallback: string;
  version?: string;
}) {
  const t = useChromeCopy();
  if (part === "tagline") return <>{t.footer.tagline || fallback}</>;
  if (part === "downloadVersion") return <>{`${t.footer.downloadVersion} ${version ?? ""}`.trim() || fallback}</>;
  return <>{t.footer.copyright || fallback}</>;
}

export function ChromeFooterColumn({
  title,
}: {
  title: string;
}) {
  const t = useChromeCopy();
  const key = title.toLowerCase() as keyof ChromeCopy["footer"]["columns"];
  return <>{t.footer.columns[key] ?? title}</>;
}

export function ChromeFooterLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const t = useChromeCopy();
  const key = href.startsWith("https://apps.microsoft.com")
    ? "store"
    : href.startsWith("https://github.com")
      ? "github"
      : href;
  return <>{t.footer.links[key] ?? label}</>;
}
