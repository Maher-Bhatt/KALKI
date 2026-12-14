import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { getNeonDb } from "@/lib/db";
import { FOUNDERS_CLUB_LIMIT, sanitizeMeetUrl, type PaidPlan, type Period } from "@/lib/billing/core";

export { FOUNDERS_CLUB_LIMIT, sanitizeMeetUrl };

/**
 * First 100 paid subscribers unlock KALKI Founders Circle membership (#1..#100) and a
 * 1-on-1 online meet with founder Maher Bhatt. Stored atomically in Neon Postgres so spots
 * are strictly sequential, never duplicated per user, and hard-capped at 100.
 */

export const MAX_MEET_URL_LEN = 300;
export type FounderMeetStatus = "pending" | "requested" | "scheduled" | "completed";
const MEET_STATUSES = new Set<FounderMeetStatus>(["pending", "requested", "scheduled", "completed"]);

export interface FoundersClubStats {
  total: number;
  claimed: number;
  remaining: number;
}

export interface FounderMember {
  memberNumber: number;
  userId: string;
  email: string;
  displayName: string;
  plan: PaidPlan;
  period: Period;
  paymentId: string;
  subscriptionId: string;
  claimedAt: number;
  meetStatus: FounderMeetStatus;
  userNote: string;
  meetUrl: string;
  bookingUrl: string;
  updatedAt: number;
}

let ready: Promise<void> | null = null;
let statsCache: { at: number; data: FoundersClubStats } | null = null;
const STATS_TTL_MS = 30_000;

export function invalidateFoundersStatsCache(): void {
  statsCache = null;
}

export function defaultBookingUrl(): string {
  const raw = (process.env.FOUNDERS_MEET_BOOKING_URL || "").trim();
  return sanitizeMeetUrl(raw) || "";
}

