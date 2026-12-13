import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { cloudAiConfigured, cloudVision, startCloudChatStream } from "../lib/cloudAi.ts";

const originalEnv = process.env;
const shortTurn = [{ role: "user", content: "What is 2 + 2?" }] as const;

beforeEach(() => {
  process.env = Object.fromEntries(
    Object.entries(originalEnv).filter(([name]) => !/^(GROQ|GEMINI|CEREBRAS|OPENROUTER|OPENAI)_/.test(name)),
  );
});

afterEach(() => {
  process.env = originalEnv;
});

function textStream() {
  return new Response('data: {"choices":[{"delta":{"content":"4"}}]}\n\ndata: [DONE]\n\n');
}

test("hosted chat routes ordinary short turns to GPT-OSS 20B and tool or long turns to 120B", async (t) => {
  process.env.GROQ_API_KEY = "test-routing-groq";
  const requests: Array<{ model: string; reasoning_effort: string }> = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return textStream();
  });

  const short = await startCloudChatStream([...shortTurn], { fast: false });
  assert.ok(short);
  assert.match(await new Response(short.stream).text(), /"token":"4"/);

  const withTool = await startCloudChatStream([...shortTurn], {
    fast: true,
    tools: [{ type: "function", function: { name: "get_volume" } }],
  });
  assert.ok(withTool);
  await new Response(withTool.stream).text();

  const long = await startCloudChatStream([{ role: "user", content: "a".repeat(12_000) }], { fast: true });
  assert.ok(long);
  await new Response(long.stream).text();

  assert.deepEqual(requests.map(({ model, reasoning_effort }) => [model, reasoning_effort]), [
    ["openai/gpt-oss-20b", "low"],
    ["openai/gpt-oss-120b", "medium"],
    ["openai/gpt-oss-120b", "medium"],
  ]);
});

test("Groq chat failure falls back to the explicit Gemini Flash-Lite model", async (t) => {
  process.env.GROQ_API_KEY = "test-chat-fallback-groq";
  process.env.GEMINI_API_KEY = "test-chat-fallback-gemini";
  const requests: Array<{ model: string; reasoning_effort?: string }> = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return requests.length === 1 ? new Response(null, { status: 503 }) : textStream();
  });

  const result = await startCloudChatStream([...shortTurn], {});
  assert.ok(result);
  assert.match(await new Response(result.stream).text(), /"token":"4"/);
  assert.deepEqual(requests.map(({ model }) => model), ["openai/gpt-oss-20b", "gemini-3.5-flash-lite"]);
  assert.equal(requests[1].reasoning_effort, undefined);
});

test("tool continuations use a compatible chat fallback even without a tool declaration", async (t) => {
  process.env.GEMINI_API_KEY = "test-tool-gemini";
  process.env.OPENAI_API_KEY = "test-tool-openai";
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    return textStream();
  });

  const result = await startCloudChatStream([
    ...shortTurn,
    { role: "assistant", content: "", tool_calls: [{ id: "call_volume" }] },
    { role: "tool", content: "30", tool_call_id: "call_volume" },
  ], {});
  assert.ok(result);
  await new Response(result.stream).text();
  assert.deepEqual(urls, ["https://api.openai.com/v1/chat/completions"]);
});

test("vision sends the image to Gemini first and uses the supported Groq vision model as fallback", async (t) => {
  process.env.GEMINI_API_KEY = "test-vision-gemini";
  process.env.GROQ_API_KEY = "test-vision-groq";
  const requests: Array<Record<string, unknown>> = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return requests.length === 1
      ? new Response(null, { status: 503 })
      : Response.json({ choices: [{ message: { content: '{"color":"blue"}' } }], usage: { total_tokens: 50 } });
  });

  assert.deepEqual(await cloudVision("dGVzdA==", "Identify the color.", { mimeType: "image/png", jsonMode: true }), {
    content: '{"color":"blue"}',
    model: "kalki-cloud (qwen/qwen3.8-27b)",
    totalTokens: 50,
  });
  assert.deepEqual(requests.map(({ model }) => model), ["gemini-3.5-flash-lite", "qwen/qwen3.8-27b"]);
  for (const request of requests) {
    assert.deepEqual(request.response_format, { type: "json_object" });
    assert.deepEqual(request.messages, [{ role: "user", content: [
      { type: "text", text: "Identify the color." },
      { type: "image_url", image_url: { url: "data:image/png;base64,dGVzdA==" } },
    ] }]);
  }
});

test("Cerebras and OpenRouter require explicit models before they participate", async (t) => {
  process.env.CEREBRAS_API_KEY = "test-explicit-cerebras";
  process.env.OPENROUTER_API_KEY = "test-explicit-openrouter";
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)).model);
    return requests.length === 1 ? new Response(null, { status: 503 }) : textStream();
  });

  assert.equal(cloudAiConfigured(), false);
  assert.equal(await startCloudChatStream([...shortTurn], {}), null);
  process.env.CEREBRAS_MODEL = "gpt-oss-120b";
  process.env.OPENROUTER_MODEL = "openai/gpt-oss-20b";
  assert.equal(cloudAiConfigured(), true);

  const result = await startCloudChatStream([...shortTurn], {});
  assert.ok(result);
  await new Response(result.stream).text();
  assert.deepEqual(requests, ["gpt-oss-120b", "openai/gpt-oss-20b"]);
});
