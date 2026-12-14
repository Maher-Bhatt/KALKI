import { auth } from "@clerk/nextjs/server";
import { getFounderMember, submitFounderMeetRequest } from "@/lib/billing/founders";
import { rateLimit } from "@/lib/rateLimit";
import { refuseCrossSite } from "@/lib/sameOrigin";

const NO_STORE = { "Cache-Control": "no-store" };

/** Allows a First-100 Paid User to request / update their preferred 1-on-1 Founder Meet details. */
export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in required." }, { status: 401 });

  const limited = await rateLimit(request, "founders_meet", 10, 60_000, userId);
  if (limited) return limited;

  const member = await getFounderMember(userId);
  if (!member) {
    return Response.json({ error: "Founders Circle meet access is reserved for the first 100 paid members." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { note?: unknown };
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length < 3 || note.length > 300) {
    return Response.json({ error: "Share your preferred time, timezone, or contact handle (3–300 chars)." }, { status: 400 });
  }

  const updated = await submitFounderMeetRequest(userId, note);
  if (!updated) {
    return Response.json({ error: "Could not save your meet request right now." }, { status: 503 });
  }
  return Response.json({ ok: true, member: updated }, { headers: NO_STORE });
}
