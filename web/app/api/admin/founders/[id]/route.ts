import { after } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { sanitizeMeetUrl, updateFounderMeetAdmin, type FounderMeetStatus } from "@/lib/billing/founders";
import { deliverFoundersMeetMail } from "@/lib/emailReceipts";
import { refuseCrossSite } from "@/lib/sameOrigin";

const NO_STORE = { "Cache-Control": "no-store" };
const VALID_STATUSES = new Set<FounderMeetStatus>(["pending", "requested", "scheduled", "completed"]);

/** Admin route to set a Google Meet / booking URL and status for a First-100 Founding Member. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const check = await requireAdmin();
  if (!check.ok) {
    const status = check.reason === "unauthenticated" ? 401 : 403;
    return Response.json({ error: status === 401 ? "Sign in required." : "Forbidden." }, { status });
  }
  const { id } = await context.params;
  if (!/^user_[A-Za-z0-9]{8,64}$/.test(id)) {
    return Response.json({ error: "Unknown user." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as { meetStatus?: unknown; meetUrl?: unknown; notifyEmail?: unknown };
  let meetStatus: FounderMeetStatus | undefined;
  if (body.meetStatus !== undefined) {
    if (typeof body.meetStatus !== "string" || !VALID_STATUSES.has(body.meetStatus as FounderMeetStatus)) {
      return Response.json({ error: "Invalid status." }, { status: 400 });
    }
    meetStatus = body.meetStatus as FounderMeetStatus;
  }

  let meetUrl: string | undefined;
  if (body.meetUrl !== undefined) {
    const clean = sanitizeMeetUrl(body.meetUrl);
    if (clean === null) {
      return Response.json({ error: "Meet link must start with https:// (or be empty)." }, { status: 400 });
    }
    meetUrl = clean;
  }

  const updated = await updateFounderMeetAdmin(id, { meetStatus, meetUrl });
  if (!updated) {
    return Response.json({ error: "Founding member not found." }, { status: 404 });
  }
  const shouldEmail = body.notifyEmail !== false && (updated.meetStatus === "scheduled" || Boolean(updated.meetUrl) || body.notifyEmail === true);
  if (shouldEmail) {
    after(async () => {
      await deliverFoundersMeetMail({
        userId: id,
        memberNumber: updated.memberNumber,
        meetStatus: updated.meetStatus,
        meetUrl: updated.meetUrl || undefined,
      });
    });
  }
  return Response.json({ ok: true, member: updated }, { headers: NO_STORE });
}
