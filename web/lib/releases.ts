/**
 * Release binary metadata and URL resolution for getkalki.xyz direct downloads
 * and Electron auto-updater (`generic` provider at https://www.getkalki.xyz/updates).
 *
 * Binaries are hosted in the dedicated public binaries-only repository
 * `Maher-Bhatt/kalki-releases` so the main source repository can stay private.
 */
export const RELEASES_REPO = "Maher-Bhatt/kalki-releases";
export const RELEASES_PAGE_URL = `https://github.com/${RELEASES_REPO}/releases`;
export const RELEASES_LATEST_BASE = `https://github.com/${RELEASES_REPO}/releases/latest/download`;

const YAML_ASSETS = new Set(["latest.yml", "alpha.yml", "beta.yml", "rc.yml"]);
const TEXT_ASSETS = new Set(["SHA256SUMS.txt"]);
const BINARY_ASSET_RE = /^KALKI-(\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?)-win-x64\.(exe|msi|msix|exe\.blockmap)$/;
const LATEST_YML_PATH_RE = /^path:\s*(KALKI-\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?-win-x64\.exe)\s*$/m;

export function isAllowedReleaseAsset(file: string): boolean {
  if (!file || file.includes("/") || file.includes("\\") || file.includes("..")) return false;
  return YAML_ASSETS.has(file) || TEXT_ASSETS.has(file) || BINARY_ASSET_RE.test(file);
}

export function isMetadataReleaseAsset(file: string): boolean {
  return YAML_ASSETS.has(file) || TEXT_ASSETS.has(file);
}

export function releaseAssetUrl(file: string): string {
  if (!isAllowedReleaseAsset(file)) {
    throw new Error(`Disallowed release asset: ${file}`);
  }
  const binaryMatch = file.match(BINARY_ASSET_RE);
  if (binaryMatch) {
    const version = binaryMatch[1];
    return `https://github.com/${RELEASES_REPO}/releases/download/v${version}/${file}`;
  }
  return `${RELEASES_LATEST_BASE}/${file}`;
}

export function parseLatestYmlFilename(yamlText: string): string | null {
  const match = yamlText.match(LATEST_YML_PATH_RE);
  const filename = match?.[1];
  const version = yamlText.match(/^version:[ \t]*(\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?)[ \t]*\r?$/m)?.[1];
  return filename && isAllowedReleaseAsset(filename) && filename === `KALKI-${version}-win-x64.exe`
    ? filename
    : null;
}

// Read these together without the framework's stale-while-revalidate cache.
// During publication or rollback GitHub may temporarily serve two different tags.
export async function publishedWindowsRelease() {
  const signal = AbortSignal.timeout(5000);
  const [manifest, hashes] = await Promise.all(["latest.yml", "SHA256SUMS.txt"].map(async file => {
    const response = await fetch(releaseAssetUrl(file), {
      headers: { "User-Agent": "getkalki-updater" },
      signal, cache: "no-store",
    });
    if (!response.ok) throw new Error("Release metadata unavailable");
    return response.text();
  }));
  const exe = parseLatestYmlFilename(manifest);
  const listed = new Map<string, string>();
  for (const line of hashes.split(/\r?\n/)) {
    const match = /^([\da-f]{64}) [ *](\S+)$/i.exec(line.trim());
    if (!match) continue;
    if (listed.has(match[2])) throw new Error("Ambiguous release checksums");
    listed.set(match[2], match[1].toLowerCase());
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(manifest));
  if (!exe || Buffer.from(digest).toString("hex") !== listed.get("latest.yml") ||
      !listed.has(exe) || !listed.has(exe + ".blockmap") ||
      !listed.has(exe.replace(/\.exe$/, ".msi")) ||
      manifest.match(/^\s*- url:[ \t]*(\S+)[ \t]*\r?$/m)?.[1] !== exe) {
    throw new Error("Release metadata and published files disagree");
  }
  return { exe, manifest, hashes };
}

export async function resolveLatestInstaller(
  format: "exe" | "msi",
  fallbackVersion: string,
): Promise<{ filename: string; url: string }> {
  let exeFilename = `KALKI-${fallbackVersion}-win-x64.exe`;
  try {
    exeFilename = (await publishedWindowsRelease()).exe;
  } catch {
    // Fall back to SITE.version filename if upstream release metadata is slow.
  }

  const filename = format === "msi" ? exeFilename.replace(/\.exe$/i, ".msi") : exeFilename;
  return { filename, url: releaseAssetUrl(filename) };
}
