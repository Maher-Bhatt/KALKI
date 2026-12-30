# KALKI Change History

## Maintenance after 2.5.1 (2026-12-30)

- Updated desktop packaging and website lint dependencies to tar 8.2.3 and minimatch 11.0.31 where affected. CI includes development dependencies in both npm audits.
- Updated installation, verification and support guides for Windows and the Mac and Linux betas. The [public distribution repository](https://github.com/Maher-Bhatt/kalki-releases) hosts its own documentation and artwork.
- The published installers and their checksums remain unchanged.

## 2.5.1 (2026-12-28)

- Replaced the 11 short synthetic music demos with licensed offline recordings, added source and license metadata and shipped complete attribution with the application. The two CC BY-ND Bollywood originals are bundled unchanged; cinematic orchestral instrumentals are original independent recordings, not movie soundtrack excerpts.
- Kept the six-track CC0 Study Mode queue. Music requests now prioritize exact words and a relevant offline recording, and saved starter playlists refresh their labels after an update.
- Added a version-specific 2.5.1 What's New guide for music, Notch motion, Live Copilot request matching, Shield results and livelier companions.
- Refined Notch and pet animation, strengthened Shield result reporting and fixed local music matching.
- Updated Windows PE `CompanyName` metadata to `Maher Bhatt` (`KALKI.exe`, `KALKI_Server.exe`, `KALKI_Listener.exe`), restored direct HTTPS auto-updates via `getkalki.xyz/updates`, fixed companion window bridge scoping (`activeThread.onChange`, `live.sendText`) and store startup guards for Notch and Pet overlays, and published `v2.5.1` (`KALKI-2.5.1-win-x64.exe` / `.msi`, `latest.yml`, CycloneDX SBOMs, `SHA256SUMS.txt`) alongside `v2.5.1-preview` macOS (`arm64` / `x64` DMGs) and Linux (`amd64` DEB / `x86_64` AppImage) beta builds and validated Store `2.5.1.0` `KALKI.msix` (`16/16` checks passed).
- Automated checks passed: full Python `pytest` suite and `ruff`, `156` desktop tests, 5-window Electron companion bridge verification (`notch`, `pet`, `pointer`, `glitch`, `auth`), `171` web tests and 62-page SEO build, Windows clean install and `2.4.6 → 2.5.1` upgrade tests, and native macOS 15 / Ubuntu 22.04 launch checks; an opt-in Windows Defender integration test remains skipped and Store Partner Center submission + physical hardware sign-off remain manual.

## 2.5.0 (2026-12-26)

- **24 December integration candidate.** Browser sign-in confirms an existing account and ignores cancelled or stale callbacks. Setup follows the signed-in profile. Cached Ultra theme access expires independently of purchases. Copilot handles microphone loss and screen lock. OCR uses the same image as Vision. Both website players use the new 26-second reel with sound on play. The seven localized sites use absolute language alternatives.

- **Notch & Overlay Remake (`desktop/src/main/{notchBoundsLogic,petDragLogic,overlayControllers}.ts`, `desktop/src/renderer/src/notch/{notchFsm,NotchWindow,NotchViews,NotchTilesDeck}.tsx`):** Replaced fragile pointer hooks with top-edge `GetCursorPos` hover dwell + deterministic FSM (`closed|opening|open|pinned|closing`), DPI-safe bounds clamping, reliable pet drag release, and clickable notch controls.
- **Alerts Clear-All & Cross-Surface Sync (`app/{scheduler_mod,oversight,routes_ecosystem,local_commands}.py`, `NotificationsPopover.tsx`, `AlertsPage.tsx`, `NotchViews.tsx`):** Added one-click Read All, Clear All, scoped Clear/Purge, live bell badge sync, and voice commands across backend alerts and all desktop surfaces.
- **Ultra Free Marketplace Themes (`web/lib/{marketplace,billing/core}.ts`, `web/app/api/marketplace/*`, `desktop/src/main/{themes,ipcHandlers}.ts`, `desktop/src/renderer/src/components/settings/ThemesTab.tsx`):** Dynamically unlocked all 71 live Marketplace themes free for Ultra accounts while keeping `35%` Ultra discounts on Pets, Outfits, and Bundles and syncing entitlements cleanly across web and desktop.
- **First-100 Founders Live Counter, `copilotKey` (`F8`), & Startup Welcome Pass (`web/lib/billing/founders.ts`, `web/app/api/founders/stats/route.ts`, `AuthWindow.tsx`, `OnboardingPage.tsx`, `boot-hint.js`):** Added DB-backed First-100 Founders Circle live availability (`available: boolean`), 3-day Ultra trial welcome pass in Auth and Onboarding, `copilotKey` (`F8`) shortcut configuration across Settings & Onboarding in all 8 onboarding locales, and theme/glass-matched `#boot` startup polish.
- **Continuous Screen-Seeing KALKI Live Copilot (`app/{live_session,tool_policy,uia_map,ocr_native,vision,quick_actions,screen_guide}.py`, `liveEngine.ts`, `Home.tsx`, `NotchViews.tsx`):** Overhauled bidirectional Gemini 3.8 Live Copilot with default `screen: true` + AudioWorklet AEC playback gating, `setContentProtection(true)` overlay exclusion, `setupComplete` handshake gating, session-scoped tool taint, STA-thread WinRT UIA + cached OCR + expanded desktop actions (`open_app`), humorous human conversational persona (`"what next?"` continuous loop until stopped), and Live HUD controls on Home and Notch.
- **Email Receipts, Preferences & Release Announcements (`web/lib/email*`, `/unsubscribe`, `/admin/email`):** Transactional Razorpay payment PDF receipts and billing lifecycle mails with Neon idempotency dedupe, HMAC-signed 1-click RFC 8058 unsubscribe preferences, Resend bounce/complaint webhook handling, Admin batch email campaigns separated by Review vs. Marketing audience, automated release highlights, and a 3-day desktop in-app review prompt.
- **Free-Plan Hosted English Voice & Launch Sign-In Gate (`web/lib/hostedSpeech.ts`, `web/lib/billing/core.ts`, `desktop/src/main/index.ts`, `app/tts_service.py`):** Unlocked `/api/desktop/ai/tts` for Free accounts within daily usage limits, kept mandatory launch sign-in gating and neural TTS fallbacks, and locked Electron security fuses.

## 2.4.6 (2026-12-16)

- **Mandatory Launch Sign-In Gate (`desktop/src/main/{index,accountLifecycle,account}.ts`, `AuthWindow.tsx`):** Awaited `initAccount()` and cold-launch `kalki://` deep links before entering the app so fresh Microsoft Store and desktop installs open directly to Google, Microsoft, GitHub, or Email sign-in (with automatic 3-day Ultra trial) instead of bypassing authentication into an offline local profile; guarded tray actions, second-instance focus, and hold-to-talk while signed out.
- **Restored Expressive Neural HD & Cloud TTS Fallback (`desktop/src/main/ipcHandlers.ts`, `app/tts_service.py`, `app/kalki_setup_wizard.py`):** Switched `kalki:voice:speak` to `localOnly = false` so spoken replies no longer downgrade to offline Windows SAPI, configured `certifi.where()` CA paths in frozen PyInstaller builds for `edge_tts`/`aiohttp`, added `cloud_ai.speak_bytes` online neural fallback ahead of Windows SAPI, and defaulted headless setup to `edge` (`en-US-AndrewNeural`).
- **Free-Account Hosted English Voice (`getkalki.xyz`):** Unlocked `/api/desktop/ai/tts` for Free accounts alongside Pro/Ultra (`web/lib/hostedSpeech.ts`), raised the Free daily cloud budget cap (`$0.0075 -> $0.05/day`), and updated plan/FAQ copy across all 7 website locales (`b6c8fe3`).
- **Published Windows Installers & Store Submission (`v2.4.6`):** Released `KALKI-2.4.6-win-x64.exe`, `.msi`, reference `.msix` (`2.4.6.0`), `latest.yml`, and `SHA256SUMS.txt` on GitHub Releases (`Latest`), and generated validated Microsoft Partner Center `KALKI.msix` (`16/16` checks passed, `0` warnings).

## 2.4.5 (2026-12-15)

- **Offline Windows SAPI voice fix (`app/tts_service.py`):** Fixed offline Windows SAPI speech speaking raw `<speak>`/`<prosody>` XML tags aloud before `"Internet connection lost."` (caused by combining `SVSFIsNotXML | SVSFIsXML` flags in `SpVoice.Speak`), switched to clean SAPI5 `<pitch>` XML (`SVSFIsXML = 8` only) with markup stripping in `clean_for_speech()`, and fast network-down failback when Edge Neural cannot resolve DNS.
- **Cloud AI resilience & large tool turns (`app/` + `web/lib/cloudAi.ts`):** Improved standby credential handling and rate-limit cooldown recovery in `app/llm_providers.py`, `app/cloud_ai.py`, `app/chat_engine.py`, and `web/lib/cloudAi.ts`, while preserving multi-step tool call groups and UTF-16 history limits on large tool responses.
- **Storefront localization, Notch showcase & Install guides (`getkalki.xyz`):** Unified the 7-locale storefronts (`EN`, `HI`, `ES`, `DE`, `FR`, `JA`, `NL`) with localized `/marketplace`, `/features`, `/pricing`, `/download`, `/faq`, Windows Notch showcase, expanded member navigation, and Upgrade flow.
- **Billing trial accuracy & live Razorpay one-time capture reconciliation (`web/lib/adminMetrics.ts`, `marketplaceDb.ts`):** Separated active free `Trial` accounts cleanly from `Paid` / `Cancelling` users in `/admin/users` and Overview KPIs, and synced captured Razorpay one-time Marketplace purchases and PDF receipts automatically from Razorpay Orders/Payments APIs.
- **Packaging & CI reliability (`desktop/electron-builder.yml`, `tests/test_cloud_resilience.py`):** Configured `npmRebuild: false` for prebuilt N-API native addons (`uiohook-napi`, `koffi`) so GitHub Actions Windows release packaging succeeds reliably alongside local builds.

## 2.4.4 (2026-12-14)

- **Light-theme Notch visibility, sliders & viewport clamping:** Replaced hardcoded white text (`text-white/50`) in `AppScenes.tsx` with `var(--n-mut)` and added light-theme `.scene-name` and `--n-pill` / `--n-shadow-*` overrides in `notch.css` so light themes like `Kyoto Blossom Glass` stay crisp; added unified high-contrast range slider styles across Dark & Light themes (`styles.css` + visible `.notch-seek` thumb); clamped `WhatsNew` / `AppTourInvite` cards inside narrow viewports and upgraded light-theme contrast in `Shell.tsx`, `NotificationsPopover.tsx`, and `PetRoster.tsx`.
- **Marketplace purchases in `/admin` & customer PDF receipts:** Integrated paid, refunded, and Clerk-recorded Marketplace theme/pet/outfit/bundle orders across `web/lib/marketplaceDb.ts`, `adminMetrics.ts`, `/admin` Overview (`Latest payments` + 30d/all-time revenue), and `/admin/payments`; added full HTML View & PDF receipts (`Lifetime unlock`) across `/account/invoices`, `/account/receipts/[id]`, `/admin/payments/[id]`, and `/api/{account,admin}/receipts/[id]/pdf`.

## 2.4.3 (2026-12-14)

- **Expressive Neural HD & Hybrid audio restored:** Re-enabled `edge-tts` (`TTS_PROVIDER = "edge"` default) and `hybrid` alongside Groq, ElevenLabs, OpenAI, and offline Piper/Windows SAPI fallback in `app/tts_service.py`, `app/server.py`, `app/settings_schema.py`, `tools/build_sidecar.py`, and `VoiceTab.tsx` — ensuring online Neural HD emotion/anger prosody runs first instead of dropping directly to offline Windows voice.
- **Clean Settings > General Appearance & Wallpaper-Engine workflow:** Removed the 71-theme Marketplace store grid and 26-pet dump from `Settings > General`, keeping `Palettes & scenes` and downloaded `My Library` cleanly in Settings with direct links to `getkalki.xyz/marketplace` + `Sync Purchases` / `Custom Wallpaper` / `Import Pack`. Also updated `Settings > Companion` count to `26` companions.

## 2.4.2 (2026-12-14)

- **Voices, emotions & uncapped Savage TTS:** Restored `edge-tts` Neural HD (`TTS_PROVIDER="edge"`) alongside `hybrid`, `piper`, `sapi`, `groq`, `elevenlabs`, and `openai`; added the `TTS_EMOTIONS` expressiveness toggle and SAPI SSML rate/pitch/anger prosody in `app/tts_service.py`; unlocked all `7` voices and per-language neural voice pickers across all plans; raised AI `maxOutputTokens` (`4096`) and removed arbitrary spoken-word/char cutoffs via chunked WAV/MP3 concatenation and dynamic playback watchdogs.
- **Hardware & sidecar reliability:** Added COM `CoInitialize`/`CoUninitialize` lifecycle guards and frozen `comtypes.client.gen_dir` isolation in `app/pc_hardware.py`, `app/browser_url.py`, and `app/tts_service.py`; fixed WinRT executor timeout cleanup in `app/media_mod.py`; hardened `/api/system/telemetry`, `/api/system/capabilities`, `app/power.py`, and elevated process-kill diagnostics; included required `pywin32` hidden imports in `tools/build_sidecar.py`.
- **Automatic screen-time & non-billing analytics:** Enabled `SCREEN_TIME_ENABLED = True` by default, improved active-window capture, added `hourly`, `idle_seconds`, and `context_switches` tracking in `app/analytics_mod.py`, upgraded `AnalyticsPage.tsx` with period filtering, 10-category stacked trends, and a 24h peak heatmap, and removed end-user AI token billing/cost estimates from consumer views.
- **Home/Chat split & defensive Cyber Toolkit / Shield:** Separated `Home` from `Chat`, upgraded Shield live sweep, Windows Defender signature checks, and file picker triage in `app/antivirus.py` + `ProtectionPanel.tsx`, and restored full DNS/TLS/dorks/port-preset cybersecurity auditing (`Domain Audit & Ports` / CVE lookup in `CyberToolkitPanel.tsx` gated behind `SECURITY_LABS_ENABLED` and verified targets).
- **Wallpaper-Engine Live Theme Workshop & Collectible Companions:** Expanded the shared desktop/web catalog (`tools/sync-workshop.mjs`) to `15` free built-in palettes, `71` live animated shader themes (`14` free starter packs across `24` live presets), `12` illustrated scenes, `26` collectible marketplace companions with individualized idle gestures (`Mira`, `Morel`, `Pip`, `Ori`, and more alongside `Bolt` and plan pets), `2` outfits, and `5` bundles (`104` total catalog SKUs), paired with Razorpay order verification, webhook reconciliation, and `kalki://` desktop pack install & entitlement sync.
- **Website & admin hardening (`web/`):** Bundled local workshop artwork with paginated Marketplace rendering (`12` cards/page), added verified-account checks ahead of admin access, masked overview contact fields, CSV formula escaping, private no-store admin headers, and Next 16 CI `next typegen` cleanly verified across all `7` supported locales.

## 2.4.1 (2026-12-06)

- **Faster engine startup & reliable cold start:** Lazy-loaded telemetry SDKs, avoided double-importing `server.py` under FastAPI, deferred optional startup services behind the HTTP listener, and kept Electron waiting patiently (up to 4 minutes with late-start recovery) when Windows Defender scans a newly installed build.
- **Smooth onboarding & alerts popover:** Onboarding queues setup answers while the engine boots instead of failing, and the alerts bell popover renders in a body portal so the sidebar's frosted glass never clips it.
- **Pixel billing & receipts (`web/`):** Redesigned downloadable PDF receipts and web receipt/invoice views in the near-black `#09090b` + orange `#f97316` stepped pixel card theme (`pixelFont.ts`, `ReceiptDocument.tsx`, `/account/invoices`), and resolved real customer name and plan on admin receipts.

## 2.4.0 (2026-12-06)

- **Music by app:** say "play X on YouTube, Spotify or Apple Music" and KALKI uses that app instead of its own player.
- **A full app tour:** KALKI and your pet walk new users through every page, out loud; replay it from Settings.
- **Better updates:** release notes, a download bar, one notification when an update is ready, and a "what's new" card after it installs.
- **Plan reminders:** a heads-up 3 days and 1 day before a plan ends, on the day, and if a payment fails (never for a plan that renews).
- **Website scanner:** "scan <domain>" checks 41 sensitive files, cookies, HSTS and CSP quality, CORS, outdated libraries and more, and gives an A+ to F grade with what to fix first.
- **Deep scan and attack-surface brief:** the same graded reports, library versions read from loaded scripts, public source maps, SPF and DMARC weaknesses.
- **Link safety check:** catches fake brand names, follows short links, flags brand-new domains and login forms that send your password elsewhere.
- **Savage mode:** swears when you escalate (no slurs, threats or self-harm). Replies vary more and stop repeating the same openings.
- **One English:** the language list has one English (plus Hindi, Spanish, French, German, Japanese).
- **Notch and pet:** they recover on their own if they stop taking clicks, after sleep or a display change; a pet can no longer freeze mid-drag. The notch takes clicks ahead of an overlapping pet and works with the companion off.
- **Headsets:** hold-to-talk releases the mic as soon as you stop, and replies release the speaker when they end.
- **Sign-in from the Store version:** the browser can now hand the sign-in back to KALKI (the Store package never registered `kalki://`). A sign-in also survives KALKI restarting before you finish in the browser.
- **Routines don't repeat:** starting a routine that's already on says so instead of opening its apps again; say "restart <routine>" (or click Run twice) to run it anyway. Apps that are already open aren't opened a second time.
- **Notch buttons:** buttons near the edges work while the notch is still opening, and the notch no longer folds away under the cursor.
- **Smoother animations:** the notch opens without blurring its whole panel, and springs settle with less wobble.

## 2.3.1 (2026-12-05)

- Fixed notch hit-testing when the companion is disabled, when the notch is transparent in hover mode, and when a companion overlaps the notch.
- Hold-to-talk releases the microphone as soon as recording ends. Spoken replies release the audio output when they finish or are stopped, improving handoff to phones on multipoint headsets.

## 2.3.0 (2026-12-05)

**Pets, Scenes & Notch**
- **Pet Outfits (`desktop/src/shared/pets.ts`, `Bolt.tsx`, `PetRoster.tsx`):** Hoodies in 7 colours, goggles, a watch and sneakers for every species, saved per pet (`PetProfile.outfit`; older pets get a species default).
- **Pop Out From the Notch (`desktop/src/main/{index,petDragLogic}.ts`):** A pull that is released before leaving the dock zone now pops the pet out instead of re-docking it (`dropAction`).
- **Scenes & Theme Picker (`SceneBackdrop.tsx`, `Settings.tsx`, `styles.css`):** Northern Lights, Deep Space and Sakura Dusk redrawn; shared bloom/vignette/grain finish; live preview cards for scenes and palettes.
- **Scene Notch (`NotchWindow.tsx`, `notch.css`):** The active scene plays behind frosted notch tiles (off in low-end mode).

**Website, Billing & Admin (`web/`)**
- **Invoices & PDF Receipts:** `/account/invoices`, numbered receipts (`kalki_receipts` in Neon), a dependency-free PDF writer, and customer and admin PDF downloads. Receipts are not GST tax invoices.
- **Admin Graphs:** line, share and ranked-bar charts across the overview, users, payments and bug reports.
- **Microsoft Store link and site redesign** (golden-hour palette, motion, live scene art).

## 2.2.0 (2026-12-05)

- **Faster speech, themes for every plan, notch colours, Smart App Control crash fix.** See the 2.2 entry in `docs/HANDBOOK.md`.

## 2.1.0 (2026-12-05)

**Animal Companions, System Themes, Dark Palettes & Illustrated Scenes**
- **Multiple Animal Pets (`desktop/src/shared/pets.ts`, `Bolt.tsx`, `PetRoster.tsx`):** Added **Bolt** (Free), **Cat** & **Dog** (Pro — 3 pets), and **Fox**, **Bunny** & **Panda** (Ultra — 6 pets) drawn procedurally on the shared rig with CSS tail wags and server-enforced plan entitlements (`FEATURES.pets`).
- **System Mode, Pro/Ultra Dark Palettes & Illustrated Scenes (`desktop/src/shared/theme.ts`, `SceneBackdrop.tsx`, `OnboardingPage.tsx`):** Added live Windows Light/Dark **System** theme tracking, **Graphite / Midnight / Forest** (Pro) and **True Black OLED / Aurora** (Ultra) dark palettes, frosted-glass SVG scenes (**Campfire Night**, **Neon Drive**, **Northern Lights**, **Deep Space**, **Sakura Dusk**), and onboarding appearance selection.

**Searchable Settings, Planner Capture, Motion & v1 Cleanup**
- **Redesigned Searchable Settings & Planner Quick Capture (`Settings.tsx`, `PlannerPage.tsx`):** Added Settings left category rail and instant cross-setting search, plus unified quick capture on **Planner Today**.
- **Motion System, Notch & Fullscreen Polish (`motion.ts`, `styles.css`, `fullscreen.ts`, `fcb7b20`):** Added `--dur-*`/`--ease-*` animation tokens, full reduced-motion collapse, 2 s Notch media pill auto-shrink, smarter overlay-ignoring fullscreen detection, and removed the legacy v1 browser UI.

**Account Dashboard, Billing Ledger, Emails & Admin (`web/`)**
- **Full `getkalki.xyz` Portal & Billing Hardening (`web/app/{account,admin}/`, `web/lib/{billing/ledger,email,adminMetrics}.ts`):** Added customer account dashboard with Razorpay invoice history and printable receipts, two-step subscription cancel, 24-hour refund policy, idempotent billing ledger locks (`KSEC-08`), optional Resend payment/cancellation receipt emails, `/admin` dashboard, and generated `v2.1` marketing visuals (`marketing/version-2.1/`).

## 2.0.0 (2026-12-05)

**Subscriptions, Country Pricing & Legal Pages (`web/`, `PlanPage.tsx`)**
- **Free, Pro & Ultra Tiers with Razorpay (`web/lib/{plans.ts,billing/core.ts,billing/razorpay.ts}`, `web/app/api/billing/*`, `web/app/upgrade/`):** Added server-enforced Free (`40` msgs / `20` voice turns/day), Pro (`₹299/mo` or `$6.99/mo`; `400` / `200` + Screen understanding, Research mode, cross-PC chat & memory sync, premium voices), and Ultra (`₹799/mo` or `$24.99/mo`; `1,500` / `800` + priority models) plans billed via Razorpay Checkout & verified webhooks in INR (India) or USD elsewhere, with strict Clerk `privateMetadata.kalkiBilling` trust isolation, grace/cancel/halt lifecycle handling, simplified key-free Cloud AI settings, and published Privacy, Terms, Refunds, Delivery & Contact legal pages (`web/app/(legal)/`).

**Golden-Hour Design System, Notch Widgets & `~0.85%` Idle CPU**
- **Golden-Hour UI & Guides (`styles.css`, `notch.css`, `Settings.tsx`, `FixButton.tsx`):** Unified golden-hour surface tokens, working accent color picker, clickable error recovery buttons (`FixButton`), first-minute interactive tour after onboarding, and `petlab` Notch/Main window previews (`desktop/petlab/`).
- **Compact Notch, Fullscreen Auto-Hide & App Scenes (`NotchWindow.tsx`, `deckLayout.ts`, `appScene.ts`, `fullscreen.ts`, `foreground.ts`):** Cut idle Notch CPU to `~0.85%`, packed deck tiles tightly without clipping, stepped overlays aside automatically during fullscreen games/movies/presentations, and added original color-matched scenes for active apps and browser cinema tabs.
- **Clipboard History, File Shelf, Quick Toggles & Voice Timers (`clipLogic.ts`, `clipHistory.ts`, `shelfLogic.ts`, `fileShelf.ts`, `app/timers.py`):** Added 10-entry clipboard history drawer, drag-and-drop file shelf, inline volume/brightness/connectivity toggles, and voice timers & live countdowns shown in the Notch pill.

**Music Studio, Beat-Synced Bolt & Multilingual Natural Voice**
- **Live Beat Dance, Lyrics, Seek & Playlists (`app/beat.py`, `app/lyrics.py`, `app/music_lists.py`, `MusicPage.tsx`, `Bolt.tsx`):** Added real-audio beat detection driving Notch equalizer bars and Bolt dancing, LRCLIB synced lyrics, SMTC seek bar + per-app volume scroll, liked songs, voice-managed playlists, `"what was that song?"` recall, queue view, similar-song picks, and prevented `"auto"` playback from unexpectedly launching Apple Music.
- **Natural Commands, Power Control, Undo & Memory Provenance (`app/power.py`, `app/command_normalize.py`, `app/undo.py`, `app/screen_log.py`, `petDragLogic.ts`):** Added English/Hinglish/Hindi natural music, volume & OS power command routing (`System32\shutdown.exe` countdowns + `"cancel the shutdown"` + lock/sleep), undoable actions stack, transparent Screen Capture Log, editable Memories with learned source attribution, resolved Store app names in Screen Time, fixed Bolt pull-out drag persistence, and made `"Welcome back"` roast opt-in by default.

## 2.0.0-beta.13 (2026-12-04)

**Bolt Companion Overhaul**
- **Bolt 2D Robot Companion (`desktop/src/renderer/src/pet/Bolt.tsx`, `PetWindow.tsx`, `Mascot.tsx`, `desktop/petlab/`):** Replaced all legacy cat assets (`kalki_cat.glb`, `riff.glb`, sprite atlas, generators) and removed `three.js` with **Bolt**, an original flat 2D procedural robot companion featuring 44 animated poses, music-reactive dancing, idle corner naps, portal transitions, dock-into-Notch / pull-out undock carry fixes (`1d19139`), playful poke anger reactions, and a dedicated `npm --prefix desktop run petlab` previewer.

**Native Per-Language Voices, Multi-Engine Speech & Natural Power Approvals**
- **Per-Language Native Voice Picker & Script Routing (`app/locale_voices.py`, `app/server.py`, `Settings.tsx`):** Added native free Edge Neural voice catalogs for every supported language (`en-IN`, `en-GB`, `hi-IN`, `hi-Latn`, `es`, `fr`, `de`, `ja`, `nl`), remembered per language in `locale_voices.json` and exposed via a **Voice for &lt;language&gt;** selector in **Settings → Voice** (`cde395d`). Added script-aware routing (`zh`, `ar`, `bn`, `gu`, `ta`, `te`, `kn`, `ml`, `ko`, `ru`, kana-precedence `ja`, Devanagari `hi-IN`), English-Latin-only Groq/SAPI fallback guards, and accurate `_tts_cache()` provider provenance.
- **Opt-in Cloud & Local Offline Neural Speech (`app/speech_providers.py`, `app/piper_speech.py`, `app/requirements-piper.txt`, `tools/build_sidecar.py`):** Added direct HTTPS adapters for ElevenLabs (`eleven_multilingual_v2` / George) and OpenAI (`gpt-4o-mini-tts` / Marin) with zero silent third-party fallbacks, plus optional local no-key **Piper** WAV synthesis (`app/piper_speech.py`) and sidecar `HIDDEN_IMPORTS` packaging fixes.
- **Natural Power Approval & Cancel Commands (`app/approvals.py`, `tests/test_approvals_natural.py`):** Pending shutdown, restart, and sleep actions now respond to natural confirmations (`"yes"`, `"ok"`, `"haan kar do"`, `"हाँ"`) and denials, and `"cancel the shutdown"` executes `shutdown /a`.

**Reliability, Security, Telemetry & Packaging Hardening**
- **Notch Golden-Hour Motion & DPI Hit-Testing (`desktop/src/main/{index,overlayHitTest}.ts`, `bridge.ts`, `NotchWindow.tsx`, `notch.css`):** Added `overlayContains()` CSS-to-DIP zoom scaling, immediate `updateOverlayHit()` IPC updates, Notch recreate hit-state reset, click-through `mousemove` sampling, golden-hour amber sheen, staggered tile reveals, and reduced-motion / low-end rules.
- **Antivirus Honesty, Telemetry Fixes & Sidecar COM Fix (`app/antivirus.py`, `app/hardware_detect.py`, `SystemPage.tsx`, `Shell.tsx`):** Eliminated Python 3.13 COM/WMI import teardown access violations by deferring `hardware_detect` out of `config.py` imports and running `gc.collect()` before `CoUninitialize()`; fixed Wi-Fi status crashes, CPU 0% reading, System page capabilities, and truthful Cloud status; prevented incomplete Defender/directory scans from reporting `"clean": True`; required explicit threat-name evidence on Defender Exit 2; and protected missing quarantine payloads during restore.
- **v2 Electron MSIX Pipeline (`microsoft_store/build_msix.ps1`, `microsoft_store/scripts/package.ps1`, `desktop/src/main/updater.ts`):** Updated MSIX packaging to bundle the real v2 Electron + FastAPI sidecar layout (`2.0.0.13`) with root `store_build.txt` auto-update isolation, alongside updated NSIS `.exe` / `.msi` installers and locked Electron security fuses.

## 2.0.0-beta.12 (2026-12-03)

**Music Studio, Shorts-Free YouTube & Offline Library**
- **Shorts-Free Verified YouTube Music (`app/yt_resolver.py`, `app/commands_media.py`, `app/orchestrator.py`):** Replaced raw HTML regex scraping with `&sp=EgIQAQ%3D%3D` + `ytInitialData` JSON traversal (`yt_dlp` fallback) rejecting `/shorts/`, `reelWatchEndpoint`, `< 75s` clips, live `.m3u8` mismatches, and non-music spam; unified `"play some music on youtube"` and generic music queries without corrupting artist names like `"coldplay"`.
- **Music Taste Memory & Offline Hindi/International Studio (`app/music_taste.py`, `app/music_library.py`, `app/assets/music/`, `MusicPage.tsx`, `PersistentMusicPlayer.tsx`):** Added SQLite Migration `9` (`music_history`, `music_taste_profile`) learning plays/skips/completions/likes alongside semantic memory, playlists, external WinRT playback (`MUSIC_HISTORY_ENABLED`), and time/locale context; bundled `8` offline stereo MP3 starter tracks across `International` & `Hindi/Indian` categories with HTTP `206` range streaming, region/offline filters, `"For You"` picks, and like/dislike controls.

**Multilingual Savage Mode, Human Communication & Neural Voice**
- **Unfiltered Hindi/Multilingual Badass Pro Max (`app/mood.py`, `app/persona.py`, `app/server.py`, `web/lib/cloudAi.ts`):** Expanded Hindi/Hinglish oblique stems/phrases & Devanagari boundaries (`mood.py`), distinguished bug-venting from direct assistant abuse, prevented PC lockouts during explicit Savage sparring & recursive `ask_ai_stream` retries, and added non-hate/non-harm permissive Gemini `safety_settings`.
- **Natural Dialogue, Contextual Greetings & Smoother Voice (`app/commands_chat.py`, `app/api_app.py`, `voiceEngine.ts`, `speech.ts`, `sidecar.ts`):** Removed bot clichés (`"Happy to help."`) & dangling empty `OWNER_TITLE` commas (`", ."`), persisted non-repeating localized greetings with context weaving, fixed premature `_briefing.mark_spoken()` consumption, forwarded `/ws/voice` tool frames, enabled local hybrid memory recall in voice mode, removed mid-sentence comma splitting, and added natural `150ms` inter-sentence pauses & gentler dynamics.

**Focus DND, Upgraded Notch, Email Alerts, Screen Time, Security & 7-Tab Settings**
- **True Focus Mode & Dynamic Notch (`app/focus.py`, `desktop/src/main/index.ts`, `NotchWindow.tsx`, `notch.css`, `Home.tsx`):** Added Pause/Resume/`+5m` Extend/Pomodoro cycles, distraction nudges & alert deferral digest, crash-safe reversible Windows 11 DND registry control (`NOC_GLOBAL_SETTING_TOASTS_ENABLED`), drift-free `endsAt` countdowns + resting Notch countdown pill & SVG progress ring, `.notch-clip` masking, GPU `scaleY` waveform states, dynamic `notchWatch` bounds, deduplicated `<Riff3D>`, and complete `lowEndMode` suppression.
- **Email Alerts, Screen Time & Rich Analytics (`app/mail.py`, `app/integrations_hub.py`, `app/oversight.py`, `app/analytics_mod.py`, `AlertsPage.tsx`, `IntegrationsPage.tsx`, `AnalyticsPage.tsx`, `NotificationsPopover.tsx`):** Fixed IMAP `"ok": True` & OAuth inbox parity, added persistent UID tracking + marketing noise filter + VIP senders + `?hidden=` desktop toast syncing + `unreadAlertsCount` isolation + inline alert preview in the Notification popover + `'email'` alert filter, and surfaced tracked `core.productivity` Screen Time, Focus depth charts, AI token/cost/latency, and Voice telemetry.
- **System Security, Daily-Life Surfaces & 7-Tab Settings (`app/antivirus.py`, `app/shield_monitors.py`, `app/vault.py`, `app/core/meeting_mode.py`, `SystemPage.tsx`, `PlannerPage.tsx`, `SearchPalette.tsx`, `Settings.tsx`):** Fixed `/api/clipboard_response`, per-folder quick-scan caps + macro/LOLBin detection & `LinkGuard` `webscan` checks; surfaced Threat Shields, Quarantine Vault, Defender posture, Wi-Fi Nearby/Password Audit, Site/SSL Watchdog, DPAPI Vault (`/api/vault/list`), Cyber Toolkit, Today Smart Digest, Meeting Recorder (`llama-3.3-70b-versatile`), WhatsApp/Media tools, and reorganized `Settings.tsx` cleanly into 7 domain tabs exposing `100+` settings including `DISK_LOW_GB` and `.zip` profile backup/restore.

## 2.0.0-beta.11 (2026-12-03)

**Voice & Notch Fixes**
- **Fixed Microphone Capture Deadlock (`voiceEngine.ts`, `pcmUtils.ts`, `main/index.ts`):** Fixed `startListening()` setting `phase = 'listening'` before `startMicCapture()` checked `state.phase === 'listening'`, which prevented the microphone from ever opening on Mouse 5 holds; guarded strictly on live hardware capture state (`capturing || captureOpening`), added `ScriptProcessorNode` automatic fallback if `AudioWorklet` fails, added `peakChunkRms()` so brief utterances in long holds or quiet laptop mics transcribe cleanly, strengthened `setPermissionCheckHandler` for worklets, and fixed cold-cancel race cleanup.
- **Upgraded Music Notch Animations (`NotchWindow.tsx`, `notch.css`):** Added spinning vinyl album-cover disc + source-colored glow ring + center spindle, flowing bottom aurora rim shimmer, 6-bar GPU-composited (`scaleY`) equalizer (including YouTube Music & Apple Music & Spotify themes), smooth track-change transition, and live wave bar inside the expanded Music tile.

## 2.0.0-beta.10 (2026-12-03)

**Core Fixes**
- **Mouse 5 Push-to-Talk & Mic Pipeline (`desktop/`):** Fixed `interrupt(clearWant=false)` canceling active Mouse 5 holds in `voiceEngine.ts`, extracted 16 kHz PCM/WAV resampling into `pcmUtils.ts`, added muted sink keepalive, default-mic fallback, `probeMicrophone()`, `koffi` Win32 `GetAsyncKeyState` 25ms fallback poll, UIPI elevation check, `voice.diag()`, and Settings **Live Mic & Hook Diagnostics**.
- **WinRT Media & Source-Aware Notch (`app/media_mod.py`, `desktop/`):** Bundled `winrt-Windows.*` packages into the PyInstaller sidecar, replaced the COM/asyncio deadlock with a single-worker `ThreadPoolExecutor` + `asyncio.run`, added `_select_best_session()` and source classification (`Apple Music`, `Spotify`, `YouTube`, `Cinema`), and styled `.notch-stage` with dynamic `openHeight`.
- **Hardware, Radios & Display (`app/hardware_detect.py`, `app/antivirus.py`, `SystemPage.tsx`):** Added worker-thread COM init/uninit (`CPU`, `GPU`, display metrics), WMI + `dxva2.dll` DDC/CI display brightness controls, WinRT Bluetooth radio toggle (`/api/system/bluetooth`), `/api/system/{capabilities,power}`, and explicit antivirus `protection_state`.
- **Desktop Cat Companion (`Mascot.tsx`, `kalki_cat.glb`, `Riff3D.tsx`):** Replaced remaining Pearl-White Sentinel Robot artwork, wireframe, copy, and `kalki_sentinel.glb` with the Midnight-Obsidian & Warm-Amber Desktop Cat (`kalki_cat.glb`, 8-pose sprite atlas, Three.js `riff.glb`).

**Audit & Reliability Improvements**
- **Routines & Schedules (`app/db.py`, `app/scheduler_mod.py`, `RoutinesPage.tsx`):** Added SQLite migration `8` (`last_run_key`, `routine_schedule_claims`), strict schedule format and prefix rejection (`400`), atomic occurrence claims preventing same-minute/DST duplicate runs, connected `manual` (`/api/routines/schedules/run`), `voice`, and `app_open` triggers, and surfaced DB errors cleanly (`500`).
- **Memory, Sync & Web (`app/semantic_memory.py`, `desktop/src/main/{sync,account}.ts`, `web/`):** Ordered SQLite updates before RAM mutation, per-account `sync-mem-owners.json` isolation, offline `pendingProfilePatch` queue, UI error/Retry states, single-use desktop auth `redeemedCodes`, UTC quota upserts, `20s` SSE idle timeout, and `503` decrypt-failure protection preventing false delete flags.

## 2.0.0-beta.1 – 2.0.0-beta.9 (2026-11-30 – 2026-12-03)

- **Electron 45 + FastAPI Workstation:** Replaced PyWebView with an Electron 45 + React 19 + Vite 8 + Tailwind 4 Obsidian & Ember workstation backed by FastAPI + Uvicorn (`api_app.py`) and WebSocket `/ws/events` hub.
- **KALKI Account & Cloud AI (`web/`, `getkalki.xyz`):** Added Clerk authentication (`kalki://` handoff), Neon Postgres E2EE chat/memory sync, hosted `kalki-cloud` inference failover with daily quotas, and closed-beta bug reporting with redacted diagnostics.
- **12-Tile Dynamic Island Notch & Companion:** Built top-edge smoked-glass Notch (`12` customizable tiles, Focus timer, Now Playing, Next Up, This PC), hybrid RRF semantic memory, LM Studio & ComfyUI support, Electronic DSP voice synthesis, opt-in Rage Lock safety controls, and signed/fused Windows NSIS `.exe` + `.msi` packaging.

---

## Archive: 1.6.0-dev & 1.5.0 Legacy History

**New (1.6.0-dev)**
- **Deep research with citations.** "Research <topic>" in Ask plans several web searches, reads the best page from each of several sites (public addresses only) plus matching notes, and writes an answer where every claim cites a numbered source. KALKI builds the source list itself, so the links are always the pages it read; progress shows while it works. Page text is passed to the AI as untrusted evidence, never as instructions.
- **Installable skills** in the open Agent Skills format (a folder with a SKILL.md). Add one from a GitHub link or by pasting it; you see the whole skill and a plain list of anything risky first, and skills that try to override KALKI are refused. Only written instructions are used: a skill's scripts are never run, and approvals still apply. Matching skills are added to a request automatically; turn each on or off in Settings → Skills. Three come built in: trip planner, email writer, study buddy.
- **KALKI learns from you.** Thumbs up or down on any reply (with an optional note). Every five ratings KALKI turns them into short lessons it follows from then on; read, edit, add or delete them in Settings → Learning. Lessons about approvals, secrets or safety are discarded.
- **Benchmarks and smarter Auto.** Settings → Learning tests every AI you've set up on eight everyday KALKI tasks (times, Hinglish, JSON, dates, short answers, following a format, refusing something harmful), graded automatically and timed. With Auto selected, KALKI then prefers the best-scoring AI for hard questions and the fastest good one for quick chats, and skips an AI that keeps failing.
- **Hands-free "Hey KALKI".** A new wake check knows how speech services mishear the name and confirms doubtful matches with Groq Whisper: in testing, 25 of 25 wake phrases caught and 0 of 50 everyday sentences. Commands are transcribed word for word. Settings → Voice switches between hands-free and push-to-talk, live.
- **Voice mode is a real conversation.** KALKI listens in the app, notices when you stop, transcribes with Groq Whisper (or OpenAI Whisper, or Google), answers with short spoken replies sentence by sentence, and stops the moment you interrupt. The transcript is saved with your chats.
- **One onboarding inside the app.** Seven short steps with a guide, a link and a real test for every key (Gemini, Groq, OpenAI, Anthropic, Ollama), voice choice, optional Calendar, Spotify, Gmail, Telegram and GitHub, daily habits and a companion. Replaces the separate desktop wizard, which exited KALKI if not finished.
- **Daily briefing** with sections you choose, each fetched on its own so one failure never empties it, read aloud the first time your PC starts or wakes each day.
- **Weather from this PC's location** (Windows GPS or Wi-Fi, never your IP), with one-click setup on Today.
- **Apple Music** when Spotify isn't connected, and a "Plays music with" setting.
- **Open any installed app**, Microsoft Store apps included (Spotify, WhatsApp, Apple Music).
- **Focus sessions** that survive restarts, with labels, lengths from 1 to 240 minutes and history.
- **Notes**: full list, search, #tag filters, edit, delete with Undo, Markdown export.
- **Screen time** you control: off until you turn it on, pause, exclusions, retention, a week view, "see what's stored" and delete.
- **Repeating reminders**, snooze, and missed reminders reported as missed.
- **Security check-up**: Windows Defender decides by its exit codes; four honest verdicts; no invented malware names; encrypted quarantine with exact restore.
- **Savage mode** and replies that follow your language (English, Hindi, Hinglish).

**Fixed**
- KALKI was silent because Windows had its own volume at 0 in the Volume Mixer; it now turns only its own volume back up, follows the current speaker or headset, and falls back to the Windows voice if the natural voice fails.
- Typing was interrupted every few seconds by background refreshes.
- The focus End button didn't end the session, and finished sessions kept notifications held back.
- "Open spotify" and "open apple music" failed; "tomorrow at 9pm" meant today; vault passwords lost their capitals; turning auto-start off didn't remove it; Copy and Read buttons overlapped.

**Website and docs**
- New website in the app's design (home, download, docs), honest security wording, correct GitHub links, a rewritten README and an updated privacy notice.

## 1.5.0 Sovereign Native Desktop Architecture, Embedded Terminal, 3D Mascots & Live Process Defense

- **100% Native Desktop Operating Architecture (`app/main_app.py`, `app/server.py`, `app/ui/api/endpoints.js`, `app/ui/features/shell.js`):**
  - Upgraded PyWebView `WebApi` with comprehensive native OS IPC bridge: `exec_command` (real PowerShell execution), `read_file`, `write_file`, `list_directory`, `open_folder_dialog`, `open_file_dialog`, `reveal_in_explorer`, `get_system_telemetry`, `get_process_list`, `kill_process`, `toggle_pin`, `toggle_pet`, `minimize`, `toggle_maximize`, `close`.
  - Added native desktop window titlebar with draggable region (`.pywebview-drag-region`), green core indicator (`🟢 DESKTOP OS CORE`), Always-On-Top toggle, pet toggle, and window action buttons.
  - Prevented external browser launching in `server.py` `open_browser_to_ui()`: strictly unminimizes and foregrounds the native PyWebView window via Win32.
- **Embedded System Terminal (`app/ui/features/workbench.js`, `app/server.py`):**
  - Integrated interactive PowerShell console inside the Workbench tab with preset diagnostic pills, command history, execution timers, and exit code reporting.
- **Workspace File Explorer & In-Place Code Editor (`app/ui/features/workbench.js`):**
  - Added directory tree explorer with native folder picker, file viewer, and in-place code editor with direct "Save to Disk" capability.
- **ShieldCore Live Process Defense (`app/ui/features/security.js`):**
  - Added real-time CPU and RAM telemetry meters, active process table with PID, CPU %, memory MB, and 1-click process termination.
- **Next-Gen 3D Companion Mascot Engine (`marketing/assets/mascot3d.js`, `app/ui/pet_overlay.html`, `marketing/pets.html`, `marketing/index.html`):**
  - Built pure canvas 3D Isometric Perspective Projection & Volumetric Lighting Engine running at 60 FPS.
  - Implemented dynamic Lambertian shading, depth sorting, real-time mouse cursor look-at tracking, audio beat synchronization, and holographic ground platform.
  - Authored distinct 3D polyhedral models for all 6 companion species: Gobi, Kittu, Byte, Draco, Nova, Kitsu.
  - Replaced flat 2D SVGs in the standalone floating desktop overlay (`KALKI_Pet.exe`) with the interactive 3D canvas mascot.
- **Multi-Platform Release Packaging for v1.5.0:**
  - Built `Output/windows/KALKI_Setup_v1.5.0.exe`, `Output/linux/KALKI_Ubuntu_Installer_v1.5.0.sh`, `Output/linux/KALKI_v1.5.0_Linux.tar.gz`, `Output/macos/KALKI_v1.5.0_macOS.tar.gz`.

## 1.4.2 Desktop Companion Pet Always-On-Screen, Real System Control, Marketing Suite & Repository Overhaul



- **Interactive Marketing Web Showcase & Repository Overhaul (marketing/index.html, showcase.html, README.md):

  - Built standalone, zero-dependency cyber-glassmorphism web showcase (marketing/index.html) featuring an ambient particle canvas, Web Audio API sound synthesizer, interactive companion pet playground with 6 selectable cyber species (Gobi, Kittu, Byte, Draco, Nova, Kitsu), interactive ShieldCore radar scanner simulator, dynamic smart model router tester, and multi-platform binary download center.

  - Added root showcase.html with instant redirection for seamless offline double-click launching.

  - Completely redesigned README.md with glowing shields, quick download matrix with verified SHA-256 integrity hashes, system architecture mermaid diagrams, cyber tools reference, and campaign artwork.

- **Desktop Companion Pet Always-On-Screen & Instant App Launch (`app/desktop_pet.py`, `app/ui/pet_overlay.html`):**
  - Resolved PyWebView startup crash by removing invalid 8-character hex color (`#00000000`) and configuring native transparency.
  - Eliminated Windows WebView2 resource lock collision (`0x800700AA: The requested resource is in use`) by creating an isolated `pet_webview_profile` environment.
  - Added new **Chibi Pixel Sprite** (`Gobi`) mascot matching Codex desktop companions with pixel ears, blushing cheeks, and bobbing animations.
  - Clicking the mascot now directly executes `open_main_app()`: restores minimized KALKI window, unminimizes it, brings it to foreground with Win32 `AttachThreadInput` and `SetForegroundWindow`, and dispatches `/api/wake`.
- **Real System Access & Attitude Enforcement (`app/server.py`, `app/ui/features/ask.js`):**
  - Eliminated dummy assistant bluffing where `TOOL CALL: system_control({"action": "lock"})` was rendered as plain text.
  - Added backend System Actions Execution Interceptor in `/api/chat` that detects action tags and tool requests, immediately executing `ctypes.windll.user32.LockWorkStation()` to lock the workstation.
  - In `handle_local()`, commands like `lock`, `lock pc`, `lock screen`, `lock workstation` now execute instantly without fake 30-second confirmation delays.
  - When in Anger Mode, sustained verbal abuse automatically triggers physical screen locking without hesitation.
  - In `ask.js`, raw tool call syntax is replaced with a styled security badge: `🛡️ System Security Action: Workstation Locked`.
- **Apple Music & Dynamic App Launcher (`app/server.py`):**
  - Added native `music:` URI scheme and Windows UWP package launcher (`shell:AppsFolder\AppleInc.AppleMusicWin_nzyj5cx40ttqa!App`), enabling instant opening of Apple Music.
  - Expanded `APP_MAP` with Apple Music, Apple TV, DaVinci Resolve, Valorant, and Brave.
- **Security Right-Side Panel UI/UX Overhaul (`app/ui/features/security.js`):**
  - Removed `.pad` class from `renderSecurityAside()`, eliminating padding squashing and horizontal scrollbars in the 300px sidebar.
  - Resolved `ReferenceError: runLiveScan is not defined` by implementing `runLiveScan('quick')`, `runLiveScan('full')`, and `runLiveScan('memory')`.
  - Upgraded shield switches to native Filament `.tg` controls and streamlined the Defense Telemetry card.
- **Verified 12 Cybersecurity Tools & Wordlist Integration (`app/cybertools.py`, `data/wordlist.txt`):**
  - Bundled `data/wordlist.txt` and integrated an in-memory fallback list into `cybertools.py`, ensuring `crack_hash_dict` succeeds natively without missing wordlist errors.
  - Verified all 12 tools (`surface`, `dns`, `subdomains`, `portscan`, `headers`, `cve`, `identify`, `hash`, `encode`, `decode`, `dorks`, `crack`) with live execution.
- **Dynamic Auto-Model Selection (`app/config.py`, `app/server.py`, `app/ui/lib/format.js`):**
  - Configured `DEFAULT_MODEL = "auto"` across backend and frontend.
  - Enhanced `resolve_auto_model` to automatically classify prompt difficulty: complex reasoning, code, CVE, patents, and research route to Pro models (`gemini-2.5-pro`, `gpt-4o`, `llama-3.3-70b-versatile`); casual chat and system actions route to Flash models (`gemini-2.5-flash`, `gpt-4o-mini`, `llama-3.1-8b-instant`).
  - Added `Auto (Smart)` human-readable label in the composer model picker chip.

## 1.4.1 desktop companion pet persistence, hardware-bound encrypted memory, settings & usage overhaul

- **Desktop Companion Pet Persistence & Synchronization (`app/desktop_pet.py`, `app/ui/pet_overlay.html`, `app/server.py`):**
  - Resolved PyWebView startup crash (`ValueError: Path app/app does not exist`) by ensuring absolute executable resolution prior to working directory shifts.
  - Eliminated hardcoded port `8000` references; updated all endpoints to resolve dynamic origin (`window.location.origin`) or fallback to configured port `8888`.
  - Added native `/api/pet` GET & POST endpoints in `server.py` persisting to `pet_state.json` in user data, keeping species (Kittu, Byte, Draco, Nova, Kitsu), companion name, aura color, and sound preferences in sync across both the main window and floating desktop pet.
  - Upgraded Web Audio synthesizer with user-gesture auto-resume (`ctx.resume()`) so purrs, chimes, and interaction sounds trigger audibly.
  - The desktop pet window remains visible and interactive on screen when KALKI is minimized.
- **Hardware-Bound Encrypted Memory (`app/semantic_memory.py`):**
  - Implemented Windows DPAPI (`win32crypt.CryptProtectData`) hardware-bound encryption at rest with machine-keyed AES-256 Fernet fallback.
  - Semantic memory documents on disk are transparently encrypted with user-locked cryptographic keys, preventing plain-text data exposure.
  - Enhanced `_auto_extract_topic_memory` in `server.py` to extract user preferences, facts, tech stack, and personal details via available AI keys (Groq, OpenAI, Gemini) and an expanded heuristic engine.
- **Settings Provider Keys & Usage Dashboard (`app/ui/features/settings.js`, `app/server.py`):**
  - Fixed `secretRow()` bug where saved API keys displayed "Not set" due to type-checking mismatch on boolean vault statuses.
  - Updated `server.py` on startup to automatically hydrate configuration directly from the encrypted `api_vault`, unlocking stored Groq and Gemini API keys.
  - Built a comprehensive Model Usage & Performance dashboard in Settings displaying total API calls, prompt/completion tokens, local cost estimations, average latency, and per-model activity breakdowns.
  - Fixed "Enhanced visuals" toggle to persist in user preferences and render backdrop-filtered glassmorphism cards.
- **Dynamic Light Theme Support (`app/ui/tokens.css`):**
  - Added complete `html[data-theme="light"]` token palettes (`--void: #f1f5f9`, `--base: #ffffff`, `--text: #0f172a`, etc.) ensuring seamless light and dark mode switching.
- **Fresh Conversation on Startup (`app/ui/main.js`, `app/ui/state/conversations.js`):**
  - Configured application boot to always initialize a fresh, empty conversation with centered suggested action pills rather than automatically pursuing old conversations.
- **Security & Antivirus Command Center (`app/ui/features/security.js`):**
  - Restructured the Security workspace into a full 2-column layout with an active defense telemetry sidebar displaying ShieldCore status, Windows Defender connection, real-time protection toggles, and quick scan triggers.

## 1.4.0 companion pet system, antivirus shield engine, fluid animation overhaul, and installation guide

- **Standalone Codex-Style Desktop Floating Companion Pet (`app/desktop_pet.py`, `app/ui/pet_overlay.html`):**
  - Always-on-top, borderless, transparent floating window placed in the screen corner, draggable anywhere on screen.
  - Fully persistent even when the main KALKI application window is closed or minimized.
  - Active music detection polling Windows SMTC/Apple Music/Spotify to trigger dancing animations and floating musical note particles (`♪`, `♫`).
  - Interactive speech bubble prompt on click ("Hey Maher! What's on your mind?"), accepting questions, speaking answers aloud with Andrew's natural neural voice, and offering a 1-click button to launch the full KALKI app.
  - Web Audio synthesized 8-bit sound effects (purrs, chimes, meows).
- **Proper Antivirus & Cybersecurity Direct Viewer (`app/ui/features/security.js`):**
  - Dedicated **Antivirus & Cyber** rail destination pinned permanently to the main navigation rail (never hidden behind settings).
  - **Live Scan Theater**: Active animated radar sweep, real-time progress bar, and a streaming monospace console displaying actual files examined across user Downloads, AppData Temp, and Windows Startup.
  - **Cybersecurity Tools Directory (Direct Viewer)**: Interactive visual catalog for all 12 security modules (`surface`, `dns`, `subdomains`, `portscan`, `headers`, `cve`, `identify`, `hash`, `encode`, `decode`, `dorks`, `crack`) with category filters (`All`, `Recon & OSINT`, `Vulnerabilities`, `Cryptography`, `Web Defense`, `Offensive CTF`), scope badges, plain-English security guides, presets, and a 1-click "Launch Tool" button.
  - **Interactive Studio**: Scoped execution console with structured results and raw JSON inspection.
- **Intelligence, Web Search & Patent Research Fix (`app/server.py`):**
  - Resolved web search failure on IPv6 NAT64 systems by whitelisting NAT64/DNS64 prefixes (`64:ff9b::/96`) in SSRF guard `_safe_public_url()`.
  - Added modern Chrome User-Agent header in `_http_get()` to bypass search engine anti-bot blocks.
  - Injected live search context directly into `ask_ai_stream()` so that web queries (such as patent research for "Maher patent") fetch real DuckDuckGo results and stream factual, grounded answers.
- **Uncensored Anger & Savage Roast Mode (`app/server.py`):**
  - Real-time profanity and vulgarity detection in chat streaming.
  - When the user uses abusive language or swear words (English or Hinglish: *fuck, shit, idiot, chutiya, bsdk, bhenchod, stfu, useless, moron*), KALKI engages an unrestricted ANGER / SAVAGE ROAST MODE system directive matching energy with sharp wit and zero preachy canned disclaimers.
- **System Control & Automation (Apple Music & Dynamic App Launcher) (`app/server.py`):**
  - Prioritized Apple Music protocol commands (`applemusic:`, `itms:`) in `handle_local()` with web player fallback.
  - Dynamic Windows application launcher (`cmd.exe /c start "" "{clean_app}"`) for opening any installed program on voice or text command.
- **ShieldCore Antivirus & Endpoint Defense Suite (`app/antivirus.py`):**
  - Native Windows Defender integration via PowerShell Get-MpComputerStatus and MpCmdRun.exe CLI reporting real-time protection and definition health.
  - Multi-layer heuristic analyzer detecting double extensions (.pdf.exe), obfuscated PowerShell/cmd droppers (IEX, FromBase64String, DownloadString, Certutil), macro droppers (Auto_Open, baProject), and high Shannon byte entropy (>7.45/8.0).
  - Background process and memory auditor detecting cryptominers (XMRig, minerd, mining ports) and untrusted temp-directory executions.
  - Live clipboard inspection catching crypto-clipper address tampering and dangerous pipe-to-shell patterns (curl | sh).
  - Isolated Quarantine Vault with permission hardening (icacls) isolating flagged binaries with 1-click permanent deletion or safe restoration.
  - High-framerate radar sweep scanner visualization (@keyframes radarSweep, @keyframes radarPulse) and real-time shield toggle matrix in the Security workspace.
- **Comprehensive Installation Guide (INSTALLATION_GUIDE.md):**
  - Created end-to-end installation documentation covering hardware requirements, required runtimes (WebView2, Visual C++, Python), 1-click installer setup (Output\KALKI_Setup_v1.4.0.exe), developer source setup, model providers (Gemini 2.5, Groq, OpenAI, Claude, Ollama), voice configuration, and troubleshooting.
  - Validated Windows 10/11 64-bit production readiness.
- **GPU-Composited Fluid Spring Animation Engine:**
  - Silky message entrances, smooth view transitions, radar sweep scans, and audio visualizer wave bars (@keyframes eqWave).
  - Zero layout thrashing: animations run strictly on composite layers (	ransform: translateZ(0) and opacity).
- **Natural Neural Human Voice Guarantee & No Robotic SAPI Switch:**
  - Fixed root cause where long multi-paragraph responses exceeded Edge-TTS timeout, causing the server to fall back to the robotic Windows SAPI voice (Microsoft David).
  - Raised Edge-TTS timeout to 30 seconds and pre-configured direct SSL context (`aiohttp.TCPConnector(ssl=ssl_ctx)`) on the primary call.
  - Implemented `extract_conversational_lead` for chat responses: AI replies automatically speak the natural opening conversational sentences (<220 chars) in ~0.6s with Andrew's natural neural voice, avoiding long blocking speech synthesis while streaming full markdown and code blocks in the UI.
  - Completely disabled fallback to robotic Windows SAPI unless explicitly configured in settings.
- **Sub-200ms TTFT Response Speed & Provider Circuit Breaker:**
  - Resolved 3-5 second initial token delay caused by expired/403 Groq API keys being queried on every request.
  - Added intelligent provider circuit breaker in `core/model_manager.py` and `server.py` that immediately flags failed/unauthorized providers (401/403) and bypasses them for 10 minutes without latency penalty.
  - Prioritized Google Gemini 2.5 Flash / Gemini 2.5 Pro as default high-speed neural models whenever `GEMINI_API_KEY` is present.
- **Fixed Disappearing Input Text & Persistent Forms:**
  - Fixed issue where background status polling (every 2s) re-mounted input elements, wiping typed text in Today (tasks, notes) and Memory (quick add).
  - Component forms and input textareas are now persistent DOM elements, completely preserving typed text, focus, and cursor position across background metric refreshes.
- **Conversation Deletion & Route Synchronization:**
  - Fixed conversation deletion to properly update client IndexedDB, sidebar history, active thread view, and URL hash (`#/ask`).
  - Clearing messages or deleting threads immediately transitions to the clean welcome stage with suggested action pills.
- **Refined Layout ("The Pads and All the Things"):**
  - Modernized `.pad` in `app.css` with generous breathing room (`padding: 26px 36px 48px; max-width: 1040px; margin: 0 auto;`).
  - Polished cards (`.card`), fields (`.field`), buttons (`.btn`), and badges with smooth elevation, subtle border glow, and spring micro-interactions matching Linear and Raycast design standards.
  - Fixed Settings sidebar card squishing by replacing `.pad` with direct flex fragment containers in aside.
- **Interactive AI Desk Companion (Pet System):**
  - Integrated responsive desktop mascot (`app/ui/features/pet.js`) featuring 5 vector cyber species: Kittu (Cat), Byte (Dog), Draco (Dragon), Nova (Drone), and Kitsu (Fox).
  - Lifecycle reactivity: alert on typing, working during streaming, happy dance on done, jamming to music, and floating sleep `z Z Z` particles after 45s idle.
  - Interactive petting, treat feeding (fish, bone, battery, candy), laser ball fetch, persistent level/XP progression (Lvl 1-99), and mood telemetry.
  - Zero external assets: 100% SVG, CSS keyframe animations, and Web Audio API synthesized sound effects.
  - Settings customization dialog (species, custom name, aura color, sound toggle) accessible from chat header, Settings tab, and Command Palette.
- **Conversational UI & Neural Read Aloud Overhaul:**
  - Distinct user message bubbles (`.umsg`) with right-aligned gradient surfaces, timestamps, and hover action bars (copy, edit & resend).
  - Native neural Read Aloud speaker button on every assistant turn calling `/api/tts/test` with active pulsing animation and instant stop toggle.
  - Inline title renaming, 1-click Markdown export (`.md`) formatted with timestamps, and full chat clearing with confirmation dialog.
  - Context turn meter chip showing active turns vs. window limits.
- **Fluid Spring Animation Engine:**
  - Added `@keyframes msgIn` and `@keyframes viewFadeIn` for silky message and view transitions.
  - Micro-interactions on buttons, suggestion pills, and cards with tactile spring scaling (`transform: scale(0.95)`).
- **Human Neural Voice Default:** Default voice configured to en-US-AndrewMultilingualNeural for expressive human cadence.
- **Edge TTS SSL Fallback:** Added resilient fallback to an unverified SSL connector (aiohttp.TCPConnector(ssl=CERT_NONE)) upon SSLCertVerificationError to eliminate 24-second freezes behind antivirus/proxies and prevent fallback to robotic SAPI speech.
- **Settings API Unwrapping & BOM Protection:**
  - Enhanced /api/settings/save to accept unwrapped direct keys from api.save().
  - Migrated configuration JSON loading across server.py, config.py, and kalki_setup_wizard.py to utf-8-sig to eliminate Unexpected UTF-8 BOM decoding errors.
  - Added retry resilience against Windows file locks in _atomic_write_json.
- **UI/UX & Responsive Layout Polish:**
  - Centered all desktop workspace views (.pad max-width 980px) and composer/chat stream (.msgs > div, .comp max-width 820px).
  - Fixed button text squishing and vertical overflow in Settings aside by adding white-space: nowrap; and flexbox alignment.
  - Widened voice identity dropdown to 24rem to prevent long model name truncation.
- **Media Engine & Cover Art:**
  - Multi-source music playback fallback (Windows SMTC -> YouTube Music -> Apple Music).
  - High-res iTunes cover art converted directly to Base64 in Python for dependable display in WebView2.
- **Tasks:** Added plural/singular handling for "clear all tasks" voice commands and UI actions.

## 1.4.0 build and verification fixes

- **New Jarvis HUD:** A transparent overlay HUD displaying voice status, activity log, approvals queue, and notifications.
- **Activity Log & Approvals Queue:** Added logging for reversible actions and an approvals queue for sensitive commands.
- **Morning Briefing:** A new AI-generated morning briefing covering weather, calendar, and news.
- **Skills Management:** Added ability to toggle individual skills on/off via UI and API.
- **Cyber Tools Fixes:** Fixed and stabilized cyber tools functionality.
- **Cleanup:** Removed obsolete patch scripts and fixed duplicate imports in server.py.

- Fixed: the Oversight "watch a site", "remove site" and "check site" routes crashed with HTTP 500 (undefined variable `data`; the request body is `body`). Watching a website from the UI now works.
- Fixed: release files disagreed on the version. The MSIX manifest and Inno Setup script said 2.0.0 while the app is 1.4.0; `release.ps1` now reads the version from `app/version.py` so artifact names and the manifest cannot drift.
- Added: `tests/feature_check.py` boots the real server with an isolated profile and checks authentication, tasks, notes, reminders, memory, settings, oversight, cyber tools, graceful behaviour without credentials, backup and the vault (Windows only).
- Added: `tests/version_check.py` fails the build if version strings drift.
- Added: `.github/workflows/windows.yml` builds the EXE, portable ZIP and MSIX on `windows-2022`, runs every check first, uploads the artifacts and attaches them to tagged releases.

## v1.4.0 — Oversight, Presence & Background Notifications

**Release date:** Unreleased

This release adds comprehensive background monitoring and deepens the system integration without touching the core routing or frontend architecture established in v2.0.0.

- **System Oversight panel.** Added a new 'Oversight' destination to the navigation rail, surfacing live machine telemetry, watched websites, threshold configurations, and a 50-item rolling alert history.
- **Background API reliability.** The backend now implements a robust 1-step fallback for AI requests. If the primary provider fails, KALKI transparently tries the next configured provider (e.g. Gemini or Ollama) before surfacing an error to the user, ensuring uninterrupted service. Added a 'Test connection' button in Settings to verify API keys.
- **Native OS Notifications.** Background loops (alerts, watchdogs, reminders) now generate native Windows toast notifications using `plyer` when KALKI is running hidden in the background, in addition to spoken alerts.
- **Hidden state optimization.** The frontend status loop now correctly detects when the window is hidden (`document.hidden`) and throttles polling to 30s while maintaining background notification capability.


## v2.0.0 — Full frontend rebuild: Filament

**Release date:** September 19, 2026

This release replaces the entire user interface. `app/index.html` — previously a single 2,529-line file holding the whole dashboard — is now a 41-line shell that loads a 27-module, no-build-step application from `app/ui/`. The backend, voice pipeline, memory system, and every existing API route are unchanged: this is a frontend and packaging release, not a rewrite of KALKI's capabilities.

**Why:** an audit of the previous interface found that 56 of the server's 83 API endpoints — tasks, reminders, notes, calendar, mail, Spotify, WhatsApp, GitHub, workflows, the credential vault, code generation, screen vision, and the cybersecurity toolkit — had no interface at all. The rebuild's first job was exposing that work, not restyling what already existed.

- **New product architecture.** Five destinations — Ask, Today, Memory, Workbench, Settings — replace the fixed three-column HUD. A command palette (`Ctrl/Cmd+K`) reaches every action, conversation, and setting in one keystroke, built on native `<dialog>` so focus management needs no hand-written trap.
- **New visual identity: Filament.** Cold graphite surfaces, a single warm-platinum presence mark that lives in the navigation rail rather than at screen center. The mark only ever animates opacity and scale — never width, height, or a filter — because the packaged app runs WebView2 with GPU compositing disabled, and that is also the cheapest thing a software renderer can draw. Retires the cream-and-terracotta theme.
- **Security workspace is now gated.** The thirteen `/api/cyber/*` routes, previously unreachable, are exposed as a real workspace — hidden by default, surfaced only when a Shodan key is configured or a person turns it on in Settings → Advanced.
- **Conversation history moves to the frontend.** The backend has no conversation database (`history.json` is a flat, 10-exchange rolling window with no IDs). The new frontend owns threads — title, pin, search, timestamps — in IndexedDB, and states the real context window on the composer ("6 of 10 turns in context") instead of hiding the limit.
- **Voice states are now honest.** Because `listener.py` runs as a separate process and the frontend only observes it through polling, the interface shows only the states it can verify — ready, attending, thinking, speaking, interrupted — and does not fabricate a "listening" indicator the backend cannot confirm.
- **New static-asset route.** Added `/ui/*` to `server.py` with an explicit content-type allowlist and a realpath prefix check against directory traversal, since the previous `/assets/*` route served every file as `image/png` or `application/octet-stream`, which a browser refuses for `<script type="module">`.
- **Service worker rewritten.** The previous cache-first policy for non-API assets meant a shipped frontend file was cached forever and could never be updated. The API and the HTML shell are now network-only; `/ui/*` is network-first; everything else is stale-while-revalidate.
- **`/api/status` no longer re-parses the memory file on every poll.** `memCount` and hardware stats are now cached for 5 seconds; the endpoint was being hit roughly 2,400 times an hour under the previous fixed 1.5-second timer. Polling itself is now adaptive — 2s while a reply is streaming, 10s idle, fully suspended while the window is hidden — and a new `GET /api/history` lets the frontend reconcile voice turns recorded while the window was closed.
- **No development signing certificate ships in this repository.** The committed `.pfx` from prior releases has been removed; local development signing now resolves `KALKI_DEV_CERT_PATH` and `KALKI_DEV_CERT_PASSWORD` from the environment, and an MSIX built with neither set is left unsigned, which is what Microsoft Partner Center expects on submission.
- Updated the Windows installer, MSIX staging, GitHub-release staging, and Linux packager to ship `app/ui/` — the previous packaging scripts copied only `index.html`, which would have produced a blank window.
- Updated the Windows package identity to `2.0.0.0` and synchronized the version string across `version.py`, `config.example.py`, the installer, the file version resource, and the Linux packager.

The v2.0.0 Store identity is `2.0.0.0`. Local package validation must pass before distribution, while production signing and certification remain Microsoft Partner Center responsibilities.

## v1.3.5 — Legal, setup, and release synchronization

**Release date:** August 26, 2026

This maintenance release synchronizes the user-facing documentation and setup assets with the current desktop runtime. It includes the expanded Terms and Conditions, clean UTF-8 release history, v1.3.5 dashboard and package metadata, and refreshed release documentation. The package continues to use the native Windows frame, conservative WebView2 rendering, delayed optional integrations, a CSS-only center, and installer process shutdown before file replacement.

The v1.3.5 Store identity is `1.3.5.0`. Local package validation must pass before distribution, while production signing and certification remain Microsoft Partner Center responsibilities.

## v1.3.4 — Windows WebView stability and release hardening

**Release date:** August 26, 2026

This release hardens the Windows desktop shell after reports of the packaged application becoming unresponsive shortly after first paint.

- Replaced the custom frameless PyWebView shell with a native Windows window frame and standard message handling.
- Disabled WebView2 GPU compositing for the packaged desktop path to reduce graphics-driver-specific post-paint hangs.
- Delayed optional system-tray initialization and microphone-listener startup so they cannot compete with the first WebView paint.
- Removed remote Google Fonts loading from the dashboard so the local interface does not depend on a network font request.
- Removed duplicate 4K eye-background compositing and kept the center presence treatment CSS-based with no active canvas redraw loop.
- Preserved the KALKI eye artwork, lightweight Indian-futurist presence core, Theme Lab, connected dashboard controls, and guarded local actions.
- Updated the Windows package identity to `1.3.4.0` and passed the Store validation gate with 16 checks, 0 warnings, and 0 errors.
- Updated the Terms and Conditions to describe local-first storage, optional third-party services, microphone and background behavior, guarded system actions, human review, compatibility limits, updates, and Microsoft Store distribution.

## v1.3.3 — Conservative center and WebView performance

- Replaced the heavy center animation with a CSS-only eye-based presence core.
- Removed active continuous canvas rendering and reduced unnecessary browser work.
- Added in-flight status-poll protection and a bounded local status timeout.
- Updated the Store package identity to `1.3.3.0`.

## v1.3.2 — Launcher startup hotfix

- Restored the desktop launcher import required before the first window is created.
- Updated the dashboard and package identity to `1.3.2.0`.
- Retained installer process-shutdown handling for locked KALKI helper files.

## v1.3.1 — Theme Lab and installer replacement safety

- Added persisted Indian-inspired theme presets, custom color controls, motion and glow preferences, quick theme cycling, and center focus actions.
- Added server-side validation and bounded persistence for theme values.
- Hardened installer shutdown behavior so running KALKI helper processes are stopped before file replacement.
- Updated the Store package identity to `1.3.1.0`.

## v1.2.7 — Multi-mode sound engine and core fixes

- Configured `en-GB-RyanNeural` as the default Edge TTS voice across system configuration and user settings.
- Added mode-adaptive speech profiles for supported workflows.
- Enforced the Windows selector event-loop policy for stable background audio behavior.
- Rebuilt the standalone helper executables and generated a validated Microsoft Store package.

## Release policy

Every release package must be validated independently before distribution. Local Store validation confirms package structure, manifest identity, required assets, entry-point files, and package-size limits; it does not replace Microsoft Partner Center signing, certification, or publication. See [`TERMS.md`](TERMS.md) for the terms applicable to the current release and [`README.md`](README.md) for installation and platform guidance.
