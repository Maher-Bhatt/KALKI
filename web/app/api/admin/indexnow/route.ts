import { requireAdmin } from "@/lib/adminAuth";
import { submitIndexNow } from "@/lib/indexnow";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function POST(request: Request) {
  const cross = refuseCrossSite(request);
  if (cross) return cross;

  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json({ error: "Admin access required." }, { status: check.reason === "unauthenticated" ? 401 : 403 });
  }

  try {
    const result = await submitIndexNow();
    return Response.json(result, { status: result.configured ? (result.ok ? 200 : 502) : 400 });
  } catch (err) {
    return Response.json(
      { ok: false, configured: true, status: 0, submitted: 0, error: (err as Error).message },
      { status: 502 },
    );
  }
}
