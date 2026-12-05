import { auth, clerkClient } from "@clerk/nextjs/server";
import { getBugDashboard } from "@/lib/bugReports";

/** Authenticated web summary of the signed-in user's KALKI bug reports and reward points. */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in to view contributor rewards." }, { status: 401 });

  try {
    let email = "";
    let displayName = "";
    try {
      const client = await clerkClient();
      const user = await client.users.getUser(userId);
      email = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? "";
      displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "";
    } catch {
      // Clerk metadata fetch is optional when reading Neon rewards.
    }
    const dashboard = await getBugDashboard(userId, { email, displayName });
    return Response.json({ ok: true, ...dashboard }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "contributor rewards are temporarily unavailable." }, { status: 503 });
  }
}
