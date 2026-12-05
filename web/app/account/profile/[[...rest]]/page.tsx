import { UserProfile } from "@clerk/nextjs";
import { Suspense } from "react";
import { PageTitle } from "../../SignInPrompt";

/**
 * Profile and security come from Clerk, the sign-in provider that already holds them: name and
 * photo, email addresses, password, connected Google/Microsoft/GitHub sign-ins, signed-in
 * devices (with sign-out per device) and account deletion. Nothing is duplicated here.
 */
export default function ProfilePage() {
  return (
    <>
      <PageTitle title="Profile & security" sub="Your name, photo, email, password, signed-in devices and account deletion." />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-2xl bg-white/[0.02]" />}>
        <UserProfile
          path="/account/profile"
          routing="path"
          appearance={{ elements: { rootBox: "w-full", cardBox: "w-full max-w-none shadow-none border border-white/[0.08]" } }}
        />
      </Suspense>
      <p className="mt-6 text-[13px] leading-relaxed text-neutral-500">
        Before deleting your account, cancel any paid plan on the Plan &amp; billing page so nothing renews. Deleting the account
        removes your sign-in. To also have your synced chats and memories erased, write to us from the{" "}
        <a href="/support" className="text-neutral-300 underline-offset-4 hover:underline">support page</a> and we&apos;ll
        do it within 30 days. What&apos;s on your PC stays until you uninstall KALKI.
      </p>
    </>
  );
}
