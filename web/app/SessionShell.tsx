"use client";

import { lazy, Suspense, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SiteHeader } from "./SiteHeader";
import { isGuestPage } from "@/lib/guestPages";

const AccountShell = lazy(() => import("./AccountShell"));

function subscribe(notify: () => void) {
  window.addEventListener("focus", notify);
  document.addEventListener("visibilitychange", notify);
  return () => {
    window.removeEventListener("focus", notify);
    document.removeEventListener("visibilitychange", notify);
  };
}

// Only a loading hint. Clerk still authenticates every session and account request.
function mayHaveSession() {
  try {
    return /(?:^|;\s*)__client_uat(?:_[^=;]+)?=[1-9]|(?:^|;\s*)__session(?:_[^=;]+)?=[^;]+/.test(document.cookie)
      || new URLSearchParams(location.search).has("__clerk_status");
  } catch {
    // Some embedded browsers block access to cookies on public pages.
    return false;
  }
}

function PublicHeader({ fallback }: { fallback: ReactNode }) {
  const checkSession = useSyncExternalStore(subscribe, mayHaveSession, () => false);
  return checkSession ? <AccountShell fallback={fallback} /> : <SiteHeader />;
}

export function SessionShell({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const path = usePathname();
  if (isGuestPage(path)) {
    return <>
      <Suspense fallback={fallback}><PublicHeader fallback={fallback} /></Suspense>
      {children}
    </>;
  }
  return <AccountShell fallback={fallback}>{children}</AccountShell>;
}
