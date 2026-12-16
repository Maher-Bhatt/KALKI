import { SITE } from "./site.ts";

export type SegmentKey =
  | "all_opted_in"
  | "free"
  | "trial"
  | "paying"
  | "pro"
  | "ultra"
  | "cancelling"
  | "lapsed"
  | "gifted"
  | "founders_circle"
  | "marketplace_buyers"
  | "review_cohort";

export type TemplateKey =
  | "store_review"
  | "release_news"
  | "offer_winback"
  | "marketplace_drop"
  | "custom";

export interface SegmentMeta {
  key: SegmentKey;
  label: string;
  description: string;
  requiresReviewOptIn?: boolean;
}

export const CAMPAIGN_SEGMENTS: readonly SegmentMeta[] = [
  { key: "all_opted_in", label: "All subscribed", description: "Every signed-up user who opted into marketing emails." },
  { key: "free", label: "Free plan", description: "Opted-in Free plan accounts." },
  { key: "trial", label: "3-day Ultra trial", description: "Opted-in users currently in their 3-day Ultra trial." },
  { key: "paying", label: "Paying (Pro + Ultra)", description: "All opted-in active or cancelling Razorpay subscribers." },
  { key: "pro", label: "Pro", description: "Opted-in KALKI Pro members." },
  { key: "ultra", label: "Ultra", description: "Opted-in KALKI Ultra members." },
  { key: "cancelling", label: "Cancelling", description: "Opted-in members whose subscription cancels at period end." },
  { key: "lapsed", label: "Lapsed / expired", description: "Opted-in users whose trial or paid subscription ended." },
  { key: "gifted", label: "Gifted", description: "Opted-in accounts with an admin-gifted plan." },
  { key: "founders_circle", label: "Founders Circle (First 100)", description: "Opted-in Founders Circle #1–#100 members." },
  { key: "marketplace_buyers", label: "Marketplace buyers", description: "Opted-in users with a completed paid pack purchase." },
  {
    key: "review_cohort",
    label: "Review request cohort (90d cooldown)",
    description: "Signed up >= 3 days, used KALKI (kalki_daily_usage), opted into review invites, not asked in 90 days.",
    requiresReviewOptIn: true,
  },
];

export interface CampaignTemplate {
  key: TemplateKey;
  label: string;
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel: string;
  ctaUrl: string;
}

export const CAMPAIGN_TEMPLATES: readonly CampaignTemplate[] = [
  {
    key: "store_review",
    label: "Microsoft Store Review Request",
    subjectTpl: "How is KALKI working for you, {{firstName}}?",
    bodyTpl:
      "Hi {{firstName}},\n\nYou have been running KALKI on your {{plan}} plan for a little while now. If KALKI has saved you time on Windows, an honest rating on the Microsoft Store helps other Windows users find us.\n\nNo pressure at all — whether it is 5 stars or candid feedback on what to fix next, we read every single note.",
    ctaLabel: "Leave an honest rating",
    ctaUrl: SITE.storeUrl,
  },
  {
    key: "release_news",
    label: "Release & Feature News",
    subjectTpl: "New in KALKI: faster screen control, safer Auto mode & more",
    bodyTpl:
      "Hi {{firstName}},\n\nA fresh update is rolling out for your {{plan}} setup. Highlights include KALKI Control Guard (target checks + instant takeover yield when you move your mouse or type), improved Windows UI control targeting, and sharper voice responses.\n\nUpdate inside Settings -> Updates or grab the latest installer on our download page.",
    ctaLabel: "Download latest KALKI",
    ctaUrl: `${SITE.url}/download`,
  },
  {
    key: "offer_winback",
    label: "Offer & Trial Win-Back",
    subjectTpl: "Your KALKI {{plan}} setup is ready whenever you are",
    bodyTpl:
      "Hi {{firstName}},\n\nThanks for trying KALKI on Windows. Everything in your local assistant — wake word, timers, music controls, and starter scenes — stays ready whenever you open the app, and upgrading to Pro or Ultra unlocks hosted voices, 12 scenes, and full desktop companions.\n\nTake a look at current plans any time.",
    ctaLabel: "Compare KALKI plans",
    ctaUrl: `${SITE.url}/pricing`,
  },
  {
    key: "marketplace_drop",
    label: "Theme & Pet Drop",
    subjectTpl: "Fresh live themes & companions landed in KALKI Marketplace",
    bodyTpl:
      "Hi {{firstName}},\n\nWe just refreshed the KALKI Marketplace with new collectible live themes and desktop companions that install directly into your notch and desktop in one click.\n\nPreview live animations on the site or claim your starter packs today.",
    ctaLabel: "Browse Marketplace",
    ctaUrl: `${SITE.url}/marketplace`,
  },
  {
    key: "custom",
    label: "Custom Announcement",
    subjectTpl: "Update from KALKI for {{firstName}}",
    bodyTpl:
      "Hi {{firstName}},\n\nWrite your announcement here. Keep paragraphs concise, and use plain text links if needed.\n\nBest,\nMaher Bhatt",
    ctaLabel: "Open KALKI",
    ctaUrl: SITE.url,
  },
];

