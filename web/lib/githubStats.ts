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

/** GitHub counts installer transfers, including repeat downloads. Never infer active users. */
export async function getInstallerDownloads(): Promise<number | null> {
  "use cache";
  cacheLife("days");
  try {
    const response = await fetch("https://api.github.com/repos/Maher-Bhatt/kalki-releases/releases?per_page=100", {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "getkalki-website" },
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok || response.headers.get("link")?.includes('rel="next"')) return null;
    const releases = await response.json();
    let total = 0;
    for (const release of releases) {
      if (release.draft || release.prerelease) continue;
      for (const asset of release.assets) {
        if (!/^KALKI-.*-win-x64\.exe$/i.test(asset.name)) continue;
        if (!Number.isSafeInteger(asset.download_count) || asset.download_count < 0) return null;
        total += asset.download_count;
      }
    }
    return total || null;
  } catch {
    return null;
  }
}
