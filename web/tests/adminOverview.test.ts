import {
  activeAdminAccount,
  classifyAdminUserState,
  csvCell,
  fallbackOrderFromRazorpayPayment,
  isCapturedOneTimePayment,
  maskContact,
} from "../lib/adminPolicy.ts";
import { trialBilling, type Billing } from "../lib/billing/core.ts";
import { buildSubCurrencyMap, invoiceCurrency, resolveSubscriptionCurrency, usageReport, weekChange } from "../lib/adminInsights.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readWeb = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("admin invoices preserve supplied currencies and leave missing ones unknown", () => {
  for (const absent of [undefined, null, "", "  ", "12"]) assert.equal(invoiceCurrency(absent), "XXX");
  assert.equal(invoiceCurrency(" usd "), "USD");
  assert.equal(invoiceCurrency("inr"), "INR");
  assert.equal(invoiceCurrency("EUR"), "EUR");
});

test("admin MRR currency resolution matches billing metadata, invoice-linked payments, and fetched subscriptions", () => {
  const subMap = buildSubCurrencyMap(
    [
      { id: "inv_1", subscriptionId: "sub_Inv", paymentId: "pay_1", currency: "INR" },
      { id: "inv_2", subscriptionId: "sub_PayEnriched", paymentId: "pay_2", currency: "XXX" },
      { id: "inv_3", subscriptionId: "sub_Missing", paymentId: "pay_3", currency: "XXX" },
    ],
    [{ id: "pay_2", invoice_id: "inv_2", currency: "usd" }],
  );
  const fetched = new Map<string, "INR" | "USD">([["sub_Fetched", "INR"]]);

  assert.equal(resolveSubscriptionCurrency({ currency: "USD", subscriptionId: "sub_Inv" }, subMap, fetched), "USD");
  assert.equal(resolveSubscriptionCurrency({ subscriptionId: "sub_Inv" }, subMap, fetched), "INR");
  assert.equal(resolveSubscriptionCurrency({ subscriptionId: "sub_PayEnriched" }, subMap, fetched), "USD");
  assert.equal(resolveSubscriptionCurrency({ subscriptionId: "sub_Fetched" }, subMap, fetched), "INR");
  assert.equal(resolveSubscriptionCurrency({ subscriptionId: "sub_Missing" }, subMap, fetched), null);
});

test("admin activity separates unique accounts, account-days and metered cost", () => {
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 4, i + 1)).toISOString().slice(0, 10));
  const first = { day: days[0], user_id: "account-A", messages: 1, voice_turns: 0, tokens: 67, cost_micro_usd: 120 };
  const { perUser, daily, audience } = usageReport(days, [
    first, { ...first, day: days[23] }, { ...first, day: days[28], messages: 0, voice_turns: 1 },
    { ...first, day: days[28], user_id: "account-B" },
    { ...first, day: days[29], messages: 0, tokens: 0, cost_micro_usd: 0 },
    { ...first, day: "2030-01-01" },
  ]);
  assert.deepEqual(audience[7], { active: 2, repeat: 1 });
  assert.equal(daily[28].cost, 240);
  assert.equal(daily[28].tokens, 134);
  assert.equal(daily[29].active, 0);
  assert.equal(perUser.get("account-A")?.last, days[28]);
  assert.equal(JSON.stringify({ daily, audience }).includes("account-A"), false);
  assert.throws(() => usageReport(days, [{ ...first, tokens: NaN }]));
});

test("admin comparison excludes today and avoids fabricated percentages", () => {
  const points = Array.from({ length: 15 }, (_, i) => ({ value: i === 14 ? 999 : i < 7 ? 2 : 3 }));
  assert.deepEqual(weekChange(points), { recent: 21, previous: 14, percent: 50 });
  assert.equal(weekChange(points.slice(1)), null);
  assert.equal(weekChange(points.map(() => ({ value: 0 })))?.percent, null);
});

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
  for (const status of ["pending", "cancelled", "halted"] as const) {
    const checkout = { ...paidSub, status, until: 0, startedAt: now, cyclesPaid: 1 };
    assert.deepEqual(classifyAdminUserState(checkout, now), { plan: "free", state: "free" });
  }
  assert.deepEqual(classifyAdminUserState({ ...paidSub, status: "cancelled", until: now - 1 }, now),
    { plan: "free", state: "lapsed" });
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

