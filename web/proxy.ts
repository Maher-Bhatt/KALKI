import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, resolveVisitorLocale } from "./lib/localeDetect";

const CLERK_HANDSHAKE_PARAMS = ["__clerk_handshake", "__clerk_db_jwt", "__clerk_status", "__clerk_ticket"];

export default clerkMiddleware((_auth, request) => {
  if (request.method !== "GET" && request.method !== "HEAD") return;

  const { pathname, searchParams } = request.nextUrl;
  // Never interrupt a Clerk auth handshake on `/`.
  if (CLERK_HANDSHAKE_PARAMS.some((k) => searchParams.has(k))) return;

  // Only inspect locale routing for `/` or explicit `?lang=` switches on landing routes.
  const queryLang = searchParams.get("lang");
  if (pathname !== "/" && !queryLang) return;

  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  const country = request.headers.get("x-vercel-ip-country") ?? (!isProd ? process.env.KALKI_DEV_COUNTRY : undefined);
  const purpose = `${request.headers.get("purpose") ?? ""} ${request.headers.get("sec-purpose") ?? ""}`.toLowerCase();
  const isPrefetch = request.headers.has("next-router-prefetch") || purpose.includes("prefetch");

  const decision = resolveVisitorLocale({
    pathname,
    queryLang,
    cookieLocale: request.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: request.headers.get("accept-language"),
    country,
    userAgent: request.headers.get("user-agent"),
    isPrefetch,
  });

  if (!decision.redirectTo && !decision.persistCookie) return;

  const target = request.nextUrl.clone();
  if (decision.redirectTo) target.pathname = decision.redirectTo;
  if (decision.persistCookie) target.searchParams.delete("lang");

  const res = NextResponse.redirect(target, 307);
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  res.headers.set("Vary", "Accept-Language, Cookie, x-vercel-ip-country");
  if (decision.persistCookie) {
    res.cookies.set(LOCALE_COOKIE, decision.persistCookie, {
      path: "/",
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: isProd,
    });
  }
  return res;
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|xml|txt)).*)",
    "/(api|trpc)(.*)",
  ],
};
