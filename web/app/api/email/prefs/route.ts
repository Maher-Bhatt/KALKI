import { auth } from "@clerk/nextjs/server";
import { scheduleWelcome } from "@/lib/welcomeDelivery";
import { currentAccount } from "@/lib/account";
import { getEmailPrefs, updateEmailPrefs } from "@/lib/emailPrefs";
import { refuseCrossSite } from "@/lib/sameOrigin";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const a = await currentAccount();
  if (!a) return Response.json({ error: "Sign in first." }, { status: 401, headers: NO_STORE });
  const prefs = await getEmailPrefs(a.userId, a.email);
  return Response.json({ ok: true, prefs }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const input = await request.json().catch(() => null);
  if (input?.welcomeVisit === true) {
    const { userId } = await auth();
    if (!userId) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
    scheduleWelcome(userId);
    return Response.json({ ok: true }, { headers: NO_STORE });
  }
  const a = await currentAccount();
  if (!a) return Response.json({ error: "Sign in first." }, { status: 401, headers: NO_STORE });

  const body = (input ?? {}) as {
    marketingOptIn?: unknown;
    reviewOptIn?: unknown;
    dismissBanner?: unknown;
    source?: unknown;
  };
  const updated = await updateEmailPrefs({
    userId: a.userId,
    email: a.email,
    marketingOptIn: typeof body.marketingOptIn === "boolean" ? body.marketingOptIn : undefined,
    reviewOptIn: typeof body.reviewOptIn === "boolean" ? body.reviewOptIn : undefined,
    dismissOnly: body.dismissBanner === true,
    consentSource: typeof body.source === "string" ? body.source : undefined,
  });
  if (!updated) {
    return Response.json({ error: "Email preferences store unavailable." }, { status: 503, headers: NO_STORE });
  }
  return Response.json({ ok: true, prefs: updated }, { headers: NO_STORE });
}
