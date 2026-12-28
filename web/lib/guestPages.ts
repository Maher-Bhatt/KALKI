import { PUBLIC_PAGES } from "./site.ts";

// Pricing and the marketplace both render account-aware purchase controls.
// Unknown routes always get the complete provider, including auth callbacks.
const standalone = new Set<string>(PUBLIC_PAGES.filter(path => !/\/(pricing|marketplace)$/.test(path)));
export function isGuestPage(path: string) {
  return path === "/feedback" || standalone.has(path);
}

// Only an anonymous first visit to an exact public home URL qualifies.
// Any cookie, auth handoff, non-GET request or private route uses normal middleware.
export function anonymousLanding(method: string, path: string, query: URLSearchParams, headers: Headers) {
  if (method !== "GET" && method !== "HEAD") return false;
  if (headers.has("cookie") || headers.has("authorization") || headers.has("next-action")) return false;
  if ([...query.keys()].some(key => key.startsWith("__") || ["code", "state", "ticket"].includes(key))) return false;
  return isGuestPage(path) && /^\/(?:hi|es|fr|de|ja|nl)?$/.test(path);
}
