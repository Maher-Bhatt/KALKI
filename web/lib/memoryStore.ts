import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import { requireNeonDb } from "@/lib/db";

/**
 * Long-term memories synced with the account, stored encrypted in Neon (Postgres).
 * Mirrors web/lib/chatStore.ts: per-account 256-bit key in Clerk privateMetadata,
 * AES-256-GCM blobs bound to user + memory_id AAD, LWW conflict resolution, and
 * sequence-paged pulls.
 */

const MAX_MEMORY_BYTES = 256 * 1024;
const MAX_PER_PUSH = 50;
const PAGE = 100;
export const MEMORY_ID_RE = /^[\w.-]{1,80}$/;

export interface SyncedMemory {
  id: string;
  updatedAt: number;
  deleted: boolean;
  memory: Record<string, unknown> | null;
}

let ready: Promise<void> | null = null;
const KEY_CACHE_TTL_MS = 5 * 60_000;
const keyCache = new Map<string, { key: Buffer; at: number }>();

const db = requireNeonDb;

function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const sql = db();
    await sql`CREATE SEQUENCE IF NOT EXISTS kalki_memories_seq`;
    await sql`CREATE TABLE IF NOT EXISTS kalki_memories (
      user_id    TEXT    NOT NULL,
      memory_id  TEXT    NOT NULL,
      updated_at BIGINT  NOT NULL,
      deleted    BOOLEAN NOT NULL DEFAULT FALSE,
      blob       TEXT,
      size       INTEGER NOT NULL DEFAULT 0,
      seq        BIGINT  NOT NULL DEFAULT nextval('kalki_memories_seq'),
      PRIMARY KEY (user_id, memory_id)
    )`;
    await sql`CREATE INDEX IF NOT EXISTS kalki_memories_user_seq ON kalki_memories (user_id, seq)`;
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

async function memoryKey(userId: string): Promise<Buffer> {
  const cached = keyCache.get(userId);
  if (cached && Date.now() - cached.at < KEY_CACHE_TTL_MS) return cached.key;
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const wrapped = (user.privateMetadata as Record<string, unknown>)?.kalkiMemoryKey;
  let key: Buffer;
  if (typeof wrapped === "string") {
    key = open(masterKey(), wrapped, `mem-key:${userId}`);
  } else {
    key = randomBytes(32);
    await client.users.updateUserMetadata(userId, { privateMetadata: { kalkiMemoryKey: seal(masterKey(), key, `mem-key:${userId}`) } });
  }
  keyCache.set(userId, { key, at: Date.now() });
  if (keyCache.size > 2_000) keyCache.delete(keyCache.keys().next().value as string);
  return key;
}

export async function pullMemories(userId: string, cursor: number): Promise<{ memories: SyncedMemory[]; cursor: number; more: boolean }> {
  await ensureSchema();
  const sql = db();
  const rows = (await sql`
    SELECT memory_id, updated_at, deleted, blob, seq FROM kalki_memories
    WHERE user_id = ${userId} AND seq > ${cursor}
    ORDER BY seq ASC LIMIT ${PAGE + 1}`) as Array<{ memory_id: string; updated_at: string | number; deleted: boolean; blob: string | null; seq: string | number }>;
  const more = rows.length > PAGE;
  const page = rows.slice(0, PAGE);
  const key = page.some((r) => r.blob) ? await memoryKey(userId) : null;
  const memories = page.map((r) => {
    if (r.deleted) {
      return { id: r.memory_id, updatedAt: Number(r.updated_at), deleted: true, memory: null };
    }
    let memory: Record<string, unknown> | null = null;
    if (r.blob && key) {
      try {
        memory = JSON.parse(open(key, r.blob, `mem:${userId}:${r.memory_id}`).toString("utf8"));
      } catch (err) {
        throw new Error(`Failed to decrypt memory ${r.memory_id}: ${(err as Error).message}`);
      }
    }
    if (!memory) {
      throw new Error(`Missing decrypted memory payload for ${r.memory_id}.`);
    }
    return { id: r.memory_id, updatedAt: Number(r.updated_at), deleted: false, memory };
  });
  return { memories, cursor: page.length ? Number(page[page.length - 1].seq) : cursor, more };
}

export async function pushMemories(userId: string, items: unknown): Promise<{ saved: number; skipped: string[] }> {
  if (!Array.isArray(items) || items.length > MAX_PER_PUSH) throw new RangeError(`Send 1 to ${MAX_PER_PUSH} memories at a time.`);
  await ensureSchema();
  const sql = db();
  let key: Buffer | null = null;
  let saved = 0;
  const skipped: string[] = [];
  for (const item of items as Array<Record<string, unknown>>) {
    const id = String(item?.id ?? "");
    const updatedAt = Number(item?.updatedAt);
    if (!MEMORY_ID_RE.test(id) || !Number.isFinite(updatedAt) || updatedAt <= 0) { skipped.push(id); continue; }
    let blob: string | null = null;
    let size = 0;
    const deleted = item.deleted === true;
    if (!deleted) {
      const plain = Buffer.from(JSON.stringify(item.memory ?? null));
      if (plain.length > MAX_MEMORY_BYTES || !item.memory || typeof item.memory !== "object") { skipped.push(id); continue; }
      key ??= await memoryKey(userId);
      blob = seal(key, plain, `mem:${userId}:${id}`);
      size = plain.length;
    }
    const rows = await sql`
      INSERT INTO kalki_memories (user_id, memory_id, updated_at, deleted, blob, size)
      VALUES (${userId}, ${id}, ${updatedAt}, ${deleted}, ${blob}, ${size})
      ON CONFLICT (user_id, memory_id) DO UPDATE SET
        updated_at = EXCLUDED.updated_at, deleted = EXCLUDED.deleted, blob = EXCLUDED.blob,
        size = EXCLUDED.size, seq = nextval('kalki_memories_seq')
      WHERE kalki_memories.updated_at < EXCLUDED.updated_at
      RETURNING memory_id`;
    if (rows.length) saved++;
  }
  return { saved, skipped };
}
