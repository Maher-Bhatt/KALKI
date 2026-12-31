import test from "node:test";
import assert from "node:assert/strict";
import { budget, parseCompute } from "../lib/computeBudget.ts";
import { readCompute } from "../lib/neonUsage.ts";

const day = 86_400_000;
const started = Date.UTC(2026, 11, 1);
const asOf = started + 15 * day;
const project = { compute_time_seconds: 36 * 3600, active_time_seconds: 120 * 3600,
  consumption_period_start: new Date(started).toISOString(), data_transfer_bytes: 1.5e9, name: "private" };

test("Neon Free snapshot converts units and excludes private provider metadata", () => {
  const s = parseCompute({ project }, asOf)!;
  assert.deepEqual(s, { used: 36, activeHours: 120, started, ends: Date.UTC(2027,0,1), transferGB: 1.5, asOf });
  const b = budget(s)!;
  assert.equal(b.state, "Watch");
  assert.equal(b.remaining, 64);
  assert.equal(b.perDay, 4);
  assert.equal(b.forecast, 74.4);
  assert.equal(b.launch, 74.4 * 0.106);
});

test("no invented zero, stale period or early forecast", () => {
  for (const data of [{}, {project:null}, {project:{...project, compute_time_seconds:-1}}, {project:{...project, consumption_period_start:"??"}}])
    assert.equal(parseCompute(data, asOf), null);
  assert.equal(parseCompute({project}, started + 31 * day), null);
  const first = parseCompute({project}, started)!;
  assert.equal(budget(first)?.forecast, null);
  assert.equal(budget({...first, used: 100})?.state, "At limit");
  assert.equal(budget({...first, used: 100.1})?.remaining, 0);
  assert.equal(budget({...first, asOf, used: 52})?.state, "Over pace");
});

test("absent credentials, redirects and failed provider requests never expose raw errors", async () => {
  const fail = async () => { throw new Error("sensitive"); };
  assert.equal(await readCompute("", "", fail), "unconfigured");
  assert.equal(await readCompute("../other", "secret", fail), "unavailable");
  assert.equal(await readCompute("demo", "secret", fail), "unavailable");
  assert.equal(await readCompute("demo", "secret", async (url, options) => {
    assert.equal(url,"https://console.neon.tech/api/v2/projects/demo");
    assert.equal(options?.redirect,"error");
    assert.equal(options?.cache,"no-store");
    return new Response("", {status:403});
  }), "unavailable");
});
