import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import * as content from "../lib/welcome.ts";

function setup() {
  const source = stripTypeScriptTypes(readFileSync(new URL("../lib/welcomeDelivery.ts", import.meta.url), "utf8"))
    .replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const queued = [], sent = [], finished = [], claimed = new Set();
  const user = {
    createdAt: Date.now() - 1000, firstName: "Asha", primaryEmailAddressId: "main",
    emailAddresses: [{ id: "main", emailAddress: "test@example.invalid", verification: { status: "verified" } }],
  };
  const settings = { since: user.createdAt - 1, suppressed: false, unknown: false };
  async function sql(parts, ...values) {
    const q = parts.join("?");
    if (q.includes("CREATE TABLE")) return [];
    if (q.includes("SELECT enabled_since")) return [{ enabled_since: settings.since }];
    if (q.includes("INSERT INTO kalki_email_deliveries")) {
      assert.match(q, /ON CONFLICT \(dedupe_key\) DO NOTHING/);
      assert.match(q, /bounced OR complained OR unsubscribed_at IS NOT NULL/);
      if (settings.suppressed || claimed.has(values[0])) return [];
      claimed.add(values[0]);
      return [{}];
    }
    if (q.includes("SET status='unknown'")) { settings.unknown = true; return []; }
    throw Error("Unexpected delivery operation");
  }
  const welcome = runInNewContext(source + ";scheduleWelcome", {
    ...content, after: job => queued.push(job), emailConfigured: () => true,
    ensureDeliveriesSchema: async () => sql, ensureEmailPrefsSchema: async () => sql,
    clerkClient: async () => ({ users: { getUser: async () => user } }),
    sendEmail: async mail => { sent.push(mail); return settings.fail ? { ok: false } : { ok: true, id: "receipt" }; },
    markEmailSent: async key => finished.push(key),
  });
  return { settings, user, sent, finished, async visit() {
    welcome("sample");
    await queued.shift()();
  }};
}

test("a desktop and browser visit together claim one welcome", async () => {
  const s = setup();
  await Promise.all([s.visit(), s.visit()]);
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].idempotencyKey, "welcome:sample");
  assert.deepEqual(s.finished, ["welcome:sample"]);
});

test("paused, suppressed, locked or unverified accounts do not get a welcome", async () => {
  const s = setup();
  s.settings.since = 0;
  await s.visit();
  s.settings.since = s.user.createdAt;
  s.settings.suppressed = true;
  await s.visit();
  s.settings.suppressed = false;
  s.user.locked = true;
  await s.visit();
  s.user.locked = false;
  s.user.emailAddresses[0].verification.status = "unverified";
  await s.visit();
  assert.equal(s.sent.length, 0);
});

test("an ambiguous provider response is flagged and never resent on refresh", async () => {
  const s = setup();
  s.settings.fail = true;
  await s.visit();
  await s.visit();
  assert.equal(s.settings.unknown, true);
  assert.equal(s.sent.length, 1);
  assert.deepEqual(s.finished, []);
});
