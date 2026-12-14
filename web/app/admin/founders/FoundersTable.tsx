"use client";

import { useState } from "react";
import type { FounderMeetStatus, FounderMember } from "@/lib/billing/founders";

export function FoundersTable({ initial }: { initial: FounderMember[] }) {
  const [rows, setRows] = useState(initial);
  const [urls, setUrls] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.map((r) => [r.userId, r.meetUrl])),
  );
  const [statuses, setStatuses] = useState<Record<string, FounderMeetStatus>>(() =>
    Object.fromEntries(initial.map((r) => [r.userId, r.meetStatus])),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  async function save(userId: string) {
    setBusyId(userId);
    setMsg("");
    try {
      const res = await fetch(`/api/admin/founders/${userId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meetStatus: statuses[userId],
          meetUrl: urls[userId] ?? "",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { member?: FounderMember; error?: string };
      if (!res.ok || !data.member) {
        setMsg(data.error || "Could not update member.");
      } else {
        setRows((prev) => prev.map((r) => (r.userId === userId ? data.member! : r)));
        setMsg(`Saved #${data.member.memberNumber} (${data.member.email || data.member.userId}).`);
      }
    } catch {
      setMsg("Network error saving.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {msg && <p role="status" className="rounded-xl border border-sun/30 bg-sun/10 px-4 py-2 text-sm text-sun-soft">{msg}</p>}
      <div className="kl-card overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-white/[0.08] font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">User note / timezone</th>
              <th className="px-4 py-3">Meet status &amp; link</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                  No paid Founders Circle members yet. The first 100 verified Razorpay subscribers appear here automatically.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.userId} className="align-top">
                <td className="px-4 py-3 font-mono font-semibold text-sun">#{r.memberNumber}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-white">{r.displayName || "KALKI member"}</div>
                  <div className="text-xs text-neutral-400">{r.email || r.userId}</div>
                </td>
                <td className="px-4 py-3 text-neutral-200 capitalize">
                  {r.plan} · {r.period}
                </td>
                <td className="max-w-xs px-4 py-3 text-xs text-neutral-300">
                  {r.userNote || <span className="text-neutral-500">No note submitted yet</span>}
                </td>
                <td className="px-4 py-3 space-y-2">
                  <select
                    aria-label={`Meet status for #${r.memberNumber}`}
                    value={statuses[r.userId] ?? r.meetStatus}
                    onChange={(e) => setStatuses((s) => ({ ...s, [r.userId]: e.target.value as FounderMeetStatus }))}
                    className="rounded-lg border border-white/[0.12] bg-black/50 px-2.5 py-1 text-xs text-white"
                  >
                    <option value="pending">pending</option>
                    <option value="requested">requested</option>
                    <option value="scheduled">scheduled</option>
                    <option value="completed">completed</option>
                  </select>
                  <input
                    type="url"
                    aria-label={`Meet URL for #${r.memberNumber}`}
                    placeholder="https://meet.google.com/..."
                    value={urls[r.userId] ?? ""}
                    onChange={(e) => setUrls((u) => ({ ...u, [r.userId]: e.target.value }))}
                    className="block w-56 rounded-lg border border-white/[0.12] bg-black/50 px-2.5 py-1 text-xs text-white placeholder:text-neutral-500"
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    disabled={busyId === r.userId}
                    onClick={() => void save(r.userId)}
                    className="rounded-lg bg-sun/15 px-3 py-1.5 text-xs font-semibold text-sun-soft ring-1 ring-inset ring-sun/40 hover:bg-sun/25 disabled:opacity-45"
                  >
                    {busyId === r.userId ? "Saving…" : "Save"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
