import { requireAdmin } from "@/lib/adminAuth";
import { dispatchNextCampaignChunk } from "@/lib/emailCampaigns";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json(
      { error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." },
      { status: check.reason === "unauthenticated" ? 401 : 403 },
    );
  }
  const { id } = await ctx.params;
  if (!/^cmp_[A-Za-z0-9]{6,32}$/.test(id)) {
    return Response.json({ error: "Invalid campaign id." }, { status: 400 });
  }
  const res = await dispatchNextCampaignChunk(id);
  if (!res.ok) {
    return Response.json({ error: res.error || "Dispatch failed.", ...res }, { status: 500 });
  }
  return Response.json(res, { headers: { "Cache-Control": "no-store" } });
}
