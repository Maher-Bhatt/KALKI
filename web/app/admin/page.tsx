import { SignInButton } from "@clerk/nextjs";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/adminAuth";
import { fetchAdminOverview } from "@/lib/adminOverview";
import { AdminClient } from "./AdminClient";

async function AdminGate() {
  const check = await requireAdmin();

  if (!check.ok) {
    if (check.reason === "unauthenticated") {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-20 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-400">Founder Console</p>
          <h1 className="text-2xl font-semibold text-white">Sign in to open Admin</h1>
          <SignInButton>
            <button type="button" className="rounded-xl bg-[#efe3cf] px-5 py-2.5 text-sm font-semibold text-[#141210] hover:bg-white">
              Sign in with Clerk
            </button>
          </SignInButton>
        </div>
      );
    }

    if (check.reason === "not_configured") {
      return (
        <div className="mx-auto my-20 max-w-lg rounded-2xl border border-amber-500/30 bg-white/[0.03] p-6 text-sm text-neutral-200">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-300">Setup Required</p>
          <h1 className="mt-2 text-xl font-semibold text-white">Configure Admin Allowlist in Vercel</h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-300">
            Set <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">KALKI_ADMIN_EMAILS</code> or{" "}
            <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">KALKI_ADMIN_USER_IDS</code> in Vercel Environment Variables to unlock this dashboard.
          </p>
          <div className="mt-4 rounded-xl bg-black/40 p-3 font-mono text-[11px] text-neutral-300">
            <div>Your Clerk User ID: {check.userId || "unknown"}</div>
            <div>Your Primary Email: {check.email || "unknown"}</div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-rose-400">403 · Restricted</p>
        <h1 className="mt-2 text-xl font-semibold text-white">Admin access required</h1>
        <p className="mt-1 text-xs text-neutral-400">This account does not have Founder Console permissions.</p>
      </div>
    );
  }

  const initial = await fetchAdminOverview();
  return <AdminClient initial={initial} adminEmail={check.email || check.userId} />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center py-20 text-sm text-neutral-400">Loading Founder Console…</div>}>
      <AdminGate />
    </Suspense>
  );
}
