import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  accessEndsAt, applySubscription, buildSubscriptionSummary, cleanBilling, currencyFor, currencyForRequest, effectivePlan,
  FOUNDERS_CLUB_LIMIT, GRACE_MS, isEligibleForAutoTrial, isTrial, PRICES, resolveCountryCode,
  sanitizeMeetUrl, subscriptionOwner, trialBilling, verifyRazorpayCheckout, verifyRazorpayWebhook,
  type Billing, type PlanIdMap,
} from "../lib/billing/core.ts";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 5);
const S = (ms: number) => Math.floor(ms / 1000);
const IDS: PlanIdMap = { plan_pro_m: { plan: "pro", period: "monthly", currency: "INR" }, plan_ultra_y: { plan: "ultra", period: "yearly", currency: "USD" } };
const sub = (over: Record<string, unknown> = {}) => ({
  id: "sub_A1", plan_id: "plan_pro_m", status: "active", current_end: S(NOW + 30 * DAY), notes: { kalki_user: "user_abc" }, ...over,
});

test("webhook signatures are checked against the raw body", () => {
  const body = JSON.stringify({ event: "subscription.charged" });
  const sig = createHmac("sha256", "whsec").update(body).digest("hex");
  assert.ok(verifyRazorpayWebhook(body, sig, "whsec"));
  assert.ok(!verifyRazorpayWebhook(body + " ", sig, "whsec"), "a changed body fails");
  assert.ok(!verifyRazorpayWebhook(body, sig, "other"), "another secret fails");
  assert.ok(!verifyRazorpayWebhook(body, null, "whsec"));
  assert.ok(!verifyRazorpayWebhook(body, sig, ""), "no secret configured never passes");
});

test("checkout signatures cover payment id and subscription id", () => {
  const sig = createHmac("sha256", "keysecret").update("pay_1|sub_A1").digest("hex");
  assert.ok(verifyRazorpayCheckout("pay_1", "sub_A1", sig, "keysecret"));
  assert.ok(!verifyRazorpayCheckout("pay_2", "sub_A1", sig, "keysecret"));
  assert.ok(!verifyRazorpayCheckout("pay_1", "sub_A1", sig.slice(1), "keysecret"));
});

test("a charged subscription unlocks the plan until the period ends, plus grace", () => {
  const b = applySubscription(null, sub(), IDS, NOW, NOW)!;
  assert.equal(b.plan, "pro");
  assert.equal(effectivePlan(b, NOW), "pro");
  assert.equal(effectivePlan(b, NOW + 30 * DAY + GRACE_MS - 1), "pro");
  assert.equal(effectivePlan(b, NOW + 30 * DAY + GRACE_MS + 1), "free");
});

test("authenticated but not yet charged unlocks nothing", () => {
  assert.equal(applySubscription(null, sub({ status: "authenticated", current_end: null }), IDS, NOW, NOW), null);
});

test("cancel keeps the plan to the end of the paid period, with no grace", () => {
  const active = applySubscription(null, sub(), IDS, NOW, NOW)!;
  const cancelled = applySubscription(active, sub({ status: "cancelled" }), IDS, NOW + DAY, NOW + DAY)!;
  assert.equal(cancelled.status, "cancelled");
  assert.equal(effectivePlan(cancelled, NOW + 29 * DAY), "pro");
  assert.equal(effectivePlan(cancelled, NOW + 31 * DAY), "free");
});

test("a halted subscription (renewals failed) drops to free at once", () => {
  const active = applySubscription(null, sub(), IDS, NOW, NOW)!;
  const halted = applySubscription(active, sub({ status: "halted" }), IDS, NOW + DAY, NOW + DAY)!;
  assert.equal(effectivePlan(halted, NOW + DAY), "free");
});

test("an older or replayed event can't undo a newer one", () => {
  const active = applySubscription(null, sub(), IDS, NOW + 10, NOW)!;
  assert.equal(applySubscription(active, sub({ status: "halted" }), IDS, NOW, NOW), active);
});

test("unknown plans and forged owners are ignored", () => {
  assert.equal(applySubscription(null, sub({ plan_id: "plan_other" }), IDS, NOW, NOW), null);
  assert.equal(subscriptionOwner(sub({ notes: { kalki_user: "user_abc" } })), "user_abc");
  assert.equal(subscriptionOwner(sub({ notes: { kalki_user: "admin; drop" } })), "");
  assert.equal(subscriptionOwner(sub({ notes: [] })), "");
});

