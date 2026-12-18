import { createHmac } from "node:crypto";

/** Limit anonymous analytics without writing the client address to the database. */
export function analyticsRateKey(scope: string, ip: string, now: number, secret: string | undefined): string {
  if (!secret || secret.length < 32 || ip === "unknown") return `${scope}:anonymous`;
  const day = new Date(now).toISOString().slice(0, 10);
  const digest = createHmac("sha256", secret)
    .update(JSON.stringify(["analytics-rate-limit", scope, day, ip]))
    .digest("base64url");
  return `${scope}:anonymous:${digest}`;
}
