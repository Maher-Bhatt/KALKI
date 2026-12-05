import { SignInButton } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/adminAuth";

/**
 * Every admin page renders through this: the check runs on the server for each request, so a
 * page's data is never fetched for someone who isn't on the admin allowlist.
 */
export async function AdminGate({ children }: { children: (admin: { email: string }) => Promise<ReactNode> | ReactNode }) {
  const check = await requireAdmin();
  if (check.ok) return <>{await children({ email: check.email || check.userId })}</>;

  if (check.reason === "unauthenticated") {
    return (
      <Notice eyebrow="Admin" title="Sign in to open the admin console">
        <SignInButton>
          <button type="button" className="mt-5 rounded-xl bg-[#efe3cf] px-5 py-2.5 text-sm font-semibold text-[#141210] hover:bg-white">
            Sign in
          </button>
        </SignInButton>
      </Notice>
    );
  }
  if (check.reason === "not_configured") {
    return (
      <Notice eyebrow="Setup needed" title="No admins are configured">
        <p className="mt-2 text-sm text-neutral-400">
          Set <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">KALKI_ADMIN_EMAILS</code> or{" "}
          <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">KALKI_ADMIN_USER_IDS</code> in Vercel.
        </p>
      </Notice>
    );
  }
  return <Notice eyebrow="403" title="This account isn't an admin" />;
}

function Notice({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg py-24 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-500">{eyebrow}</p>
      <h1 className="mt-2 text-2xl font-semibold text-white">{title}</h1>
      {children}
    </div>
  );
}
