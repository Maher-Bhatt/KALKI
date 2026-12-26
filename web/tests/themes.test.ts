import assert from "node:assert/strict";
import test from "node:test";
import { PLAN_LOOKS } from "../lib/site.ts";
import { THEMES } from "../../desktop/src/shared/theme.ts";
import { buildSignedThemeManifest } from "../lib/themeManifest.ts";
import { FREE_PALETTE_COUNT, planAllowsTheme, WEB_THEMES } from "../lib/themes.ts";

test("web theme catalog matches desktop's 15 curated themes (all free)", () => {
  assert.equal(WEB_THEMES.length, 15);
  assert.equal(FREE_PALETTE_COUNT, PLAN_LOOKS.free.palettes);
  assert.deepEqual(WEB_THEMES.map(t=>t.tokens),THEMES.map(t=>t.tokens));
  assert.deepEqual(
    WEB_THEMES.map((t) => [t.id, t.name, t.tier, t.polarity]),
    THEMES.map((t) => [t.id, t.name, t.plan, t.polarity]),
  );
  assert.equal(WEB_THEMES.filter((t) => t.tier === "free").length, 15);
  assert.equal(WEB_THEMES.filter((t) => t.tier === "pro").length, 0);
  assert.equal(WEB_THEMES.filter((t) => t.tier === "ultra").length, 0);
});

test("theme download gating enforces Free / Pro / Ultra hierarchy", () => {
  assert.equal(planAllowsTheme("free", "free"), true);
  assert.equal(planAllowsTheme("free", "pro"), false);
  assert.equal(planAllowsTheme("pro", "pro"), true);
  assert.equal(planAllowsTheme("pro", "ultra"), false);
  assert.equal(planAllowsTheme("ultra", "ultra"), true);

  const pack = buildSignedThemeManifest(WEB_THEMES[0]);
  assert.equal(pack.schemaVersion, 1);
  assert.equal(pack.appMinVersion, "2.4.2");
  assert.equal(pack.id, "obsidian-core");
});
