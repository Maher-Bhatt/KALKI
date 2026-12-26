import { clerkClient } from "@clerk/nextjs/server";
import { scheduleWelcome } from "@/lib/welcomeDelivery";
import { desktopUser } from "@/lib/desktopAuth";
import { cleanProfile } from "@/lib/profile";
import { cleanBilling, effectivePlan, accessEndsAt } from "@/lib/billing/core";
import { getFounderMember, getFoundersClubStats } from "@/lib/billing/founders";
import { ensureUserTrial } from "@/lib/billing/trial";
import { extractOwnedSkusFromMeta } from "@/lib/marketplaceDb";
import { rateLimit } from "@/lib/rateLimit";
import { upsertUserProfile } from "@/lib/userDirectory";

const DIRECTORY_SYNC_TTL_MS = 15 * 60_000;
const lastDirectorySync = new Map<string, { plan: string; at: number }>();

/** Who the desktop app is signed in as, and the KALKI profile saved with the account. */
export async function GET(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const limited = await rateLimit(request, "me", 60, 60_000, userId);
  if (limited) return limited;
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    scheduleWelcome(user.id, user.createdAt);
    const email = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? "";
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || email.split("@")[0];
    const meta = user.privateMetadata as Record<string, unknown>;
    let billing = cleanBilling(meta?.kalkiBilling);
    if (!billing) {
      billing = await ensureUserTrial(userId, "desktop", null);
    }
    const [founderMember, foundersStats] = await Promise.all([
      getFounderMember(userId),
      getFoundersClubStats(),
    ]);
    // The plan comes from billing (written only after a verified payment or DB-guarded trial), never from the profile.
    const plan = effectivePlan(billing);
    const profile = { ...cleanProfile(meta?.kalki), plan };
    const marketplaceOwnership = extractOwnedSkusFromMeta(meta);
    const prevSync = lastDirectorySync.get(userId);
    const now = Date.now();
    if (!prevSync || prevSync.plan !== plan || now - prevSync.at > DIRECTORY_SYNC_TTL_MS) {
      lastDirectorySync.set(userId, { plan, at: now });
      if (lastDirectorySync.size > 5_000) lastDirectorySync.delete(lastDirectorySync.keys().next().value as string);
      void upsertUserProfile({ userId, email, displayName: name }, profile).catch(() => undefined);
    }
    return Response.json(
      {
        id: user.id,
        name,
        firstName: user.firstName ?? "",
        email,
        imageUrl: user.imageUrl,
        profile,
        billing: billing && {
          plan: billing.plan,
          period: billing.period,
          status: billing.status,
          until: billing.until,
          accessEndsAt: accessEndsAt(billing),
          startedAt: billing.startedAt ?? null,
          cyclesPaid: billing.cyclesPaid ?? null,
          currency: billing.currency ?? null,
          provider: billing.provider,
        },
        founderMember: founderMember && {
          memberNumber: founderMember.memberNumber,
          meetStatus: founderMember.meetStatus,
          userNote: founderMember.userNote,
          meetUrl: founderMember.meetUrl,
          bookingUrl: founderMember.bookingUrl,
        },
        foundersStats,
        ownedMarketplaceIds: marketplaceOwnership.expandedIds,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 404) {
      return Response.json({ error: "Account not found." }, { status: 404 });
    }
    return Response.json({ error: "Account lookup temporarily unavailable." }, { status: 503 });
  }
}