test("a new subscription can't quietly replace one that's still paid for", () => {
  const active = applySubscription(null, sub(), IDS, NOW, NOW)!;
  const other = applySubscription(active, sub({ id: "sub_B2", plan_id: "plan_ultra_y", status: "pending" }), IDS, NOW + 1, NOW)!;
  assert.equal(other.subscriptionId, "sub_A1");
  const bought = applySubscription(active, sub({ id: "sub_B2", plan_id: "plan_ultra_y" }), IDS, NOW + 1, NOW)!;
  assert.equal(bought.plan, "ultra");
});

test("stored billing is validated before use", () => {
  assert.equal(cleanBilling({ plan: "god", period: "monthly", status: "active", until: 1, provider: "razorpay" }), null);
  assert.equal(cleanBilling(null), null);
  const ok: Billing = { plan: "ultra", period: "yearly", status: "active", until: NOW, provider: "manual", subscriptionId: "", eventAt: 0 };
  assert.deepEqual(cleanBilling(ok), ok);
  assert.equal(effectivePlan(null), "free");
});

test("India pays in rupees, everyone else in dollars, same plans everywhere", () => {
  assert.equal(currencyFor("IN"), "INR");
  assert.equal(currencyFor("in"), "INR");
  assert.equal(currencyFor(null), "INR");
  assert.equal(currencyFor("US"), "USD");
  assert.equal(currencyFor("AE"), "USD");
  assert.equal(PRICES.USD.pro.monthly, 6.99);
  assert.equal(PRICES.USD.ultra.monthly, 24.99);
  assert.deepEqual(Object.keys(PRICES.INR), Object.keys(PRICES.USD));
});

test("request geo fails closed to USD in production when country is missing or Tor/unknown", () => {
  assert.equal(resolveCountryCode("in"), "IN");
  assert.equal(resolveCountryCode("US"), "US");
  assert.equal(resolveCountryCode("XX"), null);
  assert.equal(resolveCountryCode("T1"), null);
  assert.equal(resolveCountryCode("invalid"), null);
  assert.equal(currencyForRequest("IN", { failClosedToUsd: true }), "INR");
  assert.equal(currencyForRequest("US", { failClosedToUsd: true }), "USD");
  assert.equal(currencyForRequest(null, { failClosedToUsd: true }), "USD");
  assert.equal(currencyForRequest("XX", { failClosedToUsd: true }), "USD");
  assert.equal(currencyForRequest("T1", { failClosedToUsd: true }), "USD");
  assert.equal(currencyForRequest(null, { failClosedToUsd: false }), "INR");
});

test("buildSubscriptionSummary computes monthsPaid, totalPaid, dates and payment history accurately", () => {
  const b = applySubscription(null, sub({ paid_count: 3, total_count: 120, start_at: S(NOW - 60 * DAY) }), IDS, NOW, NOW)!;
  const summary = buildSubscriptionSummary(b, {
    paidCount: 3,
    totalCount: 120,
    startedAt: NOW - 60 * DAY,
    currentStart: NOW - 1 * DAY,
    invoices: [
      { id: "inv_3", status: "paid", amount: 299, currency: "INR", paidAt: NOW - 1 * DAY, periodStart: NOW - 1 * DAY, periodEnd: NOW + 29 * DAY, paymentId: "pay_3" },
      { id: "inv_2", status: "paid", amount: 299, currency: "INR", paidAt: NOW - 31 * DAY, periodStart: NOW - 31 * DAY, periodEnd: NOW - 1 * DAY, paymentId: "pay_2" },
      { id: "inv_1", status: "paid", amount: 299, currency: "INR", paidAt: NOW - 60 * DAY, periodStart: NOW - 60 * DAY, periodEnd: NOW - 31 * DAY, paymentId: "pay_1" },
    ],
  })!;
  assert.equal(summary.monthsPaid, 3);
  assert.equal(summary.paidCycles, 3);
  assert.equal(summary.totalCycles, 120);
  assert.equal(summary.planAmount, 299);
  assert.equal(summary.totalPaid, 897);
  assert.equal(summary.startedAt, NOW - 60 * DAY);
  assert.equal(summary.payments.length, 3);

  const yearly = applySubscription(null, sub({ id: "sub_Y1", plan_id: "plan_ultra_y", paid_count: 2 }), IDS, NOW, NOW)!;
  const yearlySummary = buildSubscriptionSummary(yearly, { paidCount: 2 })!;
  assert.equal(yearlySummary.monthsPaid, 24);
  assert.equal(yearlySummary.currency, "USD");
  assert.equal(yearlySummary.totalPaid, 499.98);
});

