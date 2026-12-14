"use client";

import { csvCell } from "@/lib/adminPolicy";
import { useMemo, useState } from "react";
import { PlanBadge } from "../PlanBadge";
import { GiftPlan } from "./GiftPlan";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  plan: "free" | "pro" | "ultra";
  state: "paid" | "cancelling" | "gift" | "trial" | "free" | "lapsed";
  period: "monthly" | "yearly" | null;
  until: number | null;
  createdAt: number;
  lastSignInAt: number;
  lastActiveDay: string;
  messages30: number | null;
  voice30: number | null;
}

const SEGMENTS = [
  { id: "all", label: "All" },
  { id: "paid", label: "Paying" },
  { id: "cancelling", label: "Cancelling" },
  { id: "trial", label: "Trial" },
  { id: "gift", label: "Gifted" },
  { id: "free", label: "Free" },
  { id: "lapsed", label: "Lapsed" },
] as const;
type Segment = (typeof SEGMENTS)[number]["id"];

const STATE_TEXT: Record<UserRow["state"], string> = { paid: "Renewing", cancelling: "Cancelling", trial: "Trial", gift: "Gift", free: "Free", lapsed: "Lapsed" };
const date = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

export function UsersTable({ rows }: { rows: UserRow[] }) {
  const [segment, setSegment] = useState<Segment>("all");
  const [q, setQ] = useState("");
  const counts = useMemo(() => {
    const c: Record<Segment, number> = { all: rows.length, paid: 0, cancelling: 0, trial: 0, gift: 0, free: 0, lapsed: 0 };
    for (const r of rows) c[r.state] += 1;
    return c;
  }, [rows]);
  const shown = rows.filter((r) => {
    if (segment !== "all" && r.state !== segment) return false;
    const s = q.trim().toLowerCase();
    return !s || r.email.toLowerCase().includes(s) || r.name.toLowerCase().includes(s) || r.id.toLowerCase().includes(s);
  });

  const exportCsv = () => {
    const head = ["id", "email", "name", "plan", "status", "period", "paid_until", "signed_up", "last_sign_in", "last_active_day", "messages_30d", "voice_30d"];
    const lines = shown.map((r) => [r.id, r.email, r.name, r.plan, r.state, r.period ?? "", r.until ? new Date(r.until).toISOString() : "", new Date(r.createdAt).toISOString(), r.lastSignInAt ? new Date(r.lastSignInAt).toISOString() : "", r.lastActiveDay, r.messages30, r.voice30]
      .map(csvCell).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kalki-users-${segment}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter users" className="flex flex-wrap gap-1 rounded-xl bg-white/[0.03] p-1">
          {SEGMENTS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={segment === s.id}
              onClick={() => setSegment(s.id)}
              className={`rounded-lg px-3 py-1.5 text-sm ${segment === s.id ? "bg-white/[0.09] text-white" : "text-neutral-400 hover:text-white"}`}
            >
              {s.label} <span className="ml-1 tabular-nums text-neutral-500">{counts[s.id]}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="user-search">Search users</label>
          <input
            id="user-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search email, name or id"
            className="w-64 rounded-lg border border-white/[0.08] bg-black/30 px-3 py-1.5 text-sm text-white placeholder:text-neutral-600 focus:border-sun/50 focus:outline-none"
          />
          <button type="button" onClick={exportCsv} className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-sm text-neutral-300 hover:bg-white/[0.05]">
            Export CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/[0.07]">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="bg-white/[0.03] text-left text-[11px] uppercase tracking-[0.12em] text-neutral-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">User</th>
              <th scope="col" className="px-4 py-3 font-medium">Plan</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium">Active until</th>
              <th scope="col" className="px-4 py-3 font-medium">Signed up</th>
              <th scope="col" className="px-4 py-3 font-medium">Last active</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Messages · 30d</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Voice · 30d</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3">
                  <span className="block text-neutral-200">{r.name || "—"}</span>
                  <span className="block text-xs text-neutral-500">{r.email}</span>
                </td>
                <td className="px-4 py-3"><PlanBadge plan={r.plan} />{r.period && <span className="ml-1.5 text-xs text-neutral-500">{r.period}</span>}</td>
                <td className="px-4 py-3 text-neutral-300">{STATE_TEXT[r.state]}</td>
                <td className="px-4 py-3 text-neutral-400">{date(r.until)}</td>
                <td className="px-4 py-3 text-neutral-400">{date(r.createdAt)}</td>
                <td className="px-4 py-3 text-neutral-400">{r.lastActiveDay || (r.lastSignInAt ? `Signed in ${date(r.lastSignInAt)}` : "—")}</td>
                <td className="px-4 py-3 text-right tabular-nums text-neutral-300">{r.messages30?.toLocaleString("en-IN") ?? "Unavailable"}</td>
                <td className="px-4 py-3 text-right tabular-nums text-neutral-300">{r.voice30?.toLocaleString("en-IN") ?? "Unavailable"}</td>
                <td className="px-4 py-3 text-right">
                  <GiftPlan id={r.id} who={r.name || r.email || r.id} gifted={r.state === "gift"} paid={r.state === "paid" || r.state === "cancelling"} trial={r.state === "trial"} />
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">No users match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
