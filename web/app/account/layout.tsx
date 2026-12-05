import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountNav } from "./AccountNav";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

/** Account area: a quiet side menu and the page. Every page below checks the session itself. */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10 md:flex-row md:gap-12">
      <aside className="md:w-52 md:shrink-0">
        <p className="mb-3 px-3 font-mono text-[10.5px] uppercase tracking-[0.18em] text-neutral-500">Account</p>
        <Suspense fallback={<div className="h-28" />}>
          <AccountNav />
        </Suspense>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
