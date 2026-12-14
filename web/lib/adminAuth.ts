import "server-only";
import { activeAdminAccount } from "./adminPolicy";
import { auth, clerkClient } from "@clerk/nextjs/server";

/**
 * Founder / admin authorization for /admin and /api/admin/*.
 * Fail-closed: requires explicit Clerk user ID (`KALKI_ADMIN_USER_IDS`) or
 * verified primary email (`KALKI_ADMIN_EMAILS`). Never trusts client input.
 */

export type AdminCheckResult =
  | { ok: true; userId: string; email: string; displayName: string }
  | { ok: false; reason: "unauthenticated" | "not_configured" | "forbidden"; userId?: string; email?: string };

function parseList(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!raw) return out;
  for (const part of raw.split(/[,;\r\n]+/)) {
    const clean = part.trim();
    if (clean) out.add(clean);
  }
  return out;
}

export async function requireAdmin(): Promise<AdminCheckResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, reason: "unauthenticated" };

  const allowedIds = parseList(process.env.KALKI_ADMIN_USER_IDS);
  const allowedEmails = new Set(Array.from(parseList(process.env.KALKI_ADMIN_EMAILS)).map((e) => e.toLowerCase()));

  let email = "";
  let displayName = "";
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    if (!activeAdminAccount(userId, user)) return { ok: false, reason: "forbidden" };
    const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
    // KSEC-02: only a verified primary address can match the email allowlist.
    if (primary?.verification?.status === "verified" && primary.emailAddress) {
      email = primary.emailAddress;
    }
    displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || email;
  } catch {
    return { ok: false, reason: "forbidden" };
  }

  if (allowedIds.size === 0 && allowedEmails.size === 0) {
    return { ok: false, reason: "not_configured", userId, email };
  }

  const idMatch = allowedIds.has(userId);
  const emailMatch = Boolean(email) && allowedEmails.has(email.toLowerCase());
  if (idMatch || emailMatch) {
    return { ok: true, userId, email, displayName };
  }
  return { ok: false, reason: "forbidden", userId, email };
}
