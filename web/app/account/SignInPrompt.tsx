import { SignInButton } from "@clerk/nextjs";

export function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-neutral-100">Sign in to see {what}</h1>
      <p className="mx-auto mt-2 max-w-sm text-sm text-neutral-400">Use the same account you signed in with in the KALKI desktop app.</p>
      <SignInButton>
        <button type="button" className="mt-6 rounded-xl bg-[#f97316] px-5 py-2.5 text-sm font-semibold text-[#090a0d] transition hover:bg-[#fb923c]">
          Sign in
        </button>
      </SignInButton>
    </div>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight text-neutral-100">{title}</h1>
      {sub && <p className="mt-1 text-sm text-neutral-400">{sub}</p>}
    </header>
  );
}
