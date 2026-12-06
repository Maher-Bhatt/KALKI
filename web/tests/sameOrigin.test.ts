import { test } from "node:test";
import assert from "node:assert/strict";
import { isCrossSite } from "../lib/sameOrigin.ts";

const h = (o: Record<string, string>) => new Headers(o);

test("same site is allowed", () => {
  assert.equal(isCrossSite(h({ host: "www.getkalki.xyz", origin: "https://www.getkalki.xyz" })), false);
  assert.equal(isCrossSite(h({ host: "localhost:3000", referer: "http://localhost:3000/account/billing" })), false);
});

test("another site is refused", () => {
  assert.equal(isCrossSite(h({ host: "www.getkalki.xyz", origin: "https://evil.example" })), true);
  assert.equal(isCrossSite(h({ host: "www.getkalki.xyz", origin: "https://www.getkalki.xyz.evil.example" })), true);
  assert.equal(isCrossSite(h({ host: "www.getkalki.xyz", origin: "null" })), true);
});

test("servers and the desktop app (no Origin) pass", () => {
  assert.equal(isCrossSite(h({ host: "www.getkalki.xyz" })), false);
});
