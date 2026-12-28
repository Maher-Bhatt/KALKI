import { SITE } from "./site.ts";

// The existing GitHub prerelease keeps its original tag and immutable filenames.
// Pin it independently so a Windows release never moves the beta downloads.
export const betaName = {
  en: "Beta", hi: "बीटा", es: "Beta", de: "Beta", fr: "Bêta", ja: "ベータ版", nl: "Bèta",
} as const;

export const BETA_VERSION = "2.5.1";
export const BETA_TAG = "v" + BETA_VERSION + "-preview";
export const BETA_RELEASE = SITE.repoUrl + "/releases/tag/" + BETA_TAG;
const base = SITE.repoUrl + "/releases/download/" + BETA_TAG + "/";
export const BETA_CHECKSUMS = base + "SHA256SUMS.txt";
export const betaPackages = {
  macos: [
    {
      label: "Apple Silicon", detail: "M-series Macs", format: "DMG", mb: 407,
      file: "KALKI-2.5.1-preview-mac-arm64.dmg",
      sha256: "6239044e513f8c6cd572f86bfa0aaf6bc684924a1314661e6b3c1b4ce0945e32",
    },
    {
      label: "Intel Mac", detail: "Intel processors", format: "DMG", mb: 414,
      file: "KALKI-2.5.1-preview-mac-x64.dmg",
      sha256: "db0311dedb5bbdff184bf8dc53ef788080dac38cda68b5cee36a2102ec14da61",
    },
  ],
  linux: [
    {
      label: "Ubuntu & Debian", detail: "Install with apt", format: "DEB", mb: 360,
      file: "KALKI-2.5.1-preview-linux-amd64.deb",
      sha256: "3e102e58f2825ea5122b969279817162bd9912ab14f4eed0b209602d3b266f74",
    },
    {
      label: "Portable Linux", detail: "Run without installing", format: "AppImage", mb: 340,
      file: "KALKI-2.5.1-preview-linux-x86_64.AppImage",
      sha256: "d5a82376a6408af85cbeb7a489b788191bfc595249ac7bbc0bdd84f6251fd184",
    },
  ],
} as const;

export type BetaPlatform = keyof typeof betaPackages;
export function betaAsset(file: string) {
  return base + file;
}
