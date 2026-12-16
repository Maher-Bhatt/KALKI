"use client";

import { useState } from "react";
import type { EmailPrefs } from "@/lib/emailPrefs";

export function EmailPrefsCard({ initial }: { initial: EmailPrefs }) {
  const [marketingOptIn, setMarketingOptIn] = useState(initial.marketingOptIn);
  const [reviewOptIn, setReviewOptIn] = useState(initial.reviewOptIn);
  const [needsBanner, setNeedsBanner] = useState(initial.needsBannerPrompt);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  async function save(nextMarketing: boolean, nextReview: boolean, source: string, dismissOnly = false) {
    setSaving(true);
    setStatus("");
    try {
      const res = await fetch("/api/email/prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          dismissOnly
            ? { dismissBanner: true }
            : { marketingOptIn: nextMarketing, reviewOptIn: nextReview, source },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; prefs?: EmailPrefs; error?: string };
      if (!res.ok || !data.prefs) {
        setStatus(data.error || "Could not update email preferences.");
      } else {
        setMarketingOptIn(data.prefs.marketingOptIn);
        setReviewOptIn(data.prefs.reviewOptIn);
        setNeedsBanner(data.prefs.needsBannerPrompt);
        setStatus(dismissOnly ? "" : "Email preferences saved.");
      }
    } catch {
      setStatus("Network error saving preferences.");
    } finally {
      setSaving(false);
    }
  }

  const suppressed = initial.bounced || initial.complained;

  return (
    <section aria-label="Email preferences" className="mt-6 rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-7">
      {needsBanner && !suppressed && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sun/35 bg-sun/[0.08] px-4 py-3">
          <p className="text-xs leading-relaxed text-neutral-200">
            Want occasional release notes (v2.5+ upgrades), theme drops, and optional feedback invites? Marketing emails stay <strong className="text-white">off by default</strong> until you opt in.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save(true, true, "banner")}
              className="cursor-pointer rounded-lg bg-sun px-3 py-1.5 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft disabled:opacity-50"
            >
              Yes, keep me posted
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save(marketingOptIn, reviewOptIn, "banner_dismissed", true)}
              className="cursor-pointer rounded-lg border border-white/15 px-3 py-1.5 text-xs text-neutral-300 hover:text-white disabled:opacity-50"
            >
              No thanks
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">Email preferences</p>
          <p className="mt-1 text-sm text-neutral-300">
            Payment receipts are always sent for billing clarity. Choose whether you want optional updates below.
          </p>
        </div>
        {suppressed && (
          <span className="rounded-full border border-rose-400/35 bg-rose-500/10 px-3 py-1 font-mono text-[11px] text-rose-200">
            Delivery paused ({initial.complained ? "unsubscribed via spam report" : "hard bounce"})
          </span>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.07] bg-black/25 px-4 py-3">
          <input
            type="checkbox"
            checked={marketingOptIn}
            disabled={saving || suppressed}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#f0a24f]"
          />
          <div>
            <span className="block text-sm font-medium text-neutral-100">Release notes, new themes &amp; member offers</span>
            <span className="block text-xs text-neutral-400">Major desktop releases, marketplace packs, and seasonal offers (one-click unsubscribe in every mail).</span>
          </div>
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.07] bg-black/25 px-4 py-3">
          <input
            type="checkbox"
            checked={reviewOptIn}
            disabled={saving || suppressed}
            onChange={(e) => setReviewOptIn(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#f0a24f]"
          />
          <div>
            <span className="block text-sm font-medium text-neutral-100">Product feedback &amp; review invitations</span>
            <span className="block text-xs text-neutral-400">Occasional honest ask (at most once every 90 days) after using KALKI.</span>
          </div>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={saving || suppressed}
          onClick={() => void save(marketingOptIn, reviewOptIn, "account")}
          className="cursor-pointer rounded-xl border border-white/[0.14] bg-white/[0.04] px-4 py-2 text-xs font-medium text-neutral-100 transition hover:border-sun/40 hover:text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save preferences"}
        </button>
        {status && <span role="status" className="text-xs text-sun-soft">{status}</span>}
      </div>
    </section>
  );
}
