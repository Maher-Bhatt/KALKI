import "server-only";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

/**
 * Closed-beta bug reporting, screenshots, and user reward points stored in Neon Postgres.
 * Ties every report cleanly to the user's Clerk account ID for future contributor rewards.
 */

export type BugSeverity = "low" | "medium" | "high" | "critical";
export type BugCategory = "voice" | "music" | "notch_pet" | "ai" | "crash" | "ui";

export interface BetaAccountSummary {
  userId: string;
  email: string;
  displayName: string;
  totalPoints: number;
  reportsCount: number;
  tier: string;
  nextTier: string | null;
  nextTierAt: number | null;
}

export interface BugReportSummaryItem {
  id: string;
  title: string;
  category: string;
  severity: string;
  pointsAwarded: number;
  screenshotCount: number;
  status: string;
  createdAt: number;
}

export interface BugDashboard {
  account: BetaAccountSummary;
  recentReports: BugReportSummaryItem[];
}

const VALID_CATEGORIES = new Set<string>(["voice", "music", "notch_pet", "ai", "crash", "ui"]);
const VALID_SEVERITIES = new Set<string>(["low", "medium", "high", "critical"]);
const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_SCREENSHOTS = 3;
const MAX_SINGLE_SCREENSHOT_CHARS = 1_600_000;
const MAX_TOTAL_SCREENSHOT_CHARS = 3_600_000;

let ready: Promise<void> | null = null;

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return neon(url);
}

function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const sql = db();
    await sql`CREATE TABLE IF NOT EXISTS kalki_beta_accounts (
      user_id       TEXT    PRIMARY KEY,
      email         TEXT    NOT NULL DEFAULT '',
      display_name  TEXT    NOT NULL DEFAULT '',
      total_points  INTEGER NOT NULL DEFAULT 0,
      reports_count INTEGER NOT NULL DEFAULT 0,
      tier          TEXT    NOT NULL DEFAULT 'Scout',
      created_at    BIGINT  NOT NULL,
      updated_at    BIGINT  NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS kalki_bug_reports (
      id               TEXT    PRIMARY KEY,
      user_id          TEXT    NOT NULL,
      user_email       TEXT    NOT NULL DEFAULT '',
      user_name        TEXT    NOT NULL DEFAULT '',
      title            TEXT    NOT NULL,
      category         TEXT    NOT NULL,
      severity         TEXT    NOT NULL,
      description      TEXT    NOT NULL,
      steps            TEXT    NOT NULL DEFAULT '',
      app_version      TEXT    NOT NULL DEFAULT '',
      os_info          TEXT    NOT NULL DEFAULT '',
      diagnostics      JSONB   NOT NULL DEFAULT '{}'::jsonb,
      screenshots      JSONB   NOT NULL DEFAULT '[]'::jsonb,
      screenshot_count INTEGER NOT NULL DEFAULT 0,
      points_awarded   INTEGER NOT NULL DEFAULT 0,
      status           TEXT    NOT NULL DEFAULT 'submitted',
      created_at       BIGINT  NOT NULL
    )`;
    await sql`CREATE INDEX IF NOT EXISTS kalki_bug_reports_user_idx ON kalki_bug_reports (user_id, created_at DESC)`;
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

export function tierInfo(points: number): { tier: string; nextTier: string | null; nextTierAt: number | null } {
  if (points >= 800) return { tier: "Founder Champion", nextTier: null, nextTierAt: null };
  if (points >= 400) return { tier: "Sentinel", nextTier: "Founder Champion", nextTierAt: 800 };
  if (points >= 150) return { tier: "Hunter", nextTier: "Sentinel", nextTierAt: 400 };
  return { tier: "Scout", nextTier: "Hunter", nextTierAt: 150 };
}

export function computeBugPoints(input: {
  description: string;
  steps: string;
  severity: string;
  screenshotCount: number;
}): number {
  let pts = 25;
  if (input.description.trim().length >= 40 || input.steps.trim().length >= 20) pts += 15;
  if (input.screenshotCount > 0) pts += 20;
  if (input.severity === "high" || input.severity === "critical") pts += 15;
  return pts;
}

