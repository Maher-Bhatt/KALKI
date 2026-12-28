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
      label: "Apple Silicon", detail: "M-series Macs", format: "DMG", mb: 408,
      file: "KALKI-2.5.1-preview-mac-arm64.dmg",
      sha256: "55d8f82b49969d96c447f2b6e23e35dc531798afa13de25d095aa0ace7c5d639",
    },
    {
      label: "Intel Mac", detail: "Intel processors", format: "DMG", mb: 414,
      file: "KALKI-2.5.1-preview-mac-x64.dmg",
      sha256: "6298f019edd0f775e266e754b3e46b82452419c35a5401533a9388aa337e72e1",
    },
  ],
  linux: [
    {
      label: "Ubuntu & Debian", detail: "Install with apt", format: "DEB", mb: 360,
      file: "KALKI-2.5.1-preview-linux-amd64.deb",
      sha256: "d86635fb6829aa62b0c33c8dfbc31f14018b441698569cce40343d13cf9c41de",
    },
    {
      label: "Portable Linux", detail: "Run without installing", format: "AppImage", mb: 340,
      file: "KALKI-2.5.1-preview-linux-x86_64.AppImage",
      sha256: "7990321061f81627e67fec58dc0f4ed75521bcc16e0ab91d714c09f2f3e7920a",
    },
  ],
} as const;

export type BetaPlatform = keyof typeof betaPackages;
export function betaAsset(file: string) {
  return base + file;
}
