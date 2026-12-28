"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { pageLocale, marketPath, marketDestination, languagePath, sitePath } from "@/lib/studioRoutes";
import { CHROME_COPY, LANGUAGE_LINKS } from "@/lib/i18n-landing";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type SiteLocale } from "@/lib/localeDetect";

function writeLocaleCookie(code: string) {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(code)}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

export const activeLocaleForPath = pageLocale;

function saveScrollRatio() {
  if (typeof window === "undefined") return;
  try {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = maxScroll > 0 ? window.scrollY / maxScroll : 0;
    if (ratio > 0.01) sessionStorage.setItem("kl-lang-scroll", ratio.toFixed(4));
  } catch {
    // Ignore storage access errors
  }
}

export function LanguageLink({
  href,
  code,
  className,
  onSelect,
  children,
}: {
  href: string;
  code: SiteLocale;
  className?: string;
  onSelect?: () => void;
  children: ReactNode;
}) {
  const path = usePathname();
  const isMarket = path === marketPath(pageLocale(path));
  return (
    <Link
      href={path ? languagePath(path, code) : href}
      hrefLang={code}
      lang={code}
      prefetch={false}
      onClick={(event) => {
        writeLocaleCookie(code);
        if (isMarket && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          event.preventDefault();
          window.location.assign(marketDestination(code, new URLSearchParams(window.location.search)));
        } else saveScrollRatio();
        onSelect?.();
      }}
      className={className}
    >
      {children}
    </Link>
  );
}

export function LanguageSwitcher() {
  const pathname = usePathname();
  const active = activeLocaleForPath(pathname);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={active.toUpperCase() + " · " + CHROME_COPY[active].nav.chooseLanguage}
        className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5 text-xs font-mono uppercase tracking-wider text-neutral-300 transition-colors hover:border-white/20 hover:text-white"
      >
        <svg viewBox="0 0 16 16" className="size-3.5 text-sun-soft" aria-hidden="true">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.25" />
          <ellipse cx="8" cy="8" rx="2.7" ry="6" fill="none" stroke="currentColor" strokeWidth="1.1" />
          <path d="M2.3 6h11.4M2.3 10h11.4" fill="none" stroke="currentColor" strokeWidth="1.1" />
        </svg>
        <span>{active}</span>
      </button>
      {open && (
        <nav
          aria-label={CHROME_COPY[active].nav.chooseLanguage}
          className="absolute right-0 mt-2 flex w-44 origin-top-right flex-col rounded-2xl border border-white/[0.08] bg-[#13100e] p-1.5 shadow-2xl"
        >
          {LANGUAGE_LINKS.map((l) => {
            const isCurrent = l.code === active;
            return (
              <LanguageLink
                key={l.code}
                href={l.href}
                code={l.code}
                onSelect={() => setOpen(false)}
                className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  isCurrent
                    ? "bg-sun/10 text-sun-soft"
                    : "text-neutral-300 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                <span>{l.label}</span>
                <span className="font-mono text-[10px] uppercase text-neutral-400">{l.code}</span>
              </LanguageLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}

type LocalLinkProps = {href:string; children:ReactNode; className?:string};
export function LocalLink(props: LocalLinkProps) {
  return <Suspense fallback={<Link {...props}/>}><RoutedLink {...props}/></Suspense>;
}
function RoutedLink({href, children, className}: LocalLinkProps) {
  const locale = pageLocale(usePathname());
  return <Link href={sitePath(locale, href)} className={className}>{children}</Link>;
}