export function sanitizeBugPayload(raw: unknown): {
  ok: true;
  data: {
    title: string;
    category: BugCategory;
    severity: BugSeverity;
    description: string;
    steps: string;
    appVersion: string;
    osInfo: string;
    diagnostics: Record<string, unknown>;
    screenshots: string[];
  };
} | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid request payload." };
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title.trim().slice(0, 140) : "";
  const description = typeof obj.description === "string" ? obj.description.trim().slice(0, 4000) : "";
  const steps = typeof obj.steps === "string" ? obj.steps.trim().slice(0, 2000) : "";
  const category = (VALID_CATEGORIES.has(String(obj.category)) ? String(obj.category) : "ui") as BugCategory;
  const severity = (VALID_SEVERITIES.has(String(obj.severity)) ? String(obj.severity) : "medium") as BugSeverity;
  const appVersion = typeof obj.appVersion === "string" ? obj.appVersion.trim().slice(0, 40) : "";
  const osInfo = typeof obj.osInfo === "string" ? obj.osInfo.trim().slice(0, 120) : "";

  if (title.length < 4) return { ok: false, error: "Please enter a brief bug title (at least 4 characters)." };
  if (description.length < 10) return { ok: false, error: "Please describe what went wrong (at least 10 characters)." };

  const rawShots = Array.isArray(obj.screenshots) ? obj.screenshots : [];
  if (rawShots.length > MAX_SCREENSHOTS) {
    return { ok: false, error: `Attach at most ${MAX_SCREENSHOTS} screenshots per report.` };
  }
  const screenshots: string[] = [];
  let totalChars = 0;
  for (const s of rawShots) {
    if (typeof s !== "string") return { ok: false, error: "Screenshots must be valid image data URLs." };
    const clean = s.trim();
    if (!DATA_IMAGE_RE.test(clean) || clean.length > MAX_SINGLE_SCREENSHOT_CHARS) {
      return { ok: false, error: "Each screenshot must be a PNG, JPEG, or WebP under 1.2 MB." };
    }
    totalChars += clean.length;
    if (totalChars > MAX_TOTAL_SCREENSHOT_CHARS) {
      return { ok: false, error: "Combined screenshot attachments exceed the 2.6 MB limit." };
    }
    screenshots.push(clean);
  }

  const rawDiag = obj.diagnostics && typeof obj.diagnostics === "object" && !Array.isArray(obj.diagnostics)
    ? (obj.diagnostics as Record<string, unknown>)
    : {};
  const diagnostics: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawDiag).slice(0, 16)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      diagnostics[k.slice(0, 40)] = typeof v === "string" ? v.slice(0, 160) : v;
    }
  }

  return {
    ok: true,
    data: { title, category, severity, description, steps, appVersion, osInfo, diagnostics, screenshots },
  };
}

export async function getBugDashboard(
  userId: string,
  userHint?: { email?: string; displayName?: string },
): Promise<BugDashboard> {
  await ensureSchema();
  const sql = db();
  const accRows = (await sql`
    SELECT user_id, email, display_name, total_points, reports_count
    FROM kalki_beta_accounts
    WHERE user_id = ${userId}
  `) as Array<{ user_id: string; email: string; display_name: string; total_points: number; reports_count: number }>;

  const row = accRows[0];
  const totalPoints = Number(row?.total_points ?? 0);
  const reportsCount = Number(row?.reports_count ?? 0);
  const meta = tierInfo(totalPoints);

  const reportRows = (await sql`
    SELECT id, title, category, severity, points_awarded, screenshot_count, status, created_at
    FROM kalki_bug_reports
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
    LIMIT 20
  `) as Array<{
    id: string;
    title: string;
    category: string;
    severity: string;
    points_awarded: number;
    screenshot_count: number;
    status: string;
    created_at: string | number;
  }>;

  return {
    account: {
      userId,
      email: row?.email || userHint?.email || "",
      displayName: row?.display_name || userHint?.displayName || "",
      totalPoints,
      reportsCount,
      tier: meta.tier,
      nextTier: meta.nextTier,
      nextTierAt: meta.nextTierAt,
    },
    recentReports: reportRows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      severity: r.severity,
      pointsAwarded: Number(r.points_awarded),
      screenshotCount: Number(r.screenshot_count),
      status: r.status,
      createdAt: Number(r.created_at),
    })),
  };
}

export interface AdminBugReportItem {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  title: string;
  category: string;
  severity: string;
  description: string;
  steps: string;
  appVersion: string;
  osInfo: string;
  diagnostics: Record<string, unknown>;
  screenshots: string[];
  screenshotCount: number;
  pointsAwarded: number;
  status: string;
  createdAt: number;
}

const VALID_BUG_STATUSES = new Set<string>(["submitted", "reviewing", "fixed", "wontfix"]);

export async function listAllBugReportsForAdmin(limit = 150): Promise<AdminBugReportItem[]> {
  await ensureSchema();
  const sql = db();
  const rows = (await sql`
    SELECT id, user_id, user_email, user_name, title, category, severity,
           description, steps, app_version, os_info, diagnostics, screenshots,
           screenshot_count, points_awarded, status, created_at
    FROM kalki_bug_reports
    ORDER BY created_at DESC
    LIMIT ${Math.max(1, Math.min(300, limit))}
  `) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const rawShots = Array.isArray(r.screenshots) ? r.screenshots : [];
    const safeShots = rawShots.filter((s): s is string => typeof s === "string" && DATA_IMAGE_RE.test(s.trim()));
    const rawDiag = r.diagnostics && typeof r.diagnostics === "object" && !Array.isArray(r.diagnostics)
      ? (r.diagnostics as Record<string, unknown>)
      : {};
    return {
      id: String(r.id ?? ""),
      userId: String(r.user_id ?? ""),
      userEmail: String(r.user_email ?? ""),
      userName: String(r.user_name ?? ""),
      title: String(r.title ?? ""),
      category: String(r.category ?? "ui"),
      severity: String(r.severity ?? "medium"),
      description: String(r.description ?? ""),
      steps: String(r.steps ?? ""),
      appVersion: String(r.app_version ?? ""),
      osInfo: String(r.os_info ?? ""),
      diagnostics: rawDiag,
      screenshots: safeShots,
      screenshotCount: Number(r.screenshot_count ?? safeShots.length),
      pointsAwarded: Number(r.points_awarded ?? 0),
      status: String(r.status ?? "submitted"),
      createdAt: Number(r.created_at ?? 0),
    };
  });
}

