import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CHALLENGE_RE, STATE_RE } from "@/lib/desktopAuth";
import { DESKTOP_PROVIDERS, type DesktopProvider } from "@/lib/providers";
import { ProviderRedirect } from "./ProviderRedirect";

/**
 * Where the KALKI desktop app sends people to sign in. Already signed in in this browser?
 * Go straight back to the app. If the app's button picked a provider, go straight to it.
 * Otherwise show Clerk's sign-in, then continue to /desktop/complete.
 */
export default function DesktopSignInPage(props: PageProps<"/desktop/sign-in/[[...sign-in]]">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-12">
      <div className="text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-500">KALKI desktop</p>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-100">Sign in to continue</h1>
        <p className="mt-1 text-sm text-neutral-400">You&apos;ll be sent straight back to the app.</p>
      </div>
      <Suspense>
        <Gate searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Gate({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const state = typeof params.state === "string" ? params.state : "";
  const challenge = typeof params.challenge === "string" ? params.challenge : "";
  if (!STATE_RE.test(state) || !CHALLENGE_RE.test(challenge)) {
    return <p className="max-w-sm text-center text-sm text-red-300">This sign-in link is incomplete. Start again from the KALKI app.</p>;
  }
  const query = new URLSearchParams({ state, challenge }).toString();
  const next = `/desktop/complete?${query}`;
  const { userId } = await auth();
  if (userId) redirect(next);
  const provider = DESKTOP_PROVIDERS.find((p) => p === params.provider) as DesktopProvider | undefined;
  return (
    <div className="flex flex-col items-center gap-5">
      {provider && <ProviderRedirect provider={provider} query={query} next={next} />}
      <SignIn routing="path" path="/desktop/sign-in" forceRedirectUrl={next} signUpForceRedirectUrl={next} />
    </div>
  );
}
