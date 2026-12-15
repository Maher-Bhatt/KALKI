import type { Metadata } from "next";
import { Suspense } from "react";
import { PixelSigil } from "../PixelVista";
import { AccountNav } from "./AccountNav";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

/** Account area: a quiet side menu and the page. Every page below checks the session itself. */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="dk-width account-frame">
      <aside className="account-menu">
        <p className="mb-3 px-3 font-mono text-[10.5px] uppercase tracking-[0.18em] text-neutral-500 vista-kicker"><PixelSigil/>Account</p>
        <Suspense fallback={<div className="h-28" />}>
          <AccountNav />
        </Suspense>
      </aside>
      <div className="account-sheet">{children}</div>
    </div>
  );
}
