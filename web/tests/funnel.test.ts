import assert from "node:assert/strict";
import test from "node:test";
import { aggregateFunnelRows, desktopTelemetryKey, FUNNEL_EVENTS, isFunnelEvent } from "../lib/funnelCore.ts";
import { indexNowKey, indexNowPayload, submitIndexNow } from "../lib/indexnow.ts";

test("isFunnelEvent accepts only allowlisted conversion events", () => {
  for (const e of FUNNEL_EVENTS) assert.ok(isFunnelEvent(e), e);
  for (const bad of ["", null, undefined, 123, "page_view", "download_click ", "drop table"]) {
    assert.ok(!isFunnelEvent(bad), String(bad));
  }
});

test("aggregateFunnelRows sums per-event totals and fills zero days cleanly", () => {
  const days = ["2026-12-05", "2026-12-06", "2026-12-07"];
  const res = aggregateFunnelRows(
    [
      { day: "2026-12-05", event: "download_click", count: 4 },
      { day: "2026-12-07", event: "store_click", count: "2" },
      { day: "2026-12-07", event: "pricing_view", count: 5 },
      { day: "2026-12-07", event: "ignored_event", count: 99 },
    ],
    days,
  );
  assert.equal(res.totals.download_click, 4);
  assert.equal(res.totals.store_click, 2);
  assert.equal(res.totals.pricing_view, 5);
  assert.equal(res.totals.upgrade_start, 0);
  assert.deepEqual(res.byDay, [
    { day: "2026-12-05", value: 4 },
    { day: "2026-12-06", value: 0 },
    { day: "2026-12-07", value: 7 },
  ]);
});

test("desktop telemetry accepts only fixed event fields and aggregates without identities", () => {
  const valid = { event: "command_failed", category: "voice", errorCode: "stt_failed" };
  assert.equal(desktopTelemetryKey(valid), "command_failed:voice:stt_failed");
  assert.equal(desktopTelemetryKey({ event: "first_command_success", category: "chat" }), "first_command_success:chat");
  assert.equal(desktopTelemetryKey({ event: "daily_active" }), "daily_active");
  for (const body of [
    { ...valid, text: "volume thirty" }, { ...valid, audio: "RIFF" }, { ...valid, token: "abc" },
    { ...valid, category: "C:/Users/local/data" }, { ...valid, errorCode: "error reading private.txt" },
    { event: "daily_active", installationId: "desktop-1" },
  ]) assert.equal(desktopTelemetryKey(body), null);
  const day = "2026-12-05";
  const summary = aggregateFunnelRows([
    { day, event: "command_failed:voice:stt_failed", count: 7 },
    { day, event: "command_failed:chat:turn_failed", count: 4 },
    { day, event: "command_failed:voice:unknown", count: 100 },
    { day, event: "download_click", count: 3 },
  ], [day]);
  assert.deepEqual(summary.desktopTotals, { command_failed: 11 });
  assert.deepEqual(summary.daily, [{ day, counts: {
    "command_failed:voice:stt_failed": 7, "command_failed:chat:turn_failed": 4, download_click: 3,
  } }]);
  assert.deepEqual(summary.byDay, [{ day, value: 3 }]);
});

test("dashboard counts exclude out-of-window, malformed and unapproved labels", () => {
  const day = "2026-12-10";
  const summary = aggregateFunnelRows([
    { day, event: "crash", count: 1 },
    { day, event: "first_command_success:chat", count: 3 },
    { day, event: "first_command_success:voice", count: "2" },
    { day, event: "command_failed:voice:turn_failed:private", count: 4 },
    { day, event: "landing_view", count: "Infinity" },
    { day: "2026-12-11", event: "store_click", count: 1 },
  ], [day]);
  assert.deepEqual(summary.desktopTotals, { crash: 1, first_command_success: 5 });
  assert.deepEqual(summary.byDay, [{ day, value: 0 }]);
  assert.equal(JSON.stringify(summary).includes("private"), false);
});

test("indexNow helpers validate key format and submit canonical URLs", async () => {
  assert.equal(indexNowKey(""), "");
  assert.equal(indexNowKey("short"), "");
  assert.equal(indexNowKey("abc12345-def6"), "abc12345-def6");

  const payload = indexNowPayload("abc12345-def6", ["/", "/windows-notch"], "https://www.getkalki.xyz");
  assert.equal(payload.host, "www.getkalki.xyz");
  assert.equal(payload.keyLocation, "https://www.getkalki.xyz/indexnow-key.txt");
  assert.deepEqual(payload.urlList, ["https://www.getkalki.xyz/", "https://www.getkalki.xyz/windows-notch"]);

  const unconfigured = await submitIndexNow(fetch, "");
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.ok, false);

  let postedBody = "";
  const ok = await submitIndexNow(
    (async (_url, init) => {
      postedBody = String(init?.body ?? "");
      return new Response("", { status: 200 });
    }) as typeof fetch,
    "abc12345-def6",
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.configured, true);
  assert.ok(ok.submitted > 10);
  assert.ok(postedBody.includes("www.getkalki.xyz"));
});
