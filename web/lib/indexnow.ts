import { PUBLIC_PAGES, SITE } from "./site.ts";

const KEY_RE = /^[a-zA-Z0-9-]{8,128}$/;

export function indexNowKey(raw = process.env.KALKI_INDEXNOW_KEY): string {
  const clean = (raw ?? "").trim();
  return KEY_RE.test(clean) ? clean : "";
}

export function indexNowPayload(key: string, paths: readonly string[] = PUBLIC_PAGES, baseUrl = SITE.url) {
  const host = new URL(baseUrl).host;
  return {
    host,
    key,
    keyLocation: `${baseUrl}/indexnow-key.txt`,
    urlList: paths.map((p) => (p === "/" ? `${baseUrl}/` : `${baseUrl}${p}`)),
  };
}

export async function submitIndexNow(
  fetchImpl: typeof fetch = fetch,
  key = indexNowKey(),
): Promise<{ ok: boolean; configured: boolean; status: number; submitted: number; error?: string }> {
  if (!key) {
    return { ok: false, configured: false, status: 0, submitted: 0, error: "KALKI_INDEXNOW_KEY is not configured." };
  }
  const payload = indexNowPayload(key);
  const res = await fetchImpl("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  return {
    ok: res.ok,
    configured: true,
    status: res.status,
    submitted: res.ok ? payload.urlList.length : 0,
    ...(res.ok ? {} : { error: `IndexNow responded with HTTP ${res.status}` }),
  };
}
