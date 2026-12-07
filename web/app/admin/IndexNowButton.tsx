"use client";

import { useState } from "react";

/** Triggers `/api/admin/indexnow` to notify Bing/IndexNow search engines after site updates. */
export function IndexNowButton({ configured }: { configured: boolean }) {
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);

  if (!configured) {
    return (
      <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-neutral-600">
        IndexNow: unset (add KALKI_INDEXNOW_KEY)
      </span>
    );
  }

  const submit = async () => {
    setBusy(true);
    setStatus("");
    try {
      const r = await fetch("/api/admin/indexnow", { method: "POST" });
      const data = (await r.json().catch(() => ({}))) as { ok?: boolean; submitted?: number; error?: string };
      setStatus(r.ok && data.ok ? `Pinged ${data.submitted ?? 0} URLs` : data.error || `HTTP ${r.status}`);
    } catch {
      setStatus("Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy}
        className="kl-press rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-neutral-300 transition hover:border-sun/40 hover:text-sun-soft disabled:opacity-50"
      >
        {busy ? "Submitting…" : "Ping IndexNow"}
      </button>
      {status && <span className="font-mono text-[10.5px] text-sun-soft">{status}</span>}
    </span>
  );
}
