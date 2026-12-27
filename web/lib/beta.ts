import { SITE } from "./site.ts";

// The existing GitHub prerelease keeps its original tag and immutable filenames.
// Pin it independently so a Windows release never moves the beta downloads.
export const betaName = {
  en: "Beta", hi: "बीटा", es: "Beta", de: "Beta", fr: "Bêta", ja: "ベータ版", nl: "Bèta",
} as const;

export const BETA_VERSION = "2.5.0";
export const BETA_TAG = "v" + BETA_VERSION + "-preview";
export const BETA_RELEASE = SITE.repoUrl + "/releases/tag/" + BETA_TAG;
const base = SITE.repoUrl + "/releases/download/" + BETA_TAG + "/";
export const BETA_CHECKSUMS = base + "SHA256SUMS.txt";
export const betaPackages = {
  macos: [
    {
      label: "Apple Silicon", detail: "M-series Macs", format: "DMG", mb: 280,
      file: "KALKI-2.5.0-preview-mac-arm64.dmg",
      sha256: "2d1581c5721d41554f8a1b9b2ca5747ef84500f125a4f66f87a0fd2b863f3bc3",
    },
    {
      label: "Intel Mac", detail: "Intel processors", format: "DMG", mb: 287,
      file: "KALKI-2.5.0-preview-mac-x64.dmg",
      sha256: "fa8ecf14e5ab58b25db64f1d32c4f97d9c137fd14718e3058b3b6911f6790abf",
    },
  ],
  linux: [
    {
      label: "Ubuntu & Debian", detail: "Install with apt", format: "DEB", mb: 232,
      file: "KALKI-2.5.0-preview-linux-amd64.deb",
      sha256: "f956fc52643d4fb85352e49520202d3b2853706888c8049ae3becd406332faae",
    },
    {
      label: "Portable Linux", detail: "Run without installing", format: "AppImage", mb: 276,
      file: "KALKI-2.5.0-preview-linux-x86_64.AppImage",
      sha256: "99e4dd1844542791a86c6dc888009dc4656cd09afbea7c76a9ed3b4c5b8cd83c",
    },
  ],
} as const;

export type BetaPlatform = keyof typeof betaPackages;
export function betaAsset(file: string) {
  return base + file;
}
