import { getUnsubscribeSecret } from "@/lib/emailTokens";
import "server-only";
import { accountName } from "./desktopChannel";
import { feedbackUrl } from "./feedback";
import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import { classifyAdminUserState } from "@/lib/adminPolicy";
import { cleanBilling } from "@/lib/billing/core";
import { ensureFoundersSchema } from "@/lib/billing/founders";
import { ensureTrialSchema } from "@/lib/billing/trial";
import { getNeonDb } from "@/lib/db";
import { sendEmail, sendEmailBatch, type Mail } from "@/lib/email";
import {
  chunkIdempotencyKey,
  chunkItems,
  filterAudienceSegment,
  feedbackFormValid,
  parseMarketingDailyCap,
  renderCampaignMail,
  validCampaignAudience,
  type AudienceMember,
  type SegmentKey,
  type TemplateKey,
} from "@/lib/emailCampaignCore";
import {
  claimEmailDelivery,
  countMarketingSendsLast24h,
  markEmailFailed,
  markEmailSent,
} from "@/lib/emailDeliveries";
import {
  buildNonBillingUnsubscribeMeta,
  ensureEmailPrefsSchema,
  stampLastReviewAsked,
} from "@/lib/emailPrefs";

const UNKNOWN_CHUNK_AGE_MS = 24 * 60 * 60 * 1000;
let ready: Promise<void> | null = null;

