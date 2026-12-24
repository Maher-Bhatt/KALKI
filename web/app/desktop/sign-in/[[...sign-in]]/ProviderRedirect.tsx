"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";
import type { DesktopProvider } from "@/lib/providers";


/**
 * The app's "Continue with Google" button lands here with provider=oauth_google: skip
 * Clerk's chooser and go straight to Google. Clerk's <SignIn> on this catch-all route
 * finishes the redirect at /desktop/sign-in/sso-callback, then continues to `next`.
 */
export function ProviderRedirect({ provider, query, next }: { provider: DesktopProvider; query: string; next: string }) {
  const clerk = useClerk()
  const [failed, setFailed] = useState("")

  const started = useRef("")
  useEffect(() => {
    if (!clerk.loaded || !clerk.client) return
    const key = provider + ":" + query
    if (started.current === key) return
    started.current = key
    // Browser Back from the provider returns to the chooser without redirecting again.
    window.history.replaceState(window.history.state, "", "/desktop/sign-in?" + query)
    clerk.client.signIn
      .authenticateWithRedirect({
        strategy: provider,
        redirectUrl: `/desktop/sign-in/sso-callback?${query}`,
        redirectUrlComplete: next,
      })
      .catch((error: unknown) => {
        const message = (error as { errors?: Array<{ longMessage?: string; message?: string }> })?.errors?.[0]
        setFailed(message?.longMessage || message?.message || "That sign-in option isn't available right now.")
      })
  }, [clerk.loaded, clerk.client, provider, query, next])

  return failed
    ? <p className="max-w-sm text-center text-sm text-red-300">{failed} Choose another way below.</p>
    : <p className="text-sm text-neutral-400">Opening sign-in… <a className="underline" href={"/desktop/sign-in?" + query}>Choose another method</a></p>
}

export function ConfirmAccount({ query, next }: { query: string; next: string }) {
  const { user, isLoaded } = useUser();
  const clerk = useClerk();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <div className="flex max-w-sm flex-col gap-4 text-center">
    <p className="break-all">{isLoaded ? user?.primaryEmailAddress?.emailAddress || user?.fullName : "Checking account…"}</p>
    {user && !busy && <a className="rounded-xl bg-white px-5 py-3 text-black" href={next}>Continue with this account</a>}
    <button type="button" disabled={busy || !isLoaded} className="underline" onClick={async () => {
      setBusy(true);
      try {
        await clerk.signOut({ redirectUrl: "/desktop/sign-in?" + query });
      } catch {
        setBusy(false);
        setError(true);
      }
    }}>Sign out of this browser and switch account</button>
    {error && <p role="alert">Could not switch accounts. Reload this page and try again.</p>}
  </div>;
}
