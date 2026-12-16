import type { Metadata } from "next";
import { Suspense } from "react";
import { maskEmailAddress, verifyUnsubscribeToken } from "@/lib/emailTokens";
import { UnsubscribeClient } from "./UnsubscribeClient";

export const metadata: Metadata = {
  title: "Unsubscribe · KALKI",
  description: "Manage or confirm email unsubscribe preferences for your KALKI account.",
  robots: { index: false, follow: false },
};

export default function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-6 py-24"><div className="h-56 animate-pulse rounded-3xl bg-white/[0.03]" /></div>}>
      <UnsubscribeBody searchParams={searchParams} />
    </Suspense>
  );
}

async function UnsubscribeBody({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const sp = await searchParams;
  const token = (sp?.token || "").trim();
  const verified = verifyUnsubscribeToken(token);
  if (!verified.ok) {
    return <UnsubscribeClient token="" valid={false} maskedEmail="" scope="all" />;
  }
  return (
    <UnsubscribeClient
      token={token}
      valid={true}
      maskedEmail={maskEmailAddress(verified.payload.email)}
      scope={verified.payload.scope}
    />
  );
}
