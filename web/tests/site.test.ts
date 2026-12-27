import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_LIMITS, PRICES } from "../lib/billing/core.ts";
import { PETS, PLAN_LOOKS, PLAN_PRICE, SCENES } from "../lib/site.ts";

/**
 * The marketing site describes what the app ships. These checks fail when the app's scenes, pets,
 * plan limits or prices change and the site wasn't updated with them.
 */
const desktop = (p: string) => readFileSync(new URL(`../../desktop/src/${p}`, import.meta.url), "utf8");

test("site scenes match the app's scenes (name and plan)", () => {
  const src = desktop("shared/theme.ts");
  const app = [...src.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', plan: '(free|pro|ultra)', blurb:/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(SCENES.map((s) => [s.id, s.name, s.plan]), app);
});

test("site pets match the app's pets (name and plan)", () => {
  const src = desktop("shared/pets.ts");
  const app = [...src.matchAll(/\{ id: '([a-z]+)', name: '([^']+)', plan: '(free|pro|ultra)'/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(PETS.map((p) => [p.id, p.name, p.plan]), app);
});

test("plan looks count what the app unlocks", () => {
  const theme = desktop("shared/theme.ts");
  const palettes = [...theme.matchAll(/id:\s*'[a-z-]+',\s*name:\s*'[^']+',\s*plan:\s*'(free|pro|ultra)',\s*swatch:/g)].map((m) => m[1]);
  const upTo = (plans: string[], list: string[]) => list.filter((p) => plans.includes(p)).length;
  assert.equal(PLAN_LOOKS.free.palettes, upTo(["free"], palettes));
  assert.equal(PLAN_LOOKS.pro.palettes, upTo(["free", "pro"], palettes));
  assert.equal(PLAN_LOOKS.ultra.palettes, palettes.length);
  const scenes = SCENES.map((s) => s.plan as string);
  assert.equal(PLAN_LOOKS.free.scenes, upTo(["free"], scenes));
  assert.equal(PLAN_LOOKS.pro.scenes, upTo(["free", "pro"], scenes));
  assert.equal(PLAN_LOOKS.ultra.scenes, scenes.length);
  const ent = desktop("shared/entitlement.ts");
  for (const plan of ["free", "pro", "ultra"] as const) {
    const m = ent.match(new RegExp(`${plan}: \\{[^}]*pets: (\\d+)`));
    assert.equal(PLAN_LOOKS[plan].pets, Number(m?.[1]), plan);
  }
});

test("desktop fallback cloud quotas match hosted plan defaults", () => {
  const entitlements = desktop("shared/entitlement.ts");
  for (const [plan, limits] of Object.entries(DEFAULT_LIMITS)) {
    const match = entitlements.match(new RegExp(
      `${plan}: \\{ dailyMessages: (\\d+), dailyVoiceTurns: (\\d+),`,
    ));
    assert.equal(Number(match?.[1]), limits.messages, plan);
    assert.equal(Number(match?.[2]), limits.voice, plan);
  }
  assert.deepEqual(DEFAULT_LIMITS.free, { messages: 30, voice: 15, tokens: 60_000, costMicroUsd: 50_000 });
});

test("site prices match the checkout and the app's Plan page", () => {
  assert.equal(PLAN_PRICE.pro.inr, `₹${PRICES.INR.pro.monthly}`);
  assert.equal(PLAN_PRICE.ultra.inr, `₹${PRICES.INR.ultra.monthly}`);
  assert.equal(PLAN_PRICE.pro.usd, `$${PRICES.USD.pro.monthly}`);
  assert.equal(PLAN_PRICE.ultra.usd, `$${PRICES.USD.ultra.monthly}`);
  const plan = desktop("renderer/src/pages/PlanPage.tsx");
  assert.match(plan, new RegExp(`price: '${PLAN_PRICE.pro.inr}', note: 'a month · \\${PLAN_PRICE.pro.usd} outside India'`));
  assert.match(plan, new RegExp(`price: '${PLAN_PRICE.ultra.inr}', note: 'a month · \\${PLAN_PRICE.ultra.usd} outside India'`));
});

test("every pictured scene and pet has its art", () => {
  const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
  for (const s of SCENES) {
    assert.ok(existsSync(pub(`art/scenes/${s.id}.svg`)), s.id);
    assert.ok(existsSync(pub(`art/scenes/${s.id}-still.svg`)), `${s.id}-still`);
  }
  for (const p of PETS) assert.ok(existsSync(pub(`art/pets/${p.id}-${p.pose}.png`)), p.id);
});
