import { ClerkProvider, Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "KALKI Account",
  description: "Your KALKI account: sign in, manage your profile and plan.",
};

/** KALKI's look for Clerk's screens: near-black glass with the warm filament accent. */
const appearance = {
  variables: {
    colorPrimary: "#efe3cf",
    colorPrimaryForeground: "#141210",
    colorBackground: "#121214",
    colorForeground: "#ededed",
    colorMutedForeground: "#9a9a9a",
    colorInput: "#18181b",
    colorInputForeground: "#ededed",
    colorNeutral: "#ededed",
    colorBorder: "#2a2a2e",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-geist-sans)",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="kalki-bg flex min-h-full flex-col text-neutral-200">
        <ClerkProvider appearance={appearance}>
          <header className="flex h-16 items-center gap-4 border-b border-white/6 px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <svg viewBox="0 0 32 32" className="size-6 shrink-0" aria-hidden="true">
                <rect x="1" y="1" width="30" height="30" rx="7" fill="#0c0d12" stroke="#353844" strokeWidth="1.2" />
                <path d="M 4.5 10 V 7 H 6.5 V 5 H 10" fill="none" stroke="#d5d7de" strokeWidth="1.2" strokeLinecap="square" />
                <path d="M 9 11 H 13 V 17 L 9 19 Z M 9 20.5 L 13 18.5 V 23 H 9 Z" fill="#f7f7f9" />
                <path d="M 18 11 H 22 L 14.8 18 H 11.2 Z M 14.5 17.5 L 18 17.5 L 22.5 23 H 18.5 L 13.5 18.5 Z" fill="#f7f7f9" />
                <g fill="#f97316">
                  <rect x="23" y="6" width="2" height="2" />
                  <rect x="21" y="8" width="2" height="2" />
                  <rect x="25" y="8" width="2" height="2" />
                  <rect x="23" y="10" width="2" height="2" />
                </g>
              </svg>
              <span className="font-mono text-xs font-semibold tracking-[0.28em] text-neutral-100">KALKI</span>
            </Link>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <Suspense>
                <Show when="signed-out">
                  <SignInButton>
                    <button type="button" className="rounded-lg px-3 py-1.5 text-neutral-300 hover:bg-white/6">Sign in</button>
                  </SignInButton>
                  <SignUpButton>
                    <button type="button" className="rounded-lg bg-[#efe3cf] px-3 py-1.5 font-medium text-[#141210] hover:bg-white">Create account</button>
                  </SignUpButton>
                </Show>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </Suspense>
            </div>
          </header>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
