"use client";

import { accountName } from "@/lib/desktopChannel";
import Image from "next/image";
import { useState } from "react";
import type { AdminOverviewData } from "@/lib/adminOverview";
import { BarChart } from "./BarChart";
import { perDay, RankBars, SERIES, ShareBar, tallyBy } from "./Charts";

const CATEGORY_LABEL: Record<string, string> = { voice: "Voice", music: "Music", notch_pet: "Notch & pet", ai: "AI answers", crash: "Crash", ui: "Look & layout" };

type Tab = "bugs" | "users" | "leaderboard";

const STATUS_STYLES: Record<string, string> = {
  submitted: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  reviewing: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  fixed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  wontfix: "bg-neutral-500/15 text-neutral-400 border-neutral-500/30",
};

const SEVERITY_STYLES: Record<string, string> = {
  critical: "bg-rose-500/15 text-rose-300",
  high: "bg-sun/15 text-sun-soft",
  medium: "bg-amber-500/15 text-amber-200",
  low: "bg-neutral-500/15 text-neutral-300",
};

function fmtDate(ms: number): string {
  if (!ms) return "—";
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return "—";
  }
}

export function AdminClient({ initial, adminEmail }: { initial: AdminOverviewData; adminEmail: string }) {
  const [data, setData] = useState<AdminOverviewData>(initial);
  const [tab, setTab] = useState<Tab>("bugs");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [zoomShot, setZoomShot] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const reload = async () => {
    setRefreshing(true);
    try {
      const r = await fetch("/api/admin/overview", { cache: "no-store" });
      if (r.ok) {
        const json = await r.json();
        if (json?.ok) setData(json as AdminOverviewData);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const setBugStatus = async (id: string, nextStatus: string) => {
    setSavingId(id);
    try {
      const r = await fetch(`/api/admin/bugs/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (r.ok) {
        setData((prev) => {
          const reports = prev.reports.map((rep) => (rep.id === id ? { ...rep, status: nextStatus } : rep));
          return {
            ...prev,
            reports,
            stats: {
              ...prev.stats,
              openBugs: reports.filter((x) => x.status === "submitted" || x.status === "reviewing").length,
              fixedBugs: reports.filter((x) => x.status === "fixed").length,
            },
          };
        });
      }
    } finally {
      setSavingId(null);
    }
  };

  const directory = new Map(data.users.map(u => [u.userId, u]));
  function adminName(id: string, saved: string, email: string) {
    const profile = directory.get(id);
    return accountName(profile?.preferredName, saved, profile?.displayName, email?.split("@")[0]) || id;
  }

  const filteredReports = data.reports.filter((r) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (!q) return true;
    return [r.title, r.description, adminName(r.userId, r.userName, r.userEmail), r.userName, r.userEmail, r.category, r.severity, r.appVersion]
      .some((v) => v.toLowerCase().includes(q));
  });

  const filteredUsers = data.users.filter((u) => {
    if (!q) return true;
    return [u.displayName, u.preferredName, u.email, u.foundVia, u.workMode, u.persona, u.language]
      .some((v) => v.toLowerCase().includes(q));
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10 text-neutral-200">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber-300/80">Founder Admin Console</p>
          <h1 className="mt-1 text-2xl font-semibold text-white">Bug reports and onboarding answers</h1>
          <p className="mt-1 text-xs text-neutral-400">Signed in as {adminEmail || "Administrator"}</p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void reload()}
          className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-neutral-200 hover:bg-white/10 disabled:opacity-50"
        >
          {refreshing ? "Refreshing…" : "Refresh Data"}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Profiles", value: data.stats.totalUsers },
          { label: "Onboarded", value: data.stats.onboardedUsers },
          { label: "Bug Reports", value: data.stats.totalBugs },
          { label: "Open Bugs", value: data.stats.openBugs },
          { label: "Contributor points", value: data.stats.totalBetaPoints },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">{card.label}</div>
            <div className="mt-1 text-2xl font-semibold text-white">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Bugs over time and where they come from; how testers found KALKI and what they use it for. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <BarChart title="Bug reports per day (30 days)" points={perDay(data.reports.map((r) => r.createdAt))} />
        <ShareBar title="Bug reports by status" unit="reports" parts={[
          { label: "Open", value: data.reports.filter((r) => r.status === "submitted" || r.status === "reviewing").length, color: SERIES.coral },
          { label: "Fixed", value: data.reports.filter((r) => r.status === "fixed").length, color: SERIES.sage },
          { label: "Won't fix", value: data.reports.filter((r) => r.status === "wontfix").length, color: SERIES.rest },
        ]} />
        <RankBars title="Bug reports by area" items={tallyBy(data.reports, (r) => CATEGORY_LABEL[r.category] ?? r.category)} />
        <RankBars title="Bug reports by severity" items={["critical", "high", "medium", "low"].map((sev) => ({ label: sev[0].toUpperCase() + sev.slice(1), value: data.reports.filter((r) => r.severity === sev).length }))} color={SERIES.coral} />
        <RankBars title="How testers found KALKI" items={data.stats.foundViaBreakdown.map((i) => ({ label: i.label, value: i.count }))} empty="No onboarding answers synced yet." />
        <RankBars title="Primary PC use cases" items={data.stats.workModeBreakdown.map((i) => ({ label: i.label, value: i.count }))} empty="No onboarding answers synced yet." />
      </div>

      {/* Tabs + Search */}
      <div className="mt-6 flex flex-wrap items-center gap-3 border-b border-white/10 pb-3">
        {([
          ["bugs", `Bug Reports (${data.reports.length})`],
          ["users", `Onboarding & Users (${data.users.length})`],
          ["leaderboard", `Contributor points (${data.leaderboard.length})`],
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
              tab === id ? "bg-[#efe3cf] text-[#141210]" : "bg-white/5 text-neutral-300 hover:bg-white/10"
            }`}
          >
            {label}
          </button>
        ))}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {tab === "bugs" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter bug status"
              className="rounded-xl border border-white/15 bg-[#121216] px-3 py-1.5 text-xs text-neutral-200 outline-none"
            >
              <option value="all">All statuses</option>
              <option value="submitted">Submitted</option>
              <option value="reviewing">Reviewing</option>
              <option value="fixed">Fixed</option>
              <option value="wontfix">Won&apos;t fix</option>
            </select>
          )}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search user, email, bug, source…"
            className="w-64 rounded-xl border border-white/15 bg-[#121216] px-3 py-1.5 text-xs text-neutral-200 placeholder:text-neutral-500 outline-none focus:border-amber-400/50"
          />
        </div>
      </div>

      {/* Tab Content */}
      <div className="mt-5">
        {tab === "bugs" && (
          <div className="space-y-4">
            {filteredReports.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm text-neutral-400">
                No bug reports match the current filter.
              </div>
            ) : filteredReports.map((r) => (
              <article key={r.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${SEVERITY_STYLES[r.severity] || SEVERITY_STYLES.medium}`}>
                        {r.severity}
                      </span>
                      <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[10px] text-neutral-300">
                        {r.category}
                      </span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                        +{r.pointsAwarded} pts
                      </span>
                      <span className="font-mono text-[10.5px] text-neutral-500">{r.id}</span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-white">{r.title}</h2>
                    <p className="mt-1 text-xs text-neutral-400">
                      Reported by <strong className="text-neutral-200">{adminName(r.userId, r.userName, r.userEmail)}</strong> ({r.userEmail || r.userId}) · {fmtDate(r.createdAt)} · {r.appVersion || "v2"} · {r.osInfo || "Platform unreported"}
                    </p>
                  </div>
                  <select
                    value={r.status}
                    disabled={savingId === r.id}
                    onChange={(e) => void setBugStatus(r.id, e.target.value)}
                    aria-label={`Status for ${r.title}`}
                    className={`rounded-xl border px-3 py-1.5 font-mono text-xs outline-none ${STATUS_STYLES[r.status] || STATUS_STYLES.submitted}`}
                  >
                    <option value="submitted">submitted</option>
                    <option value="reviewing">reviewing</option>
                    <option value="fixed">fixed</option>
                    <option value="wontfix">wontfix</option>
                  </select>
                </div>

                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-neutral-200">{r.description}</p>

                {r.steps && (
                  <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">Steps to reproduce</div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-neutral-300">{r.steps}</p>
                  </div>
                )}

                {r.screenshots.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                      Screenshots ({r.screenshots.length}) — click to zoom
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {r.screenshots.map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setZoomShot(src)}
                          className="overflow-hidden rounded-xl border border-white/15 bg-black/40 transition hover:border-amber-400/60"
                        >
                          <Image
                            src={src}
                            alt={`Bug screenshot ${idx + 1}`}
                            width={208}
                            height={128}
                            unoptimized
                            className="h-32 w-52 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {Object.keys(r.diagnostics).length > 0 && (
                  <details className="mt-3 text-xs text-neutral-400">
                    <summary className="cursor-pointer hover:text-neutral-200">Diagnostics payload</summary>
                    <pre className="mt-2 overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-[11px] text-neutral-300">
                      {JSON.stringify(r.diagnostics, null, 2)}
                    </pre>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}

        {tab === "users" && (
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 font-mono text-[10.5px] uppercase tracking-wider text-neutral-400">
                  <th className="px-4 py-3">User / Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Found Via</th>
                  <th className="px-4 py-3">Use Case</th>
                  <th className="px-4 py-3">Lang / Persona</th>
                  <th className="px-4 py-3">Voice / Plan</th>
                  <th className="px-4 py-3">App / Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredUsers.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">No users synced yet.</td></tr>
                ) : filteredUsers.map((u) => (
                  <tr key={u.userId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-medium text-white">
                      {adminName(u.userId, u.displayName, u.email)}
                      <div className="font-mono text-[10px] text-neutral-500">{u.onboarded ? "Onboarded" : "Pending setup"}</div>
                    </td>
                    <td className="px-4 py-3 text-neutral-300">{u.email || u.userId}</td>
                    <td className="px-4 py-3 text-neutral-200">{u.foundVia || "—"}</td>
                    <td className="px-4 py-3 text-neutral-200">{u.workMode || "—"}</td>
                    <td className="px-4 py-3 text-neutral-300">
                      {u.language || "en-IN"} · <span className="text-amber-300">{u.persona || "buddy"}</span>
                    </td>
                    <td className="px-4 py-3 text-neutral-300">
                      {u.ttsVoice} · <span className="uppercase text-[10px]">{u.plan}</span>
                    </td>
                    <td className="px-4 py-3 text-neutral-400">
                      {u.appVersion || "—"}
                      <div className="text-[10px]">{fmtDate(u.updatedAt)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "leaderboard" && (
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 font-mono text-[10.5px] uppercase tracking-wider text-neutral-400">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Tester</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">Reports</th>
                  <th className="px-4 py-3">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.leaderboard.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-400">No contributor points yet.</td></tr>
                ) : data.leaderboard.map((acc, idx) => (
                  <tr key={acc.userId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono text-neutral-400">#{idx + 1}</td>
                    <td className="px-4 py-3 font-medium text-white">{adminName(acc.userId, acc.displayName, acc.email)}</td>
                    <td className="px-4 py-3 text-neutral-300">{acc.email || acc.userId}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10.5px] text-amber-300">{acc.tier}</span>
                    </td>
                    <td className="px-4 py-3 text-neutral-300">{acc.reportsCount}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-white">{acc.totalPoints} pts</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {zoomShot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
          onClick={() => setZoomShot(null)}
        >
          <Image
            src={zoomShot}
            alt="Full bug screenshot"
            width={1600}
            height={900}
            unoptimized
            className="max-h-[90vh] max-w-[92vw] w-auto h-auto rounded-2xl border border-white/20 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
