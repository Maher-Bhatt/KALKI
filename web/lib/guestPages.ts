import { PUBLIC_PAGES } from "./site.ts";

// Pricing and the marketplace both render account-aware purchase controls.
// Unknown routes always get the complete provider, including auth callbacks.
const standalone = new Set<string>(PUBLIC_PAGES.filter(path => !/\/(pricing|marketplace)$/.test(path)));
export function isGuestPage(path: string) {
  return standalone.has(path);
}
