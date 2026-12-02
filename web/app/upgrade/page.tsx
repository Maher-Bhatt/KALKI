import Link from "next/link";

export default function UpgradePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div className="space-y-3 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-orange-400">
          KALKI Closed Beta · Pro Preview
        </span>
        <h1 className="text-3xl font-semibold tracking-tight text-neutral-100 sm:text-4xl">
          Built for everyday Windows users.
        </h1>
        <p className="mx-auto max-w-lg text-[14.5px] leading-relaxed text-neutral-400">
          KALKI&apos;s desktop ecosystem, 12-tile Dynamic Island Notch, Andrew Neural HD voice, and local memory run free for everyone. Expanded managed Cloud AI tiers and paid multi-voice checkout are rolling out with M8.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="obsidian-card rounded-2xl p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-neutral-400">Free Plan · Active</div>
          <p className="mt-2 text-sm text-neutral-300">
            Full desktop app, BYO keys, Ollama, Notch customization, K+ Companion, and closed-beta Cloud AI allowance.
          </p>
        </div>
        <div className="obsidian-card rounded-2xl border-orange-500/30 p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-orange-400">KALKI Pro · Coming Soon</div>
          <p className="mt-2 text-sm text-neutral-300">
            Expanded daily managed AI &amp; voice quotas, 7 Neural HD voices, and priority cross-PC encrypted sync.
          </p>
        </div>
      </div>

      <div className="text-center">
        <Link
          href="/"
          className="inline-flex rounded-xl bg-[#f97316] px-5 py-2.5 text-sm font-semibold text-[#090a0d] transition hover:bg-[#fb923c]"
        >
          Back to KALKI Account
        </Link>
      </div>
    </main>
  );
}
