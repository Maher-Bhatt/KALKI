import { releaseProviders } from "@/lib/cloudAi";
import { authorizedRelease, composeRelease, releaseInput } from "@/lib/releaseMail";
import { createCampaignSnapshot, dispatchNextCampaignChunk, ensureCampaignsSchema } from "@/lib/emailCampaigns";
import { emailConfigured } from "@/lib/email";
import { getUnsubscribeSecret } from "@/lib/emailTokens";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!authorizedRelease(req.headers.get("authorization"))) return new Response(null, { status: 401 });
  const payload = await req.json().catch(() => null);
  const drain = payload?.action === "drain";
  const release = drain ? null : releaseInput(payload);
  if (!drain && !release) return new Response("Use a stable version and customer-facing bullet points.", { status: 422 });
  if (!emailConfigured() || !getUnsubscribeSecret()) return new Response(null, { status: 503 });
  const sql = await ensureCampaignsSchema();
  if (!sql) return new Response(null, { status: 503 });

  if (release) {
    const [existing] = await sql`SELECT id FROM kalki_email_campaigns WHERE id = ${release.id}`;
    if (!existing) {
      const draft = await composeRelease(release, releaseProviders());
      const campaign = await createCampaignSnapshot({
        ...draft, templateKey: "release_news", segmentKey: "all_opted_in",
        ctaLabel: "Read the release notes",
        ctaUrl: "https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v" + release.version,
        releaseId: release.id, createdBy: "release-publisher",
      });
      if (!campaign) return new Response(null, { status: 503 });
    }
  }

  const [next] = await sql`
    SELECT c.id FROM kalki_email_campaigns c
    WHERE c.created_by = 'release-publisher' AND c.template_key = 'release_news'
      AND EXISTS (SELECT 1 FROM kalki_email_campaign_recipients r
        WHERE r.campaign_id = c.id AND r.status IN ('queued','sending'))
    ORDER BY c.created_at LIMIT 1
  `;
  if (!next) return Response.json({ state: "idle" });
  // A schedule tick and a new publication can arrive together. Serialize automatic sends.
  await sql`CREATE TABLE IF NOT EXISTS kalki_release_worker (id int PRIMARY KEY, until_ms bigint NOT NULL)`;
  const now = Date.now();
  const [lease] = await sql`INSERT INTO kalki_release_worker VALUES (1, ${now + 90000})
    ON CONFLICT (id) DO UPDATE SET until_ms = EXCLUDED.until_ms
    WHERE kalki_release_worker.until_ms < ${now} RETURNING id`;
  if (!lease) return Response.json({ state: "queued" });
  const result = await dispatchNextCampaignChunk(String(next.id));
  return Response.json({
    id: next.id, sent: result.sentInChunk, remaining: result.campaign?.queuedCount,
    capped: result.capped ?? false, review: result.unknownPromoted,
  }, { status: result.ok && !result.unknownPromoted ? 200 : 502 });
}
