import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMarketplacePackage,
  computeMarketplacePrice, includedWithUltra,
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

  const paidTheme = marketplaceItemById("cyberpunk-gold-pack")!;
  const themePro = computeMarketplacePrice(paidTheme, "INR", "pro");
  const themeUltra = computeMarketplacePrice(paidTheme, "INR", "ultra");
  assert.equal(themePro.discountPercent, 20);
  assert.equal(themePro.isFree, false);
  assert.equal(themeUltra.discountPercent, 100);
  assert.equal(themeUltra.finalAmount, 0);
  assert.equal(themeUltra.isFree, true);

  const bundle = marketplaceItemById("bundle-neon-starter")!;
  assert.equal(computeMarketplacePrice(bundle, "INR", "ultra").discountPercent, 35);
  assert.equal(computeMarketplacePrice(bundle, "INR", "ultra").isFree, false);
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

test("catalog ships at least 50 live animated themes and 20 collectible pets in parity with Desktop", async () => {
  const desktopCat = await import("../../desktop/src/shared/marketplaceCatalog.ts");
  const desktopPets = await import("../../desktop/src/shared/pets.ts");
  const { validateThemeManifest } = await import("../../desktop/src/shared/theme.ts");
  const themes = MARKETPLACE_CATALOG.filter((i) => i.kind === "theme");
  const pets = MARKETPLACE_CATALOG.filter((i) => i.kind === "pet");
  assert.equal(themes.length, 71);
  assert.equal(themes.filter(t => t.priceInr === 0 && t.priceUsd === 0).length, 14);
  assert.equal(pets.length, 26);
  assert.equal(pets.filter(p => p.priceInr === 0 && p.priceUsd === 0).length, 6);

  const distinctPrices = new Set(themes.map((t) => t.priceInr));
  assert.ok(distinctPrices.size >= 6, "expected multiple price points across themes");

  for (const t of themes) {
    assert.ok(t.liveSpec, `theme ${t.id} missing liveSpec`);
    const local = desktopCat.DESKTOP_MARKETPLACE_THEMES.find(entry=>entry.id===t.id);
    assert.ok(local);
    assert.deepEqual(t.themeTokens,local.tokens);
    assert.deepEqual(t.liveSpec,local.live);
    assert.equal(t.priceInr,local.priceInr);
    assert.equal(t.priceUsd,local.priceUsd);
    const pkg = buildMarketplacePackage(t, null);
    assert.ok(pkg.live && typeof pkg.live === "object", `theme package ${t.id} missing live field`);
    assert.ok(validateThemeManifest(pkg), `theme package ${t.id} failed desktop validateThemeManifest`);
  }

  assert.deepEqual(
    themes.map((t) => t.id),
    desktopCat.DESKTOP_MARKETPLACE_THEMES.map((t) => t.id),
  );
  assert.deepEqual(
    pets.map((p) => p.id),
    desktopPets.MARKETPLACE_PET_SPECIES.map((p) => p.skuId),
  );
});

test("Ultra includes paid themes temporarily and never grants other packs", () => {
  const purchased = expandOwnedSkus(["pet-astronaut-nova"]);
  for (const item of MARKETPLACE_CATALOG) {
    assert.equal(includedWithUltra(item, "free"), false);
    assert.equal(includedWithUltra(item, "pro"), false);
    assert.equal(includedWithUltra(item, "ultra"), item.kind === "theme" && Math.max(item.priceUsd, item.priceInr) > 0);
  }
  assert.deepEqual(purchased, ["pet-astronaut-nova"]);
});
