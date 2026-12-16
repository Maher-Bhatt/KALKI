import { requireAdmin } from "@/lib/adminAuth";
import { CAMPAIGN_SEGMENTS, type SegmentKey } from "@/lib/emailCampaignCore";
import { previewAudienceCampaign } from "@/lib/emailCampaigns";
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

  const body = (await request.json().catch(() => ({}))) as {
    segmentKey?: unknown;
    subjectTpl?: unknown;
    bodyTpl?: unknown;
    ctaLabel?: unknown;
    ctaUrl?: unknown;
  };
  const seg = String(body.segmentKey || "all_opted_in");
  if (!VALID_SEGMENTS.has(seg)) {
    return Response.json({ error: "Unknown segment." }, { status: 400 });
  }

  const preview = await previewAudienceCampaign({
    segmentKey: seg as SegmentKey,
    subjectTpl: String(body.subjectTpl || "").slice(0, 200),
    bodyTpl: String(body.bodyTpl || "").slice(0, 8000),
    ctaLabel: String(body.ctaLabel || "").slice(0, 80),
    ctaUrl: String(body.ctaUrl || "").slice(0, 300),
  });
  return Response.json({ ok: true, ...preview }, { headers: { "Cache-Control": "no-store" } });
}
