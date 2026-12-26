"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { homePath, marketPath, pageLocale, sitePath } from "@/lib/studioRoutes";
import { studio } from "@/lib/i18n/studio";
import { PixelType } from "./PixelType";
import { Logo } from "./Logo";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader() {
  const pathname = usePathname();
  const { isSignedIn, isLoaded } = useAuth();
  const locale = pageLocale(pathname);
  const home = homePath(locale);
  const market = marketPath(locale);
  const destination = pathname === market || pathname.startsWith("/admin") || pathname.startsWith("/account") || pathname.startsWith("/desktop/") ? undefined : market;
  const download = sitePath(locale, "/download");
  const nav = CHROME_COPY[locale].nav;
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    document.documentElement.lang = locale;
    if (menu.current) menu.current.open = false;
  }, [locale, pathname]);
  const accountLinks = isLoaded && isSignedIn ? [
    [market+"?view=library",studio[locale].library],
    ["/account",nav.account], ["/account/billing",studio[locale].billing],
  ] : [];
  const links = [
    [sitePath(locale,"/features"), nav.features], [market, nav.marketplace], [sitePath(locale,"/pricing"), nav.pricing],
    ["/docs", nav.docs], ["/support", nav.support],
  ];
  const close = () => { if (menu.current) menu.current.open = false; };
  function navigation(href: string, label: string) {
    // Reload same-path collection links so filter state is initialized from the new URL.
    if (href.includes("?") || (href === market && pathname === market))
      return <a key={href} href={href} onClick={close}>{label}</a>;
    return <Link key={href} href={href} onClick={close} aria-current={pathname === href ? "page" : undefined}>{label}</Link>;
  }
  return <header className="dk-header" lang={locale}>
    <div className="dk-width">
      <Link href={home} className="dk-brand"><Logo className="size-8"/><PixelType text="KALKI"/></Link>
      <nav className="dk-wide" aria-label="KALKI">{links.map(([href,label]) => navigation(href,label))}</nav>
      <div className="dk-user">
        <LanguageSwitcher/>
        <div className="account-slot">
          {!isLoaded ? <span className="auth-placeholder" aria-busy="true"/> : isSignedIn ? <UserButton/> :
            <SignInButton forceRedirectUrl={destination} signUpForceRedirectUrl={destination}>
              <button type="button" className="dk-sign">{nav.signIn}</button>
            </SignInButton>
          }
        </div>
        <Link className="dk-download" href={download}>{nav.download} ↓</Link>
        <details className={accountLinks.length ? "with-account" : undefined} ref={menu}
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}
          onKeyDown={e => { if (e.key === "Escape") close(); }}>
          <summary aria-label={nav.menu}><svg width="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M2 7h20M2 16h20"/></svg></summary>
          <nav>{[...accountLinks, ...links, [download, nav.download]].map(([href,label]) => navigation(href,label))}</nav>
        </details>
      </div>
    </div>
  </header>;
}
