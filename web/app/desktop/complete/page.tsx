import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CHALLENGE_RE, STATE_RE, mintCode } from "@/lib/desktopAuth";
import { ReturnToApp } from "./ReturnToApp";

/** Signed in: hand a one-time code back to the desktop app through kalki://. */
export default function DesktopCompletePage(props: PageProps<"/desktop/complete">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <Suspense fallback={<p className="text-sm text-neutral-400">Finishing sign-in…</p>}>
        <Complete searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Complete({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const state = typeof params.state === "string" ? params.state : "";
  const challenge = typeof params.challenge === "string" ? params.challenge : "";
  if (!STATE_RE.test(state) || !CHALLENGE_RE.test(challenge)) {
    return <p className="max-w-sm text-center text-sm text-red-300">This sign-in link is incomplete. Start again from the KALKI app.</p>;
  }
  const { userId } = await auth();
  if (!userId) redirect(`/desktop/sign-in?${new URLSearchParams({ state, challenge })}`);
  const href = `kalki://auth/callback?${new URLSearchParams({ code: mintCode(userId, challenge), state })}`;
  return <ReturnToApp href={href} />;
}
