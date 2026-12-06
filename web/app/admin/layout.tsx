import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "./AdminNav";
import { LiveClock } from "./fx";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="relative isolate">
      {/* Mission-control backdrop: a slow-moving grid and a warm horizon glow. */}
      <div className="kl-admin-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px]" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_80%_at_50%_0%,rgb(240_162_79/0.16),transparent_70%)]" aria-hidden="true" />
      <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-neutral-500">
              <span className="inline-flex items-center gap-2 rounded-full border border-sage/30 bg-sage/10 px-2.5 py-1 text-sage">
                <span className="kl-live-dot size-1.5 rounded-full bg-sage shadow-[0_0_8px_#8fcf9f]" aria-hidden="true" />
                Live
              </span>
              <span>KALKI admin</span>
              <span aria-hidden="true">·</span>
              <LiveClock />
            </div>
            <p className="kl-display mt-3 text-[44px] leading-none text-white sm:text-[64px]">
              Mission <span className="kl-shine">control</span>
            </p>
            <p className="mt-2 max-w-xl text-sm text-neutral-500">Live data from Clerk, Razorpay and KALKI Cloud. Only admins can open these pages.</p>
          </div>
          <Suspense fallback={<div className="h-10 w-96" />}>
            <AdminNav />
          </Suspense>
        </header>
        {children}
      </div>
    </div>
  );
}
