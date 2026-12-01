import { Show, SignUpButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { BetaRewardsCard } from "./BetaRewardsCard";

/** The account site's front door. Plans, billing and downloads come later. */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-neutral-500">KALKI account</p>
      <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-neutral-100">Your companion, signed in everywhere.</h1>
      <p className="max-w-md text-neutral-400">
        One account for the KALKI desktop app. Sign in from the app and you&apos;ll come right back here, then straight back to KALKI.
      </p>
      <Suspense>
        <Show when="signed-out">
          <SignUpButton>
            <button type="button" className="rounded-xl bg-[#efe3cf] px-5 py-2.5 text-sm font-semibold text-[#141210] hover:bg-white">Create your account</button>
          </SignUpButton>
        </Show>
        <Show when="signed-in">
          <BetaRewardsCard />
          <p className="rounded-xl bg-white/5 px-4 py-2.5 text-sm text-neutral-300 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
            You&apos;re signed in. Open the KALKI app and choose <span className="text-[#efe3cf]">Sign in</span> to connect it.
          </p>
        </Show>
      </Suspense>
    </main>
  );
}
