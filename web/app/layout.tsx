import { ClerkProvider, Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { LEGAL, LEGAL_PAGES } from "@/lib/legal";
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
    colorPrimary: "#f97316",
    colorPrimaryForeground: "#090a0d",
    colorBackground: "#111318",
    colorForeground: "#f4f5f7",
    colorMutedForeground: "#8b919f",
    colorInput: "#090a0d",
    colorInputForeground: "#f4f5f7",
    colorNeutral: "#f4f5f7",
    colorBorder: "rgba(255,255,255,0.1)",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-geist-sans)",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="kalki-bg flex min-h-full flex-col text-neutral-200">
        <ClerkProvider appearance={appearance}>
          <header className="flex h-16 items-center gap-4 border-b border-white/[0.07] bg-[#090a0d]/85 px-6 backdrop-blur-md">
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
              <span className="font-mono text-xs font-bold tracking-[0.26em] text-neutral-100">KALKI</span>
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-neutral-400">v2.0</span>
            </Link>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <a
                href="https://github.com/Maher-Bhatt/KALKI/releases"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-neutral-300 transition hover:border-white/20 hover:text-white sm:inline-block"
              >
                Download v2.0
              </a>
              <Suspense>
                <Show when="signed-out">
                  <SignInButton>
                    <button type="button" className="rounded-lg px-3 py-1.5 text-neutral-300 transition hover:bg-white/[0.06] hover:text-white">Sign in</button>
                  </SignInButton>
                  <SignUpButton>
                    <button type="button" className="rounded-lg bg-[#f97316] px-3.5 py-1.5 font-semibold text-[#090a0d] transition hover:bg-[#fb923c]">Create account</button>
                  </SignUpButton>
                </Show>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </Suspense>
            </div>
          </header>
          {children}
          <footer className="border-t border-white/[0.07] px-6 py-8 text-[13px] text-neutral-500">
            <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <span>© 2026 {LEGAL.brand} · {LEGAL.operator}</span>
              <nav aria-label="Policies" className="flex flex-wrap gap-x-5 gap-y-2">
                <Link href="/upgrade" className="transition hover:text-neutral-200">Plans</Link>
                {LEGAL_PAGES.map((p) => (
                  <Link key={p.href} href={p.href} className="transition hover:text-neutral-200">{p.title}</Link>
                ))}
              </nav>
            </div>
          </footer>
        </ClerkProvider>
      </body>
    </html>
  );
}
