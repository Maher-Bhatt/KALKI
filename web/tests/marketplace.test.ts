import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMarketplacePackage,
  computeMarketplacePrice,
  expandOwnedSkus,
  MARKETPLACE_CATALOG,
  marketplaceFilename,
  marketplaceInstallUri,
  marketplaceItemById,
  verifyRazorpayOrderSignature,
} from "../lib/marketplace.ts";
import { createHmac } from "node:crypto";

test("marketplace catalog covers themes, collectible pets, outfits, and bundles", () => {
  const kinds = new Set(MARKETPLACE_CATALOG.map((i) => i.kind));
  assert.deepEqual([...kinds].sort(), ["bundle", "outfit", "pet", "theme"]);
  assert.ok(marketplaceItemById("paper-ink-minimal"));
  assert.ok(marketplaceItemById("pet-astronaut-nova"));
  assert.ok(marketplaceItemById("bundle-neon-starter"));
});

test("member discounts apply 0% on Free, 20% on Pro, 35% on Ultra and preserve INR/USD pricing", () => {
  const nova = marketplaceItemById("pet-astronaut-nova")!;
  const freeInr = computeMarketplacePrice(nova, "INR", "free");
  const proInr = computeMarketplacePrice(nova, "INR", "pro");
  const ultraInr = computeMarketplacePrice(nova, "INR", "ultra");
  assert.equal(freeInr.finalAmount, 249);
  assert.equal(freeInr.discountPercent, 0);
  assert.equal(proInr.finalAmount, 199);
  assert.equal(proInr.discountPercent, 20);
  assert.equal(ultraInr.finalAmount, 162);
  assert.equal(ultraInr.discountPercent, 35);

  const usdPro = computeMarketplacePrice(nova, "USD", "pro");
  assert.equal(usdPro.currency, "USD");
  assert.equal(usdPro.finalAmount, 3.99);
  assert.equal(usdPro.smallestUnitAmount, 399);

  const freeItem = marketplaceItemById("paper-ink-minimal")!;
  assert.equal(computeMarketplacePrice(freeItem, "INR", "ultra").isFree, true);
  assert.equal(computeMarketplacePrice(freeItem, "INR", "ultra").finalAmount, 0);
});

test("bundle SKU expansion unlocks included themes, pets, and outfits automatically", () => {
  const expanded = expandOwnedSkus(["bundle-neon-starter"]);
  assert.ok(expanded.includes("bundle-neon-starter"));
  assert.ok(expanded.includes("cyberpunk-gold-pack"));
  assert.ok(expanded.includes("pet-samurai-kuro"));
  assert.ok(expanded.includes("outfit-cyber-visor"));
  assert.ok(!expanded.includes("pet-dragon-draco"));
});

test("theme manifests include all 21 required tokens and safe deep links/filenames", () => {
  const theme = marketplaceItemById("cyberpunk-gold-pack")!;
  const pkg = buildMarketplacePackage(theme, "user_123");
  assert.equal(pkg.schema, "kalki.theme.v1");
  assert.equal(pkg.marketplaceId, "cyberpunk-gold-pack");
  const tokens = pkg.tokens as Record<string, string>;
  for (const k of ["void", "inset", "base", "raised", "overlay", "float", "panel", "panel2", "line", "ls", "lst", "text", "t2", "mut", "faint", "fil", "onFil", "accent2", "ok", "warn", "dng"]) {
    assert.ok(typeof tokens[k] === "string" && tokens[k].length > 0, `missing token ${k}`);
  }
  assert.equal(marketplaceFilename(theme), "cyberpunk-gold-pack.kalkitheme.json");
  assert.equal(marketplaceInstallUri(theme), "kalki://install-pack?id=cyberpunk-gold-pack&kind=theme");
});

test("Razorpay one-time order HMAC-SHA256 verification validates authentic signatures only", () => {
  const secret = "rzp_test_secret_123";
  const orderId = "order_ABC123";
  const paymentId = "pay_XYZ789";
  const goodSig = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  assert.equal(verifyRazorpayOrderSignature(orderId, paymentId, goodSig, secret), true);
  assert.equal(verifyRazorpayOrderSignature(orderId, paymentId, "0".repeat(64), secret), false);
  assert.equal(verifyRazorpayOrderSignature(orderId, "pay_TAMPER", goodSig, secret), false);
  assert.equal(verifyRazorpayOrderSignature(orderId, paymentId, "bad", secret), false);
});
