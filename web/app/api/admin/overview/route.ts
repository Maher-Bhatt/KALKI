import { requireAdmin } from "@/lib/adminAuth";
import { fetchAdminOverview } from "@/lib/adminOverview";

export async function GET() {
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json(
      { error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." },
      { status: check.reason === "unauthenticated" ? 401 : 403 },
    );
  }
  try {
    const data = await fetchAdminOverview();
    return Response.json({ ok: true, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Failed to load admin overview." }, { status: 503 });
  }
}
