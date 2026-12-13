import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let cachedUrl: string | undefined;
let cachedSql: NeonQueryFunction<false, false> | null = null;

/** Returns a memoized Neon HTTP SQL client for DATABASE_URL, or null when unconfigured. */
export function getNeonDb(): NeonQueryFunction<false, false> | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (cachedSql && cachedUrl === url) return cachedSql;
  cachedUrl = url;
  cachedSql = neon(url);
  return cachedSql;
}

/** Same as getNeonDb(), throwing when DATABASE_URL is required. */
export function requireNeonDb(): NeonQueryFunction<false, false> {
  const sql = getNeonDb();
  if (!sql) throw new Error("DATABASE_URL is not set.");
  return sql;
}
