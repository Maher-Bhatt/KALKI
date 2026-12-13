import { recordFunnelEvent } from "@/lib/funnel";
import { desktopTelemetryKey } from "@/lib/funnelCore";
import { rateLimit } from "@/lib/rateLimit";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function POST(request: Request) {
  const cross = refuseCrossSite(request);
  if (cross) return cross;
  const limited = await rateLimit(request, "desktop-telemetry", 120, 60_000);
  if (limited) return limited;
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "Event required." }, { status: 400 });
  const decoder = new TextDecoder();
  let size = 0;
  let raw = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512) {
        await reader.cancel();
        return Response.json({ error: "Event too large." }, { status: 413 });
      }
      raw += decoder.decode(value, { stream: true });
    }
    const event = desktopTelemetryKey(JSON.parse(raw + decoder.decode()));
    if (!event) return Response.json({ error: "Invalid telemetry event." }, { status: 400 });
    const recorded = await recordFunnelEvent(event);
    return Response.json({ recorded }, { status: recorded ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Invalid telemetry event." }, { status: 400 });
  }
}
