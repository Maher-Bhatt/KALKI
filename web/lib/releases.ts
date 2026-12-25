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

export async function resolveLatestInstaller(
  format: "exe" | "msi",
  fallbackVersion: string,
): Promise<{ filename: string; url: string }> {
  let exeFilename = `KALKI-${fallbackVersion}-win-x64.exe`;
  try {
    const res = await fetch(releaseAssetUrl("latest.yml"), {
      headers: { "User-Agent": "getkalki-website" },
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 300 },
    });
    if (res.ok) {
      const parsed = parseLatestYmlFilename(await res.text());
      if (parsed) exeFilename = parsed;
    }
  } catch {
    // Fall back to SITE.version filename if upstream release metadata is slow.
  }

  const filename = format === "msi" ? exeFilename.replace(/\.exe$/i, ".msi") : exeFilename;
  return { filename, url: releaseAssetUrl(filename) };
}
