export const channelLabels = {
  windows: "Windows EXE / MSI", store: "Microsoft Store", macos: "macOS", linux: "Linux",
  legacy: "Older build", unreported: "No desktop report",
} as const;
export type DesktopChannel = keyof typeof channelLabels;

export function reportedChannel(raw: unknown) {
  return raw === "windows" || raw === "store" || raw === "macos" || raw === "linux" ? raw : "";
}

export function accountName(...candidates: unknown[]): string {
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const clean = value.trim().slice(0, 80);
    if (clean && !/^(?:unknown(?: user)?|kalki user|your ?name|undefined|null)$/i.test(clean)) return clean;
  }
  return "";
}