test("3-day Ultra trial unlocks Ultra without grace and transitions cleanly on Razorpay payment", () => {
  const trial = trialBilling(NOW);
  assert.equal(isTrial(trial), true);
  assert.equal(cleanBilling(trial)?.provider, "trial");
  assert.equal(effectivePlan(trial, NOW), "ultra");
  assert.equal(effectivePlan(trial, NOW + 3 * DAY - 1), "ultra");
  assert.equal(effectivePlan(trial, NOW + 3 * DAY), "free");

  // Pending subscription shouldn't cut short an active trial; active paid Razorpay replaces it at once.
  const pendingSub = applySubscription(trial, sub({ status: "pending" }), IDS, NOW + 1000, NOW + 1000);
  assert.equal(pendingSub, trial);

  const paid = applySubscription(trial, sub({ status: "active" }), IDS, NOW + 1000, NOW + 1000)!;
  assert.equal(paid.provider, "razorpay");
  assert.equal(paid.plan, "pro");
  assert.equal(effectivePlan(paid, NOW + 2000), "pro");
});

test("auto-trial eligibility and Founders Circle meet URL validation", () => {
  assert.equal(FOUNDERS_CLUB_LIMIT, 100);
  assert.equal(isEligibleForAutoTrial({ billing: null, hasTrialRow: false, hasPaidEvent: false }), true);
  assert.equal(isEligibleForAutoTrial({ billing: trialBilling(NOW), hasTrialRow: false, hasPaidEvent: false }), false);
  assert.equal(isEligibleForAutoTrial({ billing: null, hasTrialRow: true, hasPaidEvent: false }), false);
  assert.equal(isEligibleForAutoTrial({ billing: null, hasTrialRow: false, hasPaidEvent: true }), false);

  assert.equal(sanitizeMeetUrl("https://meet.google.com/abc-defg-hij"), "https://meet.google.com/abc-defg-hij");
  assert.equal(sanitizeMeetUrl("   "), "");
  assert.equal(sanitizeMeetUrl("http://meet.google.com/abc"), null);
  assert.equal(sanitizeMeetUrl("javascript:alert(1)"), null);
});

test("desktop and web use the same expiry boundary including the paid retry window", () => {
  const trial = { ...trialBilling(NOW), status: "active" as const };
  const paid = { ...trial, provider: "razorpay" as const };
  assert.equal(accessEndsAt(trial), trial.until);
  assert.equal(accessEndsAt(paid), paid.until + GRACE_MS);
  assert.equal(accessEndsAt({ ...paid, status: "cancelled" }), paid.until);
  assert.equal(accessEndsAt({ ...paid, status: "halted" }), 0);
  for (const billing of [paid, trial]) {
    const end = accessEndsAt(billing);
    assert.equal(effectivePlan(billing, end - 1), "ultra");
    assert.equal(effectivePlan(billing, end), "free");
  }
});

test("checkout retries resume only the same plan and wait for a terminal state before replacement", async () => {
  const { checkoutDecision } = await import("../lib/billing/core.ts");
  const intent = { id: "sub_1", planId: "plan_a", expires: 500 };
  const prior = { id: intent.id, plan_id: intent.planId, status: "created", notes: { kalki_user: "user_A" } };
  const decision = (status: string, seconds = 400) => checkoutDecision(intent, { ...prior, status }, "user_A", "plan_a", seconds);
  assert.equal(decision("created"), "resume");
  assert.equal(decision("created", 500), "busy");
  assert.equal(checkoutDecision(intent, prior, "user_B", "plan_a", 400), "busy");
  assert.equal(checkoutDecision(intent, prior, "user_A", "plan_b", 400), "busy");
  for (const status of ["authenticated", "active", "pending", "halted", "paused"]) assert.equal(decision(status, 900), "busy");
  for (const status of ["expired", "completed", "cancelled"]) assert.equal(decision(status), "replace");
  assert.equal(checkoutDecision({ ...intent, id: "" }, null, "user_A", "plan_a", 550), "busy");
  assert.equal(checkoutDecision({ ...intent, id: "" }, null, "user_A", "plan_a", 561), "replace");
});
