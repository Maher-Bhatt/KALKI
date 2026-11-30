import { clerkClient } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { cleanProfile } from "@/lib/profile";
import { rateLimit } from "@/lib/rateLimit";

/** Save the KALKI profile with the account (merged over what's there, validated). */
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
    const current = cleanProfile((user.privateMetadata as Record<string, unknown>)?.kalki);
    const next = cleanProfile(body, current);
    await client.users.updateUserMetadata(userId, { privateMetadata: { kalki: next } });
    return Response.json({ profile: next }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Couldn't save your profile. Try again." }, { status: 502 });
  }
}
