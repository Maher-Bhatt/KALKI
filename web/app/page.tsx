import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { BetaRewardsCard } from "./BetaRewardsCard";

/** Account site portal styled in KALKI v2's obsidian & ember workstation identity. */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-orange-400">
        <span className="size-1.5 rounded-full bg-orange-400" />
        KALKI v2 Account Portal
      </div>

      <div className="space-y-4">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-neutral-100 sm:text-5xl">
          Your desktop companion, synced across every Windows PC.
        </h1>
        <p className="mx-auto max-w-lg text-[15px] leading-relaxed text-neutral-400">
          One account powers encrypted conversation &amp; memory sync, built-in KALKI Cloud AI without juggling API keys, and Closed Beta contributor rewards.
        </p>
      </div>

      <Suspense>
        <Show when="signed-out">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <SignUpButton>
              <button type="button" className="rounded-xl bg-[#f97316] px-5 py-2.5 text-sm font-semibold text-[#090a0d] shadow-[0_8px_24px_rgba(249,115,22,0.25)] transition hover:bg-[#fb923c]">
                Create your account
              </button>
            </SignUpButton>
            <SignInButton>
              <button type="button" className="rounded-xl border border-white/[0.1] bg-[#111318] px-5 py-2.5 text-sm font-medium text-neutral-200 transition hover:border-white/25 hover:text-white">
                Sign in
              </button>
            </SignInButton>
          </div>
        </Show>
        <Show when="signed-in">
          <BetaRewardsCard />
          <p className="obsidian-card rounded-xl px-4 py-2.5 text-sm text-neutral-300">
            Signed in cleanly. Open the <span className="font-semibold text-orange-400">KALKI desktop app</span> and choose <span className="text-neutral-100">Sign in</span> to link your PC.
          </p>
        </Show>
      </Suspense>

      <div className="mt-4 grid w-full max-w-3xl gap-3 text-left sm:grid-cols-3">
        <div className="obsidian-card rounded-2xl p-4">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-orange-400">Encrypted Sync</div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
            Conversations, preferences, and saved facts travel safely between laptops using AES-256-GCM account keys.
          </p>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-sky-400">KALKI Cloud Ready</div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
            Start talking out of the box with zero manual setup, or plug in your own Gemini, Groq, OpenAI, Claude, or local Ollama keys.
          </p>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-emerald-400">Local-First Control</div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
            Hold-to-talk voice, 12-tile Dynamic Island Notch, Windows Defender check-ups, and one-click local delete stay on your machine.
          </p>
        </div>
      </div>
    </main>
  );
}
