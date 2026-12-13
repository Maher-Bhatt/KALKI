import { requireAdmin } from "@/lib/adminAuth";
import { updateBugReportStatus } from "@/lib/bugReports";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const cross = refuseCrossSite(request);
  if (cross) return cross;

  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json(
      { error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." },
      { status: check.reason === "unauthenticated" ? 401 : 403 },
    );
  }

  const { id } = await context.params;
  let body: { status?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }

  const nextStatus = typeof body.status === "string" ? body.status : "";
  const updated = await updateBugReportStatus(id, nextStatus);
  if (!updated) {
    return Response.json({ error: "Invalid bug report ID or status." }, { status: 400 });
  }
  return Response.json({ ok: true, id, status: nextStatus }, { headers: { "Cache-Control": "no-store" } });
}
