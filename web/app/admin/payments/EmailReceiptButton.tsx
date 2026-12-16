"use client";

import { useState } from "react";

export function EmailReceiptButton({ receiptId, compact = false }: { receiptId: string; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function send() {
    setState("sending");
    setError("");
    try {
      const res = await fetch(`/api/admin/receipts/${encodeURIComponent(receiptId)}/send`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setState("error");
        setError(data.error || "Failed");
      } else {
        setState("sent");
      }
    } catch {
      setState("error");
      setError("Network error");
    }
  }

  const label =
    state === "sending" ? "Sending…" : state === "sent" ? "Sent ✓" : state === "error" ? (compact ? "Retry" : `Retry (${error})`) : compact ? "Email PDF" : "Email PDF receipt";

  return (
    <button
      type="button"
      onClick={() => void send()}
      disabled={state === "sending"}
      title={error || "Send numbered PDF receipt email"}
      className={
        compact
          ? `cursor-pointer text-xs ${state === "sent" ? "text-emerald-300" : state === "error" ? "text-rose-300" : "text-neutral-300 hover:text-white hover:underline"}`
          : "cursor-pointer rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-neutral-200 transition hover:bg-white/[0.06] disabled:opacity-50"
      }
    >
      {label}
    </button>
  );
}
