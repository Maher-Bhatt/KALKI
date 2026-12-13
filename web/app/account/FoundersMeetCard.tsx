"use client";

import { useState, type FormEvent } from "react";

export interface FounderMemberView {
  memberNumber: number;
  meetStatus: "pending" | "requested" | "scheduled" | "completed";
  userNote: string;
  meetUrl: string;
  bookingUrl: string;
}

const STATUS_LABELS: Record<FounderMemberView["meetStatus"], string> = {
  pending: "Awaiting your slot",
  requested: "Slot requested",
  scheduled: "Meet scheduled",
  completed: "Completed",
};

export function FoundersMeetCard({ initial }: { initial: FounderMemberView }) {
  const [member, setMember] = useState(initial);
  const [note, setNote] = useState(initial.userNote);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const r = await fetch("/api/account/founders-meet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      const data = (await r.json().catch(() => ({}))) as { member?: FounderMemberView; error?: string };
      if (!r.ok || !data.member) {
        setError(data.error || "Could not save right now.");
      } else {
        setMember(data.member);
        setSaved(true);
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setBusy(false);
    }
  }

  const link = member.meetUrl || member.bookingUrl;

  return (
    <section
      aria-label="Founders Circle 1-on-1 Meet"
      className="mt-6 rounded-3xl border border-sun/35 bg-gradient-to-br from-sun/[0.11] via-sun/[0.03] to-transparent p-6 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">
            Founders Circle · Member #{member.memberNumber} of 100
          </p>
          <h2 className="mt-1.5 text-xl font-semibold text-white">
            1-on-1 Online Meet with Maher Bhatt
          </h2>
        </div>
        <span className="rounded-full border border-sun/35 bg-sun/15 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-sun-soft">
          {STATUS_LABELS[member.meetStatus]}
        </span>
      </div>

      <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-neutral-300">
        Thank you for being among the first 100 paid supporters of KALKI. Share your preferred time window (with timezone) or Discord/WhatsApp handle below so we can set up your 1-on-1 call, discuss your setup, and prioritize your feedback.
      </p>

      {link && (
        <div className="mt-4">
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="kl-press inline-flex items-center gap-2 rounded-xl bg-sun px-4 py-2.5 text-sm font-semibold text-[#1a0f04] shadow-[0_10px_28px_-10px_rgba(240,162,79,0.65)] transition hover:bg-sun-soft"
          >
            {member.meetUrl ? "Open your Meet link" : "Pick a slot with Maher"} →
          </a>
        </div>
      )}

      <form onSubmit={(e) => void submit(e)} className="mt-5 flex flex-col gap-3 sm:flex-row">
        <label htmlFor="founder-meet-note" className="sr-only">
          Preferred time, timezone, or contact handle
        </label>
        <input
          id="founder-meet-note"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          placeholder="e.g. Weekdays after 7 PM IST · Discord: @username"
          className="flex-1 rounded-xl border border-white/[0.12] bg-black/40 px-4 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-sun/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || note.trim().length < 3}
          className="kl-press rounded-xl border border-sun/40 bg-white/[0.06] px-5 py-2.5 text-sm font-semibold text-white transition hover:border-sun hover:bg-sun/15 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? "Saving…" : member.userNote ? "Update request" : "Request meet"}
        </button>
      </form>

      {saved && <p role="status" className="mt-2.5 text-xs text-emerald-300">Saved! Your founder meet preference is queued for Maher.</p>}
      {error && <p role="alert" className="mt-2.5 text-xs text-red-300">{error}</p>}
    </section>
  );
}
