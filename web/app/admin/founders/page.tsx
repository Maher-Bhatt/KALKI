import { Suspense } from "react";
import { FOUNDERS_CLUB_LIMIT, getFoundersClubStats, listFounderMembers } from "@/lib/billing/founders";
import { AdminGate } from "../AdminGate";
import { FoundersTable } from "./FoundersTable";

export default function AdminFoundersPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const [stats, members] = await Promise.all([getFoundersClubStats(), listFounderMembers()]);
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold text-white">Founders Circle (First {FOUNDERS_CLUB_LIMIT})</h1>
                  <p className="mt-1 text-sm text-neutral-400">
                    The first {FOUNDERS_CLUB_LIMIT} verified paid subscribers unlock a 1-on-1 online meet with Maher Bhatt.
                  </p>
                </div>
                <div className="rounded-2xl border border-sun/35 bg-sun/10 px-4 py-2.5 font-mono text-xs text-sun-soft">
                  {stats.available ? `${stats.claimed} / ${stats.total} claimed · ${stats.remaining} spots left` : "Founders DB unavailable"}
                </div>
              </div>
              <FoundersTable initial={members} />
            </div>
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
