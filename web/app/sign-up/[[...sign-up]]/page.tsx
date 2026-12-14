import { SignUp } from "@clerk/nextjs";
import { PetImg } from "../../SiteArt";
import { Suspense } from "react";

export default function SignUpPage() {
  return (
    <main className="dk-width login-grid">
      <div>
        <PetImg id="bolt" size={135} className="w-24"/>
        <h1>Make KALKI yours.</h1>
        <p>Use the same account on your PC and on the web to find your themes, companions and receipts in one place.</p>
      </div>
      <Suspense>
        <SignUp />
      </Suspense>
    </main>
  );
}
