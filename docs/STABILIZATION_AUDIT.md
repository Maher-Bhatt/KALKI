# KALKI 2.5.0 candidate • Desktop and voice audit

**Dependency and test follow-up.** GitHub marked pypdf alert #24 fixed on 26 December 2026. Pillow #23 remains open in the constraints file. Two screen-guide tests replaced process-wide timers while other background workers were active. One repeat test process terminated during clipboard polling. The mocks now apply only inside the screen-guide module.

**Stable updater correction.** A cached public response offered an earlier 2.5.0 manifest while the public repository still served 2.4.6. The resolver now bypasses the shared upstream data cache, checks latest.yml against SHA256SUMS.txt and requires a matching EXE, blockmap and MSI. The edge may reuse the checked response for up to one minute. This detects inconsistent releases. It does not replace publisher signing.

**Release decision** — Keep the candidate in testing. The automated checks and builds passed. Clean installation, upgrade, physical laptop performance and live desktop actions still need verification. These results apply to the combined working tree, including the existing Copilot work. The public release version is unchanged.

## Windows package and Marketplace expiry

Run the Windows release workflow manually for a private build or push the test branch `qa/windows-install`. Both routes skip release creation. Each test uses an independent hosted Windows machine. The upgrade job verifies the published 2.4.6 installer hash and launches it before testing the new installer in the same directory. Checks cover installed version, profile retention, process startup and an authenticated local status response. Keep the downloaded build together with its own blockmap, update manifest, inventories and checksums.

The package verifier rejects the unused Pillow ImageMath Python and Windows native modules and verifies the pypdf version in the frozen server against the lock and the fixed minimum. Keep monitoring the Pillow package advisory until a fixed release is available. The source environment still includes Pillow.

The Windows x64 candidate uses desktop and engine sources at e4845e7. The subsequent order fix runs on the website. The local distribution folder is `build/release-2.5.0-e4845e7/`. It includes the EXE, MSI, update blockmap, latest.yml, two component inventories and SHA256SUMS.txt. All six recorded hashes were rechecked.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| KALKI-2.5.0-win-x64.exe | 259289766 | `18c9f1c6bc046fdd350443a0499dcc182b05283c8a15a8f87262f6d5d4ae85a7` |
| KALKI-2.5.0-win-x64.msi | 264417780 | `8b1e8e5e749ad267406db6aca300c92299e477530e9c4fb13ac46b995e968cf0` |

