import { PixelVista, PixelSigil } from "../PixelVista";
import { AdminNav } from "./AdminNav";
import { SignInButton } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/adminAuth";

/**
 * Every admin page renders through this: the check runs on the server for each request, so a
 * page's data is never fetched for someone who isn't on the admin allowlist.
 */
export async function AdminGate({ children }: { children: (admin: { email: string }) => Promise<ReactNode> | ReactNode }) {
  const check = await requireAdmin();
  if (check.ok) return (
    <>
      <header className="mb-8">
        <div className="vista-frame vista-console">
          <PixelVista world="launch"/>
          <p className="vista-kicker"><PixelSigil/>KALKI / ADMIN</p>
        </div>
        <div className="min-w-0 max-w-full"><AdminNav /></div>
      </header>
      {await children({ email: check.email || check.userId })}
    </>
  );

  if (check.reason === "unauthenticated") {
    return (
      <Notice eyebrow="Admin" title="Sign in to open the admin console">
        <SignInButton forceRedirectUrl="/admin">
          <button type="button" className="mt-5 rounded-xl bg-[#efe3cf] px-5 py-2.5 text-sm font-semibold text-[#141210] hover:bg-white">
            Sign in
          </button>
        </SignInButton>
      </Notice>
    );
  }
  return <Notice eyebrow="403" title="This account isn't an admin" />;
}

function Notice({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="vista-frame vista-notice">
      <PixelVista world="launch"/>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-500">{eyebrow}</p>
      <h1 className="mt-2 text-2xl font-semibold text-white">{title}</h1>
      {children}
    </div>
  );
}
