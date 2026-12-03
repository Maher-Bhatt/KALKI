import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Signing in from the KALKI desktop app.
 *
 *  1. The app opens /desktop/sign-in?state=…&challenge=… in the user's browser.
 *     `challenge` is base64url(SHA-256(verifier)); the verifier never leaves the app.
 *  2. After Clerk sign-in, /desktop/complete mints a one-time code (2 minutes) bound to the
 *     user and the challenge, and hands it back through kalki://auth/callback.
 *  3. The app posts code + verifier to /api/desktop/token. Only the holder of the verifier
 *     can redeem the code, so an intercepted link is useless.
 *  4. The app keeps the returned desktop token (30 days), encrypted with the OS.
 *
 * Codes and tokens are HMAC-signed with KALKI_DESKTOP_SECRET (server only). They're
 * stateless for now; revocation needs a database and comes with KALKI Cloud.
 */

const CODE_TTL_S = 120;
const TOKEN_TTL_S = 30 * 24 * 3600;
const redeemedCodes = new Map<string, number>();

type Claims =
  | { kind: "code"; sub: string; ch: string; exp: number }
  | { kind: "desktop"; sub: string; exp: number; v: 1 };

function secret(): Buffer {
  const value = process.env.KALKI_DESKTOP_SECRET;
  if (!value || value.length < 32) throw new Error("KALKI_DESKTOP_SECRET is missing or too short.");
  return Buffer.from(value, "utf8");
}

const b64url = (buf: Buffer) => buf.toString("base64url");

function sign(claims: Claims): string {
  const body = b64url(Buffer.from(JSON.stringify(claims)));
  const mac = b64url(createHmac("sha256", secret()).update(body).digest());
  return `${body}.${mac}`;
}

function verify(token: string): Claims | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", secret()).update(body).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Claims;
    if (typeof claims.exp !== "number" || claims.exp < Date.now() / 1000) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Plain-text checks for what the desktop app sends in the URL. */
export const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;
export const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;

export function mintCode(userId: string, challenge: string): string {
  return sign({ kind: "code", sub: userId, ch: challenge, exp: Math.floor(Date.now() / 1000) + CODE_TTL_S });
}

/** Redeem a one-time code. Returns a desktop token, or null if invalid, expired, or already used. */
export function redeemCode(code: string, verifier: string): { token: string; expiresAt: number; userId: string } | null {
  const claims = verify(code);
  if (!claims || claims.kind !== "code") return null;
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return null;
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  if (challenge !== claims.ch) return null;
  const nowSec = Date.now() / 1000;
  for (const [hashKey, exp] of redeemedCodes) {
    if (exp < nowSec) redeemedCodes.delete(hashKey);
  }
  const codeDigest = b64url(createHash("sha256").update(code).digest());
  if (redeemedCodes.has(codeDigest)) return null;
  if (redeemedCodes.size > 4096) {
    const oldest = redeemedCodes.keys().next().value;
    if (oldest) redeemedCodes.delete(oldest);
  }
  redeemedCodes.set(codeDigest, claims.exp);
  const expiresAt = Math.floor(nowSec) + TOKEN_TTL_S;
  return { token: sign({ kind: "desktop", sub: claims.sub, exp: expiresAt, v: 1 }), expiresAt, userId: claims.sub };
}

/** The user a desktop token belongs to, or null. */
export function desktopUser(authorization: string | null): string | null {
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  const claims = token ? verify(token) : null;
  return claims && claims.kind === "desktop" ? claims.sub : null;
}

/** For generating KALKI_DESKTOP_SECRET. */
export function newSecret(): string {
  return randomBytes(48).toString("base64url");
}
