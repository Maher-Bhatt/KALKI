import assert from "node:assert/strict";
import test from "node:test";
import {
  GEMINI_LIVE_WS_URL,
  isLivePlanAllowed,
  mintGeminiLiveToken,
} from "../lib/liveToken.ts";

test("Live Copilot plan gating allows Pro and Ultra only", () => {
  assert.equal(isLivePlanAllowed("pro"), true);
  assert.equal(isLivePlanAllowed("ultra"), true);
  assert.equal(isLivePlanAllowed("free"), false);
  assert.equal(isLivePlanAllowed(null), false);
  assert.equal(isLivePlanAllowed("unknown"), false);
});

test("mintGeminiLiveToken fails closed when no Gemini keys are configured", async () => {
  const res = await mintGeminiLiveToken({ keys: [] });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.equal(res.code, "NOT_CONFIGURED");
  }
});

test("mintGeminiLiveToken sends x-goog-api-key header cleanly and never returns permanent key", async () => {
  const fakeKey = "AIzaSySecretKeyMaterial1234567890";
  let seenUrl = "";
  let seenKeyHeader = "";
  let seenBody = "";

  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(url);
    const hdrs = init?.headers as Record<string, string>;
    seenKeyHeader = hdrs?.["x-goog-api-key"] ?? "";
    seenBody = String(init?.body ?? "");
    return new Response(JSON.stringify({ name: "auth_tokens/ephemeral_abc_123" }), { status: 200 });
  }) as typeof fetch;

  const res = await mintGeminiLiveToken({
    keys: [fakeKey],
    fetchImpl: mockFetch,
    nowMs: Date.UTC(2026, 11, 16, 12, 0, 0),
  });

  assert.equal(seenUrl, "https://generativelanguage.googleapis.com/v1beta/auth_tokens");
  assert.equal(seenKeyHeader, fakeKey);
  const parsed = JSON.parse(seenBody) as { uses: number; expireTime: string; newSessionExpireTime: string; liveConnectConstraints?: unknown };
  assert.equal(parsed.uses, 1);
  assert.ok(parsed.expireTime);
  assert.ok(parsed.newSessionExpireTime);
  assert.equal("liveConnectConstraints" in parsed, false);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.token, "auth_tokens/ephemeral_abc_123");
    assert.equal(res.wsUrl, GEMINI_LIVE_WS_URL);
    assert.ok(!JSON.stringify(res).includes(fakeKey));
  }
});

test("mintGeminiLiveToken scrubs leaked permanent keys from upstream errors", async () => {
  const fakeKey = "AIzaSyLeakedUpstreamSecret123456";
  const mockFetch = (async () =>
    new Response(`Bad request for key ${fakeKey}`, { status: 400 })) as typeof fetch;

  const res = await mintGeminiLiveToken({ keys: [fakeKey], fetchImpl: mockFetch });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 502);
    assert.ok(!res.error.includes(fakeKey));
    assert.ok(res.error.includes("[redacted]"));
  }
});
