"use client";

import Link from "next/link";
import { useState } from "react";

const SCOPE_LABELS: Record<string, string> = {
  all: "product updates, offers, and review invitations",
  marketing: "product updates, release notes, and offers",
  review: "review invitations",
};

export function UnsubscribeClient(props: {
  token: string;
  valid: boolean;
  maskedEmail: string;
  scope: "all" | "marketing" | "review";
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/email/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: props.token }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not unsubscribe right now.");
      } else {
        setDone(true);
      }
    } catch {
      setError("Network error while updating preferences.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center px-6 py-16">
      <div className="kl-panel w-full rounded-3xl p-7 sm:p-9">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sun">Email Preferences</p>
        {!props.valid ? (
          <>
            <h1 className="kl-display mt-2 text-3xl text-white">Link invalid or expired</h1>
            <p className="mt-3 text-sm leading-relaxed text-neutral-300">
              This unsubscribe link is missing or could not be verified. Sign in to your account to manage email preferences directly.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/account" className="rounded-xl bg-sun px-5 py-2.5 text-sm font-semibold text-[#1a0f04] hover:bg-sun-soft">
                Open Account Preferences
              </Link>
              <Link href="/support" className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-neutral-300 hover:text-white">
                Contact Support
              </Link>
            </div>
          </>
        ) : done ? (
          <>
            <h1 className="kl-display mt-2 text-3xl text-white">You are unsubscribed</h1>
            <p className="mt-3 text-sm leading-relaxed text-neutral-300">
              {props.maskedEmail} will no longer receive {SCOPE_LABELS[props.scope] || "non-essential emails"} from KALKI. Essential payment receipts will still arrive when a charge happens.
            </p>
            <div className="mt-6">
              <Link href="/account" className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-neutral-200 hover:text-white">
                Manage preferences in Account →
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="kl-display mt-2 text-3xl text-white">Unsubscribe from KALKI emails</h1>
            <p className="mt-3 text-sm leading-relaxed text-neutral-300">
              Confirm below to stop <strong className="text-white">{SCOPE_LABELS[props.scope] || "promotional emails"}</strong> for{" "}
              <span className="font-mono text-neutral-100">{props.maskedEmail}</span>.
            </p>
            {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void confirm()}
                disabled={busy}
                className="cursor-pointer rounded-xl bg-sun px-5 py-2.5 text-sm font-semibold text-[#1a0f04] transition hover:bg-sun-soft disabled:opacity-50"
              >
                {busy ? "Updating…" : "Confirm Unsubscribe"}
              </button>
              <Link href="/account" className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-neutral-300 hover:text-white">
                Manage settings instead
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