export function ensureFoundersSchema(): Promise<void> {
  const sql = getNeonDb();
  if (!sql) return Promise.resolve();
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_founders_club (
      member_number   INT PRIMARY KEY CHECK (member_number >= 1 AND member_number <= 100),
      user_id         TEXT UNIQUE NOT NULL,
      email           TEXT NOT NULL DEFAULT '',
      display_name    TEXT NOT NULL DEFAULT '',
      plan            TEXT NOT NULL,
      period          TEXT NOT NULL,
      payment_id      TEXT NOT NULL DEFAULT '',
      subscription_id TEXT NOT NULL DEFAULT '',
      claimed_at      BIGINT NOT NULL,
      meet_status     TEXT NOT NULL DEFAULT 'pending',
      user_note       TEXT NOT NULL DEFAULT '',
      meet_url        TEXT NOT NULL DEFAULT '',
      updated_at      BIGINT NOT NULL
    )`;
    await sql`CREATE INDEX IF NOT EXISTS kalki_founders_club_claimed_idx ON kalki_founders_club (claimed_at ASC)`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

function mapRow(r: Record<string, unknown>): FounderMember {
  const rawStatus = String(r.meet_status ?? "pending") as FounderMeetStatus;
  return {
    memberNumber: Number(r.member_number),
    userId: String(r.user_id ?? ""),
    email: String(r.email ?? ""),
    displayName: String(r.display_name ?? ""),
    plan: r.plan === "ultra" ? "ultra" : "pro",
    period: r.period === "yearly" ? "yearly" : "monthly",
    paymentId: String(r.payment_id ?? ""),
    subscriptionId: String(r.subscription_id ?? ""),
    claimedAt: Number(r.claimed_at ?? 0),
    meetStatus: MEET_STATUSES.has(rawStatus) ? rawStatus : "pending",
    userNote: String(r.user_note ?? ""),
    meetUrl: String(r.meet_url ?? ""),
    bookingUrl: defaultBookingUrl(),
    updatedAt: Number(r.updated_at ?? 0),
  };
}

export async function getFoundersClubStats(): Promise<FoundersClubStats> {
  if (statsCache && Date.now() - statsCache.at < STATS_TTL_MS) return statsCache.data;
  const sql = getNeonDb();
  if (!sql) return { total: FOUNDERS_CLUB_LIMIT, claimed: 0, remaining: FOUNDERS_CLUB_LIMIT };
  try {
    await ensureFoundersSchema();
    const rows = (await sql`SELECT COUNT(*)::int AS c FROM kalki_founders_club`) as Array<{ c: number | string }>;
    const claimed = Math.max(0, Math.min(FOUNDERS_CLUB_LIMIT, Number(rows[0]?.c ?? 0)));
    const data = { total: FOUNDERS_CLUB_LIMIT, claimed, remaining: FOUNDERS_CLUB_LIMIT - claimed };
    statsCache = { at: Date.now(), data };
    return data;
  } catch {
    return { total: FOUNDERS_CLUB_LIMIT, claimed: 0, remaining: FOUNDERS_CLUB_LIMIT };
  }
}

export async function getFounderMember(userId: string): Promise<FounderMember | null> {
  const sql = getNeonDb();
  if (!sql || !userId) return null;
  try {
    await ensureFoundersSchema();
    const rows = (await sql`
      SELECT member_number, user_id, email, display_name, plan, period, payment_id,
             subscription_id, claimed_at, meet_status, user_note, meet_url, updated_at
      FROM kalki_founders_club
      WHERE user_id = ${userId}
      LIMIT 1
    `) as Array<Record<string, unknown>>;
    return rows[0] ? mapRow(rows[0]) : null;
  } catch {
    return null;
  }
}

async function resolveClerkIdentity(userId: string): Promise<{ email: string; displayName: string }> {
  try {
    const client = await clerkClient();
    const u = await client.users.getUser(userId);
    const email = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "";
    const displayName = [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || email.split("@")[0] || "KALKI member";
    return { email, displayName };
  } catch {
    return { email: "", displayName: "" };
  }
}

/**
 * Claims one of the first 100 paid spots for a verified Razorpay subscriber.
 * Never awards spots to free users, trials, or admin gifts.
 */
export async function claimFoundersSpot(params: {
  userId: string;
  plan: PaidPlan;
  period: Period;
  subscriptionId: string;
  paymentId?: string;
}): Promise<{ member: FounderMember; newlyClaimed: boolean } | null> {
  const sql = getNeonDb();
  if (!sql || !params.userId) return null;
  try {
    await ensureFoundersSchema();
    const existing = await getFounderMember(params.userId);
    if (existing) {
      return { member: existing, newlyClaimed: false };
    }

    const identity = await resolveClerkIdentity(params.userId);
    const now = Date.now();
    for (let attempt = 0; attempt < 6; attempt++) {
      const maxRows = (await sql`SELECT COALESCE(MAX(member_number), 0)::int AS m FROM kalki_founders_club`) as Array<{ m: number | string }>;
      const nextNum = Number(maxRows[0]?.m ?? 0) + 1;
      if (nextNum > FOUNDERS_CLUB_LIMIT) {
        invalidateFoundersStatsCache();
        return null;
      }
      const rows = (await sql`
        INSERT INTO kalki_founders_club (
          member_number, user_id, email, display_name, plan, period,
          payment_id, subscription_id, claimed_at, meet_status, user_note, meet_url, updated_at
        ) VALUES (
          ${nextNum}, ${params.userId}, ${identity.email}, ${identity.displayName},
          ${params.plan}, ${params.period}, ${(params.paymentId || "").slice(0, 64)},
          ${params.subscriptionId.slice(0, 64)}, ${now}, 'pending', '', '', ${now}
        )
        ON CONFLICT DO NOTHING
        RETURNING member_number, user_id, email, display_name, plan, period, payment_id,
                  subscription_id, claimed_at, meet_status, user_note, meet_url, updated_at
      `) as Array<Record<string, unknown>>;

      if (rows[0]) {
        invalidateFoundersStatsCache();
        return { member: mapRow(rows[0]), newlyClaimed: true };
      }

      const byUser = await getFounderMember(params.userId);
      if (byUser) return { member: byUser, newlyClaimed: false };
    }
    return null;
  } catch (err) {
    console.warn("[founders] claim skipped:", (err as Error).message);
    return null;
  }
}

export async function submitFounderMeetRequest(userId: string, note: string): Promise<FounderMember | null> {
  const sql = getNeonDb();
  if (!sql) return null;
  await ensureFoundersSchema();
  const cleanNote = note.replace(/[\r\n\t]+/g, " ").trim().slice(0, 300);
  if (!cleanNote) return null;
  const now = Date.now();
  const rows = (await sql`
    UPDATE kalki_founders_club
    SET user_note = ${cleanNote},
        meet_status = CASE WHEN meet_status = 'pending' THEN 'requested' ELSE meet_status END,
        updated_at = ${now}
    WHERE user_id = ${userId}
    RETURNING member_number, user_id, email, display_name, plan, period, payment_id,
              subscription_id, claimed_at, meet_status, user_note, meet_url, updated_at
  `) as Array<Record<string, unknown>>;
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function listFounderMembers(): Promise<FounderMember[]> {
  const sql = getNeonDb();
  if (!sql) return [];
  await ensureFoundersSchema();
  const rows = (await sql`
    SELECT member_number, user_id, email, display_name, plan, period, payment_id,
           subscription_id, claimed_at, meet_status, user_note, meet_url, updated_at
    FROM kalki_founders_club
    ORDER BY member_number ASC
    LIMIT 100
  `) as Array<Record<string, unknown>>;
  return rows.map(mapRow);
}

export async function updateFounderMeetAdmin(
  userId: string,
  patch: { meetStatus?: FounderMeetStatus; meetUrl?: string },
): Promise<FounderMember | null> {
  const sql = getNeonDb();
  if (!sql) return null;
  await ensureFoundersSchema();
  const existing = await getFounderMember(userId);
  if (!existing) return null;
  const nextStatus = patch.meetStatus && MEET_STATUSES.has(patch.meetStatus) ? patch.meetStatus : existing.meetStatus;
  const nextUrl = patch.meetUrl !== undefined ? patch.meetUrl : existing.meetUrl;
  const now = Date.now();
  const rows = (await sql`
    UPDATE kalki_founders_club
    SET meet_status = ${nextStatus},
        meet_url = ${nextUrl},
        updated_at = ${now}
    WHERE user_id = ${userId}
    RETURNING member_number, user_id, email, display_name, plan, period, payment_id,
              subscription_id, claimed_at, meet_status, user_note, meet_url, updated_at
  `) as Array<Record<string, unknown>>;
  return rows[0] ? mapRow(rows[0]) : null;
}
