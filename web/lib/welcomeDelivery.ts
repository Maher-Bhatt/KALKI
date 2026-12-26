import "server-only";
import { after } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { emailConfigured, sendEmail } from "./email";
import { ensureDeliveriesSchema, markEmailSent } from "./emailDeliveries";
import { ensureEmailPrefsSchema } from "./emailPrefs";
import { NEW_MEMBER_MS, welcomeEligible, welcomeMessage } from "./welcome";

async function store() {
  const sql = await ensureDeliveriesSchema();
  if (!sql || !await ensureEmailPrefsSchema()) return null;
  await sql`CREATE TABLE IF NOT EXISTS kalki_welcome_config (
    singleton BOOLEAN PRIMARY KEY CHECK (singleton), enabled_since BIGINT NOT NULL, changed_by TEXT NOT NULL
  )`;
  return sql;
}

export async function setWelcome(enabled: boolean, admin: string) {
  if (enabled && !emailConfigured()) return false;
  const sql = await store();
  if (!sql) return false;
  await sql`INSERT INTO kalki_welcome_config (singleton, enabled_since, changed_by)
    VALUES (TRUE, ${enabled ? Date.now() : 0}, ${admin})
    ON CONFLICT (singleton) DO UPDATE SET enabled_since = CASE
      WHEN EXCLUDED.enabled_since > 0 AND kalki_welcome_config.enabled_since > 0 THEN kalki_welcome_config.enabled_since
      ELSE EXCLUDED.enabled_since END, changed_by = EXCLUDED.changed_by`;
  return true;
}

export async function welcomeStats() {
  const sql = await store();
  if (!sql) return null;
  const [row] = await sql`SELECT
    (SELECT enabled_since FROM kalki_welcome_config WHERE singleton) AS since,
    COUNT(*) FILTER (WHERE status IN ('sent','delivered')) AS sent,
    COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
    COUNT(*) FILTER (WHERE status IN ('failed','unknown','bounced','complained') OR
      (status='claimed' AND created_at < ${Date.now() - 300000})) AS attention
    FROM kalki_email_deliveries WHERE kind='welcome'`;
  return { configured: emailConfigured(), enabled: Number(row.since) > 0,
    sent: Number(row.sent), delivered: Number(row.delivered), attention: Number(row.attention) };
}

// Trigger on the first authenticated web or desktop visit. The verified identity,
// signup time and suppression state are always checked server-side.
export function scheduleWelcome(userId: string, createdAt?: number) {
  if (!emailConfigured() || (createdAt && Date.now() - createdAt >= NEW_MEMBER_MS)) return;
  after(async () => {
    try {
      const sql = await store();
      if (!sql) return;
      const [config] = await sql`SELECT enabled_since FROM kalki_welcome_config WHERE singleton`;
      const since = Number(config?.enabled_since);
      if (!since) return;
      const user = await (await clerkClient()).users.getUser(userId);
      const now = Date.now();
      if (!welcomeEligible(user.createdAt, since, now)) return;
      const primary = user.emailAddresses.find(e => e.id === user.primaryEmailAddressId);
      if (user.banned || user.locked || primary?.verification?.status !== "verified") return;
      const to = primary.emailAddress.trim();
      const key = "welcome:" + userId;
      const message = welcomeMessage(user.firstName ?? "");
      // One permanent claim per account, including ambiguous provider results.
      const rows = await sql`INSERT INTO kalki_email_deliveries
        (dedupe_key, kind, user_id, recipient_email, subject, status, created_at, updated_at)
        SELECT ${key}, 'welcome', ${userId}, ${to}, ${message.subject}, 'claimed', ${now}, ${now}
        WHERE EXISTS (SELECT 1 FROM kalki_welcome_config WHERE singleton AND enabled_since = ${since})
          AND NOT EXISTS (SELECT 1 FROM kalki_email_prefs
            WHERE (user_id = ${userId} OR LOWER(email) = LOWER(${to}))
            AND (bounced OR complained OR unsubscribed_at IS NOT NULL))
        ON CONFLICT (dedupe_key) DO NOTHING RETURNING dedupe_key`;
      if (!rows.length) return;
      const result = await sendEmail({ to, ...message, idempotencyKey: key });
      if (result.ok && result.id) await markEmailSent(key, result.id);
      else await sql`UPDATE kalki_email_deliveries SET status='unknown', updated_at=${Date.now()}
        WHERE dedupe_key=${key} AND status='claimed'`;
    } catch { console.warn("[welcome] Could not complete account welcome. Check delivery status."); }
  });
}