export async function listBetaAccountsForAdmin(limit = 200): Promise<BetaAccountSummary[]> {
  await ensureSchema();
  const sql = db();
  const rows = (await sql`
    SELECT user_id, email, display_name, total_points, reports_count
    FROM kalki_beta_accounts
    ORDER BY total_points DESC, updated_at DESC
    LIMIT ${Math.max(1, Math.min(500, limit))}
  `) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const totalPoints = Number(r.total_points ?? 0);
    const meta = tierInfo(totalPoints);
    return {
      userId: String(r.user_id ?? ""),
      email: String(r.email ?? ""),
      displayName: String(r.display_name ?? ""),
      totalPoints,
      reportsCount: Number(r.reports_count ?? 0),
      tier: meta.tier,
      nextTier: meta.nextTier,
      nextTierAt: meta.nextTierAt,
    };
  });
}

export async function updateBugReportStatus(id: string, status: string): Promise<boolean> {
  const cleanId = String(id || "").trim();
  const cleanStatus = String(status || "").trim().toLowerCase();
  if (!cleanId || !VALID_BUG_STATUSES.has(cleanStatus)) return false;
  await ensureSchema();
  const sql = db();
  const res = (await sql`
    UPDATE kalki_bug_reports
    SET status = ${cleanStatus}
    WHERE id = ${cleanId}
    RETURNING id
  `) as Array<{ id: string }>;
  return Boolean(res[0]?.id);
}

export async function createBugReport(
  user: { userId: string; email: string; displayName: string },
  cleanData: ReturnType<typeof sanitizeBugPayload> & { ok: true },
): Promise<{ report: BugReportSummaryItem; dashboard: BugDashboard }> {
  await ensureSchema();
  const sql = db();
  const d = cleanData.data;
  const id = `bug_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const now = Date.now();
  const pts = computeBugPoints({
    description: d.description,
    steps: d.steps,
    severity: d.severity,
    screenshotCount: d.screenshots.length,
  });

  await sql`
    INSERT INTO kalki_bug_reports (
      id, user_id, user_email, user_name, title, category, severity, description, steps,
      app_version, os_info, diagnostics, screenshots, screenshot_count, points_awarded, status, created_at
    ) VALUES (
      ${id}, ${user.userId}, ${user.email}, ${user.displayName}, ${d.title}, ${d.category}, ${d.severity},
      ${d.description}, ${d.steps}, ${d.appVersion}, ${d.osInfo},
      ${JSON.stringify(d.diagnostics)}::jsonb, ${JSON.stringify(d.screenshots)}::jsonb,
      ${d.screenshots.length}, ${pts}, 'submitted', ${now}
    )
  `;

  const updatedRows = (await sql`
    INSERT INTO kalki_beta_accounts (
      user_id, email, display_name, total_points, reports_count, tier, created_at, updated_at
    ) VALUES (
      ${user.userId}, ${user.email}, ${user.displayName}, ${pts}, 1, ${tierInfo(pts).tier}, ${now}, ${now}
    )
    ON CONFLICT (user_id) DO UPDATE SET
      email = COALESCE(NULLIF(${user.email}, ''), kalki_beta_accounts.email),
      display_name = COALESCE(NULLIF(${user.displayName}, ''), kalki_beta_accounts.display_name),
      total_points = kalki_beta_accounts.total_points + ${pts},
      reports_count = kalki_beta_accounts.reports_count + 1,
      tier = CASE
        WHEN kalki_beta_accounts.total_points + ${pts} >= 800 THEN 'Founder Champion'
        WHEN kalki_beta_accounts.total_points + ${pts} >= 400 THEN 'Sentinel'
        WHEN kalki_beta_accounts.total_points + ${pts} >= 150 THEN 'Hunter'
        ELSE 'Scout'
      END,
      updated_at = ${now}
    RETURNING total_points, reports_count
  `) as Array<{ total_points: number; reports_count: number }>;

  const dashboard = await getBugDashboard(user.userId, { email: user.email, displayName: user.displayName });
  if (updatedRows[0]) {
    dashboard.account.totalPoints = Number(updatedRows[0].total_points);
    dashboard.account.reportsCount = Number(updatedRows[0].reports_count);
    const meta = tierInfo(dashboard.account.totalPoints);
    dashboard.account.tier = meta.tier;
    dashboard.account.nextTier = meta.nextTier;
    dashboard.account.nextTierAt = meta.nextTierAt;
  }

  return {
    report: {
      id,
      title: d.title,
      category: d.category,
      severity: d.severity,
      pointsAwarded: pts,
      screenshotCount: d.screenshots.length,
      status: "submitted",
      createdAt: now,
    },
    dashboard,
  };
}
