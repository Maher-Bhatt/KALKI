import {
  activeAdminAccount,
  classifyAdminUserState,
  csvCell,
  fallbackOrderFromRazorpayPayment,
  isCapturedOneTimePayment,
  maskContact,
} from "../lib/adminPolicy.ts";
import { trialBilling, type Billing } from "../lib/billing/core.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readWeb = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("admin Sparkline and LineChart avoid pathLength + stroke-dasharray cutoff", () => {
  const css = readWeb("app/globals.css");
  const fx = readWeb("app/admin/fx.tsx");
  const charts = readWeb("app/admin/Charts.tsx");

  assert.match(css, /\.kl-draw\s*\{[^}]*animation:\s*kl-draw/);
  assert.doesNotMatch(css, /\.kl-draw\s*\{[^}]*stroke-dasharray:/);
  assert.doesNotMatch(fx, /<path[^>]*pathLength=/);
  assert.doesNotMatch(charts, /<path[^>]*pathLength=/);
});

test("admin Sparkline renders its live dot outside non-uniform SVG scaling", () => {
  const fx = readWeb("app/admin/fx.tsx");
  const sparkSection = fx.slice(fx.indexOf("export function Sparkline"));
  assert.doesNotMatch(sparkSection, /<circle[^>]*kl-live-dot/);
  assert.match(sparkSection, /<span[^>]*kl-live-dot[^>]*rounded-full/);
});

test("admin Overview renders Updated timestamp in IST (Asia/Kolkata)", () => {
  const overview = readWeb("app/admin/Overview.tsx");
  assert.match(overview, /toLocaleString\("en-IN",\s*\{\s*timeZone:\s*"Asia\/Kolkata"\s*\}/);
});

test("admin checks require matching, active provider records", () => {
  const user = { id: "member", banned: false, locked: false };
  assert.equal(activeAdminAccount("member", user), true);
  assert.equal(activeAdminAccount("member", { ...user, banned: true }), false);
  assert.equal(activeAdminAccount("member", { ...user, locked: true }), false);
  assert.equal(activeAdminAccount("other", user), false);
});

test("overview masks contact addresses and excludes incomplete values", () => {
  assert.equal(maskContact("example@domain.test"), "e•••@domain.test");
  assert.equal(maskContact("unusable"), "Private account");
});

test("admin CSV preserves text and treats spreadsheet formulas as labels", () => {
  assert.equal(csvCell('A "B"'), '"A ""B"""');
  assert.equal(csvCell("  =1"), "\"'  =1\"");
  assert.equal(csvCell(null), '""');
});

test("admin user state classifies active free trials as 'trial' and expired trials as 'lapsed', never 'paid' or 'cancelling'", () => {
  const now = Date.UTC(2026, 11, 14, 18, 0);
  const trial = trialBilling(now);
  assert.deepEqual(classifyAdminUserState(trial, now), { plan: "ultra", state: "trial" });
  assert.deepEqual(classifyAdminUserState(trial, trial.until + 1000), { plan: "free", state: "lapsed" });

  const paidSub: Billing = {
    plan: "pro",
    period: "monthly",
    status: "active",
    until: now + 30 * 86_400_000,
    provider: "razorpay",
    subscriptionId: "sub_Test1",
    eventAt: now,
  };
  assert.deepEqual(classifyAdminUserState(paidSub, now), { plan: "pro", state: "paid" });
  assert.deepEqual(classifyAdminUserState({ ...paidSub, status: "cancelled" }, now), { plan: "pro", state: "cancelling" });
  assert.deepEqual(classifyAdminUserState({ ...paidSub, provider: "manual", status: "cancelled" }, now), { plan: "pro", state: "gift" });
  assert.deepEqual(classifyAdminUserState(null, now), { plan: "free", state: "free" });
});

test("Razorpay one-time captures filter out subscription invoices & failed payments and map cleanly to orders", () => {
  assert.equal(isCapturedOneTimePayment({ status: "captured", invoiceId: null, refundStatus: null }), true);
  assert.equal(isCapturedOneTimePayment({ status: "captured", invoiceId: "inv_Sub1", refundStatus: null }), false);
  assert.equal(isCapturedOneTimePayment({ status: "failed", invoiceId: null, refundStatus: null }), false);

  const ord = fallbackOrderFromRazorpayPayment(
    {
      id: "pay_UC18Moim9rUt9f",
      orderId: "order_UC18Order1",
      invoiceId: null,
      amountSmallest: 9700,
      currency: "INR",
      status: "captured",
      refundStatus: null,
      method: "upi",
      description: null,
      email: "maherbhatt01@gmail.com",
      createdAtSec: 1797271020,
    },
    { userId: "user_1", skuId: "cyberpunk-gold-pack", itemName: "Cyberpunk Gold Edition", kind: "theme" },
  );
  assert.equal(ord.amount, 97);
  assert.equal(ord.currency, "INR");
  assert.equal(ord.status, "paid");
  assert.equal(ord.providerPaymentId, "pay_UC18Moim9rUt9f");
  assert.equal(ord.providerOrderId, "order_UC18Order1");
});

import { filterOrders, orderState } from "../lib/adminPolicy.ts";

test("free claims stay distinct from revenue, pending orders and refunds", () => {
  const row = {provider: "razorpay", amount: 0, status: "paid"} as const;
  assert.equal(orderState(row), "free");
  assert.equal(orderState({...row, amount: 95}), "paid");
  assert.equal(orderState({...row, status: "pending"}), "pending");
  assert.equal(orderState({...row, status: "refunded"}), "refunded");
});

test("order search combines status with name, order ref, SKU or customer", () => {
  const paid = {state:"paid", ref:"order_15", contact:"Sample", name:"Night Local", sku:"train"} as const;
  const rows = [paid, {...paid, state:"refunded",ref:"order_16"} as const];
  for (const term of [" night ", "ORDER_15", "sam", "train"]) {
    assert.deepEqual(filterOrders(rows, "paid", term), [paid]);
  }
  assert.equal(filterOrders(rows, "pending", "").length, 0);
});
