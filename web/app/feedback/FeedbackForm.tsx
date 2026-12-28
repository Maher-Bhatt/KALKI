"use client";

import { useState, useSyncExternalStore } from "react";
import { invitePattern, reasons } from "@/lib/feedback";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export default function FeedbackForm() {
  const invite = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "");
  const preview = !invitePattern.test(invite);
  const [state, setState] = useState<"idle"|"saving"|"done"|"expired"|"failed">("idle");
  if (state === "done") return <p className="mt-8 rounded-xl bg-emerald-200/10 p-5 text-emerald-100" role="status">Thank you. Your feedback has been saved.</p>;
  return <form className="mt-8 space-y-6" onSubmit={async event => {
    event.preventDefault();
    if (preview || state === "saving") return;
    const values = new FormData(event.currentTarget);
    setState("saving");
    try {
      const res = await fetch("/api/feedback", { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite, reason: values.get("reason"), note: values.get("note") }) });
      setState(res.ok ? "done" : res.status === 410 ? "expired" : "failed");
    } catch { setState("failed"); }
  }}>
    <fieldset><legend className="mb-3 text-sm text-neutral-300">Choose the main reason</legend>
      <div className="grid gap-2 sm:grid-cols-2">{Object.entries(reasons).map(([key, label]) =>
        <label key={key} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 p-4 text-sm has-checked:border-amber-200 has-checked:bg-amber-100/10">
          <input className="accent-amber-300" type="radio" name="reason" value={key} required />{label}
        </label>)}</div>
    </fieldset>
    <label className="block">What could we change? <span className="text-neutral-400">(optional)</span>
      <textarea name="note" rows={4} maxLength={1000} className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-4" />
    </label>
    <p className="text-sm text-neutral-300">Only KALKI administrators can read your response. It is linked to your invitation. Please leave out passwords and personal details.</p>
    {preview && <p role="status">Preview only. Use the personal link in your feedback email to submit.</p>}
    {state === "failed" && <p role="alert">Unable to save your response. Please try again shortly.</p>}
    {state === "expired" && <p role="alert">This invitation has expired or has already been used.</p>}
    <button type="submit" disabled={preview || state === "saving" || state === "expired"} className="rounded-xl bg-amber-100 px-6 py-3 font-semibold text-black disabled:opacity-50">
      {state === "saving" ? "Saving…" : "Send feedback"}
    </button>
  </form>;
}
