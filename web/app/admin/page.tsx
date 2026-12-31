import { Suspense } from "react";
import { loadAdminMetrics } from "@/lib/adminMetrics";
import { AdminGate } from "./AdminGate";
import { Overview } from "./Overview";
import { readCompute } from "@/lib/neonUsage";

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminGate>{async () => {
        const [metrics, compute] = await Promise.all([loadAdminMetrics(), readCompute()]);
        return <Overview m={metrics} compute={compute} />;
      }}</AdminGate>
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
