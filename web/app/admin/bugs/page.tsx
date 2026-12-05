import { Suspense } from "react";
import { fetchAdminOverview } from "@/lib/adminOverview";
import { AdminGate } from "../AdminGate";
import { AdminClient } from "../AdminClient";

export default function AdminBugsPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>{async ({ email }) => <AdminClient initial={await fetchAdminOverview()} adminEmail={email} />}</AdminGate>
    </Suspense>
  );
}
