"use client";

import { useClerk } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import type { DesktopProvider } from "@/lib/providers";


/**
 * The app's "Continue with Google" button lands here with provider=oauth_google: skip
 * Clerk's chooser and go straight to Google. Clerk's <SignIn> on this catch-all route
 * finishes the redirect at /desktop/sign-in/sso-callback, then continues to `next`.
 */
export function ProviderRedirect({ provider, query, next }: { provider: DesktopProvider; query: string; next: string }) {
  const clerk = useClerk()
  const [failed, setFailed] = useState("")

  useEffect(() => {
    if (!clerk.loaded || !clerk.client) return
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
    : <p className="text-sm text-neutral-400">Taking you to sign in…</p>
}
