import test from "node:test";
import assert from "node:assert/strict";
import { authorizedRelease, composeRelease, releaseInput } from "../lib/releaseMail.ts";
import { renderCampaignMail } from "../lib/emailCampaignCore.ts";

const event = { draft: false, prerelease: false, tag: "v2.5.0", notes: "- Fixed Stop sharing\n- Added screen guidance\n- Visit https://example.net\n- {{firstName}}" };
const release = releaseInput(event)!;

test("secret required, only stable annotated releases, normalized replay id", () => {
  const key = "x".repeat(40);
  assert.ok(authorizedRelease("Bearer " + key, key));
  assert.ok(!authorizedRelease("Bearer short", "short"));
  assert.ok(!authorizedRelease("Bearer " + key, key + "x"));
  for (const change of [{ draft: true }, { prerelease: true }, { tag: "v2.5.0-dev" }, { notes: "" }, { notes: "Complete the clean Windows Sandbox smoke checks before publishing." }])
    assert.equal(releaseInput({ ...event, ...change }), null);
  assert.equal(release.id, releaseInput({ ...event, tag: "2.5.0" })?.id);
  assert.equal(release.features.length, 2);
});

test("provider failure, invalid copy and ranked facts", async t => {
  const provider = { url: "https://example.invalid", key: "test", model: "test", name: "example" };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++calls === 1) throw Error("timeout");
    const content = calls === 2 ? "invented claims" : '{"intro":1,"order":[1,0]}';
    return Response.json({ choices: [{ message: { content } }] });
  });
  const draft = await composeRelease(release, [provider, provider, provider]);
  assert.equal(calls, 3);
  assert.ok(draft.bodyTpl.indexOf("Added") < draft.bodyTpl.indexOf("Fixed"));
  assert.doesNotMatch(draft.bodyTpl, /invented|example.net/);
});

test("notes fallback, version art and accessible plain text", async () => {
  const draft = await composeRelease(release, []);
  assert.equal(draft.source, "notes");
  const render = (v: string) => renderCampaignMail({ ...draft, subjectTpl: "KALKI " + v + " is here",
    member: { firstName: "Sam", plan: "free" }, templateKey: "release_news", footerHtml: "Unsubscribe" });
  const a = render("2.5.0"), b = render("2.5.1");
  assert.notEqual(a.html.match(/art\/\w+.png/)?.[0], b.html.match(/art\/\w+.png/)?.[0]);
  assert.match(a.text, /Hi Sam/);
  assert.match(a.text, /Unsubscribe/);
});
