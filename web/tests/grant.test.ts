import assert from "node:assert/strict";
import test from "node:test";
import { effectivePlan, type Billing } from "../lib/billing/core.ts";
import { addMonths, grantBilling, parseGrant, revokeGift } from "../lib/billing/grant.ts";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 5, 10);

const paid: Billing = { plan: "pro", period: "monthly", status: "active", until: NOW + 20 * DAY, provider: "razorpay", subscriptionId: "sub_X", eventAt: NOW - DAY };

test("a one-month gift gives the plan until the same day next month, then ends with no grace", () => {
  const r = grantBilling(null, "pro", 1, NOW);
  assert.ok(r.ok);
  assert.equal(r.billing.until, Date.UTC(2027, 0, 5, 10));
  assert.equal(r.billing.provider, "manual");
  assert.equal(r.billing.status, "cancelled");
  assert.equal(effectivePlan(r.billing, NOW), "pro");
  assert.equal(effectivePlan(r.billing, r.billing.until - 1), "pro");
  assert.equal(effectivePlan(r.billing, r.billing.until + 1), "free");
});

test("giving the same plan again extends a running gift; a different plan starts today", () => {
  const first = grantBilling(null, "pro", 1, NOW);
  assert.ok(first.ok);
  const later = NOW + 10 * DAY;
  const again = grantBilling(first.billing, "pro", 3, later);
  assert.ok(again.ok);
  assert.equal(again.billing.until, addMonths(first.billing.until, 3));
  assert.equal(again.billing.startedAt, NOW);
  const ultra = grantBilling(first.billing, "ultra", 1, later);
  assert.ok(ultra.ok);
  assert.equal(ultra.billing.until, addMonths(later, 1));
});

test("an active Razorpay plan is never replaced or removed; a lapsed one can get a gift", () => {
  assert.equal(grantBilling(paid, "ultra", 1, NOW).ok, false);
  assert.equal(revokeGift(paid).ok, false);
  const lapsed: Billing = { ...paid, status: "halted" };
  assert.equal(grantBilling(lapsed, "pro", 1, NOW).ok, true);
});

test("revoking works only on gifts", () => {
  const g = grantBilling(null, "pro", 1, NOW);
  assert.ok(g.ok);
  assert.equal(revokeGift(g.billing).ok, true);
  assert.equal(revokeGift(null).ok, false);
});

test("month arithmetic clamps to the end of short months", () => {
  assert.equal(addMonths(Date.UTC(2027, 0, 31), 1), Date.UTC(2027, 1, 28));
  assert.equal(addMonths(Date.UTC(2026, 11, 31), 12), Date.UTC(2027, 11, 31));
});

test("parseGrant accepts only a paid plan and 1 to 24 whole months", () => {
  assert.deepEqual(parseGrant({ plan: "pro", months: 1 }), { plan: "pro", months: 1 });
  assert.equal(parseGrant({ plan: "free", months: 1 }), null);
  assert.equal(parseGrant({ plan: "pro", months: 0 }), null);
  assert.equal(parseGrant({ plan: "pro", months: 1.5 }), null);
  assert.equal(parseGrant({ plan: "ultra", months: 25 }), null);
  assert.equal(parseGrant("pro"), null);
});
