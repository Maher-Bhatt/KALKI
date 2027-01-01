import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { afterEach, beforeEach, test } from "node:test";
import { cloudAiConfigured, providerConfigurationIssues, cloudSpeak, cloudTranscribe, cloudVision, startCloudChatStream } from "../lib/cloudAi.ts";
import { getModelConfig } from "../lib/modelConfig.ts";
import { hostedSpeechRestriction } from "../lib/hostedSpeech.ts";
import { speechCostMicroUsd, tokenCostMicroUsd, transcriptionCostMicroUsd, wavDurationSeconds } from "../lib/cloudCost.ts";

const originalEnv = process.env;
const shortTurn = [{ role: "user", content: "What is 2 + 2?" }] as const;

beforeEach(() => {
  process.env = Object.fromEntries(
    Object.entries(originalEnv).filter(([name]) =>
      name !== "KALKI_MODEL_CONFIG_URL" && name !== "KALKI_GEMINI_TOOL_FALLBACK" && !/^(GROQ|GEMINI|CEREBRAS|OPENROUTER|OPENAI)_/.test(name)),
  );
});

afterEach(() => {
  process.env = originalEnv;
});

function textStream() {
  return new Response('data: {"choices":[{"delta":{"content":"4"}}]}\n\ndata: [DONE]\n\n');
}

test("hosted speech is limited to paid plans and an explicit English locale", () => {
  assert.equal(hostedSpeechRestriction("free", "Hello", "en-IN"), "PAID_PLAN_REQUIRED");
  assert.equal(hostedSpeechRestriction("pro", "Hello", "en-IN"), null);
  assert.equal(hostedSpeechRestriction("ultra", "Hello!", "en_US"), null);
  assert.equal(hostedSpeechRestriction("pro", "Hola", "es-ES"), "ENGLISH_REQUIRED");
  assert.equal(hostedSpeechRestriction("pro", "Namaste", "hi-Latn"), "ENGLISH_REQUIRED");
  assert.equal(hostedSpeechRestriction("pro", "Hello", ""), "ENGLISH_REQUIRED");
  assert.equal(hostedSpeechRestriction("pro", "Hello नमस्ते", "en-IN"), "ENGLISH_REQUIRED");
});

