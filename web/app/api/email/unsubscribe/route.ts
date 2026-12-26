import { rateLimit } from "@/lib/rateLimit";
import { applyUnsubscribe } from "@/lib/emailPrefs";
import { verifyUnsubscribeToken } from "@/lib/emailTokens";
import { SITE } from "@/lib/site";

/**
 * Scanner-safe RFC 8058 unsubscribe endpoint.
 * - GET NEVER mutates database state (corporate & mail security scanners prefetch GET URLs).
 *   Instead, GET redirects cleanly to /unsubscribe?token=... where an explicit button confirms.
 * - POST executes the unsubscribe for both RFC 8058 one-click mail clients and the browser confirmation button.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") || "").trim();
  const verified = verifyUnsubscribeToken(token);
  const target = new URL(`${SITE.url}/unsubscribe`);
  if (verified.ok) {
    target.searchParams.set("token", token);
  } else {
    target.searchParams.set("invalid", "1");
  }
  return Response.redirect(target.toString(), 302);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  let token = (url.searchParams.get("token") || "").trim();

  if (!token) {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => ({}))) as { token?: unknown };
      token = typeof body.token === "string" ? body.token.trim() : "";
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const formText = await request.text().catch(() => "");
      const params = new URLSearchParams(formText);
      token = (params.get("token") || "").trim();
    }
  }

  const verified = verifyUnsubscribeToken(token);
  if (!verified.ok) {
    return Response.json({ ok: false, error: verified.error }, { status: 400 });
  }

  const limited = await rateLimit(request, "email_unsubscribe", 20, 60_000, verified.payload.userId);
  if (limited) return limited;

  await applyUnsubscribe({
    userId: verified.payload.userId,
    email: verified.payload.email,
    scope: verified.payload.scope,
  });

  return Response.json(
    { ok: true, unsubscribed: true, scope: verified.payload.scope },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
