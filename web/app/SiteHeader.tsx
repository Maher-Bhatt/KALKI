"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { homePath, marketPath, pageLocale } from "@/lib/studioRoutes";
import { Logo } from "./Logo";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader() {
  const pathname = usePathname();
  const locale = pageLocale(pathname);
  const home = homePath(locale);
  const market = marketPath(locale);
  const destination = pathname === market ? undefined : market;
  const nav = CHROME_COPY[locale].nav;
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    document.documentElement.lang = locale;
    if (menu.current) menu.current.open = false;
  }, [locale, pathname]);
  const links = [
    [home + "#features", nav.features], [market, nav.marketplace], [home + "#pricing", nav.pricing],
    ["/docs", nav.docs], ["/support", nav.support],
  ];
  const close = () => { if (menu.current) menu.current.open = false; };
  return <header className="dk-header" lang={locale}>
    <div className="dk-width">
      <Link href={home} className="dk-brand"><Logo className="size-8"/>KALKI</Link>
      <nav className="dk-wide">{links.map(([href,label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}</nav>
      <div className="dk-user">
        <LanguageSwitcher/>
        <Show when="signed-out">
          <SignInButton forceRedirectUrl={destination} signUpForceRedirectUrl={destination}>
            <button type="button" className="dk-sign">{nav.signIn}</button>
          </SignInButton>
        </Show>
        <Show when="signed-in">
          <Link className="dk-sign" href="/account">{nav.account}</Link>
          <UserButton/>
        </Show>
        <Link className="dk-download" href="/download">{nav.download} ↓</Link>
        <details ref={menu} onKeyDown={e => { if (e.key === "Escape") close(); }}>
          <summary aria-label={nav.menu}><svg width="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M2 7h20M2 16h20"/></svg></summary>
          <nav>{[...links, ["/download", nav.download]].map(([href,label]) => <Link onClick={close} href={href} key={href}>{label}</Link>)}</nav>
        </details>
      </div>
    </div>
  </header>;
}