function manifest(model = "groq-chat-next") {
  return {
    version: 1,
    fast: [{ provider: "groq", model }],
    reasoning: [{ provider: "groq", model: "groq-reasoning-next" }],
    vision: [{ provider: "gemini", model: "gemini-vision-next" }],
    stt: "whisper-next",
  };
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

test("opt-in Gemini tool steps retain signatures and group parallel responses", async (t) => {
  process.env.KALKI_GEMINI_TOOL_FALLBACK = "1";
  process.env.GEMINI_API_KEY = "test-gemini-continuation";
  const payloads: Array<Record<string, unknown>> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.match(url, /gemini-3.5-flash-lite:streamGenerateContent/);
    payloads.push(JSON.parse(String(init.body)));
    const event = (parts: unknown[]) => `data: ${JSON.stringify({ candidates: [{ content: { parts } }] })}\n\n`;
    return new Response(payloads.length === 1
      ? event([{ functionCall: { name: "get_time", args: {} }, thoughtSignature: "opaque+part==" }]) +
        event([{ functionCall: { name: "get_date", args: {} } }])
      : event([{ thought: true, text: "hidden thought" }, { text: "The time and date are ready." }]));
  });
  const tools = ["get_time", "get_date"].map((name) => ({ type: "function", function: { name } }));
  assert.equal(await startCloudChatStream([...shortTurn], { tools }), null);
  const first = await startCloudChatStream([...shortTurn], { tools, supportsGeminiSignatures: true });
  assert.ok(first);
  const frames = (await new Response(first.stream).text()).trim().split("\n\n").map((line) => JSON.parse(line.slice(6)));
  const calls = frames.flatMap((frame) => frame.tool_calls ?? []);
  assert.deepEqual(calls.map((call) => call.index), [0, 1]);
  const second = await startCloudChatStream([
    ...shortTurn,
    { role: "assistant", content: "", tool_calls: calls },
    ...calls.map((call) => ({ role: "tool" as const, content: "fixture", name: call.function.name, tool_call_id: call.id })),
  ], { tools, supportsGeminiSignatures: true });
  assert.ok(second);
  const answer = await new Response(second.stream).text();
  assert.match(answer, /The time and date are ready/);
  assert.doesNotMatch(answer, /hidden thought/);
  const contents = payloads[1].contents as Array<{ role: string; parts: unknown[] }>;
  assert.deepEqual(contents[1].parts, [
    { functionCall: { name: "get_time", args: {} }, thoughtSignature: "opaque+part==" },
    { functionCall: { name: "get_date", args: {} } },
  ]);
  assert.equal(contents[2].parts.length, 2);
  assert.equal(contents.length, 3);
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
    costMicroUsd: 200,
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

test("a valid remote manifest controls hosted chat, vision, and transcription without forwarding credentials to the config host", async (t) => {
  process.env.KALKI_MODEL_CONFIG_URL = "https://config.example/kalki-v1.json";
  process.env.GROQ_API_KEY = "test-manifest-groq";
  process.env.GEMINI_API_KEY = "test-manifest-gemini";
  let configReads = 0;
  const models: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === process.env.KALKI_MODEL_CONFIG_URL) {
      configReads += 1;
      assert.equal(new Headers(init.headers).get("authorization"), null);
      assert.equal(init.redirect, "error");
      return Response.json(manifest());
    }
    if (init.body instanceof FormData) {
      models.push(init.body.get("model"));
      return Response.json({ text: "four" });
    }
    models.push(JSON.parse(String(init.body)).model);
    return url.includes("groq.com") ? textStream() : Response.json({ choices: [{ message: { content: "blue" } }] });
  });

  const chat = await startCloudChatStream([...shortTurn], {});
  assert.ok(chat);
  await new Response(chat.stream).text();
  assert.equal((await cloudVision("dGVzdA==", "Identify the color."))?.content, "blue");
  assert.deepEqual(await cloudTranscribe(new Uint8Array([0])), { text: "four", model: "whisper-next" });
  assert.deepEqual(models, ["groq-chat-next", "gemini-vision-next", "whisper-next"]);
  assert.equal(configReads, 1);
});

test("cloud chat records the billed input and output split from the upstream stream", async (t) => {
  process.env.GROQ_API_KEY = "test-cost-groq";
  t.mock.method(globalThis, "fetch", async () => new Response(
    'data: {"choices":[{"delta":{"content":"4"}}]}\n\n' +
    'data: {"choices":[],"x_groq":{"usage":{"total_tokens":140,"prompt_tokens":100}}}\n\n' +
    'data: [DONE]\n\n',
  ));
  const charge = t.mock.fn();
  const started = await startCloudChatStream([...shortTurn], { onDone: charge });
  assert.ok(started);
  await new Response(started.stream).text();
  assert.deepEqual(charge.mock.calls.map(({ arguments: args }) => args), [[140, 32]]);
  assert.equal(tokenCostMicroUsd("gemini", "gemini-3.5-flash-lite", 100, 80), 74);
});

test("empty provider responses retain reported spend when chat falls back", async (t) => {
  process.env.GROQ_API_KEY = "test-empty-cost-groq";
  process.env.GEMINI_API_KEY = "test-empty-cost-gemini";
  t.mock.method(globalThis, "fetch", async (url: string) => new Response(
    (url.includes("groq.com")
      ? 'data: {"choices":[],"x_groq":{"usage":{"total_tokens":140,"prompt_tokens":100}}}\n\n'
      : 'data: {"choices":[{"delta":{"content":"4"}}],"usage":{"total_tokens":100,"prompt_tokens":80}}\n\n') +
    'data: [DONE]\n\n',
  ));
  const charge = t.mock.fn();
  const started = await startCloudChatStream([...shortTurn], { onDone: charge });
  assert.ok(started);
  assert.match(await new Response(started.stream).text(), /"token":"4"/);
  assert.deepEqual(charge.mock.calls.map(({ arguments: args }) => args), [[140, 32], [100, 74]]);
});

