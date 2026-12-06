"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PIXEL_STEP, PIXEL_STEP_SM, PIXEL_SURFACE_STYLE, pixelFont } from "../../pixelBilling";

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
        className={`${pixelFont.className} bg-white/[0.05] px-4 py-3 text-[12px] tracking-[0.08em] text-neutral-300 ring-1 ring-inset ring-white/10 transition hover:bg-red-500/15 hover:text-red-200 hover:ring-red-400/50`}
        style={{ clipPath: PIXEL_STEP_SM }}
      >
        CANCEL SUBSCRIPTION
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        className="m-auto w-[min(92vw,440px)] bg-transparent p-0 text-neutral-200 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        <div className="relative p-[2px]">
          <div aria-hidden="true" className="absolute inset-0 bg-[#f97316]" style={{ clipPath: PIXEL_STEP }} />
          <div className="relative bg-[#09090b] p-6" style={PIXEL_SURFACE_STYLE}>
            {done ? (
              <>
                <h2 id="cancel-title" className={`${pixelFont.className} text-lg font-bold text-white`}>SUBSCRIPTION CANCELLED</h2>
                <p className="mt-2 text-sm leading-relaxed text-neutral-300">
                  You keep {planName} until {until}. After that your account moves to Free and nothing more is charged.
                  We&apos;ve sent the change to Razorpay; you&apos;ll get their confirmation email too.
                </p>
                <div className="mt-6 flex justify-end">
                  <button type="button" onClick={() => dialog.current?.close()} className={`${pixelFont.className} bg-white/[0.08] px-4 py-2 text-[12px] text-white hover:bg-white/[0.14]`} style={{ clipPath: PIXEL_STEP_SM }}>
                    DONE
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 id="cancel-title" className={`${pixelFont.className} text-lg font-bold text-white`}>CANCEL {planName.toUpperCase()}?</h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-300 marker:text-[#f97316]">
                  <li>You keep {planName} until <strong className="text-white">{until}</strong>, the end of the period you paid for.</li>
                  <li>It won&apos;t renew and you won&apos;t be charged again.</li>
                  <li>Then your account moves to Free. Your chats, memories and settings stay.</li>
                  <li>Refunds follow the <a href="/refunds" className="text-orange-300 underline-offset-4 hover:underline">refund policy</a>; cancelling doesn&apos;t refund the current period by itself.</li>
                </ul>
                {error && <p role="alert" className="mt-4 border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p>}
                <div className="mt-6 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => dialog.current?.close()} disabled={busy} className={`${pixelFont.className} px-4 py-2 text-[12px] text-neutral-300 hover:bg-white/[0.06] hover:text-white`} style={{ clipPath: PIXEL_STEP_SM }}>
                    KEEP {planName.toUpperCase()}
                  </button>
                  <button type="button" onClick={() => void confirm()} disabled={busy} className={`${pixelFont.className} bg-red-500/90 px-4 py-2 text-[12px] font-bold text-white transition hover:bg-red-500 disabled:opacity-50`} style={{ clipPath: PIXEL_STEP_SM }}>
                    {busy ? "CANCELLING…" : "YES, CANCEL"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
