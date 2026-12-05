"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Cancel in two clear steps: what happens, then confirm. No retention tricks: the button is
 * always there, says what it does, and the result is shown straight away.
 */
export function CancelSubscription({ planName, until }: { planName: string; until: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    const onClose = () => { setError(""); };
    d?.addEventListener("close", onClose);
    return () => d?.removeEventListener("close", onClose);
  }, []);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/billing/cancel", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Couldn't cancel right now. Try again in a minute.");
      setDone(true);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="rounded-xl border border-white/[0.12] px-4 py-2 text-sm font-medium text-neutral-200 transition hover:border-red-400/50 hover:text-red-200"
      >
        Cancel subscription
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        className="m-auto w-[min(92vw,440px)] rounded-2xl border border-white/[0.1] bg-[#111318] p-0 text-neutral-200 backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="p-6">
          {done ? (
            <>
              <h2 id="cancel-title" className="text-lg font-semibold text-white">Subscription cancelled</h2>
              <p className="mt-2 text-sm leading-relaxed text-neutral-300">
                You keep {planName} until {until}. After that your account moves to Free and nothing more is charged.
                We&apos;ve sent the change to Razorpay; you&apos;ll get their confirmation email too.
              </p>
              <div className="mt-6 flex justify-end">
                <button type="button" onClick={() => dialog.current?.close()} className="rounded-xl bg-white/[0.08] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.14]">
                  Done
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 id="cancel-title" className="text-lg font-semibold text-white">Cancel {planName}?</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-300 marker:text-neutral-600">
                <li>You keep {planName} until <strong className="text-white">{until}</strong>, the end of the period you paid for.</li>
                <li>It won&apos;t renew and you won&apos;t be charged again.</li>
                <li>Then your account moves to Free. Your chats, memories and settings stay.</li>
                <li>Refunds follow the <a href="/refunds" className="text-orange-300 underline-offset-4 hover:underline">refund policy</a>; cancelling doesn&apos;t refund the current period by itself.</li>
              </ul>
              {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p>}
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => dialog.current?.close()} disabled={busy} className="rounded-xl px-4 py-2 text-sm font-medium text-neutral-300 hover:bg-white/[0.06] hover:text-white">
                  Keep {planName}
                </button>
                <button type="button" onClick={() => void confirm()} disabled={busy} className="rounded-xl bg-red-500/90 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-50">
                  {busy ? "Cancelling…" : "Yes, cancel"}
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
