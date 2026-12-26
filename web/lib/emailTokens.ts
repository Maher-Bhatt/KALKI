import { createHmac, timingSafeEqual } from "node:crypto";

export type UnsubscribeScope = "all" | "marketing" | "review";

export interface UnsubscribePayload {
  userId: string;
  email: string;
  scope: UnsubscribeScope;
  iat: number;
}

const VALID_SCOPES = new Set<UnsubscribeScope>(["all", "marketing", "review"]);

function b64urlEncode(buf: Buffer | string): string {
  return Buffer.from(buf).toString("base64url");
}

function b64urlDecode(str: string): Buffer | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(str)) return null;
    return Buffer.from(str, "base64url");
  } catch {
    return null;
  }
}

export function getUnsubscribeSecret(override?: string): string {
  const key = (override ?? process.env.EMAIL_UNSUBSCRIBE_SECRET ?? "").trim();
  return key.length >= 32 ? key : "";
}

export function signUnsubscribeToken(
  input: { userId: string; email: string; scope?: UnsubscribeScope; iat?: number },
  secretOverride?: string,
): string | null {
  const secret = getUnsubscribeSecret(secretOverride);
  if (!secret || !input.userId || !input.email) return null;
  const scope: UnsubscribeScope = input.scope && VALID_SCOPES.has(input.scope) ? input.scope : "all";
  const payload: UnsubscribePayload = {
    userId: String(input.userId).slice(0, 128),
    email: String(input.email).trim().toLowerCase().slice(0, 254),
    scope,
    iat: typeof input.iat === "number" ? Math.floor(input.iat) : Math.floor(Date.now() / 1000),
  };
  const encoded = b64urlEncode(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyUnsubscribeToken(
  token: string,
  secretOverride?: string,
  now = Math.floor(Date.now() / 1000),
): { ok: true; payload: UnsubscribePayload } | { ok: false; error: string } {
  const secret = getUnsubscribeSecret(secretOverride);
  if (!secret) return { ok: false, error: "Unsubscribe secret not configured." };
  const raw = String(token || "").trim();
  if (!raw || raw.length > 1024) return { ok: false, error: "Invalid token." };
  const parts = raw.split(".");
  if (parts.length !== 2) return { ok: false, error: "Malformed token." };
  const [encoded, sig] = parts;
  if (!encoded || !sig) return { ok: false, error: "Malformed token." };

  const expectedSig = createHmac("sha256", secret).update(encoded).digest();
  const actualSig = b64urlDecode(sig);
  if (!actualSig || actualSig.length !== expectedSig.length) {
    return { ok: false, error: "Bad signature." };
  }
  if (!timingSafeEqual(actualSig, expectedSig)) {
    return { ok: false, error: "Bad signature." };
  }

  const decoded = b64urlDecode(encoded);
  if (!decoded) return { ok: false, error: "Corrupt payload." };
  try {
    const obj = JSON.parse(decoded.toString("utf8")) as Partial<UnsubscribePayload>;
    if (
      typeof obj.userId !== "string" ||
      !obj.userId ||
      typeof obj.email !== "string" ||
      !obj.email.includes("@") ||
      typeof obj.scope !== "string" ||
      !VALID_SCOPES.has(obj.scope as UnsubscribeScope)
    ) {
      return { ok: false, error: "Incomplete payload." };
    }
    // Derive expiry from the signed timestamp so existing links retain the same lifetime.
    if (typeof obj.iat !== "number" || !Number.isSafeInteger(obj.iat) ||
        obj.iat > now + 300 || now - obj.iat >= 90 * 86400) {
      return { ok: false, error: "Link expired. Manage email preferences in your account." };
    }
    return {
      ok: true,
      payload: {
        userId: obj.userId,
        email: obj.email.toLowerCase(),
        scope: obj.scope as UnsubscribeScope,
        iat: Number(obj.iat || 0),
      },
    };
  } catch {
    return { ok: false, error: "Corrupt JSON." };
  }
}

/** Verify Resend/Svix webhook HMAC headers (`svix-id`, `svix-timestamp`, `svix-signature`). */
export function verifyResendWebhookSignature(opts: {
  rawBody: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  secret: string;
  nowSec?: number;
  toleranceSec?: number;
}): boolean {
  const secret = (opts.secret || "").trim();
  const id = (opts.svixId || "").trim();
  const tsRaw = (opts.svixTimestamp || "").trim();
  const sigHeader = (opts.svixSignature || "").trim();
  if (!secret || !id || !tsRaw || !sigHeader) return false;

  const tsNum = Number(tsRaw);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = opts.toleranceSec ?? 300;
  if (Math.abs(nowSec - tsNum) > tolerance) return false;

  const keyB64 = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  let keyBytes: Buffer;
  try {
    keyBytes = Buffer.from(keyB64, "base64");
  } catch {
    return false;
  }
  if (keyBytes.length === 0) return false;

  const signedContent = `${id}.${tsRaw}.${opts.rawBody}`;
  const expected = createHmac("sha256", keyBytes).update(signedContent).digest();

  for (const part of sigHeader.split(/\s+/)) {
    const [ver, b64] = part.split(",", 2);
    if (ver !== "v1" || !b64) continue;
    try {
      const actual = Buffer.from(b64, "base64");
      if (actual.length === expected.length && timingSafeEqual(actual, expected)) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || "").trim();
  const at = clean.indexOf("@");
  if (at <= 1) return clean;
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  return `${local[0]}${"*".repeat(Math.min(5, Math.max(1, local.length - 1)))}${domain ? `@${domain}` : ""}`;
}
