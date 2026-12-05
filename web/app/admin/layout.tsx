import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "./AdminNav";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-300">KALKI admin</p>
          <p className="mt-1 text-sm text-neutral-500">Live data from Clerk, Razorpay and KALKI Cloud. Only admins can open these pages.</p>
        </div>
        <Suspense fallback={<div className="h-9 w-96" />}>
          <AdminNav />
        </Suspense>
      </div>
      {children}
    </div>
  );
}
