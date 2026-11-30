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
              <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden="true">
                <circle cx="10" cy="10" r="8" fill="none" stroke="#3a3a3a" strokeWidth="1.6" />
                <path d="M10 2 A8 8 0 0 1 18 10" fill="none" stroke="#efe3cf" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="10" cy="10" r="2.4" fill="#efe3cf" />
              </svg>
              <span className="font-mono text-xs font-semibold tracking-[0.22em] text-neutral-300">KALKI</span>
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
