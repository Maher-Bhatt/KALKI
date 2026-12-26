import test from "node:test";
import assert from "node:assert/strict";
import { canEnroll, GIFTS, welcomeGift } from "../lib/welcomeGift.ts";
import { marketplaceItemById } from "../lib/marketplace.ts";

test("only new accounts after the configured launch qualify", () => {
  const start = "2026-12-28T00:00:00Z";
  const now = Date.parse(start);
  assert.ok(canEnroll(start, now, now));
  assert.equal(canEnroll(start, now - 1, now), false);
  assert.equal(canEnroll(start, now + 1, now), false);
  assert.equal(canEnroll(undefined, now, now), false);
  assert.equal(canEnroll("invalid", now, now), false);
  assert.deepEqual(GIFTS.map(id => marketplaceItemById(id)?.kind), ["theme", "pet"]);
});

test("a single reserved gift resumes the same orders after an interrupted grant", async () => {
  const seat = { slot: 50, fulfilled: false };
  const sql = (async (query: TemplateStringsArray, id: string) => {
    if (query[0].startsWith("UPDATE")) seat.fulfilled = true;
    return id === "reserved" ? [seat] : [];
  }) as unknown as Parameters<typeof welcomeGift>[0];
  const orders = new Map<string, string>();
  let attempts = 0;
  const grant = async (sku: string, order: string) => {
    attempts++;
    if (attempts === 2) throw new Error("interrupted");
    orders.set(order, sku);
  };
  assert.equal(await welcomeGift(sql, "other", true, true, grant), "none");
  assert.equal(await welcomeGift(sql, "reserved", false, false, grant), "available");
  assert.equal(attempts, 0);
  await assert.rejects(welcomeGift(sql, "reserved", false, true, grant), /interrupted/);
  assert.equal(seat.fulfilled, false);
  assert.equal(await welcomeGift(sql, "reserved", false, true, grant), "claimed");
  assert.equal(await welcomeGift(sql, "reserved", false, true, grant), "claimed");
  assert.equal(attempts, 4);
  assert.deepEqual([...orders.values()], GIFTS);
});
