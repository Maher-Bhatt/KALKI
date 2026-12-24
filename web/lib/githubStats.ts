import { cacheLife } from "next/cache";

/**
 * Fetch live GitHub star count for the public release repository at build time and revalidate daily (ISR).
 * Never throws or slows down per-request SSR; returns null if the fetch fails.
 */
export async function getGitHubStars(): Promise<number | null> {
  "use cache";
  cacheLife("days");

  try {
    const res = await fetch("https://api.github.com/repos/Maher-Bhatt/kalki-releases", {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "getkalki-website",
      },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { stargazers_count?: unknown };
    if (typeof data.stargazers_count === "number" && Number.isFinite(data.stargazers_count) && data.stargazers_count >= 0) {
      return Math.floor(data.stargazers_count);
    }
    return null;
  } catch {
    return null;
  }
}
