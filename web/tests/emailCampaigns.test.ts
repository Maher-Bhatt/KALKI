import assert from "node:assert/strict";
import { test } from "node:test";
import { welcomeMessage, welcomeEligible, NEW_MEMBER_MS } from "../lib/welcome.ts";
import {
  validCampaignAudience,
  feedbackFormValid,
  CAMPAIGN_SEGMENTS,
  CAMPAIGN_TEMPLATES,
  chunkIdempotencyKey,
  chunkItems,
  filterAudienceSegment,
  parseMarketingDailyCap,
  renderCampaignMail,
  type AudienceMember,
} from "../lib/emailCampaignCore.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_765_000_000_000;

function sampleAudience(): AudienceMember[] {
  return [
    {
      userId: "u_opted_pro",
      email: "pro@example.com",
      firstName: 'Kiran <script>"',
      plan: "pro",
      userState: "paid",
      isFounder: true,
      isMarketplaceBuyer: true,
      signedUpAt: NOW - 10 * DAY_MS,
      hasUsage: true,
      marketingOptIn: true,
      reviewOptIn: true,
      bounced: false,
      complained: false,
      unsubscribedAt: null,
      lastReviewAskedAt: null,
    },
    {
      userId: "u_default_off",
      email: "free@example.com",
      firstName: "Asha",
      plan: "free",
      userState: "free",
      isFounder: false,
      isMarketplaceBuyer: false,
      signedUpAt: NOW - 15 * DAY_MS,
      hasUsage: true,
      marketingOptIn: false,
      reviewOptIn: false,
      bounced: false,
      complained: false,
      unsubscribedAt: null,
      lastReviewAskedAt: null,
    },
    {
      userId: "u_bounced",
      email: "bounced@example.com",
      firstName: "Rohan",
      plan: "ultra",
      userState: "paid",
      isFounder: false,
      isMarketplaceBuyer: false,
      signedUpAt: NOW - 20 * DAY_MS,
      hasUsage: true,
      marketingOptIn: true,
      reviewOptIn: true,
      bounced: true,
      complained: false,
      unsubscribedAt: null,
      lastReviewAskedAt: null,
    },
    {
      userId: "u_review_too_recent",
      email: "asked@example.com",
      firstName: "Meera",
      plan: "pro",
      userState: "paid",
      isFounder: false,
      isMarketplaceBuyer: false,
      signedUpAt: NOW - 20 * DAY_MS,
      hasUsage: true,
      marketingOptIn: true,
      reviewOptIn: true,
      bounced: false,
      complained: false,
      unsubscribedAt: null,
      lastReviewAskedAt: NOW - 30 * DAY_MS, // within 90d cooldown
    },
    {
      userId: "u_review_new_signup",
      email: "newbie@example.com",
      firstName: "Dev",
      plan: "ultra",
      userState: "trial",
      isFounder: false,
      isMarketplaceBuyer: false,
      signedUpAt: NOW - 1 * DAY_MS, // signed up < 3 days
      hasUsage: true,
      marketingOptIn: true,
      reviewOptIn: true,
      bounced: false,
      complained: false,
      unsubscribedAt: null,
      lastReviewAskedAt: null,
    },
  ];
}

test("campaign segments cover all cohorts, honor opt-ins, exclude bounces, and enforce 90d review cooldown", () => {
  const members = sampleAudience();
  assert.equal(CAMPAIGN_SEGMENTS.length, 13);
  assert.equal(CAMPAIGN_TEMPLATES.length, 6);

  const allSignedUp = filterAudienceSegment(members, "all_users", NOW);
  assert.deepEqual(allSignedUp.map((m) => m.userId), ["u_opted_pro", "u_default_off", "u_review_too_recent", "u_review_new_signup"]);

  const all = filterAudienceSegment(members, "all_opted_in", NOW);
  assert.deepEqual(all.map((m) => m.userId), ["u_opted_pro", "u_review_too_recent", "u_review_new_signup"]);

  const founders = filterAudienceSegment(members, "founders_circle", NOW);
  assert.deepEqual(founders.map((m) => m.userId), ["u_opted_pro"]);

  const review = filterAudienceSegment(members, "review_cohort", NOW);
  assert.deepEqual(review.map((m) => m.userId), ["u_opted_pro"]);
});

test("renderCampaignMail escapes interpolated names & template markup safely", () => {
  const rendered = renderCampaignMail({
    subjectTpl: "Hello {{firstName}} on {{plan}}",
    bodyTpl: "Hi {{firstName}},\n\nEnjoy <b>{{plan}}</b> safely.",
    ctaLabel: "Open",
    ctaUrl: "https://www.getkalki.xyz",
    member: { firstName: 'Riya <img src=x onerror=1>', plan: "ultra" },
    footerHtml: "Sent by KALKI",
  });
  assert.deepEqual(rendered.html.match(/<img[^>]*>/g)?.map(tag => tag.match(/src="([^"]+)"/)?.[1]),
    ["https://www.getkalki.xyz/art/crossing.png"]);
  assert.equal(rendered.html.includes("<img src=x"), false);
  assert.equal(rendered.html.includes("<b>Ultra</b>"), false);
  assert.ok(rendered.html.includes("Riya &lt;img src=x onerror=1&gt;"));
  assert.ok(rendered.html.includes("&lt;b&gt;Ultra&lt;/b&gt;"));
  assert.ok(rendered.text.includes("Ultra"));
});

