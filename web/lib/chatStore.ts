import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import { requireNeonDb } from "@/lib/db";

/**
 * Chats synced with the account, stored encrypted in Neon (Postgres).
 *
 * - Each account has its own 256-bit chat key, made on first use. It's kept in Clerk
 *   privateMetadata, wrapped (AES-256-GCM) with KALKI_DATA_KEY, which only this server has.
 * - Each thread is one AES-256-GCM blob, bound to its user and thread id (AAD), so a row
 *   can't be moved to another account or thread.
 * - The database never holds readable chat text or titles. This server can decrypt (it
 *   has to, to hand chats back); end-to-end encryption with a user passphrase can come later.
 * - Conflicts: last write wins by the thread's own updatedAt. Pulls page by a server
 *   sequence number, so device clocks can't make an update invisible.
 */

const MAX_THREAD_BYTES = 2 * 1024 * 1024;
const MAX_PER_PUSH = 50;
const PAGE = 100;
export const THREAD_ID_RE = /^[\w.-]{1,80}$/;

export interface SyncedThread {
  id: string;
  updatedAt: number;
  deleted: boolean;
  thread: Record<string, unknown> | null;
}

let ready: Promise<void> | null = null;
const KEY_CACHE_TTL_MS = 5 * 60_000;
const keyCache = new Map<string, { key: Buffer; at: number }>();

const db = requireNeonDb;

/** Create the table on first use. */
function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const sql = db();
    await sql`CREATE SEQUENCE IF NOT EXISTS kalki_threads_seq`;
    await sql`CREATE TABLE IF NOT EXISTS kalki_threads (
      user_id    TEXT    NOT NULL,
      thread_id  TEXT    NOT NULL,
      updated_at BIGINT  NOT NULL,
      deleted    BOOLEAN NOT NULL DEFAULT FALSE,
      blob       TEXT,
      size       INTEGER NOT NULL DEFAULT 0,
      seq        BIGINT  NOT NULL DEFAULT nextval('kalki_threads_seq'),
      PRIMARY KEY (user_id, thread_id)
    )`;
    await sql`CREATE INDEX IF NOT EXISTS kalki_threads_user_seq ON kalki_threads (user_id, seq)`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

function masterKey(): Buffer {
  const key = Buffer.from(process.env.KALKI_DATA_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("KALKI_DATA_KEY must be 32 bytes, base64.");
  return key;
}

function seal(key: Buffer, plain: Buffer, aad: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64");
}

function open(key: Buffer, sealed: string, aad: string): Buffer {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]);
}

/** This account's chat key, created and stored (wrapped) the first time. Cached briefly per worker. */
async function userKey(userId: string): Promise<Buffer> {
  const cached = keyCache.get(userId);
  if (cached && Date.now() - cached.at < KEY_CACHE_TTL_MS) return cached.key;
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const wrapped = (user.privateMetadata as Record<string, unknown>)?.kalkiChatKey;
  let key: Buffer;
  if (typeof wrapped === "string") {
    key = open(masterKey(), wrapped, `chat-key:${userId}`);
  } else {
    key = randomBytes(32);
    await client.users.updateUserMetadata(userId, { privateMetadata: { kalkiChatKey: seal(masterKey(), key, `chat-key:${userId}`) } });
  }
  keyCache.set(userId, { key, at: Date.now() });
  if (keyCache.size > 2_000) keyCache.delete(keyCache.keys().next().value as string);
  return key;
}

/** Threads changed after `cursor` (a server sequence number), oldest first. */
export async function pullThreads(userId: string, cursor: number): Promise<{ threads: SyncedThread[]; cursor: number; more: boolean }> {
  await ensureSchema();
  const sql = db();
  const rows = (await sql`
    SELECT thread_id, updated_at, deleted, blob, seq FROM kalki_threads
    WHERE user_id = ${userId} AND seq > ${cursor}
    ORDER BY seq ASC LIMIT ${PAGE + 1}`) as Array<{ thread_id: string; updated_at: string | number; deleted: boolean; blob: string | null; seq: string | number }>;
  const more = rows.length > PAGE;
  const page = rows.slice(0, PAGE);
  const key = page.some((r) => r.blob) ? await userKey(userId) : null;
  const threads = page.map((r) => {
    if (r.deleted) {
      return { id: r.thread_id, updatedAt: Number(r.updated_at), deleted: true, thread: null };
    }
    let thread: Record<string, unknown> | null = null;
    if (r.blob && key) {
      try {
        thread = JSON.parse(open(key, r.blob, `${userId}:${r.thread_id}`).toString("utf8"));
      } catch (err) {
        throw new Error(`Failed to decrypt thread ${r.thread_id}: ${(err as Error).message}`);
      }
    }
    if (!thread) {
      throw new Error(`Missing decrypted thread payload for ${r.thread_id}.`);
    }
    return { id: r.thread_id, updatedAt: Number(r.updated_at), deleted: false, thread };
  });
  return { threads, cursor: page.length ? Number(page[page.length - 1].seq) : cursor, more };
}

/** Save threads (or deletions). Newer updatedAt wins; older writes are ignored. */
export async function pushThreads(userId: string, items: unknown): Promise<{ saved: number; skipped: string[] }> {
  if (!Array.isArray(items) || items.length > MAX_PER_PUSH) throw new RangeError(`Send 1 to ${MAX_PER_PUSH} threads at a time.`);
  await ensureSchema();
  const sql = db();
  let key: Buffer | null = null;
  let saved = 0;
  const skipped: string[] = [];
  for (const item of items as Array<Record<string, unknown>>) {
    const id = String(item?.id ?? "");
    const updatedAt = Number(item?.updatedAt);
    if (!THREAD_ID_RE.test(id) || !Number.isFinite(updatedAt) || updatedAt <= 0) { skipped.push(id); continue; }
    let blob: string | null = null;
    let size = 0;
    const deleted = item.deleted === true;
    if (!deleted) {
      const plain = Buffer.from(JSON.stringify(item.thread ?? null));
      if (plain.length > MAX_THREAD_BYTES || !item.thread || typeof item.thread !== "object") { skipped.push(id); continue; }
      key ??= await userKey(userId);
      blob = seal(key, plain, `${userId}:${id}`);
      size = plain.length;
    }
    const rows = await sql`
      INSERT INTO kalki_threads (user_id, thread_id, updated_at, deleted, blob, size)
      VALUES (${userId}, ${id}, ${updatedAt}, ${deleted}, ${blob}, ${size})
      ON CONFLICT (user_id, thread_id) DO UPDATE SET
        updated_at = EXCLUDED.updated_at, deleted = EXCLUDED.deleted, blob = EXCLUDED.blob,
        size = EXCLUDED.size, seq = nextval('kalki_threads_seq')
      WHERE kalki_threads.updated_at < EXCLUDED.updated_at
      RETURNING thread_id`;
    if (rows.length) saved++;
  }
  return { saved, skipped };
}
