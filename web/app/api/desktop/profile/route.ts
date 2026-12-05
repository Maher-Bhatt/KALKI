import { clerkClient } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { cleanProfile } from "@/lib/profile";
import { cleanBilling, effectivePlan } from "@/lib/billing/core";
import { rateLimit } from "@/lib/rateLimit";
import { upsertUserProfile } from "@/lib/userDirectory";

/** Save the KALKI profile with Clerk privateMetadata AND Neon `kalki_user_profiles`. */
export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const limited = await rateLimit(request, "profile", 30, 60_000, userId);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    const meta = user.privateMetadata as Record<string, unknown>;
    const current = cleanProfile(meta?.kalki);
    const next = { ...cleanProfile(body, current), plan: effectivePlan(cleanBilling(meta?.kalkiBilling)) };
    await client.users.updateUserMetadata(userId, { privateMetadata: { kalki: next } });
    const email = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? "";
    const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || email.split("@")[0] || "";
    try {
      await upsertUserProfile({ userId, email, displayName }, next);
    } catch (err) {
      console.error("user directory upsert failed:", err instanceof Error ? err.message : err);
    }
    return Response.json({ profile: next }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Couldn't save your profile. Try again." }, { status: 502 });
  }
}
