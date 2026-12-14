import { createHmac } from "node:crypto";
import type { WebThemeItem } from "./themes.ts";

export function buildSignedThemeManifest(theme: WebThemeItem, appMinVersion = "2.4.2") {
  const payload = {
    schemaVersion: 1,
    appMinVersion,
    id: theme.id,
    name: theme.name,
    tier: theme.tier,
    polarity: theme.polarity,
    blurb: theme.blurb,
    author: "KALKI Studio",
    tokens: theme.tokens,
  };
  const secret = (process.env.KALKI_THEME_SIGNING_SECRET || process.env.DESKTOP_AUTH_SECRET || "").trim();
  if (!secret) return payload;
  const signature = createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
  return { ...payload, signature };
}
