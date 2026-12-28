import { getUnsubscribeSecret } from "@/lib/emailTokens";
import { setWelcome, welcomeStats } from "@/lib/welcomeDelivery";
import { requireAdmin } from "@/lib/adminAuth";
import { feedbackFormValid, validCampaignAudience, CAMPAIGN_SEGMENTS, CAMPAIGN_TEMPLATES, type SegmentKey, type TemplateKey } from "@/lib/emailCampaignCore";
import { createCampaignSnapshot, listEmailCampaigns } from "@/lib/emailCampaigns";
import { refuseCrossSite } from "@/lib/sameOrigin";

const VALID_SEGMENTS = new Set<string>(CAMPAIGN_SEGMENTS.map((s) => s.key));
const VALID_TEMPLATES = new Set<string>(CAMPAIGN_TEMPLATES.map((t) => t.key));

export async function GET() {
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json(
      { error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." },
      { status: check.reason === "unauthenticated" ? 401 : 403 },
    );
  }
  const campaigns = await listEmailCampaigns(25);
  return Response.json({ ok: true, campaigns }, { headers: { "Cache-Control": "no-store" } });
}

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
  const body = (await request.json().catch(() => ({}))) as {
    title?: unknown;
    templateKey?: unknown;
    segmentKey?: unknown;
    subjectTpl?: unknown;
    bodyTpl?: unknown;
    ctaLabel?: unknown;
    ctaUrl?: unknown;
  };
  const seg = String(body.segmentKey || "");
  const tpl = String(body.templateKey || "custom");
  const title = String(body.title || "").trim();
  const subjectTpl = String(body.subjectTpl || "").trim();
  const bodyTpl = String(body.bodyTpl || "").trim();
  if (String(body.subjectTpl || "").length > 200 || String(body.bodyTpl || "").length > 8000 || String(body.ctaLabel || "").length > 80 || String(body.ctaUrl || "").length > 300) return Response.json({ error: "Shorten the subject, message or button fields." }, { status: 400 });
  if (!feedbackFormValid(tpl, body.ctaUrl, body.ctaLabel)) return Response.json({ error: "Choose the KALKI form or a Google Forms responder link and enter a button label." }, { status: 400 });
  if (!validCampaignAudience(tpl, seg)) return Response.json({ error: "Review invitations require the review audience. Choose a marketing audience for other campaigns." }, { status: 400 });
  if (!VALID_SEGMENTS.has(seg)) return Response.json({ error: "Invalid segment." }, { status: 400 });
  if (!VALID_TEMPLATES.has(tpl)) return Response.json({ error: "Invalid template." }, { status: 400 });
  if (!title || !subjectTpl || !bodyTpl) {
    return Response.json({ error: "Title, subject and body are required." }, { status: 400 });
  }

  if (!getUnsubscribeSecret()) return Response.json({ error: "Configure the unsubscribe secret before creating campaigns." }, { status: 503 });
  const campaign = await createCampaignSnapshot({
    title,
    templateKey: tpl as TemplateKey,
    segmentKey: seg as SegmentKey,
    subjectTpl,
    bodyTpl,
    ctaLabel: String(body.ctaLabel || "").trim(),
    ctaUrl: String(body.ctaUrl || "").trim(),
    createdBy: check.userId,
  });
  if (!campaign) {
    return Response.json({ error: "Database unavailable for campaign snapshots." }, { status: 503 });
  }
  return Response.json({ ok: true, campaign }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  const check = await requireAdmin();
  if (!check.ok) return Response.json({ error: "Admin access required." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.welcomeEnabled !== "boolean") return Response.json({ error: "Choose on or off." }, { status: 400 });
  const ok = await setWelcome(body.welcomeEnabled, check.userId).catch(() => false);
  if (!ok) return Response.json({ error: "Check database and sender configuration." }, { status: 503 });
  return Response.json({ welcome: await welcomeStats() }, { headers: { "Cache-Control": "no-store" } });
}
