"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

/** Give a user Pro or Ultra for a few months, or take a gift back. Posts to /api/admin/users/[id]/plan. */

const MONTHS = [1, 3, 6, 12];
const longDate = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export function GiftPlan({ id, who, gifted, paid, trial = false }: { id: string; who: string; gifted: boolean; paid: boolean; trial?: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan, setPlan] = useState<"pro" | "ultra">("pro");
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (paid) return <span className="text-xs text-neutral-600" title="Paid through Razorpay">Paid</span>;

  const send = async (method: "POST" | "DELETE") => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${id}/plan`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify({ plan, months }) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; until?: number };
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "That didn't work. Try again." });
        return;
      }
      setMsg({ ok: true, text: method === "POST" && data.until ? `Done. ${plan === "pro" ? "Pro" : "Ultra"} until ${longDate(data.until)}.` : "Gift removed. The account is on Free." });
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "No connection. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setMsg(null); dialog.current?.showModal(); }}
        className="rounded-lg border border-white/[0.1] px-2.5 py-1 text-xs font-medium text-sun-soft transition hover:border-sun/50"
      >
        {gifted ? "Gift…" : trial ? "Trial · Gift" : "Give plan"}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`gift-${id}`}
        className="m-auto w-[min(92vw,420px)] rounded-2xl border border-white/[0.1] bg-[#121115] p-6 text-left text-neutral-200 backdrop:bg-black/60"
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
      >
        <h2 id={`gift-${id}`} className="text-lg font-semibold text-white">Give a plan</h2>
        <p className="mt-1 text-sm text-neutral-400">to <span className="text-neutral-200">{who}</span>. Free for them: nothing is charged, nothing renews, and the account goes back to Free when it ends.</p>

        <fieldset className="mt-5">
          <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Plan</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["pro", "ultra"] as const).map((p) => (
              <label key={p} className={`cursor-pointer rounded-xl border px-3 py-2 text-sm ${plan === p ? "border-sun/60 bg-sun/10 text-white" : "border-white/[0.08] text-neutral-300 hover:border-white/20"}`}>
                <input type="radio" name={`plan-${id}`} value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
                {p === "pro" ? "Pro" : "Ultra"}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">For</legend>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {MONTHS.map((m) => (
              <label key={m} className={`cursor-pointer rounded-xl border px-2 py-2 text-center text-sm ${months === m ? "border-sun/60 bg-sun/10 text-white" : "border-white/[0.08] text-neutral-300 hover:border-white/20"}`}>
                <input type="radio" name={`months-${id}`} value={m} checked={months === m} onChange={() => setMonths(m)} className="sr-only" />
                {m} {m === 1 ? "month" : "months"}
              </label>
            ))}
          </div>
        </fieldset>
        {gifted && <p className="mt-3 text-xs text-neutral-500">Giving the same plan again adds the months to the end of the current gift.</p>}

        {msg && <p role="status" className={`mt-4 text-sm ${msg.ok ? "text-emerald-300" : "text-amber-200"}`}>{msg.text}</p>}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {gifted ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => { if (window.confirm(`Remove the gifted plan from ${who}? The account goes to Free right away.`)) void send("DELETE"); }}
              className="text-sm text-neutral-400 underline-offset-4 hover:text-red-300 hover:underline disabled:opacity-50"
            >
              Remove gift
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className="rounded-xl border border-white/[0.1] px-4 py-2 text-sm text-neutral-300 hover:bg-white/[0.05]">Close</button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void send("POST")}
              className="rounded-xl bg-[#f97316] px-4 py-2 text-sm font-semibold text-[#090a0d] transition hover:bg-[#fb923c] disabled:opacity-50"
            >
              {busy ? "Saving…" : `Give ${plan === "pro" ? "Pro" : "Ultra"}`}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
