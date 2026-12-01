import { desktopUser } from "@/lib/desktopAuth";
import { pullMemories, pushMemories } from "@/lib/memoryStore";
import { rateLimit } from "@/lib/rateLimit";

const noStore = { "Cache-Control": "no-store" };

/** Memories changed since `after` (a cursor from an earlier pull; 0 for everything). */
export async function GET(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const limited = await rateLimit(request, "memories", 120, 60_000, userId);
  if (limited) return limited;
  const after = Number(new URL(request.url).searchParams.get("after") ?? "0");
  try {
    const page = await pullMemories(userId, Number.isFinite(after) && after >= 0 ? Math.floor(after) : 0);
    return Response.json(page, { headers: noStore });
  } catch (error) {
    console.error("memory pull failed", (error as Error).message);
    return Response.json({ error: "Memory sync is unavailable right now." }, { status: 503 });
  }
}

/** Save changed or deleted memories. */
export async function POST(request: Request) {
  const userId = desktopUser(request.headers.get("authorization"));
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });
  const limited = await rateLimit(request, "memories", 120, 60_000, userId);
  if (limited) return limited;
  let body: { memories?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  try {
    return Response.json(await pushMemories(userId, body.memories), { headers: noStore });
  } catch (error) {
    if (error instanceof RangeError) return Response.json({ error: error.message }, { status: 400 });
    console.error("memory push failed", (error as Error).message);
    return Response.json({ error: "Memory sync is unavailable right now." }, { status: 503 });
  }
}
