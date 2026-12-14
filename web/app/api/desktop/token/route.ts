import { redeemCode } from "@/lib/desktopAuth";
import { rateLimit } from "@/lib/rateLimit";

/** The desktop app redeems its one-time code (plus the verifier only it holds) for a desktop token. */
export async function POST(request: Request) {
  const limited = await rateLimit(request, "token", 20, 60_000);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const { code, verifier } = (body ?? {}) as { code?: unknown; verifier?: unknown };
  if (typeof code !== "string" || typeof verifier !== "string" || code.length > 2048) {
    return Response.json({ error: "code and verifier are required." }, { status: 400 });
  }
  const headers = { "Cache-Control": "no-store" };
  try {
    const result = await redeemCode(code, verifier);
    if (!result) return Response.json({ error: "That sign-in link has expired or isn't valid. Try again." }, { status: 401, headers });
    return Response.json({ token: result.token, expiresAt: result.expiresAt }, { headers });
  } catch {
    return Response.json({ error: "Desktop sign-in is temporarily unavailable. Try again in a moment." }, { status: 503, headers });
  }
}
