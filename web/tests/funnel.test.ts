import assert from "node:assert/strict";
import test from "node:test";
import { analyticsRateKey } from "../lib/analyticsRateKey.ts";
import { activationRatios, aggregateFunnelRows, desktopTelemetryKey, FUNNEL_EVENTS, isFunnelEvent } from "../lib/funnelCore.ts";
import { indexNowKey, indexNowPayload, submitIndexNow } from "../lib/indexnow.ts";

test("anonymous analytics rate keys rotate and keep client addresses out of the database key", () => {
  const day = Date.UTC(2026, 11, 18);
  const secret = "test secret with at least 32 characters";
  const ip = "192.0.2.41";
  const key = analyticsRateKey("desktop-telemetry", ip, day, secret);
  assert.match(key, /^desktop-telemetry:anonymous:[A-Za-z0-9_-]{43}$/);
  assert.equal(analyticsRateKey("desktop-telemetry", ip, day + 59_000, secret), key);
  assert.notEqual(analyticsRateKey("desktop-telemetry", ip, day + 86_400_000, secret), key);
  assert.notEqual(analyticsRateKey("desktop-telemetry", "192.0.2.42", day, secret), key);
  assert.notEqual(analyticsRateKey("funnel", ip, day, secret).split(":").at(-1), key.split(":").at(-1));
  assert.equal(analyticsRateKey("desktop-telemetry", ip, day, undefined), "desktop-telemetry:anonymous");
  assert.equal(analyticsRateKey("funnel", "unknown", day, secret), "funnel:anonymous");
});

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
  assert.deepEqual(summary.byDay, [{ day, value: 3 }]);
});

test("desktop retention uses eligible UTC cohorts and the previous complete week", () => {
  const days = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"];
  const summary = aggregateFunnelRows([
    { day: "2026-11-11", event: "retention_start", count: 5 },
    { day: "2026-12-04", event: "retention_start", count: 10 },
    { day: "2026-12-07", event: "retention_start", count: 1000 },
    { day: "2026-12-10", event: "retention_start", count: 8 },
    { day: "2026-12-11", event: "retention_d1", count: 3 },
    { day: "2026-12-11", event: "retention_d7", count: 2 },
    { day: "2026-12-11", event: "retention_d30", count: 1 },
    { day: "2026-12-14", event: "retention_d7", count: 900 },
    { day: "2026-12-07", event: "active_weekly", count: 5 },
    { day: "2026-12-13", event: "active_weekly", count: 6 },
    { day: "2026-12-14", event: "active_weekly", count: 9 },
    { day: "2026-12-10", event: "download_click", count: 99 },
  ], days);
  assert.deepEqual(summary.retention, {
    1: { started: 8, returned: 3 },
    7: { started: 10, returned: 2 },
    30: { started: 5, returned: 1 },
  });
  assert.equal(summary.lastCompleteWeekActive, 11);
  assert.equal(summary.totals.download_click, 0);
  assert.equal(desktopTelemetryKey({ event: "retention_d7", cohort: "2026-12-04" }), null);
  assert.equal(aggregateFunnelRows([], days).lastCompleteWeekActive, null);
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

test("activation combines both download channels and first commands in the reporting window", () => {
  const day = "2026-12-30";
  const result = aggregateFunnelRows([
    { day, event: "download_click", count: 6 },
    { day, event: "store_click", count: 4 },
    { day, event: "first_launch", count: 5 },
    { day, event: "first_command_success:chat", count: 1 },
    { day, event: "first_command_success:voice", count: 2 },
    { day, event: "command_failed:voice:turn_failed", count: 7 },
    { day: "2026-12-01", event: "first_launch", count: 50 },
  ], [day]);
  assert.deepEqual(activationRatios(result), {
    clicks: 10, launches: 5, commands: 3, launchPerClick: 0.5, commandPerLaunch: 0.6, commandPerClick: 0.3,
  });
});

test("activation distinguishes a measured zero from missing or incompatible totals", () => {
  const day = "2026-12-30";
  const result = aggregateFunnelRows([{ day, event: "store_click", count: 2 }], [day]);
  assert.equal(activationRatios(result).launchPerClick, 0);
  assert.equal(activationRatios(result).commandPerLaunch, null);
  result.desktopTotals = { first_launch: 3, first_command_success: 4 };
  assert.equal(activationRatios(result).launchPerClick, null);
  assert.equal(activationRatios(result).commandPerLaunch, null);
  assert.equal(activationRatios(result).commandPerClick, null);
});
