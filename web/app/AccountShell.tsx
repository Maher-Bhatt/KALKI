"use client";

import { ClerkProvider, useAuth, UserButton, SignInButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { WelcomeVisit } from "@/components/WelcomeVisit";
import { marketPath, pageLocale } from "@/lib/studioRoutes";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { SiteHeader } from "./SiteHeader";

/** KALKI's look for Clerk's screens: warm charcoal with the golden-hour accent. */
const appearance = {
  variables: {
    colorPrimary: "#ffae7d",
    colorPrimaryForeground: "#1a0f04",
    colorBackground: "#13100e",
    colorForeground: "#f8efe2",
    colorMutedForeground: "#a39a8f",
    colorInput: "#101415",
    colorInputForeground: "#f8efe2",
    colorNeutral: "#f8efe2",
    colorBorder: "rgba(255,255,255,0.1)",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-geist-sans)",
  },
};

function AccountHeader() {
  const { isSignedIn, isLoaded } = useAuth();
  const pathname = usePathname();
  const locale = pageLocale(pathname);
  const market = marketPath(locale);
  const destination = pathname === market || pathname.startsWith("/admin") || pathname.startsWith("/account") || pathname.startsWith("/desktop/") ? undefined : market;
  return <SiteHeader signedIn={isSignedIn} account={
    !isLoaded ? <span className="auth-placeholder" aria-busy="true"/> : isSignedIn ? <UserButton/> :
      <SignInButton forceRedirectUrl={destination} signUpForceRedirectUrl={destination}>
        <button type="button" className="dk-sign">{CHROME_COPY[locale].nav.signIn}</button>
      </SignInButton>
  } />;
}

export default function AccountShell({ children, fallback }: { children?: ReactNode; fallback: ReactNode }) {
  return (
    <ClerkProvider appearance={appearance} signInFallbackRedirectUrl="/marketplace" signUpFallbackRedirectUrl="/marketplace">
      <WelcomeVisit />
      <Suspense fallback={fallback}><AccountHeader /></Suspense>
      {children}
    </ClerkProvider>
  );
}
