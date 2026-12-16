import { SignUp } from "@clerk/nextjs";
import { PixelType } from "../../PixelType";
import { Suspense } from "react";

export default function SignUpPage() {
  return (
    <main className="dk-width login-grid">
      <div>
        <div className="vista-wordmark"><PixelType text="KALKI"/></div>
        <h1>Make KALKI yours.</h1>
        <p>Use the same account on your PC and on the web to find your themes, companions and receipts in one place.</p>
        <p className="mt-3 text-xs text-neutral-400">
          Marketing updates and review invitations start <strong className="text-neutral-200">off by default</strong> — you can opt in or unsubscribe with one click anytime in your Account preferences.
        </p>
      </div>
      <Suspense>
        <SignUp />
      </Suspense>
    </main>
  );
}