export interface AudienceMember {
  userId: string;
  email: string;
  firstName: string;
  plan: "free" | "pro" | "ultra";
  userState: "free" | "trial" | "paid" | "cancelling" | "lapsed" | "gift";
  isFounder: boolean;
  isMarketplaceBuyer: boolean;
  signedUpAt: number;
  hasUsage: boolean;
  marketingOptIn: boolean;
  reviewOptIn: boolean;
  bounced: boolean;
  complained: boolean;
  unsubscribedAt: number | null;
  lastReviewAskedAt: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEW_MIN_AGE_MS = 3 * DAY_MS;
const REVIEW_COOLDOWN_MS = 90 * DAY_MS;

export function parseMarketingDailyCap(raw = process.env.EMAIL_MARKETING_DAILY_CAP): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 60;
  return Math.max(1, Math.min(5000, Math.floor(n)));
}

export function isEligibleForCampaign(m: AudienceMember, segment: SegmentKey, nowMs = Date.now()): boolean {
  if (!m.email || !m.email.includes("@")) return false;
  if (m.bounced || m.complained || m.unsubscribedAt !== null) return false;

  if (segment === "review_cohort") {
    if (!m.reviewOptIn) return false;
    if (!m.hasUsage) return false;
    if (m.signedUpAt <= 0 || nowMs - m.signedUpAt < REVIEW_MIN_AGE_MS) return false;
    if (m.lastReviewAskedAt !== null && nowMs - m.lastReviewAskedAt < REVIEW_COOLDOWN_MS) return false;
    return true;
  }

  if (!m.marketingOptIn) return false;
  switch (segment) {
    case "all_opted_in":
      return true;
    case "free":
      return m.userState === "free";
    case "trial":
      return m.userState === "trial";
    case "paying":
      return m.userState === "paid" || m.userState === "cancelling";
    case "pro":
      return m.plan === "pro" && (m.userState === "paid" || m.userState === "cancelling");
    case "ultra":
      return m.plan === "ultra" && (m.userState === "paid" || m.userState === "cancelling");
    case "cancelling":
      return m.userState === "cancelling";
    case "lapsed":
      return m.userState === "lapsed";
    case "gifted":
      return m.userState === "gift";
    case "founders_circle":
      return m.isFounder;
    case "marketplace_buyers":
      return m.isMarketplaceBuyer;
    default:
      return false;
  }
}

export function filterAudienceSegment(
  members: AudienceMember[],
  segment: SegmentKey,
  nowMs = Date.now(),
): AudienceMember[] {
  return members.filter((m) => isEligibleForCampaign(m, segment, nowMs));
}

export function escTpl(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function interpolateTokens(tpl: string, vars: { firstName: string; plan: string }, htmlEscape: boolean): string {
  const fn = htmlEscape ? escTpl(vars.firstName) : vars.firstName;
  const pl = htmlEscape ? escTpl(vars.plan) : vars.plan;
  return tpl.replace(/\{\{\s*firstName\s*\}\}/gi, fn).replace(/\{\{\s*plan\s*\}\}/gi, pl);
}

const PLAN_LABELS: Record<AudienceMember["plan"], string> = {
  free: "Free",
  pro: "Pro",
  ultra: "Ultra",
};

export function renderCampaignMail(opts: {
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel?: string;
  ctaUrl?: string;
  member: Pick<AudienceMember, "firstName" | "plan">;
  footerHtml: string;
}): { subject: string; html: string; text: string } {
  const firstName = (opts.member.firstName || "").trim() || "there";
  const plan = PLAN_LABELS[opts.member.plan] || "Free";
  const subject = interpolateTokens(opts.subjectTpl, { firstName, plan }, false).replace(/[\r\n]+/g, " ").trim().slice(0, 200);

  const safeBlocks = opts.bodyTpl
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const escaped = escTpl(block);
      return interpolateTokens(escaped, { firstName, plan }, true).replace(/\n/g, "<br/>");
    });

  const bodyHtml = safeBlocks
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b2622">${p}</p>`)
    .join("");
  const safeCtaUrl = (opts.ctaUrl || "").trim();
  const safeCtaLabel = (opts.ctaLabel || "").trim();
  const ctaHtml =
    safeCtaUrl && /^https?:\/\//i.test(safeCtaUrl) && safeCtaLabel
      ? `<p style="margin:22px 0 8px"><a href="${escTpl(safeCtaUrl)}" style="display:inline-block;background:#f0a24f;color:#1a1008;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:10px">${escTpl(safeCtaLabel)}</a></p>`
      : "";

  const html = `<!doctype html><html><body style="margin:0;background:#f6f3ef;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<div style="font-weight:800;letter-spacing:.18em;font-size:14px;color:#1a1008;margin-bottom:20px">KALKI</div>
<div style="background:#ffffff;border-radius:16px;padding:28px 26px;border:1px solid #ece6df">
<h1 style="margin:0 0 16px;font-size:20px;color:#1a1008">${escTpl(subject)}</h1>${bodyHtml}${ctaHtml}</div>
<p style="font-size:12px;color:#8a817a;margin:18px 4px 0;line-height:1.6">${opts.footerHtml}</p>
</div></body></html>`;

  const plainBody = interpolateTokens(opts.bodyTpl.trim(), { firstName, plan }, false);
  const stripHtml = (s: string) =>
    s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [
    subject,
    "",
    plainBody,
    ...(safeCtaUrl && safeCtaLabel ? ["", `${safeCtaLabel}: ${safeCtaUrl}`] : []),
    "",
    stripHtml(opts.footerHtml),
  ].join("\n");

  return { subject, html, text };
}

export function chunkItems<T>(items: T[], chunkSize = 100): T[][] {
  const size = Math.max(1, Math.min(100, Math.floor(chunkSize)));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function chunkIdempotencyKey(campaignId: string, chunkIndex: number): string {
  return `camp:${campaignId}:chunk:${chunkIndex}`;
}