- All 1,071 files extracted from the EXE matched the packaged directory. Update metadata matched the EXE size and SHA-512. The blockmap covered the whole file. MSI metadata identified KALKI 2.5.0.0.
- The packaged engine started with a temporary profile, returned status, settings and the voice catalog, then stopped. The extracted interface passed setup and release-guide walkthroughs in isolated Electron with simulated accounts. This leaves the installed Windows flow unverified.
- Before distribution, resolve signing (EXE reports NotSigned), review the [Pillow 13.0.0 advisory](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9), and test a clean install and a real upgrade from 2.4.6. No patched Pillow release was available during this check. The candidate includes pypdf 7.2.0 for the [pypdf advisory](https://github.com/advisories/GHSA-vxwm-8m4v-3m2w). Regenerate update metadata and checksums and repeat verification for any rebuilt or signed installer.

### Website rollout

The site preview, order handling and packaging checks reached main in f2c2d7c. All seven home and download page pairs responded with application metadata and language alternates. The hosted desktop suite exposed a real-time wait in the lock preview test. A controlled timer now verifies the countdown boundary and unconfirmed state without locking the test machine.

### Pending Marketplace orders

Deploy the matching website separately. Admin reconciliation checks up to eight expired orders per refresh, rotating across loaded records. Account reconciliation also checks pending orders. The visible payments table refreshes as orders age. There is no background scheduler. After 24 hours a checkout moves to Cancelled locally only when Razorpay confirms the matching unpaid order is still created or all attempts failed. Unverified or authorized payments stay pending. See [Razorpay order states](https://razorpay.com/docs/payments/orders/).

The ledger update requires the order to remain pending without a recorded payment. A later verified capture can settle it. Automated checks and a temporary database covered the cutoff, failed and authorized attempts, repeat updates and a concurrent payment. On staging, verify a stale checkout, a delayed capture, the Cancelled filter, revenue totals and entitlement delivery. No live orders were changed.

## Release guide

The desktop checks the installed Windows app version when the main window opens. The same check covers a fresh account after setup, a restored account and a manual, automatic or Store update. Background launch still respects the hidden window preference. The guide waits for an active Live session to finish. Done, Skip, Escape outside capture or starting the tour acknowledges that version for this account on this PC. Trying a feature leaves it pending and offers a return button. Closing the window mid-guide does not mark it complete. Help Centre can reopen it.

The ten 2.5.0 entries cover appearance, Bolt, language, personality, voice, Live Copilot, notch, music, privacy and plan. Samples are interactive or show current account and device values. The Live example is a simulation. Voice playback and opening the real notch require a click. The full app tour remains available. Missing Talk and Live keys can be assigned separately. Capture rejects duplicates, honors cancellation and allows a user with unavailable global shortcuts to continue.

**For future releases** add the exact desktop package version to the releases map in desktop/src/renderer/src/lib/releaseGuide.ts. Give each item a unique preview type, title, short hint and internal page or settings tab. Existing preview types need only data changes. A genuinely new interactive preview requires a matching component. Update translations, then run the desktop tests and production build. The test fails when release highlights are missing. At runtime a missing entry still shows the installed version, matching updater notes if available, shortcuts and access to the existing tour. The guide never presents an older version’s highlights as current.

**Verification** covered the compiled renderer using synthetic account, updater and input responses, local version history, all ten panels, eight language choices, duplicate rejection, assignment, navigation to Theme Studio and back, replay, the next version fallback and a 768 × 550 layout. No live screen capture or mic was started. Before publishing, check real 2.4.6 → 2.5.0 installs via both Windows distribution channels, an automatic restart, a tray launch, two accounts, physical keyboard and mouse buttons, voice output, touch and reduced motion. Confirm the guide stays dismissed for the same account and version after a cold restart.

## 2.5.0 appearance, welcome gift and search

| Priority | Completed locally | Release gate |
| --- | --- | --- |
| P0 appearance | Fresh profiles and sign-in use Glacier Glass. Saved custom, palette, scene and classic choices stay account-specific. Setup can switch among all five choices. Bolt keeps its existing animation rig and gains a blue shell, ear lights and lightning badge. | Verify high DPI, touch, reduced motion and a real upgrade using two sign-ins. |
| P1 gift | One claim unlocks Cyberpunk Gold Edition and Kuro Cyber Shiba. The free built-in themes are separate. The offer is independent of the three-day Ultra trial and the paid Founders Meet. | Deploy the matching web code to staging. Verify both permanent items in a real account after trial expiry. |
| P1 search | Corrected the inconsistent two- and nine-language messaging. The app offers seven languages plus mixed Hindi and English. The site keeps seven localized routes. | Check the deployed descriptions and canonical links. Review translations with native speakers. |

### First 50 rollout

1. Configure the server-only variable KALKI_WELCOME_GIFT_START with an ISO 8601 UTC instant for launch. Leave it unset to disable the campaign. Use separate staging and production databases. Never test by consuming a production slot.
2. A signed-in desktop account created at or after that instant can reserve a place when the appearance step contacts the server. Order follows successful reservations. Closing the dialog keeps the place for later in Settings → Themes. An account that never reaches this step does not consume a place. An unavailable service must never trigger congratulations.
3. One unique account and one unique slot from 1 to 50 are recorded in welcome_gifts_250. The claim uses the existing billing lock and two stable zero-value Marketplace orders. Only the pair is offered. Existing purchases are preserved. If the second write fails, retrying finishes the missing grant. The two items may appear at different times during recovery.
4. Check staging with old and new accounts, two devices, delayed network, a previously purchased item, trial expiry and slots 50 and 51. Confirm a repeated claim creates no extra orders and the selected theme stays unchanged. Removing the start variable pauses reservations and claims without clearing the ledger. Changing the date does not reset it.

The in-memory PostgreSQL test used 55 synthetic accounts and ten duplicate enrollment requests. It returned 50 unique reservations and 100 item grants across repeated claims. The isolated Electron walkthrough checked dismissal, reopening, an unsuccessful claim, retry, success and switching all five looks. No live account received a grant. Ten built public pages were inspected for metadata, including all seven homepages.

## 26 December follow-up

### Account and onboarding

The desktop used a single appearance file and could expose the old name to the next window during restoration. Personal settings now load from a separate file for each account. Graphics, login startup and audio hardware remain device settings. An existing saved sign-in with completed setup can migrate the old file on upgrade. An interactive login cannot claim unassigned preferences. The old file is retained. A user returning after signing out before upgrade may need to reselect a look.

The engine now serializes profile changes. The app withholds ready status until the new identity has loaded. An unsuccessful restore exposes a retry instead of reading the last user’s settings. Finishing waits for queued setup answers. Only the current main window can mark setup complete. An account whose cloud profile already says it completed setup still skips it. The first setup screen identifies the account and offers sign-out. Previously stored cloud names or completion flags were not changed in bulk.

The full-screen celebration requires an active Ultra trial. It shows the actual end date and explains the return to Free. Next shows the standard Ultra benefits, including voice and chat limits, Vision, Live Copilot, pets and themes. The view uses the published default limits. Check environment-specific quotas before release. A paid or gifted Ultra account never receives a trial promise from this view.

Language changes load bundled dictionaries in the desktop windows and update the document language. The build targets authored UI text and controls. It leaves names, user entries and conversation text alone. Seven non-English packs were drafted with offline translation models and reviewed selectively, with manual edits for navigation, setup, menus and trial copy. Some dynamic labels, native dialogs, commands and service responses can still appear in English. Hinglish includes automated transliteration. No user speech, account information or project source was submitted for translation.

The design uses short interactive steps, a separate benefits view and optional motion. See [Apple’s onboarding guidance](https://developer.apple.com/design/human-interface-guidelines/onboarding?language=_1), [W3C reduced motion guidance](https://www.w3.org/WAI/WCAG22/Techniques/css/C39) and [W3C language declarations](https://www.w3.org/International/questions/qa-html-language-declarations).

### Admin email operation

1. **Welcome.** Preview the example under Admin → Email. After verifying the database, sender and test inbox on staging, enable the switch. It starts off and only applies to new accounts created from the enable time onward. The first qualifying web or desktop visit within 24 hours can send a single setup message. The primary email must be verified. Locked, banned, unsubscribed, bounced and complained addresses are excluded. This account email contains no promotional offer or promised trial. Ambiguous sends need manual review. Pause stops future claims. Enabling again starts a new window.
2. **Feedback.** Select **Feedback after a plan ends**, paste the Google Forms responder URL and confirm access in a signed-out browser. Use a forms.gle share link or a docs.google.com/forms/d/…/viewform link without prefilled answers. Preview the recipients and send the self-test. Editing the draft invalidates the test in the console. Create a snapshot and dispatch deliberately. The campaign requires marketing opt-in and a lapsed plan. It rechecks verified email, current membership and suppression before dispatch. Free users without previous access and active members do not qualify. Responses remain in Google Forms.
3. **Suggested form.** Ask what led the member to stop, what they were trying to do, which single improvement would matter most and whether they want a follow-up. Make contact details optional. Avoid collecting files, private conversations or personal data by default. Check the form’s own email collection setting.

### Additional reliability work

Live capture drops queued frames and microphone chunks after a toggle. A failed start releases capture. Portrait frames are bounded, failed queue attempts can retry and old capture workers cannot publish after stop. Fullscreen shortcuts recheck the window and avoid typing in text inputs. Duplicate power requests replace the earlier pending request and negated English or Hinglish requests do not schedule shutdown. Configured version and packaging checks now use the release version. The server and listener were rebuilt and checked against source, and the marketplace sync check compares shared artwork.

## What changed

| Area | Finding and fix | Evidence and remaining limits |
| --- | --- | --- |
| Live Copilot | Long repeated tool descriptions consumed the 3,900-character instruction budget. Shorter instructions put approval rules and the active personality before optional conversation history. Unknown key combinations are rejected as a whole. | Long-context tests cover Buddy, Savage and Calm. Voice providers can still vary their wording. Check live replies in a fresh session for each mode. |
| Greetings and speech | Desktop and standalone startup use the same greeting logic. Disabled greetings skip context collection and generation. Overlong or obviously scripted AI lines fall back to the local greeting pool. Buddy encourages, Calm keeps an even pace and Savage uses explicit language in casual conversation. | Tested with synthetic context. Savage remains opt-in. Clear, literal confirmations take priority over banter. Check Hinglish, Hindi and English with real speakers. |
| Fullscreen | Copilot prefers the player’s visible control. The F and F11 shortcuts can proceed for an explicit fullscreen request in a recognized YouTube or VLC window. A window switch, human input, risky text or an unrelated window still pauses the action. | Tests use simulated foreground windows and input. Titles alone cannot establish which player element has focus. Verify in the browser, including the search field. [YouTube keyboard controls](https://support.google.com/youtube/answer/7631406?hl=en) |
| Power | Local shutdown and restart always queue for approval, even with optional prompts disabled. The prompt shows the countdown and asks the user to save first. Cancelling before approval removes pending power actions while retaining unrelated requests. After approval the Windows cancellation path remains available. | Mocked power calls only. Shutdown has a 20-second delay and restart has 10 seconds. Windows can force apps closed when the timeout is positive. [Microsoft shutdown reference](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/shutdown) |
| Voice selection | Neural HD already defaulted to Edge. An exhausted online chain could silently return Piper or Windows speech. Neural HD now stays online and skips starting the Windows speech worker. Hybrid retains automatic local fallback. Saved offline engines and explicit local-only requests remain available. | If all online providers fail, Neural HD users get text without speech. Settings → Voice → Test voice offers guidance. This reproduces a possible cause of the reported voice change. The friend’s installation was unavailable. |
| Pet | An old walk, dash, teleport or perch could move the pet after a drag ended. Manual input retires the older movement. A fresh primary press recovers from a missed release. A 2.5-second timeout releases a stale native carry if its updates stop. | Tested cancellation, a missed release, another pointer’s cancellation and a subsequent drop in the compiled Electron view using simulated touch and a stubbed desktop bridge. |
| Touch | Touch displays can receive the first tap without mouse hover. The Windows pet uses a scaled native input shape. The notch has a longer touch grace period. Navigation, settings and volume targets are larger on coarse pointers. | Tested hit geometry and simulated events. Electron’s window shape API is experimental. Check native touch at 100%, 125% and 150% scaling, including mixed displays. |
| Smaller laptops | Fresh desktop preferences enable Low-End PC Mode at 8 GiB or less. Existing saved choices take precedence. Bolt targets 12 rather than 20 resting frames per second and 24 rather than 32 active frames per second in this mode. Drag remains at 32. | The resting frame budget is 40% lower. This is a configured rate, not a measured CPU or RAM saving. Existing installs can enable Settings → General → Low-End PC Mode. |
| Public website | Updated English landing and download copy. Linked all seven language versions of both pages to the same application and website identities. Software metadata now points to the actual public Windows download route and help page. | Canonical URL tests and production build passed. Public downloads use the release repository. No source repository publication or search ranking claim. [Google software app guidance](https://developers.google.com/search/docs/appearance/structured-data/software-app) |

## Verification

| Check | Result |
| --- | --- |
| Python suite with isolated profiles | 1,315 passed, 1 opt-in live Defender check skipped, 2 warnings |
| Desktop | 146 tests passed, both TypeScript configurations and production build passed |
| Website | 97 general and 47 server tests passed, TypeScript and Next.js production build passed |
| Python lint | Ruff passed |
| Desktop walkthrough | Isolated Electron with a simulated account bridge and microphone denied. Completed once each for trial, manual, paid, Free and expired cases. Selected Spanish, switched through all eight UI languages and checked the final button at 768 × 550. |
| Admin mail | Sample interface at 390 and 1,360 pixels with mocked requests. Verified the switch, lapsed audience restriction, missing form block and retest after edits. No email was sent. |
| Build checks | Version consistency, Python dependencies, workshop sync, package inspection, website lint and local npm audits passed. One earlier build with outdated configuration failed inspection as intended. |
| Voice smoke | Development runtime and a temporary PyInstaller diagnostic executable each returned MPEG audio for English, Hindi and Spanish with Edge selected and alternate hosted providers disabled |

The voice diagnostic used the sidecar packaging configuration, public configuration template and a fresh temporary profile. It substituted a synthesis check for the server entry point. It verified audio generation only. It did not install a new version, test the output device or assess pronunciation. No credentials, microphone recordings or user conversations were needed.

## Faculty photo • fit for a 4–8 GB Windows laptop

| Proposal | KALKI today | Recommendation |
| --- | --- | --- |
| [openWakeWord](https://github.com/dscripka/openWakeWord#license) | The listener already handles wake phrases and likely mishearings, with optional Vosk. | Defer. The supplied pretrained models carry noncommercial terms. Evaluate a separately cleared KALKI model only if false wakes remain a measured problem. Track false wakes per hour and missed wakes by language. |
| [Whisper](https://github.com/openai/whisper#available-models-and-languages) | Voice input already supports hosted Whisper and Windows recognition. | Keep these paths. Benchmark multilingual tiny or base only as a future on-demand experiment. Published VRAM numbers do not predict Windows system memory or CPU latency. Measure Hinglish command accuracy and time to the first usable transcript. |
| [YOLO26](https://docs.ultralytics.com/models/yolo26/) | Screen assistance uses accessibility controls, OCR and shared screen context. | Skip a resident object or pose detector. Locating a named player control is a better fit for the existing UI and text tools. Prefer short change events and on-demand frames. Do not enable a camera for this. |
| [Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B) | KALKI routes between cloud models and optional local Ollama. | Reject as a bundled default. Only 3B parameters activate per token, but storing the main 35B weights at four bits takes roughly 17.5 GB before extra embeddings, cache, runtime or Windows. The photo names a family, so this comparison uses the 35B variant suggested by the browser tab. |
| [MCP](https://modelcontextprotocol.io/docs/learn/server-concepts), GitHub and Python | Existing Python dispatch, action checks and approvals already cover desktop tasks. | Keep existing tools. MCP standardizes connections. It does not establish that a requested action succeeded. Prioritize checking the result and avoiding repeated toggle actions. No new repository access is needed. |
| [SQLite FTS5](https://sqlite.org/fts5.html) or a vector database | KALKI already has SQLite, text search and semantic memory. | Keep SQLite. Measure the top five results on remembered task queries and memory use before introducing another storage service. |
| [Piper](https://github.com/OHF-Voice/piper1-gpl) | An offline engine is already available with compatible voice files. | Keep it optional. Compare pronunciation and latency per language. Review the engine and each voice model’s redistribution terms before bundling. |

## Next build acceptance plan

- Verify a paid account A → new account B → account A on the same PC, including sign-out during a save, offline recovery, names, looks, tour, plan, pet and consent settings. Test with both a reused and a fresh browser session. Check for existing account data that was saved incorrectly by prior versions before offering corrections. Use staging accounts only.
- Confirm a welcome arrives once when the browser and desktop sign in together. Test pausing, late opt-out, renewal after the feedback list is prepared, unsubscribe, bounce and ambiguous provider response with controlled addresses. Confirm the actual form URL opens anonymously.
- Have native speakers check all eight settings, setup prompts, UI labels and voice output. Record fallback text by screen and verify long translations at multiple Windows scaling factors.
- Recheck the dependency advisories on the release branch. The local PDF package is at 7.2.0 and the affected semver branch was upgraded. The earlier Pillow 13.0.0 exception remains unresolved. Recheck [Pillow releases](https://pypi.org/project/pillow/) before packaging.

1. **Installer and speech.** Test a clean install and upgrade from 2.4.6 on a separate Windows profile. Check the selected engine, first spoken greeting and output device. Disconnect and reconnect networking. Verify that Neural HD does not silently change voice, Hybrid recovers offline, and an explicitly saved offline preference survives upgrade.
2. **Copilot and controls.** Repeat ten fullscreen and exit cycles in YouTube and VLC. Check an already-fullscreen video, an active search box, a window change and interrupted input. Reject duplicate prompts or accidental typed letters. Keep real shutdown calls mocked in automation. Check expiration, cancellation and overlapping approvals.
3. **Physical laptop matrix.** On both 4 GB and 8 GB machines record cold start, five-minute idle memory for the whole process tree, CPU, first audio, and 95th-percentile drag latency. Compare the same workload against the previous build. Include browser playback and a 15-minute Copilot session. Do not advertise a hardware performance gain until measured.
4. **Touch.** Repeat 30 cycles of tap, drag, cancel, dock and pop-out per device. Include a second finger, display scaling changes and suspend/resume. Require zero stuck drags and no blocked clicks outside the pet.
5. **Public site.** After deployment check the published installer redirect, language alternates and structured data. Compare impressions and click-through for the Windows voice assistant and download pages over equal 28-day windows.
