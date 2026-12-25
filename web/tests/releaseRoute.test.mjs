import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { releaseInput, composeRelease } from "../lib/releaseMail.ts";

test("publish, replay, busy worker and queue drain with simulated storage and delivery", async () => {
  const source = readFileSync(new URL("../app/api/email/release/route.ts", import.meta.url), "utf8");
  const code = stripTypeScriptTypes(source).replace(/^import .*$/gm, "").replace(/^export /gm, "");
  let drafts = 0, batches = 0, busy = false;
  const sql = async strings => {
    const query = strings.join(" ");
    if (query.includes("SELECT id FROM")) return drafts ? [{ id: "rel_2_5_0" }] : [];
    if (query.includes("SELECT c.id")) return drafts && batches < 2 ? [{ id: "rel_2_5_0" }] : [];
    if (query.includes("RETURNING id")) return busy ? [] : [{ id: 1 }];
    return [];
  };
  const post = runInNewContext(code + ";POST", {
    Response, releaseInput, composeRelease, releaseProviders: () => [],
    authorizedRelease: h => h === "test", emailConfigured: () => true,
    getUnsubscribeSecret: () => "test", ensureCampaignsSchema: async () => sql,
    createCampaignSnapshot: async data => {
      assert.equal(data.segmentKey, "all_opted_in");
      assert.equal(data.releaseId, "rel_2_5_0");
      assert.equal(data.ctaUrl, "https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.0");
      drafts++;
      return data;
    },
    dispatchNextCampaignChunk: async () => {
      batches++;
      return { ok: true, sentInChunk: 2 };
    },
  });
  const event = { tag: "v2.5.0", notes: "- Screen guide improvements", draft: false, prerelease: false };
  const send = (body, authorization = "test") => post(new Request("https://example.invalid", {
    method: "POST", headers: { authorization }, body: JSON.stringify(body),
  }));
  assert.equal((await send(event, "wrong")).status, 401);
  assert.equal((await send({ ...event, draft: true })).status, 422);
  assert.equal((await send(event)).status, 200);
  busy = true;
  assert.equal((await (await send(event)).json()).state, "queued");
  assert.equal(batches, 1);
  busy = false;
  await send({ action: "drain" });
  assert.equal((await (await send(event)).json()).state, "idle");
  assert.equal(drafts, 1);
  assert.equal(batches, 2);
});
