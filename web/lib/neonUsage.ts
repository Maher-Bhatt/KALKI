import "server-only";
import { parseCompute, type ComputeSource } from "./computeBudget.ts";

/** Project metrics are fetched from the management API, never by waking Postgres. */
export async function readCompute(
  project = process.env.KALKI_NEON_PROJECT_ID,
  token = process.env.KALKI_NEON_METRICS_KEY,
  request: typeof fetch = fetch,
): Promise<ComputeSource> {
  if (!project || !token) return "unconfigured";
  if (!/^[a-z0-9-]+$/.test(project)) return "unavailable";
  try {
    const response = await request("https://console.neon.tech/api/v2/projects/" + project, {
      headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok) return parseCompute(await response.json(), Date.now()) ?? "unavailable";
  } catch { /* Never include provider responses or credentials in the admin markup. */ }
  return "unavailable";
}
