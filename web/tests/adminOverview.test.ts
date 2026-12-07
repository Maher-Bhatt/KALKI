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