test("provider preflight reports legacy or invalid settings without exposing values", () => {
  process.env.GROQ_API_KEY = "fixture-primary";
  process.env.GROQ_API_KEY_FALLBACK = "fixture-primary";
  process.env.GROQ_API_KEY_2 = "fixture-numbered";
  process.env.GEMINI_API_KEY = "fixture-one,fixture-two";
  process.env.CEREBRAS_API_KEY = "fixture-optional";
  const problems = providerConfigurationIssues();
  assert.equal(problems.length, 4);
  assert.doesNotMatch(problems.join("\n"), /fixture-/);
  delete process.env.GROQ_API_KEY_2;
  process.env.GROQ_API_KEY_FALLBACK = "fixture-secondary";
  process.env.GEMINI_API_KEY = "fixture-gemini";
  process.env.CEREBRAS_MODEL = "fixture-model";
  assert.deepEqual(providerConfigurationIssues(), []);
});

test("SSE framing survives CRLF split across transport chunks", async (t) => {
  process.env.GROQ_API_KEY = "test-split-event-key";
  const bytes = new TextEncoder();
  t.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({
    start(controller) {
      for (const chunk of [
        'data: {"choices":[{"delta":{"content":"4"}}]}\r', '\n\r', '\n',
        'data: {"choices":[],"usage":{"total_tokens":140,"prompt_tokens":100}}\r', '\n\r', '\n',
        'data: [DONE]\r\n\r\n',
      ]) controller.enqueue(bytes.encode(chunk));
      controller.close();
    },
  })));
  const charge = t.mock.fn();
  const started = await startCloudChatStream([...shortTurn], { onDone: charge });
  assert.ok(started);
  assert.match(await new Response(started.stream).text(), /"token":"4"/);
  assert.deepEqual(charge.mock.calls.map(({ arguments: args }) => args), [[140, 32]]);
});

function oneSecondWav() {
  const pcm = Buffer.alloc(44 + 2 * 16_000);
  pcm.write("RIFF", 0);
  pcm.writeUInt32LE(pcm.length - 8, 4);
  pcm.write("WAVEfmt ", 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(16_000, 24);
  pcm.writeUInt32LE(32_000, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write("data", 36);
  pcm.writeUInt32LE(32_000, 40);
  pcm.writeInt16LE(1, 44);
  return pcm;
}

test("voice costs use validated PCM duration and received text length", () => {
  const pcm = oneSecondWav();
  assert.equal(wavDurationSeconds(pcm), 1);
  assert.equal(transcriptionCostMicroUsd("whisper-large-v3-turbo", 1), 112);
  assert.equal(speechCostMicroUsd("Hello"), 110);
  pcm.writeUInt32LE(1, 28);
  assert.equal(wavDurationSeconds(pcm), null);
});

test("Orpheus splits even unbroken input and joins every audio segment", async (t) => {
  process.env.GROQ_API_KEY = "test-orpheus-chunks";
  const received: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    received.push(JSON.parse(String(init.body)).input);
    return new Response(new Uint8Array(oneSecondWav()));
  });
  const input = "x".repeat(451);
  const result = await cloudSpeak(input);
  assert.deepEqual(received.map((segment) => segment.length), [200, 200, 51]);
  assert.equal(received.join(""), input);
  assert.equal(result.costMicroUsd, speechCostMicroUsd(input));
  assert.ok(result.wav);
  assert.equal(wavDurationSeconds(new Uint8Array(result.wav)), 3);
});

test("Orpheus retains estimated cost when a later segment fails", async (t) => {
  process.env.GROQ_API_KEY = "test-orpheus-early-failure";
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => ++requests === 1
    ? new Response(new Uint8Array(oneSecondWav()))
    : new Response(null, { status: 429 }));
  assert.deepEqual(await cloudSpeak("x".repeat(451)), { wav: null, costMicroUsd: 4_400 });
  assert.equal(requests, 2);
});

