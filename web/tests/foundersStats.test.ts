import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  FOUNDERS_CLUB_LIMIT,
  computeFoundersClubStats,
  foundersStatsCacheControl,
} from "../lib/billing/core.ts";

test("computeFoundersClubStats marks available=false when count is null/invalid instead of faking 100 spots", () => {
  const unavailable = computeFoundersClubStats(null);
  assert.equal(unavailable.available, false);
  assert.equal(unavailable.total, FOUNDERS_CLUB_LIMIT);

  const invalid = computeFoundersClubStats("NaN");
  assert.equal(invalid.available, false);

  const clamped = computeFoundersClubStats(142);
  assert.deepEqual(clamped, { total: 100, claimed: 100, remaining: 0, available: true });

  const mid = computeFoundersClubStats("27");
  assert.deepEqual(mid, { total: 100, claimed: 27, remaining: 73, available: true });
});

test("foundersStatsCacheControl caches public responses briefly and sets no-store when authenticated", () => {
  assert.equal(foundersStatsCacheControl(false), "public, s-maxage=15, stale-while-revalidate=30");
  assert.equal(foundersStatsCacheControl(true), "no-store");
});

test("/api/founders/stats route checks auth, omits mySpot when unauthenticated, and uses foundersStatsCacheControl", () => {
  const routeSrc = readFileSync(new URL("../app/api/founders/stats/route.ts", import.meta.url), "utf8");
  assert.match(routeSrc, /foundersStatsCacheControl\(false\)/);
  assert.match(routeSrc, /foundersStatsCacheControl\(true\)/);
  assert.match(routeSrc, /if \(!userId\)[\s\S]*return Response\.json\(stats/);
});
