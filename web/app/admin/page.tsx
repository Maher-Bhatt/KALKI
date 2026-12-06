import { Suspense } from "react";
import { loadAdminMetrics } from "@/lib/adminMetrics";
import { AdminGate } from "./AdminGate";
import { Overview } from "./Overview";

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminGate>{async () => <Overview m={await loadAdminMetrics()} />}</AdminGate>
    </Suspense>
  );
}

function Loading() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="kl-panel h-36 animate-pulse rounded-2xl" />)}
    </div>
  );
}