test("Orpheus refuses to join incompatible PCM segments while recording their cost", async (t) => {
  process.env.GROQ_API_KEY = "test-orpheus-format";
  const first = oneSecondWav();
  const second = oneSecondWav();
  second.writeUInt32LE(8_000, 24);
  second.writeUInt32LE(16_000, 28);
  const chunks = [first, second, oneSecondWav()];
  t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array(chunks.shift()!)));
  assert.deepEqual(await cloudSpeak("x".repeat(451)), { wav: null, costMicroUsd: 8_800 });
  assert.equal(chunks.length, 1);
});

test("manifest refresh is shared and serves the last valid manifest while the host is slow or invalid", async (t) => {
  process.env.KALKI_MODEL_CONFIG_URL = "https://config.example/cache.json";
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  const refresh = Promise.withResolvers<Response>();
  let reads = 0;
  t.mock.method(globalThis, "fetch", async () => {
    reads += 1;
    if (reads === 1) return Response.json(manifest());
    if (reads === 2) return refresh.promise;
    return Response.json(manifest("new-groq-chat"));
  });

  const [initial, concurrent] = await Promise.all([getModelConfig(), getModelConfig()]);
  assert.equal(initial.fast[0].model, "groq-chat-next");
  assert.equal(concurrent, initial);
  assert.equal(reads, 1);
  now += 300_001;
  let refreshTask: Promise<void> | undefined;
  assert.equal(await getModelConfig((task) => { refreshTask = task; }), initial);
  assert.ok(refreshTask);
  assert.equal(await getModelConfig(), initial);
  assert.equal(reads, 2);
  refresh.resolve(Response.json({ ...manifest(), vision: [{ provider: "other", model: "image" }] }));
  await refreshTask;
  assert.equal(await getModelConfig(), initial);
  assert.equal(reads, 2);
  now += 60_001;
  assert.equal(await getModelConfig(), initial);
  await setImmediate();
  assert.equal((await getModelConfig()).fast[0].model, "new-groq-chat");
});

test("rejected or unavailable remote manifests leave the built-in routing usable", async (t) => {
  const cases: Array<[string, Response]> = [
    ["invalid-json", new Response("invalid")],
    ["unavailable", new Response(null, { status: 503 })],
    ["oversized", new Response(" ".repeat(16_385))],
    ["empty-segment", Response.json(manifest("org//model"))],
    ["trailing-slash", Response.json({ ...manifest(), stt: "whisper/" })],
    ["relative-segment", Response.json(manifest("org/../model"))],
    ["retired-stt", Response.json({ ...manifest(), stt: "LLAMA-3.3-70B-VERSATILE" })],
    ["retired-chat", Response.json(manifest("llama-3.3-70b-versatile"))],
    ["retired-vision", Response.json({ ...manifest(), vision: [
      { provider: "groq", model: "meta-llama/llama-4-scout-17b-16e-instruct" },
    ] })],
  ];
  const fetch = t.mock.method(globalThis, "fetch", async () => cases.shift()?.[1]);
  process.env.KALKI_MODEL_CONFIG_URL = "http://config.example/insecure.json";
  assert.equal((await getModelConfig()).stt, "whisper-large-v3-turbo");
  assert.equal(fetch.mock.calls.length, 0);
  const names = cases.map(([name]) => name);
  for (const name of names) {
    process.env.KALKI_MODEL_CONFIG_URL = `https://config.example/${name}.json`;
    assert.equal((await getModelConfig()).fast[0].model, "openai/gpt-oss-20b");
  }
  assert.equal(fetch.mock.calls.length, names.length);
});

test("hosted routing ignores key pools and retries only server failures with a configured secondary key", async (t) => {
  process.env.GROQ_API_KEYS = "pool-key-one,pool-key-two";
  process.env.GROQ_API_KEY_1 = "numbered-key";
  process.env.GROQ_API_KEY_FALLBACK = "test-fallback-secondary";
  const credentials: Array<string | null> = [];
  let primaryStatus = 503;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const auth = new Headers(init.headers).get("authorization");
    credentials.push(auth);
    return auth?.endsWith("secondary") ? textStream() : new Response(null, { status: primaryStatus });
  });

  assert.equal(cloudAiConfigured(), false);
  assert.equal(await startCloudChatStream([...shortTurn], {}), null);
  assert.deepEqual(credentials, []);

  process.env.GROQ_API_KEY = "test-fallback-primary";
  const result = await startCloudChatStream([...shortTurn], {});
  assert.ok(result);
  await new Response(result.stream).text();
  assert.deepEqual(credentials, ["Bearer test-fallback-primary", "Bearer test-fallback-secondary"]);

  for (const status of [400, 401, 403, 404, 429]) {
    primaryStatus = status;
    process.env.GROQ_API_KEY = `test-primary-status-${status}`;
    credentials.length = 0;
    assert.equal(await startCloudChatStream([...shortTurn], {}), null);
    assert.deepEqual(credentials, [`Bearer test-primary-status-${status}`]);
  }
});

