import { ensureCampaignsSchema } from "@/lib/emailCampaigns";
import { readFeedback } from "@/lib/feedback";
import { refuseCrossSite } from "@/lib/sameOrigin";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  const blocked = refuseCrossSite(req);
  if (blocked) return blocked;
  if (!req.headers.get("content-type")?.startsWith("application/json") || Number(req.headers.get("content-length")) > 8192)
    return Response.json({ ok: false }, { status: 400 });
  const item = readFeedback(await req.json().catch(() => null));
  if (!item) return Response.json({ ok: false }, { status: 400 });
  try {
    const limited = await rateLimit(req, "feedback", 15, 60_000);
    if (limited) return limited;
    const sql = await ensureCampaignsSchema();
    if (!sql) return Response.json({ ok: false }, { status: 503 });
    const now = Date.now();
    const result = await sql`
      INSERT INTO kalki_feedback (invite, campaign_id, reason, note, created_at)
      SELECT r.feedback_invite, r.campaign_id, ${item.reason}, ${item.note}, ${now}
      FROM kalki_email_campaign_recipients r JOIN kalki_email_campaigns c ON c.id = r.campaign_id
      WHERE r.feedback_invite = ${item.invite}::uuid AND c.template_key = 'lapsed_feedback'
        AND r.status = 'sent' AND r.sent_at >= ${now - 30 * 86400000}
      ON CONFLICT (invite) DO NOTHING RETURNING 1`;
    return result.length ? Response.json({ ok: true }) : Response.json({ ok: false }, { status: 410 });
  } catch { return Response.json({ ok: false }, { status: 503 }); }
}