export interface EmailCampaignSummary {
  id: string;
  title: string;
  templateKey: TemplateKey;
  segmentKey: SegmentKey;
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel: string;
  ctaUrl: string;
  status: "draft" | "sending" | "completed" | "paused";
  totalCount: number;
  sentCount: number;
  failedCount: number;
  unknownCount: number;
  queuedCount: number;
  skippedCount: number;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export async function ensureCampaignsSchema(dbOverride?: NeonQueryFunction<false, false> | null): Promise<NeonQueryFunction<false, false> | null> {
  const sql = dbOverride ?? getNeonDb();
  if (!sql) return null;
  if (!dbOverride) {
    ready ??= (async () => {
      await sql`CREATE TABLE IF NOT EXISTS kalki_email_campaigns (
        id           TEXT PRIMARY KEY,
        title        TEXT NOT NULL,
        template_key TEXT NOT NULL,
        segment_key  TEXT NOT NULL,
        subject_tpl  TEXT NOT NULL,
        body_tpl     TEXT NOT NULL,
        cta_label    TEXT NOT NULL DEFAULT '',
        cta_url      TEXT NOT NULL DEFAULT '',
        status       TEXT NOT NULL,
        total_count  INT NOT NULL DEFAULT 0,
        sent_count   INT NOT NULL DEFAULT 0,
        failed_count INT NOT NULL DEFAULT 0,
        unknown_count INT NOT NULL DEFAULT 0,
        created_by   TEXT NOT NULL,
        created_at   BIGINT NOT NULL,
        updated_at   BIGINT NOT NULL
      )`;
      await sql`CREATE TABLE IF NOT EXISTS kalki_email_campaign_recipients (
        campaign_id       TEXT NOT NULL,
        user_id           TEXT NOT NULL,
        email             TEXT NOT NULL,
        chunk_index       INT NOT NULL,
        idempotency_key   TEXT NOT NULL,
        rendered_subject  TEXT NOT NULL,
        rendered_html     TEXT NOT NULL,
        rendered_text     TEXT NOT NULL,
        headers_json      TEXT NOT NULL,
        status            TEXT NOT NULL,
        resend_id         TEXT,
        error             TEXT,
        sent_at           BIGINT,
        updated_at        BIGINT NOT NULL,
        PRIMARY KEY (campaign_id, user_id)
      )`;
      await sql`ALTER TABLE kalki_email_campaign_recipients ADD COLUMN IF NOT EXISTS feedback_invite UUID`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS kalki_feedback_invite_idx ON kalki_email_campaign_recipients(feedback_invite) WHERE feedback_invite IS NOT NULL`;
      await sql`CREATE TABLE IF NOT EXISTS kalki_feedback (
        invite UUID PRIMARY KEY, campaign_id TEXT NOT NULL, reason TEXT NOT NULL,
        note TEXT NOT NULL CHECK (char_length(note) <= 1000), created_at BIGINT NOT NULL
      )`;
      await sql`CREATE INDEX IF NOT EXISTS kalki_email_camp_rec_status_idx ON kalki_email_campaign_recipients (campaign_id, status, chunk_index)`;
    })().catch((err) => {
      ready = null;
      throw err;
    });
    await ready;
  }
  return sql;
}

export async function loadAudienceMembers(): Promise<AudienceMember[]> {
  const client = await clerkClient();
  const users: Awaited<ReturnType<typeof client.users.getUserList>>["data"] = [];
  for (;;) {
    const page = await client.users.getUserList({ limit: 500, offset: users.length, orderBy: "+created_at" });
    users.push(...page.data);
    if (!page.data.length || users.length >= page.totalCount) break;
  }

  const sql = getNeonDb();
  const usageUsers = new Set<string>();
  const founderUsers = new Set<string>();
  const buyerUsers = new Set<string>();
  const prefsByUser = new Map<string, {
    marketingOptIn: boolean;
    reviewOptIn: boolean;
    bounced: boolean;
    complained: boolean;
    unsubscribedAt: number | null;
    lastReviewAskedAt: number | null;
  }>();

  if (sql) {
    await Promise.all([
      ensureTrialSchema().catch(() => {}),
      ensureFoundersSchema().catch(() => {}),
      ensureEmailPrefsSchema().catch(() => null),
    ]);
    const [uRows, fRows, mRows, pRows] = await Promise.all([
      sql`SELECT DISTINCT user_id FROM kalki_daily_usage`.catch(() => []),
      sql`SELECT user_id FROM kalki_founders_club`.catch(() => []),
      sql`SELECT DISTINCT user_id FROM marketplace_orders WHERE status = 'paid'`.catch(() => []),
      sql`SELECT user_id, marketing_opt_in, review_opt_in, bounced, complained, unsubscribed_at, last_review_asked_at FROM kalki_email_prefs`,
    ]);
    for (const r of uRows as Array<{ user_id: string }>) usageUsers.add(String(r.user_id));
    for (const r of fRows as Array<{ user_id: string }>) founderUsers.add(String(r.user_id));
    for (const r of mRows as Array<{ user_id: string }>) buyerUsers.add(String(r.user_id));
    for (const r of pRows as Array<Record<string, unknown>>) {
      prefsByUser.set(String(r.user_id), {
        marketingOptIn: Boolean(r.marketing_opt_in),
        reviewOptIn: Boolean(r.review_opt_in),
        bounced: Boolean(r.bounced),
        complained: Boolean(r.complained),
        unsubscribedAt: r.unsubscribed_at != null ? Number(r.unsubscribed_at) : null,
        lastReviewAskedAt: r.last_review_asked_at != null ? Number(r.last_review_asked_at) : null,
      });
    }
  }

  const now = Date.now();
  return users.map((u) => {
    const primary = u.emailAddresses.find(e => e.id === u.primaryEmailAddressId);
    const email = !u.banned && !u.locked && primary?.verification?.status === "verified" ? primary.emailAddress : "";
    const billing = cleanBilling((u.privateMetadata as Record<string, unknown>)?.kalkiBilling);
    const classified = classifyAdminUserState(billing, now);
    const p = prefsByUser.get(u.id);
    return {
      userId: u.id,
      email: email.trim(),
      firstName: accountName((u.privateMetadata?.kalki as { name?: unknown } | undefined)?.name, u.firstName, u.username).split(" ")[0],
      plan: classified.plan,
      userState: classified.state,
      isFounder: founderUsers.has(u.id),
      isMarketplaceBuyer: buyerUsers.has(u.id),
      signedUpAt: u.createdAt,
      hasUsage: usageUsers.has(u.id),
      marketingOptIn: p?.marketingOptIn ?? false,
      reviewOptIn: p?.reviewOptIn ?? false,
      bounced: p?.bounced ?? false,
      complained: p?.complained ?? false,
      unsubscribedAt: p?.unsubscribedAt ?? null,
      lastReviewAskedAt: p?.lastReviewAskedAt ?? null,
    };
  });
}

export async function previewAudienceCampaign(params: {
  templateKey: TemplateKey;
  segmentKey: SegmentKey;
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel?: string;
  ctaUrl?: string;
}) {
  const members = await loadAudienceMembers();
  const eligible = filterAudienceSegment(members, params.segmentKey);
  const sampleMember: AudienceMember = eligible[0] ?? {
    userId: "sample",
    email: "member@getkalki.xyz",
    firstName: "Asha",
    plan: "pro",
    userState: "paid",
    isFounder: false,
    isMarketplaceBuyer: false,
    signedUpAt: Date.now() - 10 * 86400_000,
    hasUsage: true,
    marketingOptIn: true,
    reviewOptIn: true,
    bounced: false,
    complained: false,
    unsubscribedAt: null,
    lastReviewAskedAt: null,
  };
  const scope = params.segmentKey === "review_cohort" ? "review" : "marketing";
  const unsub = buildNonBillingUnsubscribeMeta({
    userId: sampleMember.userId,
    email: sampleMember.email,
    scope,
  });
  const rendered = renderCampaignMail({
    templateKey: params.templateKey,
    subjectTpl: params.subjectTpl,
    bodyTpl: params.bodyTpl,
    ctaLabel: params.ctaLabel,
    ctaUrl: params.ctaUrl,
    member: sampleMember,
    footerHtml: unsub.footerHtml,
  });
  return {
    totalEligible: eligible.length,
    sampleEmails: eligible.slice(0, 8).map((m) => ({
      email: m.email,
      firstName: m.firstName || "there",
      plan: m.plan,
    })),
    preview: rendered,
    dailyCap: parseMarketingDailyCap(),
  };
}

export async function sendCampaignSelfTest(params: {
  adminUserId: string;
  adminEmail: string;
  adminName: string;
  templateKey: TemplateKey;
  segmentKey: SegmentKey;
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel?: string;
  ctaUrl?: string;
}) {
  const scope = params.segmentKey === "review_cohort" ? "review" : "marketing";
  const unsub = buildNonBillingUnsubscribeMeta({
    userId: params.adminUserId,
    email: params.adminEmail,
    scope,
  });
  const rendered = renderCampaignMail({
    templateKey: params.templateKey,
    subjectTpl: `[TEST] ${params.subjectTpl}`,
    bodyTpl: params.bodyTpl,
    ctaLabel: params.ctaLabel,
    ctaUrl: params.ctaUrl,
    member: { firstName: params.adminName || "Admin", plan: "ultra" },
    footerHtml: unsub.footerHtml,
  });
  return sendEmail({
    from: process.env.EMAIL_MARKETING_FROM || process.env.EMAIL_FROM,
    to: params.adminEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    headers: unsub.headers,
    tags: [{ name: "kind", value: "campaign_test" }],
  });
}

export async function createCampaignSnapshot(params: {
  title: string;
  templateKey: TemplateKey;
  segmentKey: SegmentKey;
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel: string;
  ctaUrl: string;
  createdBy: string;
  releaseId?: string;
}): Promise<EmailCampaignSummary | null> {
  if (!feedbackFormValid(params.templateKey, params.ctaUrl, params.ctaLabel)) return null;
  if (!validCampaignAudience(params.templateKey, params.segmentKey) || !getUnsubscribeSecret()) return null;
  const sql = await ensureCampaignsSchema().catch(() => null);
  if (!sql) return null;

  const members = await loadAudienceMembers();
  const seen = new Set<string>();
  const eligible = filterAudienceSegment(members, params.segmentKey).filter(m => {
    const key = m.email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const id = params.releaseId ?? `cmp_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const now = Date.now();
  const scope = params.segmentKey === "review_cohort" ? "review" : "marketing";
  const chunks = chunkItems(eligible, Math.min(100, parseMarketingDailyCap()));

  const operations = [sql`
    INSERT INTO kalki_email_campaigns (
      id, title, template_key, segment_key, subject_tpl, body_tpl, cta_label, cta_url,
      status, total_count, sent_count, failed_count, unknown_count, created_by, created_at, updated_at
    ) VALUES (
      ${id}, ${params.title.slice(0, 140)}, ${params.templateKey}, ${params.segmentKey},
      ${params.subjectTpl}, ${params.bodyTpl}, ${params.ctaLabel.slice(0, 80)}, ${params.ctaUrl.slice(0, 300)},
      ${eligible.length === 0 ? "completed" : "draft"}, ${eligible.length}, 0, 0, 0,
      ${params.createdBy}, ${now}, ${now}
    )
  `];

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunk = chunks[cIdx];
    const idemKey = chunkIdempotencyKey(id, cIdx);
    const rows = chunk.map(m => {
      const invite = params.templateKey === "lapsed_feedback" && params.ctaUrl.trim() === feedbackUrl ? randomUUID() : null;
      const unsub = buildNonBillingUnsubscribeMeta({ userId: m.userId, email: m.email, scope });
      const rendered = renderCampaignMail({
        templateKey: params.templateKey,
        subjectTpl: params.subjectTpl,
        bodyTpl: params.bodyTpl,
        ctaLabel: params.ctaLabel,
        ctaUrl: invite ? feedbackUrl + "#" + invite : params.ctaUrl,
        member: m,
        footerHtml: unsub.footerHtml,
      });
      return { invite, user_id: m.userId, email: m.email, subject: rendered.subject,
        html: rendered.html, plain: rendered.text, headers: JSON.stringify(unsub.headers) };
    });
    operations.push(sql`
      INSERT INTO kalki_email_campaign_recipients (
        campaign_id, user_id, email, chunk_index, idempotency_key,
        rendered_subject, rendered_html, rendered_text, headers_json, status, updated_at, feedback_invite
      )
      SELECT ${id}, user_id, email, ${cIdx}, ${idemKey}, subject, html, plain, headers, 'queued', ${now}, invite
      FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        AS r(user_id text, email text, subject text, html text, plain text, headers text, invite uuid)
    `);
  }
  // Never expose half a snapshot to a scheduled dispatch or a concurrent publish event.
  await sql.transaction(operations);

  return getCampaignSummary(id);
}

async function refreshCampaignCounters(sql: NeonQueryFunction<false, false>, campaignId: string): Promise<EmailCampaignSummary | null> {
  const now = Date.now();
  const countsRows = (await sql`
    SELECT status, COUNT(*)::int AS c
    FROM kalki_email_campaign_recipients
    WHERE campaign_id = ${campaignId}
    GROUP BY status
  `) as Array<{ status: string; c: number | string }>;

  let sent = 0;
  let failed = 0;
  let unknown = 0;
  let queued = 0;
  let sending = 0;
  let skipped = 0;
  for (const r of countsRows) {
    const count = Number(r.c || 0);
    if (r.status === "sent") sent += count;
    else if (r.status === "failed") failed += count;
    else if (r.status === "unknown") unknown += count;
    else if (r.status === "queued") queued += count;
    else if (r.status === "sending") sending += count;
    else if (r.status === "skipped_optout") skipped += count;
  }

  const nextStatus = queued === 0 && sending === 0 ? "completed" : sending > 0 ? "sending" : "paused";
  await sql`
    UPDATE kalki_email_campaigns
    SET sent_count = ${sent},
        failed_count = ${failed},
        unknown_count = ${unknown},
        status = ${nextStatus},
        updated_at = ${now}
    WHERE id = ${campaignId}
  `;

  const campRows = (await sql`SELECT * FROM kalki_email_campaigns WHERE id = ${campaignId} LIMIT 1`) as Array<Record<string, unknown>>;
  const c = campRows[0];
  if (!c) return null;
  return {
    id: String(c.id),
    title: String(c.title),
    templateKey: String(c.template_key) as TemplateKey,
    segmentKey: String(c.segment_key) as SegmentKey,
    subjectTpl: String(c.subject_tpl),
    bodyTpl: String(c.body_tpl),
    ctaLabel: String(c.cta_label || ""),
    ctaUrl: String(c.cta_url || ""),
    status: String(c.status) as EmailCampaignSummary["status"],
    totalCount: Number(c.total_count || 0),
    sentCount: sent,
    failedCount: failed,
    unknownCount: unknown,
    queuedCount: queued,
    skippedCount: skipped,
    createdBy: String(c.created_by || ""),
    createdAt: Number(c.created_at || 0),
    updatedAt: now,
  };
}

export async function getCampaignSummary(campaignId: string): Promise<EmailCampaignSummary | null> {
  const sql = await ensureCampaignsSchema().catch(() => null);
  if (!sql) return null;
  return refreshCampaignCounters(sql, campaignId);
}

export async function listEmailCampaigns(limit = 20): Promise<EmailCampaignSummary[]> {
  const sql = await ensureCampaignsSchema().catch(() => null);
  if (!sql) return [];
  const rows = (await sql`SELECT id FROM kalki_email_campaigns ORDER BY created_at DESC LIMIT ${Math.max(1, Math.min(50, limit))}`) as Array<{ id: string }>;
  const out: EmailCampaignSummary[] = [];
  for (const r of rows) {
    const s = await refreshCampaignCounters(sql, r.id);
    if (s) out.push(s);
  }
  return out;
}

export async function dispatchNextCampaignChunk(campaignId: string): Promise<{
  ok: boolean;
  capped?: boolean;
  sentInChunk?: number;
  skippedOptOut?: number;
  unknownPromoted?: number;
  remainingToday?: number;
  campaign?: EmailCampaignSummary | null;
  error?: string;
}> {
  const sql = await ensureCampaignsSchema().catch(() => null);
  if (!sql) return { ok: false, error: "Campaign database unavailable." };
  await ensureEmailPrefsSchema().catch(() => null);

  const now = Date.now();
  // Promote unclear sending rows older than 24 hours to 'unknown' for manual review.
  const staleRes = (await sql`
    UPDATE kalki_email_campaign_recipients
    SET status = 'unknown',
        error = COALESCE(error, 'Unclear status after 24h; verify in Resend before retrying.'),
        updated_at = ${now}
    WHERE campaign_id = ${campaignId}
      AND status = 'sending'
      AND updated_at <= ${now - UNKNOWN_CHUNK_AGE_MS}
    RETURNING user_id
  `) as Array<{ user_id: string }>;

  const dailyCap = parseMarketingDailyCap();
  const sentToday = await countMarketingSendsLast24h();
  const remainingToday = Math.max(0, dailyCap - sentToday);
  if (remainingToday <= 0) {
    const campaign = await refreshCampaignCounters(sql, campaignId);
    return { ok: true, capped: true, sentInChunk: 0, remainingToday: 0, unknownPromoted: staleRes.length, campaign };
  }

  // Pick lowest queued chunk_index; slice at most min(100, remainingToday) recipients.
  const nextChunkRows = (await sql`
    SELECT chunk_index
    FROM kalki_email_campaign_recipients
    WHERE campaign_id = ${campaignId} AND status = 'queued'
    ORDER BY chunk_index ASC
    LIMIT 1
  `) as Array<{ chunk_index: number }>;

  if (!nextChunkRows.length) {
    const campaign = await refreshCampaignCounters(sql, campaignId);
    return { ok: true, sentInChunk: 0, remainingToday, unknownPromoted: staleRes.length, campaign };
  }

  const chunkIdx = Number(nextChunkRows[0].chunk_index);
  const candidates = (await sql`
    SELECT user_id, email, idempotency_key, rendered_subject, rendered_html, rendered_text, headers_json
    FROM kalki_email_campaign_recipients
    WHERE campaign_id = ${campaignId} AND chunk_index = ${chunkIdx} AND status = 'queued'
    ORDER BY user_id ASC
  `) as Array<{
    user_id: string;
    email: string;
    idempotency_key: string;
    rendered_subject: string;
    rendered_html: string;
    rendered_text: string;
    headers_json: string;
  }>;

  if (!candidates.length) {
    const campaign = await refreshCampaignCounters(sql, campaignId);
    return { ok: true, sentInChunk: 0, remainingToday, campaign };
  }
  if (candidates.length > remainingToday) {
    const campaign = await refreshCampaignCounters(sql, campaignId);
    return {
      ok: true,
      capped: true,
      sentInChunk: 0,
      remainingToday,
      unknownPromoted: staleRes.length,
      campaign,
    };
  }

  const campMetaRows = (await sql`SELECT segment_key, template_key FROM kalki_email_campaigns WHERE id = ${campaignId} LIMIT 1`) as Array<{ segment_key: string; template_key: string }>;
  const segKey = (campMetaRows[0]?.segment_key || "all_opted_in") as SegmentKey;

  if (!getUnsubscribeSecret() || !validCampaignAudience(campMetaRows[0]?.template_key, segKey)) {
    return { ok: false, error: "Check the unsubscribe configuration and the snapshot audience before dispatch." };
  }
  if (candidates.some(c => {
    try { return !JSON.parse(c.headers_json)["List-Unsubscribe"]; } catch { return true; }
  })) return { ok: false, error: "This snapshot lacks unsubscribe links. Create a fresh snapshot." };

  // Re-check late unsubscribes/bounces right before dispatch!
  const candidateIds = candidates.map((c) => c.user_id);
  const stillLapsed = new Map<string, string>();
  if (campMetaRows[0].template_key === "lapsed_feedback") {
    const client = await clerkClient();
    const members = await client.users.getUserList({ userId: candidateIds, limit: 100 });
    for (const user of members.data) {
      const primary = user.emailAddresses.find(e => e.id === user.primaryEmailAddressId);
      const billing = cleanBilling(user.privateMetadata.kalkiBilling);
      if (!user.banned && !user.locked && primary?.verification?.status === "verified" && classifyAdminUserState(billing, Date.now()).state === "lapsed") {
        stillLapsed.set(user.id, primary.emailAddress.trim().toLowerCase());
      }
    }
  }
  const livePrefs = (await sql`
    SELECT user_id, email, marketing_opt_in, review_opt_in, bounced, complained, unsubscribed_at
    FROM kalki_email_prefs
    WHERE user_id = ANY(${candidateIds})
  `) as Array<Record<string, unknown>>;
  const prefMap = new Map(livePrefs.map((r) => [String(r.user_id), r]));

  const sendable: typeof candidates = [];
  const skipIds: string[] = [];
  for (const c of candidates) {
    const p = prefMap.get(c.user_id);
    const noLongerLapsed = campMetaRows[0].template_key === "lapsed_feedback"
      && stillLapsed.get(c.user_id) !== c.email.trim().toLowerCase();
    const blocked = segKey === "all_users"
      ? Boolean(p && (Boolean(p.bounced) || Boolean(p.complained) || p.unsubscribed_at != null))
      : noLongerLapsed || !p || String(p.email).trim().toLowerCase() !== c.email.trim().toLowerCase()
        || Boolean(p.bounced) || Boolean(p.complained) || p.unsubscribed_at != null || (segKey === "review_cohort" ? !p.review_opt_in : !p.marketing_opt_in);
    if (blocked) skipIds.push(c.user_id);
    else sendable.push(c);
  }

  if (skipIds.length > 0) {
    await sql`
      UPDATE kalki_email_campaign_recipients
      SET status = 'skipped_optout', updated_at = ${now}
      WHERE status = 'queued' AND campaign_id = ${campaignId} AND user_id = ANY(${skipIds})
    `;
  }

  if (sendable.length === 0) {
    const campaign = await refreshCampaignCounters(sql, campaignId);
    return { ok: true, sentInChunk: 0, skippedOptOut: skipIds.length, unknownPromoted: staleRes.length, remainingToday, campaign };
  }

  const sendableIds = sendable.map((s) => s.user_id);
  const claimed = await sql`
    UPDATE kalki_email_campaign_recipients
    SET status = 'sending', updated_at = ${now}
    WHERE campaign_id = ${campaignId} AND user_id = ANY(${sendableIds}) AND status = 'queued'
    RETURNING user_id
  `;
  if (claimed.length !== sendableIds.length) return { ok: false, error: "Chunk already claimed. Check delivery status." };

  const frozenChunkKey = candidates[0].idempotency_key;
  const fromAddr = process.env.EMAIL_MARKETING_FROM || process.env.EMAIL_FROM;
  const mails: Mail[] = sendable.map((s) => {
    let headers: Record<string, string> = {};
    try { headers = JSON.parse(s.headers_json || "{}"); } catch { headers = {}; }
    return {
      from: fromAddr,
      to: s.email,
      subject: s.rendered_subject,
      html: s.rendered_html,
      text: s.rendered_text,
      headers,
      tags: [
        { name: "kind", value: "campaign" },
        { name: "campaign_id", value: campaignId },
      ],
    };
  });

  // Record delivery claims per recipient so /api/email/webhook/resend & daily cap track accurately.
  for (const s of sendable) {
    await claimEmailDelivery({
      dedupeKey: `camp:${campaignId}:u:${s.user_id}`,
      kind: segKey === "review_cohort" ? "campaign_review" : "campaign_marketing",
      campaignId,
      userId: s.user_id,
      recipientEmail: s.email,
      subject: s.rendered_subject,
    });
  }

  const res = await sendEmailBatch(mails, { idempotencyKey: frozenChunkKey });
  if (!res.ok) {
    const errMsg = res.error || (res.skipped ? "email not configured" : "batch send failed");
    await sql`
      UPDATE kalki_email_campaign_recipients
      SET status = 'failed', error = ${errMsg.slice(0, 400)}, updated_at = ${Date.now()}
      WHERE campaign_id = ${campaignId} AND user_id = ANY(${sendableIds})
    `;
    for (const s of sendable) {
      await markEmailFailed(`camp:${campaignId}:u:${s.user_id}`, errMsg).catch(() => {});
    }
    const campaign = await refreshCampaignCounters(sql, campaignId);
    return { ok: false, error: errMsg, skippedOptOut: skipIds.length, unknownPromoted: staleRes.length, campaign };
  }

  const sentAt = Date.now();
  for (let i = 0; i < sendable.length; i++) {
    const s = sendable[i];
    const resendId = res.ids?.[i] || null;
    await sql`
      UPDATE kalki_email_campaign_recipients
      SET status = 'sent', resend_id = ${resendId}, error = NULL, sent_at = ${sentAt}, updated_at = ${sentAt}
      WHERE campaign_id = ${campaignId} AND user_id = ${s.user_id}
    `;
    await markEmailSent(`camp:${campaignId}:u:${s.user_id}`, resendId).catch(() => {});
  }

  if (segKey === "review_cohort") {
    await stampLastReviewAsked(sendableIds, sentAt).catch(() => {});
  }

  const campaign = await refreshCampaignCounters(sql, campaignId);
  return {
    ok: true,
    sentInChunk: sendable.length,
    skippedOptOut: skipIds.length,
    unknownPromoted: staleRes.length,
    remainingToday: Math.max(0, remainingToday - sendable.length),
    campaign,
  };
}
