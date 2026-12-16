import "server-only";
import { geminiApiKeys } from "./cloudAi.ts";
import type { Plan } from "./plans.ts";

export const GEMINI_LIVE_MODEL = "models/gemini-3.8-live";
export const GEMINI_LIVE_WS_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";
const AUTH_TOKENS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/auth_tokens";

export interface LiveTokenMintResult {
  ok: true;
  token: string;
  wsUrl: string;
  model: string;
  expiresAt: string;
  newSessionExpiresAt: string;
}

export interface LiveTokenMintError {
  ok: false;
  status: number;
  code: "NOT_CONFIGURED" | "UPSTREAM_ERROR";
  error: string;
}

export function isLivePlanAllowed(plan: Plan | string | null | undefined): boolean {
  return plan === "pro" || plan === "ultra";
}

function scrubKeyFromText(text: string, keys: readonly string[]): string {
  let clean = String(text || "");
  for (const k of keys) {
    if (k && clean.includes(k)) clean = clean.split(k).join("[redacted]");
  }
  return clean.replace(/AIza[0-9A-Za-z_-]{16,}/g, "[redacted]").slice(0, 200);
}

/**
 * Mint a short-lived single-use Gemini Live API ephemeral token server-side.
 * Never returns or echoes KALKI's permanent API key to desktop clients.
 */
export async function mintGeminiLiveToken(opts: {
  keys?: readonly string[];
  fetchImpl?: typeof fetch;
  nowMs?: number;
  sessionMinutes?: number;
  newSessionMinutes?: number;
  model?: string;
} = {}): Promise<LiveTokenMintResult | LiveTokenMintError> {
  const keys = opts.keys ? [...opts.keys].filter(Boolean) : geminiApiKeys();
  if (keys.length === 0) {
    return {
      ok: false,
      status: 503,
      code: "NOT_CONFIGURED",
      error: "Hosted Gemini Live is not configured on the server yet.",
    };
  }

  const doFetch = opts.fetchImpl ?? fetch;
  const now = opts.nowMs ?? Date.now();
  const sessionMinutes = Math.min(30, Math.max(5, Math.floor(opts.sessionMinutes ?? 25)));
  const newSessionMinutes = Math.min(5, Math.max(1, Math.floor(opts.newSessionMinutes ?? 2)));
  const expireTime = new Date(now + sessionMinutes * 60_000).toISOString();
  const newSessionExpireTime = new Date(now + newSessionMinutes * 60_000).toISOString();
  const model = (opts.model || GEMINI_LIVE_MODEL).trim();

  let lastReason = "Upstream Gemini token service rejected the request.";
  for (const apiKey of keys) {
    try {
      const res = await doFetch(AUTH_TOKENS_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          uses: 1,
          expireTime,
          newSessionExpireTime,
          liveConnectConstraints: {
            model,
          },
        }),
        signal: AbortSignal.timeout(12_000),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        lastReason = bodyText ? scrubKeyFromText(bodyText, keys) : `HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as { name?: unknown };
      const token = typeof data?.name === "string" ? data.name.trim() : "";
      if (token) {
        return {
          ok: true,
          token,
          wsUrl: GEMINI_LIVE_WS_URL,
          model,
          expiresAt: expireTime,
          newSessionExpiresAt: newSessionExpireTime,
        };
      }
      lastReason = "Gemini returned an empty auth token.";
    } catch (err) {
      lastReason = scrubKeyFromText((err as Error)?.message || "Network error", keys);
    }
  }

  return {
    ok: false,
    status: 502,
    code: "UPSTREAM_ERROR",
    error: `Could not start hosted Live Copilot right now (${lastReason}).`,
  };
}
