import { clerkClient } from "@clerk/nextjs/server";
import { createBugReport, getBugDashboard, sanitizeBugPayload } from "@/lib/bugReports";
import { desktopUser } from "@/lib/desktopAuth";
import { rateLimit } from "@/lib/rateLimit";

async function resolveUserInfo(userId: string): Promise<{ email: string; displayName: string }> {
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    const email = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? "";
    const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || email.split("@")[0] || "KALKI user";
    return { email, displayName };
  } catch {
    return { email: "", displayName: "" };
  }
}

export async function GET(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Sign in to view your bug report rewards." }, { status: 401 });

  const limited = await rateLimit(request, "bugs_get", 60, 60_000, userId);
  if (limited) return limited;

  try {
    const info = await resolveUserInfo(userId);
    const dashboard = await getBugDashboard(userId, info);
    return Response.json({ ok: true, ...dashboard }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The bug tracker is temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Sign in to submit bug reports and earn contributor rewards." }, { status: 401 });

  const limited = await rateLimit(request, "bugs_post", 10, 600_000, userId);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  const parsed = sanitizeBugPayload(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    const info = await resolveUserInfo(userId);
    const { report, dashboard } = await createBugReport(
      { userId, email: info.email, displayName: info.displayName },
      parsed,
    );
    return Response.json(
      { ok: true, report, ...dashboard },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Couldn't save your bug report right now. Try again shortly." }, { status: 503 });
  }
}
