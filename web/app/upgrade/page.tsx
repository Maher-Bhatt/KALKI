import type { Metadata } from "next";
import { Suspense } from "react";
import { UpgradeClient } from "./UpgradeClient";

export const metadata: Metadata = {
  title: "Plans",
  description: "KALKI is free on your PC. Pro and Ultra add more cloud AI and voice each day.",
  // The desktop app links here; search engines should index /pricing instead.
  alternates: { canonical: "/pricing" },
  robots: { index: false, follow: true },
};

export default function UpgradePage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
      <div className="mx-auto max-w-2xl space-y-3 text-center">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-neutral-100 sm:text-4xl">
          Free on your PC. More cloud when you want it.
        </h1>
        <p className="text-pretty text-[15px] leading-relaxed text-neutral-400">
          The notch, Bolt, music, timers, screen time and offline voice commands never cost anything.
          Pro and Ultra raise how much KALKI&apos;s cloud AI, voice and sync you can use each day.
        </p>
      </div>
      <Suspense fallback={<div className="mt-12 h-[420px] animate-pulse rounded-2xl bg-white/[0.02]" />}>
        <UpgradeClient />
      </Suspense>
    </main>
  );
}
