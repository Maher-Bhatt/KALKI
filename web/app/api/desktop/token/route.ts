import { redeemCode } from "@/lib/desktopAuth";

/** The desktop app redeems its one-time code (plus the verifier only it holds) for a desktop token. */
export async function POST(request: Request) {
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
  const result = redeemCode(code, verifier);
  if (!result) return Response.json({ error: "That sign-in link has expired or isn't valid. Try again." }, { status: 401 });
  return Response.json({ token: result.token, expiresAt: result.expiresAt }, { headers: { "Cache-Control": "no-store" } });
}