test("offline preflight checks the configured manifest URL without fetching it or showing credentials", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(manifest()));
  process.env.GROQ_API_KEY = "fixture-primary";
  process.env.GEMINI_API_KEY = "fixture-gemini";
  for (const url of ["http://config.example", "https://user:secret@config.example", "invalid"]) {
    process.env.KALKI_MODEL_CONFIG_URL = url;
    const issues = providerConfigurationIssues();
    assert.equal(issues.length, 1);
    assert.match(issues[0], /^KALKI_MODEL_CONFIG_URL:/);
    assert.doesNotMatch(issues[0], /secret|config\.example/);
  }
  process.env.KALKI_MODEL_CONFIG_URL = "https://config.example/models.json";
  assert.deepEqual(providerConfigurationIssues(), []);
  assert.equal(fetch.mock.calls.length, 0);
});

test("optional provider settings require paired credentials and one explicit model", async (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)).model);
    return textStream();
  });
  process.env.OPENROUTER_MODEL = "org/model:free";
  assert.match(providerConfigurationIssues().join(" "), /OPENROUTER_API_KEY: missing/);
  process.env.OPENROUTER_API_KEY = "fixture-router";
  process.env.CEREBRAS_API_KEY = "fixture-cerebras";
  process.env.CEREBRAS_MODEL = "a,b";
  process.env.OPENROUTER_MODEL = "org/model other";
  const issues = providerConfigurationIssues().join(" ");
  assert.match(issues, /CEREBRAS_MODEL:/);
  assert.match(issues, /OPENROUTER_MODEL:/);
  assert.equal(cloudAiConfigured(), false);
  assert.equal(await startCloudChatStream([...shortTurn], {}), null);
  assert.deepEqual(requests, []);
  process.env.OPENROUTER_MODEL = "org/model:free";
  const result = await startCloudChatStream([...shortTurn], {});
  assert.ok(result);
  await new Response(result.stream).text();
  assert.deepEqual(requests, ["org/model:free"]);
});

test("invalid provider counters cannot erase usage or zero the charge for a completed turn", async (t) => {
  process.env.GROQ_API_KEY = "fixture-usage-groq";
  const charge = t.mock.fn();
  const reports = [
    [{ total_tokens: 140, prompt_tokens: 100 }, { total_tokens: -1 }],
    [{ total_tokens: 100, prompt_tokens: "bad" }],
    [{ total_tokens: 0 }],
  ];
  t.mock.method(globalThis, "fetch", async () => new Response(
    'data: {"choices":[{"delta":{"content":"4"}}]}\n\n' +
    reports.shift()!.map(usage => 'data: ' + JSON.stringify({ usage }) + '\n\n').join("") +
    'data: [DONE]\n\n',
  ));
  for (let i = 0; i < 3; i++) {
    const started = await startCloudChatStream([...shortTurn], { onDone: charge });
    assert.ok(started);
    await new Response(started.stream).text();
  }
  const charges = charge.mock.calls.map(call => call.arguments);
  assert.deepEqual(charges.slice(0, 2), [[140, 32], [100, 36]]);
  assert.ok(charges[2][0] > 0 && charges[2][1] > 0);
});