import { CHECKOUT_TIMEOUT_MS, cancelUnpaidCheckout, expiredCheckout } from "../lib/orderExpiry.ts";

const placed = Date.UTC(2026, 11, 22);
const due = placed + CHECKOUT_TIMEOUT_MS;
const pending = {
  userId: "acct", skuId: "gold", provider: "razorpay" as const, status: "pending" as const,
  providerOrderId: "order_123", providerPaymentId: "", amount: 97, currency: "INR",
  paidAt: null, createdAt: placed,
};
const unpaid = {
  id: "order_123", status: "created", amount: 9700, amount_paid: 0, currency: "INR",
  notes: { kalki_user_id: "acct", kalki_sku_id: "gold" },
};
const empty = async () => [];
type OrderSql = Parameters<typeof cancelUnpaidCheckout>[0];

test("only unpaid Razorpay checkouts are eligible after 24 hours", () => {
  assert.equal(CHECKOUT_TIMEOUT_MS, 86_400_000);
  assert.equal(expiredCheckout(pending, due - 1), false);
  assert.equal(expiredCheckout(pending, due), true);
  for (const patch of [{ status: "paid" }, { status: "refunded" }, { status: "failed" },
    { status: "cancelled" }, { provider: "free" }, { providerPaymentId: "pay_123" },
    { amount: 0 }, { paidAt: placed }, { createdAt: NaN }, { createdAt: 0 }]) {
    assert.equal(expiredCheckout({ ...pending, ...patch }, due), false);
  }
  assert.equal(orderState({ ...pending, status: "cancelled" }), "cancelled");
  const rows = [{ name: "Theme", ref: "one", state: "cancelled" as const, sku: "gold", contact: "Test" }];
  assert.equal(filterOrders(rows, "cancelled", "gold").length, 1);
  assert.equal(filterOrders(rows, "pending", "").length, 0);
});

test("expiry checks order identity and payment status and respects a concurrent webhook", async () => {
  let writes = 0;
  const sql = (async (parts: TemplateStringsArray) => {
    assert.match(parts.join("?"), /status = 'pending'/);
    return ++writes === 1 ? [{id: "one"}] : [];
  }) as unknown as OrderSql;
  for (const remote of [null, { ...unpaid, status: "paid" }, { ...unpaid, amount_paid: 100 },
    { ...unpaid, status: "unknown" }, { ...unpaid, id: "order_456" }, { ...unpaid, currency: "USD" },
    { ...unpaid, amount: 9800 }, { ...unpaid, notes: null }, { ...unpaid, amount_paid: undefined }]) {
    assert.equal(await cancelUnpaidCheckout(sql, pending, due, remote, empty), false);
  }
  const attempted = { ...unpaid, status: "attempted" };
  for (const status of ["created", "authorized", "captured", "refunded", "unknown"]) {
    assert.equal(await cancelUnpaidCheckout(sql, pending, due, attempted, async () => [
      { status: "failed", order_id: unpaid.id }, { status, order_id: unpaid.id },
    ]), false);
  }
  assert.equal(await cancelUnpaidCheckout(sql, pending, due, attempted, empty), false);
  await assert.rejects(cancelUnpaidCheckout(sql, pending, due, attempted, async () => { throw Error("offline"); }));
  assert.equal(writes, 0);
  assert.equal(await cancelUnpaidCheckout(sql, pending, due, unpaid, empty), true);
  assert.equal(await cancelUnpaidCheckout(sql, pending, due, attempted,
    async () => [{ status: "failed", order_id: unpaid.id }]), false);
  assert.equal(writes, 2);
});
