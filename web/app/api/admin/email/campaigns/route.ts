import { requireAdmin } from "@/lib/adminAuth";
import { CAMPAIGN_SEGMENTS, CAMPAIGN_TEMPLATES, type SegmentKey, type TemplateKey } from "@/lib/emailCampaignCore";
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
  if (!VALID_SEGMENTS.has(seg)) return Response.json({ error: "Invalid segment." }, { status: 400 });
  if (!VALID_TEMPLATES.has(tpl)) return Response.json({ error: "Invalid template." }, { status: 400 });
  if (!title || !subjectTpl || !bodyTpl) {
    return Response.json({ error: "Title, subject and body are required." }, { status: 400 });
  }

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
