/**
 * A second guard against cross-site requests on routes that change billing or accounts.
 * Clerk's session cookie is already SameSite=Lax; this also refuses a browser request whose
 * Origin (or, without one, Referer) is another site. Requests with neither header come from
 * servers or the desktop app, which authenticate with a token, not the browser cookie.
 */
export function isCrossSite(headers: Headers, allowed: string[] = []): boolean {
  const from = headers.get("origin") || headers.get("referer");
  if (!from || from === "null") return from === "null";
  let host: string;
  try {
    host = new URL(from).host.toLowerCase();
  } catch {
    return true;
  }
  const own = (headers.get("x-forwarded-host") || headers.get("host") || "").split(",")[0].trim().toLowerCase();
  if (own && host === own) return false;
  return !allowed.map((h) => h.toLowerCase()).includes(host);
}

/** The 403 to return when isCrossSite says so, else null. */
export function refuseCrossSite(request: Request): Response | null {
  return isCrossSite(request.headers) ? Response.json({ error: "Blocked: request came from another site." }, { status: 403 }) : null;
}
