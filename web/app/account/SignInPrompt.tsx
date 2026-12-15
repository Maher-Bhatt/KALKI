import { PixelVista } from "../PixelVista";
import { SignInButton } from "@clerk/nextjs";

export function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="vista-frame vista-notice">
      <PixelVista world="summit"/>
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-sun">Account</p>
      <h1 className="kl-display mt-3 text-[34px] text-white sm:text-[44px]">Sign in to see {what}</h1>
      <p className="mt-3 max-w-sm text-sm text-neutral-400">Use the same account you signed in with in the KALKI desktop app.</p>
      <SignInButton>
        <button type="button" className="kl-press mt-6 rounded-xl bg-sun px-5 py-2.5 text-sm font-semibold text-[#1a0f04] shadow-[0_10px_30px_-10px_rgba(240,162,79,0.55)] hover:bg-sun-soft">
          Sign in
        </button>
      </SignInButton>
    </div>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="account-heading vista-frame">
      <PixelVista world="arcade"/>
      <h1 className="kl-display text-[36px] text-white sm:text-[46px]">{title}</h1>
      {sub && <p className="mt-1.5 text-sm text-neutral-400">{sub}</p>}
    </header>
  );
}
