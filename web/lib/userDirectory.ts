import "server-only";
import { neon } from "@neondatabase/serverless";
import type { DesktopProfile } from "./profile";

/**
 * Structured Neon directory mirroring onboarding answers, account choices,
 * acquisition source, and active plan so founders can inspect Closed Beta users
 * without digging inside opaque Clerk metadata blobs.
 */

export interface UserDirectoryRow {
  userId: string;
  email: string;
  displayName: string;
  preferredName: string;
  language: string;
  foundVia: string;
  workMode: string;
  persona: string;
  humor: number;
  replyLength: string;
  ttsVoice: string;
  plan: string;
  onboarded: boolean;
  appVersion: string;
  osInfo: string;
  createdAt: number;
  updatedAt: number;
}

let ready: Promise<void> | null = null;

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return neon(url);
}

export function ensureUserDirectorySchema(): Promise<void> {
  ready ??= (async () => {
    const sql = db();
    await sql`CREATE TABLE IF NOT EXISTS kalki_user_profiles (
      user_id        TEXT    PRIMARY KEY,
      email          TEXT    NOT NULL DEFAULT '',
      display_name   TEXT    NOT NULL DEFAULT '',
      preferred_name TEXT    NOT NULL DEFAULT '',
      language       TEXT    NOT NULL DEFAULT 'en-IN',
      found_via      TEXT    NOT NULL DEFAULT '',
      work_mode      TEXT    NOT NULL DEFAULT '',
      persona        TEXT    NOT NULL DEFAULT '',
      humor          INTEGER NOT NULL DEFAULT 1,
      reply_length   TEXT    NOT NULL DEFAULT 'normal',
      tts_voice      TEXT    NOT NULL DEFAULT 'en-US-AndrewNeural',
      plan           TEXT    NOT NULL DEFAULT 'free',
      onboarded      BOOLEAN NOT NULL DEFAULT FALSE,
      app_version    TEXT    NOT NULL DEFAULT '',
      os_info        TEXT    NOT NULL DEFAULT '',
      created_at     BIGINT  NOT NULL,
      updated_at     BIGINT  NOT NULL
    )`;
    await sql`CREATE INDEX IF NOT EXISTS kalki_user_profiles_updated_idx ON kalki_user_profiles (updated_at DESC)`;
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

export async function upsertUserProfile(
  user: { userId: string; email: string; displayName: string },
  profile: DesktopProfile,
): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  await ensureUserDirectorySchema();
  const sql = db();
  const now = Date.now();
  await sql`
    INSERT INTO kalki_user_profiles (
      user_id, email, display_name, preferred_name, language, found_via, work_mode,
      persona, humor, reply_length, tts_voice, plan, onboarded, app_version, os_info,
      created_at, updated_at
    ) VALUES (
      ${user.userId}, ${user.email}, ${user.displayName}, ${profile.name},
      ${profile.language || "en-IN"}, ${profile.foundVia || ""}, ${profile.workMode || ""},
      ${profile.persona || ""}, ${profile.humor ?? 1}, ${profile.replyLength || "normal"},
      ${profile.ttsVoice || "en-US-AndrewNeural"}, ${profile.plan || "free"},
      ${Boolean(profile.onboarded)}, ${profile.appVersion || ""}, ${profile.osInfo || ""},
      ${now}, ${now}
    )
    ON CONFLICT (user_id) DO UPDATE SET
      email          = COALESCE(NULLIF(${user.email}, ''), kalki_user_profiles.email),
      display_name   = COALESCE(NULLIF(${user.displayName}, ''), kalki_user_profiles.display_name),
      preferred_name = COALESCE(NULLIF(${profile.name}, ''), kalki_user_profiles.preferred_name),
      language       = COALESCE(NULLIF(${profile.language || ""}, ''), kalki_user_profiles.language),
      found_via      = COALESCE(NULLIF(${profile.foundVia || ""}, ''), kalki_user_profiles.found_via),
      work_mode      = COALESCE(NULLIF(${profile.workMode || ""}, ''), kalki_user_profiles.work_mode),
      persona        = COALESCE(NULLIF(${profile.persona || ""}, ''), kalki_user_profiles.persona),
      humor          = ${profile.humor ?? 1},
      reply_length   = COALESCE(NULLIF(${profile.replyLength || ""}, ''), kalki_user_profiles.reply_length),
      tts_voice      = COALESCE(NULLIF(${profile.ttsVoice || ""}, ''), kalki_user_profiles.tts_voice),
      plan           = COALESCE(NULLIF(${profile.plan || ""}, ''), kalki_user_profiles.plan),
      onboarded      = ${Boolean(profile.onboarded)} OR kalki_user_profiles.onboarded,
      app_version    = COALESCE(NULLIF(${profile.appVersion || ""}, ''), kalki_user_profiles.app_version),
      os_info        = COALESCE(NULLIF(${profile.osInfo || ""}, ''), kalki_user_profiles.os_info),
      updated_at     = ${now}
  `;
}

export async function listUserProfilesForAdmin(limit = 200): Promise<UserDirectoryRow[]> {
  await ensureUserDirectorySchema();
  const sql = db();
  const rows = (await sql`
    SELECT user_id, email, display_name, preferred_name, language, found_via, work_mode,
           persona, humor, reply_length, tts_voice, plan, onboarded, app_version, os_info,
           created_at, updated_at
    FROM kalki_user_profiles
    ORDER BY updated_at DESC
    LIMIT ${Math.max(1, Math.min(500, limit))}
  `) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    userId: String(r.user_id ?? ""),
    email: String(r.email ?? ""),
    displayName: String(r.display_name ?? ""),
    preferredName: String(r.preferred_name ?? ""),
    language: String(r.language ?? "en-IN"),
    foundVia: String(r.found_via ?? ""),
    workMode: String(r.work_mode ?? ""),
    persona: String(r.persona ?? ""),
    humor: Number(r.humor ?? 1),
    replyLength: String(r.reply_length ?? "normal"),
    ttsVoice: String(r.tts_voice ?? "en-US-AndrewNeural"),
    plan: String(r.plan ?? "free"),
    onboarded: Boolean(r.onboarded),
    appVersion: String(r.app_version ?? ""),
    osInfo: String(r.os_info ?? ""),
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
  }));
}
