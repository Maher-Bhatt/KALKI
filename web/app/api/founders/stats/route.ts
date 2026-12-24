import { auth } from "@clerk/nextjs/server";
import { foundersStatsCacheControl } from "@/lib/billing/core";
import { getFounderMember, getFoundersClubStats } from "@/lib/billing/founders";
import { desktopUser } from "@/lib/desktopAuth";
import { rateLimit } from "@/lib/rateLimit";

/**
 * Live Founders Circle (first 100 paid subscribers) counter for AuthWindow, Onboarding,
 * and pricing UI. Unauthenticated callers get CDN-cacheable public stats; signed-in callers
 * (Clerk session or desktop bearer token) also receive `mySpot` with `no-store`.
 */
export async function GET(request: Request) {
  let userId: string | null = desktopUser(request.headers.get("authorization"));
  if (!userId) {
    try {
      const session = await auth();
      userId = session?.userId ?? null;
    } catch {
      userId = null;
    }
  }

  const limited = await rateLimit(request, "founders_stats", 60, 60_000, userId);
  if (limited) return limited;

  const [stats, founderMember] = await Promise.all([
    getFoundersClubStats(),
    userId ? getFounderMember(userId) : Promise.resolve(null),
  ]);

  if (!userId) {
    return Response.json(stats, {
      headers: { "Cache-Control": foundersStatsCacheControl(false) },
    });
  }

  return Response.json(
    {
      ...stats,
      mySpot: founderMember
        ? {
            memberNumber: founderMember.memberNumber,
            meetStatus: founderMember.meetStatus,
            userNote: founderMember.userNote,
            meetUrl: founderMember.meetUrl,
            bookingUrl: founderMember.bookingUrl,
          }
        : null,
    },
    { headers: { "Cache-Control": foundersStatsCacheControl(true) } },
  );
}
