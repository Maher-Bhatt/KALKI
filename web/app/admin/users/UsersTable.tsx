"use client";

import Link from "next/link";
import { channelLabels, type DesktopChannel } from "@/lib/desktopChannel";
import { csvCell } from "@/lib/adminPolicy";
import { useMemo, useState } from "react";
import { PlanBadge } from "../PlanBadge";
import { GiftPlan } from "./GiftPlan";

export interface UserRow {
  channel: DesktopChannel;
  version: string;
  seen: number | null;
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

export function UsersTable({ rows, reportsAvailable }: { rows: UserRow[]; reportsAvailable: boolean }) {
  const [channel, setChannel] = useState<DesktopChannel | "all">("all");
  const [segment, setSegment] = useState<Segment>("all");
  const [q, setQ] = useState("");
  const search = q.trim().toLowerCase();
  const { shown, counts, channels } = useMemo(() => {
    const counts: Record<Segment, number> = { all: 0, paid: 0, cancelling: 0, trial: 0, gift: 0, free: 0, lapsed: 0 };
    const channels = new Map<DesktopChannel | "all", number>();
    const shown: UserRow[] = [];
    for (const row of rows) {
      if (search && ![row.email, row.name, row.id].some(value => value.toLowerCase().includes(search))) continue;
      const inChannel = channel === "all" || row.channel === channel;
      const inSegment = segment === "all" || row.state === segment;
      if (inSegment) {
        channels.set("all", (channels.get("all") ?? 0) + 1);
        channels.set(row.channel, (channels.get(row.channel) ?? 0) + 1);
      }
      if (inChannel) {
        counts.all++;
        counts[row.state]++;
        if (inSegment) shown.push(row);
      }
    }
    return { shown, counts, channels };
  }, [rows, channel, segment, search]);

  const exportCsv = () => {
    const head = ["id", "email", "name", "last_desktop", "app_version", "desktop_seen", "plan", "status", "period", "paid_until", "signed_up", "last_sign_in", "last_active_day", "messages_30d", "voice_30d"];
    const lines = shown.map((r) => [r.id, r.email, r.name, reportsAvailable ? channelLabels[r.channel] : "", r.version, r.seen ? new Date(r.seen).toISOString() : "", r.plan, r.state, r.period ?? "", r.until ? new Date(r.until).toISOString() : "", new Date(r.createdAt).toISOString(), r.lastSignInAt ? new Date(r.lastSignInAt).toISOString() : "", r.lastActiveDay, r.messages30, r.voice30]
      .map(csvCell).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kalki-users-${channel}-${segment}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      {reportsAvailable && <section className="rounded-2xl border border-white/10 bg-white/[.02] p-5">
        <h2 className="font-semibold text-white">Last desktop used</h2>
        <p className="mt-1 text-sm text-neutral-300">One entry per account, based on its latest signed-in desktop report. Older releases did not identify the installer reliably.</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {(["all", ...Object.keys(channelLabels)] as (DesktopChannel | "all")[]).map(key =>
            <button key={key} type="button" aria-pressed={channel === key} onClick={() => setChannel(key)}
              className="rounded-xl border border-white/10 p-3 text-left text-neutral-200 hover:bg-white/5 aria-pressed:border-amber-200/60 aria-pressed:bg-amber-200/10 aria-pressed:text-amber-100">
              <span className="block text-xs">{key === "all" ? "All accounts" : channelLabels[key]}</span>
              <strong className="mt-2 block text-2xl tabular-nums">{channels.get(key) ?? 0}</strong>
            </button>)}
        </div>
      </section>}
      {segment === "lapsed" && <aside className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/25 bg-amber-100/5 p-4">
        <div><strong>Ask why they left</strong><p className="mt-1 text-sm text-neutral-300">The campaign covers all eligible, opted-in lapsed accounts, regardless of table filters. Review recipients before sending.</p></div>
        <Link className="rounded-lg bg-amber-100 px-4 py-3 font-semibold text-black" href="/admin/email?audience=lapsed">Prepare feedback email →</Link>
      </aside>}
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
        <div className="flex w-full min-w-0 gap-2 sm:w-auto">
          <label className="sr-only" htmlFor="user-search">Search users</label>
          <input
            id="user-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search email, name or id"
            className="min-w-0 flex-1 sm:w-64 rounded-lg border border-white/[0.08] bg-black/30 px-3 py-1.5 text-sm text-white placeholder:text-neutral-600 focus:border-sun/50 focus:outline-none"
          />
          <button type="button" onClick={exportCsv} disabled={!shown.length} className="shrink-0 disabled:opacity-50 rounded-lg border border-white/[0.08] px-3 py-1.5 text-sm text-neutral-300 hover:bg-white/[0.05]">
            Export CSV
          </button>
        </div>
      </div>

      <p role="status" className="text-sm text-neutral-300">{shown.length} of {rows.length} accounts match. Counts reflect your other filters.</p>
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
                  <span className="block text-xs text-neutral-300">{r.email}</span>
                  {reportsAvailable && <span className="mt-1 block text-xs text-amber-100/80">{channelLabels[r.channel]}{r.version && " · v" + r.version}{r.seen && " · " + date(r.seen)}</span>}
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
