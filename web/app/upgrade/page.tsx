import type { Metadata } from "next";
import { Suspense } from "react";
import { Hero } from "../SiteUI";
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
    <main className="w-full flex-1 pb-20">
      <Hero world="summit"
        center
        eyebrow="Upgrade"
        title={<>Free on your PC. <span className="kl-gradient-text">More cloud when you want it.</span></>}
        intro="The notch, Bolt, music, timers, screen time and offline voice commands never cost anything. Pro and Ultra raise how much KALKI's cloud AI, voice and sync you can use each day."
      />
      <div className="mx-auto -mt-6 w-full max-w-5xl px-6">
        <Suspense fallback={<div className="mt-12 h-[420px] animate-pulse rounded-2xl bg-white/[0.02]" />}>
          <UpgradeClient />
        </Suspense>
      </div>
    </main>
  );
}
