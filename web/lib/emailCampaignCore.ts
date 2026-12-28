import { feedbackUrl } from "./feedback.ts";
import { emailLayout } from "./emailLayout.ts";
import { SITE } from "./site.ts";

export type SegmentKey =
  | "all_users"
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
  | "lapsed_feedback"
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
  { key: "all_users", label: "All KALKI users", description: "Every signed-up user with a verified email (excludes bounced, complained, and unsubscribed)." },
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
      "Hi {{firstName}},\n\nYou have been running KALKI on your {{plan}} plan for a little while now. What worked well? What slowed you down?\n\nNo pressure at all — whether it is 5 stars or candid feedback on what to fix next, we read every single note.",
    ctaLabel: "Leave an honest rating",
    ctaUrl: SITE.storeUrl,
  },
  {
    key: "release_news",
    label: "Release & Feature News",
    subjectTpl: "KALKI v2.5.0 is live — Release Guide, Glacier Glass & Live Copilot",
    bodyTpl:
      "Hi {{firstName}},\n\nKALKI v2.5.0 for Windows is now live. Here is everything new in this release:\n\n• Interactive Release Guide & Shortcut Setup — Explore 10 interactive feature previews after installing or updating, set your Talk and Live shortcuts, or reopen the guide anytime from Help Centre.\n• Glacier Glass Onboarding & Separate Profiles — Choose your language, theme, and voice during setup. Switching accounts keeps each user's name, appearance, and setup progress separate.\n• Refreshed Bolt, Notch Controls & Low-End PC Mode — Smoother top-screen Notch hover and controls, updated Bolt companion, and automatic Low-End PC Mode on PCs with 8 GB RAM or less.\n• Continuous Screen-Seeing Live Copilot — Start Live Copilot on eligible plans, choose when to share your screen, and move your mouse or start typing anytime to take back control immediately.\n• Free-Plan Hosted English Voice & Account Receipts — Hosted English neural voice on Free within daily limits, saved Marketplace purchases and PDF receipts in your account, and 24-hour unpaid checkout cleanup.\n\nOpen Settings → Updates in KALKI, or download v2.5.0 directly below.",
    ctaLabel: "Download KALKI v2.5.0",
    ctaUrl: `${SITE.url}/download`,
  },
  {
    key: "lapsed_feedback",
    label: "Feedback after a plan ends",
    subjectTpl: "What could we have done better with KALKI?",
    bodyTpl: "Hi {{firstName}},\n\nThanks for spending time with KALKI. I saw that your access ended, and I’m sorry if we made something harder than it needed to be.\n\nWhat led you to stop? Was it the price, performance, voice quality, a missing feature, or something else? Even one example of what went wrong would help us decide what to fix first.\n\nFeedback is optional. Please leave out passwords, personal files and anything private. You can keep using Free either way.\n\nThank you for being honest with us,\nMaher and the KALKI team",
    ctaLabel: "Share feedback",
    ctaUrl: feedbackUrl,
  },
  {
    key: "offer_winback",
    label: "Offer & Trial Win-Back",
    subjectTpl: "Your KALKI {{plan}} setup is ready whenever you are",
    bodyTpl:
      "Hi {{firstName}},\n\nThanks for trying KALKI on Windows. You can still set timers and control music on the Free plan. If you want more voice time or a different companion, compare the options below.\n\nKeep the plan that fits how you use KALKI.",
    ctaLabel: "Compare KALKI plans",
    ctaUrl: `${SITE.url}/pricing`,
  },
  {
    key: "marketplace_drop",
    label: "Theme & Pet Drop",
    subjectTpl: "Meet your next desktop companion",
    bodyTpl:
      "Hi {{firstName}},\n\nChoose a companion for your desktop, then pair it with a scene that fits your workspace.\n\nPreview the artwork in the marketplace before you choose a pack.",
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

  if (segment === "all_users") {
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
  return tpl.replace(/\{\{\s*(firstName|plan)\s*\}\}/gi, (_, key: string) => key.toLowerCase() === "plan" ? pl : fn);
}

const PLAN_LABELS: Record<AudienceMember["plan"], string> = {
  free: "Free",
  pro: "Pro",
  ultra: "Ultra",
};

export function renderCampaignMail(opts: {
  templateKey?: TemplateKey;
  subjectTpl: string;
  bodyTpl: string;
  ctaLabel?: string;
  ctaUrl?: string;
  member: Pick<AudienceMember, "firstName" | "plan">;
  footerHtml: string;
}): { subject: string; html: string; text: string } {
  const firstName = (opts.member.firstName || "").replace(/[\r\n]+/g, " ").trim() || "there";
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

  const label = opts.ctaLabel?.trim();
  const url = opts.ctaUrl?.trim();
  return {
    subject,
    ...emailLayout(subject, safeBlocks, label && url ? { label, url } : undefined, opts.footerHtml, opts.templateKey),
  };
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

export function validCampaignAudience(template: string, segment: string) {
  return CAMPAIGN_TEMPLATES.some(t => t.key === template)
    && CAMPAIGN_SEGMENTS.some(s => s.key === segment)
    && (template !== "lapsed_feedback" || segment === "lapsed")
    && (template === "store_review") === (segment === "review_cohort");
}

export function feedbackFormValid(template: string, value: unknown, label: unknown): boolean {
  if (template !== "lapsed_feedback") return true;
  if (typeof value !== "string" || typeof label !== "string" || !label.trim()) return false;
  try {
    if (value.trim() === feedbackUrl) return true;
    const u = new URL(value.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.hash) return false;
    if ([...u.searchParams.keys()].some(key => key !== "usp")) return false;
    return (u.hostname === "forms.gle" && /^\/[\w-]{6,}\/?$/.test(u.pathname))
      || (u.hostname === "docs.google.com" && /^\/forms\/d\/(?:e\/)?[\w-]+\/viewform\/?$/.test(u.pathname));
  } catch { return false; }
}