test("daily cap defaults to 60 and chunkItems freezes deterministic chunk idempotency keys", () => {
  assert.equal(parseMarketingDailyCap(undefined), 60);
  assert.equal(parseMarketingDailyCap("120"), 120);
  assert.equal(parseMarketingDailyCap("0"), 60);

  const ids = Array.from({ length: 125 }, (_, i) => i + 1);
  const chunks = chunkItems(ids, 60);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 60);
  assert.equal(chunks[1].length, 60);
  assert.equal(chunks[2].length, 5);
  assert.equal(chunkIdempotencyKey("cmp_abc", 0), "camp:cmp_abc:chunk:0");
  assert.equal(chunkIdempotencyKey("cmp_abc", 2), "camp:cmp_abc:chunk:2");
});

test("campaign editions keep consent scopes distinct and unsubscribe actionable in text", () => {
  const scenes = new Set();
  for (const t of CAMPAIGN_TEMPLATES) {
    assert.equal(validCampaignAudience(t.key, "review_cohort"), t.key === "store_review");
    assert.equal(validCampaignAudience(t.key, "all_users"), t.key !== "store_review" && t.key !== "lapsed_feedback");
    assert.equal(validCampaignAudience(t.key, "all_opted_in"), t.key !== "store_review" && t.key !== "lapsed_feedback");
    const mail = renderCampaignMail({ ...t, templateKey: t.key, member: { firstName: "Asha", plan: "pro" },
      footerHtml: '<a href="https://example.org/unsub?a=1&amp;b=2">Unsubscribe</a>', ctaUrl: "javascript:void(0)" });
    assert.ok(mail.text.includes("https://example.org/unsub?a=1&b=2"));
    assert.ok(!mail.html.includes("javascript:") && !mail.text.includes("javascript:"));
    assert.ok(!mail.html.includes("{{"));
    scenes.add(mail.html.match(/art\/([a-z]+)\.png/)?.[1]);
  }
  assert.equal(scenes.size, 6);
});

test("welcome starts with new accounts only and never assumes a trial", () => {
  assert.ok(welcomeEligible(101, 100, 102));
  assert.ok(!welcomeEligible(101, 0, 102));
  assert.ok(!welcomeEligible(99, 100, 102));
  assert.ok(!welcomeEligible(101, 100, 101 + NEW_MEMBER_MS));
  const sample = welcomeMessage("<img>");
  assert.ok(sample.html.includes("&lt;img&gt;"));
  assert.ok(!sample.text.includes("Ultra"));
  assert.match(sample.text, /Open my account/);
});

test("lapse feedback requires a respondent form and a lapsed audience", () => {
  const tpl = "lapsed_feedback";
  assert.deepEqual(CAMPAIGN_SEGMENTS.filter(x => validCampaignAudience(tpl, x.key)).map(x => x.key), ["lapsed"]);
  for (const url of ["", "https://forms.gle.evil.com/abcdef", "https://docs.google.com/forms/d/abc/edit", "https://forms.gle/abcdef?entry.1=foo"]) {
    assert.ok(!feedbackFormValid(tpl, url, "Feedback"));
  }
  assert.ok(feedbackFormValid(tpl, "https://forms.gle/abcDEF123", "Feedback"));
  assert.ok(feedbackFormValid(tpl, "https://docs.google.com/forms/d/e/id/viewform?usp=sharing", "Feedback"));
});

test("lapsed invitations skip active, unsubscribed, bounced and non-consenting members", () => {
  const ended: AudienceMember = { ...sampleAudience()[0], plan: "free", userState: "lapsed", marketingOptIn: true };
  const members = [ended, ...sampleAudience(),
    { ...ended, userId: "optout", marketingOptIn: false },
    { ...ended, userId: "unsubscribe", unsubscribedAt: NOW },
    { ...ended, userId: "bounce", bounced: true },
    { ...ended, userId: "complaint", complained: true }];
  assert.deepEqual(filterAudienceSegment(members, "lapsed", NOW), [ended]);
});

import { readFeedback, feedbackUrl } from "../lib/feedback.ts";
import { accountName, reportedChannel } from "../lib/desktopChannel.ts";

test("only the exact hosted form is a campaign option and feedback uses bounded single answers", () => {
  assert.ok(feedbackFormValid("lapsed_feedback", feedbackUrl, "Share"));
  assert.ok(!feedbackFormValid("lapsed_feedback", feedbackUrl + "?email=x", "Share"));
  const invite = "29197850-a839-445a-b6c5-b8da82022601";
  const form = { invite, reason: "voice", note: "  Couldn’t hear me  " };
  assert.equal(readFeedback(form)?.note, "Couldn’t hear me");
  for (const invalid of [null, {}, { invite: "invalid" }, { reason: "constructor" }, { reason: "bad" }, { note: "x".repeat(1001) }]) {
    assert.equal(readFeedback(invalid === null || !Object.keys(invalid).length ? invalid : { ...form, ...invalid }), null);
  }
});

test("channels are explicit and account names ignore placeholder identities", () => {
  for (const value of ["windows", "store", "macos", "linux"]) assert.equal(reportedChannel(value), value);
  for (const value of ["win", null, "unknown", "Windows 10", "constructor"]) assert.equal(reportedChannel(value), "");
  assert.equal(accountName("Unknown user", "KALKI user", "YourName", "  Maher  ", "another"), "Maher");
  assert.equal(accountName(null, undefined), "");
});
