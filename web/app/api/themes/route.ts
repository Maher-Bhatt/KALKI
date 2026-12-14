import { auth } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { planOf, type Plan } from "@/lib/plans";
import { WEB_THEMES, planAllowsTheme } from "@/lib/themes";

export async function GET(request: Request) {
  let userId = desktopUser(request.headers.get("authorization"));
  if (!userId) {
    try {
      const session = await auth();
      userId = session.userId ?? null;
    } catch {
      userId = null;
    }
  }
  const plan: Plan = userId ? await planOf(userId) : "free";
  const entitledIds = WEB_THEMES.filter((t) => planAllowsTheme(plan, t.tier)).map((t) => t.id);

  return Response.json(
    {
      ok: true,
      plan,
      entitledIds,
      themes: WEB_THEMES.map((t) => ({
        id: t.id,
        name: t.name,
        tier: t.tier,
        polarity: t.polarity,
        blurb: t.blurb,
        swatch: t.swatch,
        entitled: planAllowsTheme(plan, t.tier),
        installUri: `kalki://install-theme?id=${t.id}`,
        downloadPath: `/api/themes/${t.id}/download`,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
