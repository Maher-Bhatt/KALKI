"use client";

import Link from "next/link";
import { useEffect } from "react";
import type { FunnelEvent } from "@/lib/funnelCore";

/** Sends one privacy-safe, cookie-free funnel event count to `/api/funnel`. */
export function sendFunnelEvent(event: FunnelEvent) {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({ event });
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/funnel", blob)) return;
    }
    void fetch("/api/funnel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Telemetry is best-effort and never blocks navigation or checkout.
  }
}

/** Fires a view event once on mount (used on /pricing and dedicated landing pages). */
export function FunnelView({ event }: { event: Extract<FunnelEvent, "pricing_view" | "landing_view"> }) {
  useEffect(() => {
    sendFunnelEvent(event);
  }, [event]);
  return null;
}

/** Link wrapper that records an anonymous conversion click before navigating. */
export function TrackedLink({
  href,
  event,
  className,
  external = false,
  children,
}: {
  href: string;
  event: FunnelEvent;
  className?: string;
  external?: boolean;
  children: React.ReactNode;
}) {
  // A file response must navigate directly. A Next route prefetch can fetch an installer.
  if (href === "/download/windows" || href.startsWith("/download/windows?")) {
    return <a href={href} onClick={() => sendFunnelEvent(event)} className={className}>{children}</a>;
  }
  if (external || href.startsWith("http")) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => sendFunnelEvent(event)} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} onClick={() => sendFunnelEvent(event)} className={className}>
      {children}
    </Link>
  );
}
