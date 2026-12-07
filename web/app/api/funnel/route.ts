import { recordFunnelEvent } from "@/lib/funnel";
import { isFunnelEvent } from "@/lib/funnelCore";
import { rateLimit } from "@/lib/rateLimit";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function POST(request: Request) {
  const cross = refuseCrossSite(request);
  if (cross) return cross;

  const limited = await rateLimit(request, "funnel", 60, 60_000);
  if (limited) return limited;

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const event = typeof body === "object" && body !== null ? (body as Record<string, unknown>).event : undefined;
  if (!isFunnelEvent(event)) {
    return Response.json({ error: "Unknown funnel event." }, { status: 400 });
  }

  const recorded = await recordFunnelEvent(event);
  return Response.json({ ok: true, recorded }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
