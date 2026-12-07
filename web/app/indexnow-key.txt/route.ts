import { connection } from "next/server";
import { indexNowKey } from "@/lib/indexnow";

export async function GET() {
  await connection();
  const key = indexNowKey();
  if (!key) return new Response("Not configured", { status: 404 });
  return new Response(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
