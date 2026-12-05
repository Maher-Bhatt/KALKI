import { Suspense } from "react";
import { loadAdminMetrics } from "@/lib/adminMetrics";
import { AdminGate } from "../AdminGate";
import { UsersTable, type UserRow } from "./UsersTable";

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const m = await loadAdminMetrics();
          const rows: UserRow[] = m.users.map((u) => ({
            id: u.id,
            email: u.email,
            name: u.name,
            plan: u.plan,
            state: u.state,
            period: u.billing?.period ?? null,
            until: u.billing?.until ?? null,
            createdAt: u.createdAt,
            lastSignInAt: u.lastSignInAt,
            lastActiveDay: u.lastActiveDay,
            messages30: u.messages30,
            voice30: u.voice30,
          }));
          return (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-white">Users</h1>
              {m.problems.length > 0 && <p className="text-sm text-amber-200">{m.problems.join(" ")}</p>}
              <UsersTable rows={rows} />
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