test("vision keeps billed empty responses separate from the successful fallback or message refund", async (t) => {
  process.env.GEMINI_API_KEY = "fixture-gemini-emptyvision1";
  process.env.GROQ_API_KEY = "fixture-groq-emptyvision2";
  const charge = t.mock.fn();
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return calls === 2
      ? Response.json({ choices: [{ message: { content: "blue" } }], usage: { total_tokens: 50 } })
      : Response.json({ choices: [], usage: { total_tokens: 100, prompt_tokens: 80 } });
  });
  const inspect = () => cloudVision("dGVzdA==", "Color?", { onEmptyUsage: charge });
  assert.equal((await inspect())?.costMicroUsd, 200);
  assert.deepEqual(charge.mock.calls.map(call => call.arguments), [[100, 74]]);
  assert.equal(await inspect(), null);
  assert.deepEqual(charge.mock.calls.map(call => call.arguments), [[100, 74], [100, 74], [100, 144]]);
});

test("disabling or invalidating the manifest discards pending and cached routes", async (t) => {
  const source = "https://config.example/restored";
  const pending = Promise.withResolvers<Response>();
  const fetch = t.mock.method(globalThis, "fetch", async () => pending.promise);
  process.env.KALKI_MODEL_CONFIG_URL = source;
  const oldRequest = getModelConfig();
  delete process.env.KALKI_MODEL_CONFIG_URL;
  assert.equal((await getModelConfig()).fast[0].model, "openai/gpt-oss-20b");
  pending.resolve(Response.json(manifest("old-model")));
  await oldRequest;
  fetch.mock.mockImplementation(async () => Response.json(manifest("replacement")));
  process.env.KALKI_MODEL_CONFIG_URL = source;
  assert.equal((await getModelConfig()).fast[0].model, "replacement");
  process.env.KALKI_MODEL_CONFIG_URL = "http://config.example/invalid";
  assert.equal((await getModelConfig()).fast[0].model, "openai/gpt-oss-20b");
  process.env.KALKI_MODEL_CONFIG_URL = source;
  fetch.mock.mockImplementation(async () => Response.json(manifest("restored")));
  assert.equal((await getModelConfig()).fast[0].model, "restored");
  assert.equal(fetch.mock.calls.length, 3);
});

test("an auth failure skips remaining models for that credential but not a replacement with the same suffix", async (t) => {
  process.env.KALKI_MODEL_CONFIG_URL = "https://config.example/multiple";
  process.env.GROQ_API_KEY = "old-sharedsuffix";
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === process.env.KALKI_MODEL_CONFIG_URL) {
      const config = manifest();
      config.fast.push({ provider: "groq", model: "second-model" });
      config.vision = config.fast;
      return Response.json(config);
    }
    const auth = new Headers(init.headers).get("authorization")!;
    calls.push(auth);
    return auth.includes("new-") ? textStream() : new Response(null, { status: 401 });
  });
  assert.equal(await startCloudChatStream([...shortTurn], {}), null);
  assert.deepEqual(calls, ["Bearer old-sharedsuffix"]);
  process.env.GROQ_API_KEY = "failed-vision";
  await cloudVision("dGVzdA==", "Color?");
  assert.deepEqual(calls, ["Bearer old-sharedsuffix", "Bearer failed-vision"]);
  process.env.GROQ_API_KEY = "new-sharedsuffix";
  const result = await startCloudChatStream([...shortTurn], {});
  assert.ok(result);
  await new Response(result.stream).text();
  assert.equal(calls.at(-1), "Bearer new-sharedsuffix");
});

test("silent speech ends synthesis without billing later segments for signed and unsigned PCM", async (t) => {
  process.env.GROQ_API_KEY = "test-orpheus-silence";
  const signed = oneSecondWav();
  signed.fill(0, 44);
  const unsigned = oneSecondWav();
  unsigned.writeUInt16LE(8, 34);
  unsigned.writeUInt16LE(1, 32);
  unsigned.writeUInt32LE(16_000, 28);
  unsigned.fill(128, 44);
  let next = signed;
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array(next)));
  for (const wav of [signed, unsigned]) {
    next = wav;
    assert.deepEqual(await cloudSpeak("x".repeat(451)), { wav: null, costMicroUsd: 4_400 });
  }
  assert.equal(fetch.mock.calls.length, 2);
  unsigned[unsigned.length - 1] = 127;
  assert.ok((await cloudSpeak("Hello")).wav);
});
