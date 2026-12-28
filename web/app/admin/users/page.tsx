import { Suspense } from "react";
import { accountName } from "@/lib/desktopChannel";
import { adminDesktopReports } from "@/lib/userDirectory";
import { loadUserMetrics } from "@/lib/adminMetrics";
import { AdminGate } from "../AdminGate";
import { UsersTable, type UserRow } from "./UsersTable";
import { BarChart } from "../BarChart";
import { LineChart, RankBars, SERIES, ShareBar } from "../Charts";

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const m = await loadUserMetrics();
          if (!m.available.users) return <p role="status">The users report is unavailable. Try again later.</p>;
          const reports = await adminDesktopReports(m.users.map(u => u.id)).catch(() => null);
          const rows: UserRow[] = m.users.map((u) => ({
            id: u.id,
            email: u.email,
            name: accountName(reports?.get(u.id)?.preferred, u.name, reports?.get(u.id)?.display, u.email.split("@")[0]),
            channel: reports?.get(u.id)?.channel ?? "unreported",
            version: reports?.get(u.id)?.version ?? "",
            seen: reports?.get(u.id)?.seen ?? null,
            plan: u.plan,
            state: u.state,
            period: u.billing?.period ?? null,
            until: u.billing?.until ?? null,
            createdAt: u.createdAt,
            lastSignInAt: u.lastSignInAt,
            lastActiveDay: u.lastActiveDay,
            messages30: m.available.activity ? u.messages30 : null,
            voice30: m.available.activity ? u.voice30 : null,
          }));
          return (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-white">Users</h1>
              {m.problems.length > 0 && <p className="text-sm text-amber-200">{m.problems.join(" ")}</p>}
              <section aria-label="User charts" className="grid gap-4 lg:grid-cols-2">
                <LineChart title="Total accounts (30 days)" points={m.usersTotalByDay} />
                <BarChart title="Sign-ups per day (30 days)" points={m.signupsByDay} />
                <ShareBar title="Accounts by plan" parts={[
                  { label: "Pro", value: m.planMix.pro, color: SERIES.gold },
                  { label: "Ultra", value: m.planMix.ultra, color: SERIES.violet },
                  { label: "Free", value: m.planMix.free, color: SERIES.rest },
                ]} />
                {m.available.activity && <RankBars title="Accounts by cloud messages, last 30 days" items={m.activityBuckets} />}
              </section>
              {!reports && <p role="alert">Desktop reports are unavailable. Account and plan filters still work.</p>}
              <UsersTable rows={rows} reportsAvailable={reports !== null} />
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
