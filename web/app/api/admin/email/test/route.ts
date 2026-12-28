import { currentAccount } from "@/lib/account";
import { requireAdmin } from "@/lib/adminAuth";
import { feedbackFormValid, validCampaignAudience, CAMPAIGN_SEGMENTS, type TemplateKey, type SegmentKey } from "@/lib/emailCampaignCore";
import { sendCampaignSelfTest } from "@/lib/emailCampaigns";
import { refuseCrossSite } from "@/lib/sameOrigin";

const VALID_SEGMENTS = new Set<string>(CAMPAIGN_SEGMENTS.map((s) => s.key));

export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json(
      { error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." },
      { status: check.reason === "unauthenticated" ? 401 : 403 },
    );
  }
  const account = await currentAccount();
  if (!account?.email) {
    return Response.json({ error: "Admin account email missing." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    segmentKey?: unknown;
    templateKey?: unknown;
    subjectTpl?: unknown;
    bodyTpl?: unknown;
    ctaLabel?: unknown;
    ctaUrl?: unknown;
  };
  const seg = String(body.segmentKey || "all_opted_in");
  const tpl = String(body.templateKey || "custom");
  if (String(body.subjectTpl || "").length > 200 || String(body.bodyTpl || "").length > 8000 || String(body.ctaLabel || "").length > 80 || String(body.ctaUrl || "").length > 300) return Response.json({ error: "Shorten the subject, message or button fields." }, { status: 400 });
  if (!feedbackFormValid(tpl, body.ctaUrl, body.ctaLabel)) return Response.json({ error: "Choose the KALKI form or a Google Forms responder link and enter a button label." }, { status: 400 });
  if (!validCampaignAudience(tpl, seg)) return Response.json({ error: "Review invitations require the review audience. Choose a marketing audience for other campaigns." }, { status: 400 });
  if (!VALID_SEGMENTS.has(seg)) return Response.json({ error: "Unknown segment." }, { status: 400 });
  const subjectTpl = String(body.subjectTpl || "").trim();
  const bodyTpl = String(body.bodyTpl || "").trim();
  if (!subjectTpl || !bodyTpl) return Response.json({ error: "Subject and body required." }, { status: 400 });

  const res = await sendCampaignSelfTest({
    adminUserId: account.userId,
    adminEmail: account.email,
    adminName: account.name.split(" ")[0] || "Admin",
    templateKey: tpl as TemplateKey,
    segmentKey: seg as SegmentKey,
    subjectTpl: subjectTpl.slice(0, 200),
    bodyTpl: bodyTpl.slice(0, 8000),
    ctaLabel: String(body.ctaLabel || "").slice(0, 80),
    ctaUrl: String(body.ctaUrl || "").slice(0, 300),
  });
  if (!res.ok) {
    return Response.json({ error: res.error || (res.skipped ? "Email service not configured." : "Test send failed.") }, { status: 500 });
  }
  return Response.json({ ok: true, sentTo: account.email }, { headers: { "Cache-Control": "no-store" } });
}
