import { auth } from "@clerk/nextjs/server";
import { desktopUser } from "@/lib/desktopAuth";
import { planOf, type Plan } from "@/lib/plans";
import { buildSignedThemeManifest } from "@/lib/themeManifest";
import { THEMES_BY_ID, planAllowsTheme } from "@/lib/themes";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const theme = THEMES_BY_ID.get(String(id || "").trim().toLowerCase());
  if (!theme) {
    return Response.json({ error: "Theme not found." }, { status: 404 });
  }

  let plan: Plan = "free";
  if (theme.tier !== "free") {
    let userId = desktopUser(request.headers.get("authorization"));
    if (!userId) {
      try {
        const session = await auth();
        userId = session.userId ?? null;
      } catch {
        userId = null;
      }
    }
    if (!userId) {
      return Response.json(
        { error: `Sign in to download ${theme.name} (${theme.tier.toUpperCase()}).`, code: "UNAUTHORIZED" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    plan = await planOf(userId);
    if (!planAllowsTheme(plan, theme.tier)) {
      return Response.json(
        {
          error: `${theme.name} requires KALKI ${theme.tier.toUpperCase()}.`,
          code: "PLAN_REQUIRED",
          requiredTier: theme.tier,
          currentPlan: plan,
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const manifest = buildSignedThemeManifest(theme);
  return new Response(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${theme.id}.kalkitheme.json"`,
      "Cache-Control": "no-store",
    },
  });
}
