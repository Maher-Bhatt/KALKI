# KALKI desktop and admin update

The [2.5.1 record](2.5.1-STABILITY.md) covers publication. The steps below also apply to future deployments.

## Rollout

Deploy the web changes first. Check that the application database role can create the new feedback table and indexes and add the nullable invitation and desktop reporting fields. The existing schema initialization code applies these changes on first use. No historical orders, memberships or consent flags are modified.

Distribute updated desktop packages after the web changes. Signed-in builds send a coarse distribution channel and version on account refresh. The dashboard shows the last reporting channel per account, not all devices or download counts. Windows EXE and MSI share the standalone Windows channel. Store detection uses the same Windows Store flag or package marker as the updater. macOS and Linux have separate channels. No computer name or installation path is included. Older clients sometimes reported Windows on other systems. Never infer their installer from that field. The account views prefer the saved onboarding name and fall back to available identity information. The channel is self-reported and must never decide permissions or billing.

## Collecting feedback

1. Open **Admin → Users → Lapsed → Prepare feedback email**. The overview and feedback pages also link to this campaign.
2. Keep the built-in KALKI form to see replies under **Admin → Feedback**. Choosing an external Google Form leaves the replies with Google.
3. Preview the audience and send the required self-test. The test opens a read-only preview. Table filters do not narrow the campaign. Check the preview count before creating a recipient snapshot.
4. Dispatch the campaign using the existing batch controls. It includes eligible opted-in lapsed members with verified addresses. Dispatch checks for renewals, changed addresses, opt-outs and delivery suppression again.
5. Review the all-time reasons and paginated comments. Each built-in invitation accepts one response within 30 days of sending. Links are bearer invitations. Anyone with a forwarded link could answer, so never publish a recipient link. Responses are linked to invitations and are not anonymous.

## Earlier local checks

The [stability report](2.5.1-STABILITY.md) records the latest results and remaining checks. The counts below reflect the earlier desktop and admin pass.

| Area | Evidence |
| --- | --- |
| Python | 1,353 passed, 1 opt-in live Defender check skipped, 2 dependency warnings. All 27 Live Copilot tests also passed in isolation. |
| Desktop | 148 tests, type checks and renderer/main build passed. Simulated Chromium audio verified denied access, default input fallback, audible signal and release of capture. |
| Web | 169 tests, lint, production build and SEO checks on 62 public pages passed. |
| Feedback | In-memory PostgreSQL with synthetic accounts, mocked delivery and simulated subscription state verified channel changes, consent, renewal exclusion, sent-only invitations, expiry and concurrent duplicate submissions. Mobile Chrome at 390 pixels verified preview, layout and a simulated successful submission. |

## Hardware and delivery checks

- On clean Windows EXE and Store installs, try the Talk step with privacy access both enabled and disabled. Check the settings shortcut and return to KALKI. Select another microphone, mute and unmute it, and test the shortcut and Live Copilot. Windows requires user action when desktop microphone access is disabled. See [Microsoft guidance](https://support.microsoft.com/en-gb/windows/privacy/turn-on-app-permissions-for-your-microphone-in-windows).
- Check hover mode on a mouse and a touchscreen laptop with a docked pet, active music and a timer. Verify pointer departure hides the notch, typing keeps it open and Always and Off still work after restarting.
- Test spoken “Open File Explorer”, “Play some music”, “Music chalao” and “Play music on my phone” with the live service and different speakers. Check recognition, response time and actual app behavior. The local checks used simulated tool calls. A completely mistranscribed phrase may still require clarification.
- On each packaged platform, sign in to a test account, verify the reported channel, version and name, then switch accounts. Use a staging mail provider to confirm the actual delivered link keeps the invitation fragment, a reply appears once, and the admin page stays private.

No customer campaign, production database change, installer publication or deployment was performed as part of the local checks.
