# KALKI Master Roadmap & Task-by-Task Execution Plan

**Last Updated:** 2026-12-14 (`v2.4.2`, branch `audit/optimize-and-harden`, Waves 1–2 + **v2.4.2 Deep Upgrade** + **First-Party Marketplace (`/marketplace`, Razorpay Orders, Collectible Pets/Outfits/Themes/Bundles, `kalki://install-pack`)** + **Project Audit (`AUDIT_COMPARISON_v242.md`)** verified; Live Ops & EXE/MSIX verification synced)  
**Companion Authorities:** [`HANDBOOK.md`](HANDBOOK.md) · [`AUDIT_COMPARISON_v242.md`](AUDIT_COMPARISON_v242.md) · [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md) · [`MARKETPLACE_THEMES_PETS_PLAN.md`](MARKETPLACE_THEMES_PETS_PLAN.md) · [`PHASE_1_2_ENGINEERING_SPEC.md`](PHASE_1_2_ENGINEERING_SPEC.md) · [`upgrade/FEATURE_MATRIX.md`](upgrade/FEATURE_MATRIX.md)  
**Product Guardrail:** Execute strictly in order; never add unverified claims, fake social proof, or hardcoded API secrets; verify Python, Desktop, and Web suites after each batch of code changes and sync docs in the same commit.

---

## Baseline Already Shipped (M1–M7 + Cycles 1–4)

- **Core Desktop & Architecture (`M1–M6`):** Electron 45 + React 19 + FastAPI/Uvicorn sidecar (`app/api_app.py`) on dynamic ephemeral port `0` + per-launch cryptographic nonce, SQLite FTS5 memory/threads, 12-tile Notch, Bolt 2D SVG companion (`44` poses), 12 App Scenes, 13 palettes, Piper local neural TTS default (`edge-tts` removed, `32`-entry short-phrase WAV cache, `hi-Latn` routed cleanly), Focus Mode + Windows DND, Music Studio (`yt_resolver` + SMTC + `music_taste`), Planner, System & Security Center.
- **Account, Billing & Localization (`M7 + Cycle 1`):** Clerk auth (`kalki://` + Neon Postgres replay guard), Razorpay INR/USD subscriptions + HMAC webhook ledger + PDF receipts, **3-day Ultra Trial** (`kalki_trials`), **First-100 Paid Founders Circle** + Meet card (`kalki_founders_club`, `/admin/founders`), daily quotas (`Free: 30 msgs / 15 voice / $0.0075`, `Pro: 250 / 100 / $0.15`, `Ultra: 800 / 350 / $0.45`), and **8-language Desktop / 7-locale Web parity** (`en-IN`, `hi-Latn`, `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP`, `nl-NL`).
- **Hardening & Refactoring (`Cycles 1–4`):** `1000/1000` NLU phrasing harness (`tests/test_command_harness_1000.py`), `KSEC-01` & `S3` taint/exfiltration guards, lazy overlay window lifecycle (`overlayLifecycle.ts`), `app/server.py` shrunk from `9,373` → **`5,264`** lines via `tts_service.py`, `pc_hardware.py`, `web_search_mod.py`, `media_apple.py`, `tool_dispatch.py`, `llm_providers.py`, `http_legacy.py`, eliminated `shell=True` in `app/workflows.py`, zero ESLint warnings in `web/` (`AdminClient.tsx`), and split Desktop helper layers (`components/settings/` + `components/system/`).

**Current Codebase Footprint (`v2.4.1+` post-Wave 1 & Wave 2):**
- `app/`: `132` Python files · `45,296` lines (`server.py`: `2,039`, `chat_engine.py`: `1,012`, `local_commands.py`: `1,078`, `lifecycle.py`: `855`, `memory_hooks.py`: `431`; `0` broad silent `except ...: pass`; `0` `shell=True`)
- `desktop/src/`: `134` files · `37,153` lines (`SystemPage.tsx`: `569`, `Settings.tsx`: `433`, `main/index.ts`: `337`, `NotchWindow.tsx`: `560`, `PlannerPage.tsx`: `688`, `OnboardingPage.tsx`: `442`, `MusicPage.tsx`: `514`, `SceneBackdrop.tsx`: `48`; main bundle `main-*.js` cut `1,996.81 kB -> 418.35 kB` via React `lazy` + `Suspense` + `manualChunks`)
- `web/`: `192` files · `20,323` lines (`trust.ts`: `722`, `cloudAi.ts`: `718`, `LocalizedLanding.tsx`: `466`, `UpgradeClient.tsx`: `456`)

---

## Wave 1 — Backend Modularity, Warning Cleanup & Exception Hygiene (`app/`)

*Goal: Drop `app/server.py` below `2,500` lines, make every backend failure observable, eliminate test RuntimeWarnings, and remove third-party scanning risk before public launch.*

| ID | Task | Status | Target Files | Done When |
|---|---|---|---|---|
| **W1-01** | Fix unawaited `_async_get_all_info` coroutine warning during tests/media probes | `Done (Verified)` | `app/media_mod.py`, `tests/test_music_seek_lyrics.py` | `pytest -q` finished with `0` `RuntimeWarning: coroutine '_async_get_all_info' was never awaited` |
| **W1-02** | Extract chat engine & streaming loop (`_apply_mood`, `build_system_prompt`, `_stream_openai_with_tools`, `_stream_cloud_with_tools`, `ask_ai_stream`, `ask_ai`, `run_chat_turn`, etc.) out of `app/server.py` | `Done (Verified)` | `app/chat_engine.py`, `app/server.py`, `tools/build_sidecar.py` | `server.py` dropped `5,264 -> 4,284` lines; `chat_engine.py` (`1,012` lines) added with `_srv` dispatch & green tests (`test_mood.py`, `test_research_skills_learning.py`, `test_voice_mode_onboarding.py` synced) |
| **W1-03** | Extract offline command router (`_handle_local_core` + local helpers) into dedicated module | `Done (Verified)` | `app/local_commands.py`, `app/server.py`, `tools/build_sidecar.py` | `app/local_commands.py` (`1,078` lines) extracted with `_srv` monkeypatch dispatch; `test_command_harness_1000.py` stays `1000/1000` |
| **W1-04** | Extract topic memory extractor (`_auto_extract_topic_memory`), background mail/alert pollers, and `main()` boot sequence | `Done (Verified)` | `app/memory_hooks.py`, `app/lifecycle.py`, `app/server.py`, `tools/build_sidecar.py` | `app/memory_hooks.py` (`431`) + `app/lifecycle.py` (`855`) extracted; `server.py` at **`2,039`** lines (`< 2,500`) |
| **W1-05** | Replace top silent `except Exception: pass` handlers (`server.py`, `listener.py`, `pc_hardware.py`, `orchestrator.py`, `tts_service.py`, `http_legacy.py`) with specific exceptions or `log(...)` diagnostics | `Done (Verified)` | `app/{server,listener,pc_hardware,orchestrator,tts_service,http_legacy}.py` | Zero broad silent `pass` handlers in core runtime paths |
| **W1-06** | Audit & replace remaining silent `except Exception: pass` across secondary modules (`webscan.py`, `cybertools.py`, `spotify_mod.py`, `launcher.py`, `clipboard_mod.py`, `deepscan.py`, etc.) | `Done (Verified)` | `app/*.py` (`29` files cleaned) | Total broad silent `except ...: pass` across `app/` cut `129 -> 0` |
| **W1-07** | Gate unverified external scanning exposure (`webscan.py`, `deepscan.py`, `shodan_mod.py`, `cybertools.py`) to owned/DNS-verified hosts + Security Labs opt-in (`SECURITY_LABS_ENABLED`, `VERIFIED_SCAN_DOMAINS`, `VERIFIED_SCAN_TXT_TOKEN`) & block link-local/metadata/multicast SSRF | `Done (Verified)` | `app/{webscan,deepscan,shodan_mod,cybertools,config,config.example,settings_schema,routes_settings,http_legacy,local_commands}.py`, `tests/test_webscan_scan.py` | Zero unconsented external domain probing; regression tests confirm loopback allowed, unverified external + link-local `169.254.169.254` blocked |
| **W1-08** | Lock down `/api/system/exec`, `/api/code/run`, `/api/code/generate` (`run=True`), and `workflows.run_cmd` behind disabled default + single-use payload-bound HMAC `execToken` / interactive approval + UI/response warning; remove PowerShell `-ExecutionPolicy Bypass` | `Done (Verified)` | `app/{coder,http_legacy,workflows,local_commands}.py`, `desktop/src/renderer/src/components/settings/PrivacyLabsTabs.tsx`, `tests/test_security_host_exec.py` | Safe fail-closed default, digest-bound single-use `execToken`, and regression suite confirmed |

---

## Wave 2 — Desktop Renderer & Electron Main-Process Splits (`desktop/`)

*Goal: Keep every UI page and main-process module under `~700` lines, strictly single-responsibility, and verify zero runtime regressions.*

| ID | Task | Status | Target Files | Done When |
|---|---|---|---|---|
| **W2-01** | Extract Cyber & Network Toolkit (`hash`, `dns`, `headers`, `codec`, `password` audit) from `SystemPage.tsx` | `Done (Verified)` | `desktop/src/renderer/src/components/system/CyberToolkitPanel.tsx`, `SystemPage.tsx` | `SystemPage.tsx` dropped `2,354 -> 1,997` lines; `CyberToolkitPanel.tsx` (`377` lines) passes `typecheck`, `78/78` tests & `electron-vite build` |
| **W2-02** | Extract remaining `SystemPage.tsx` security tabs (`ProtectionPanel`, `WifiSecurityPanel`, `WatchdogPanel`, `PersonalVaultPanel`) & Hardware telemetry strip | `Done (Verified)` | `desktop/src/renderer/src/components/system/*.tsx`, `SystemPage.tsx` | `SystemPage.tsx` `1,997 -> 569` lines (`< 700`) |
| **W2-03** | Extract `Settings.tsx` 8 tab panels (`GeneralTab`, `VoiceTab`, `AiTab`, `CompanionTab`, `AlertsTab`, `PrivacyLabsTabs`, `AccountTab`) | `Done (Verified)` | `desktop/src/renderer/src/components/settings/*.tsx`, `Settings.tsx` | `Settings.tsx` `2,275 -> 433` lines (`< 450`) |
| **W2-04** | Split Electron `main/index.ts` (`2,019` lines) into `windowFactory.ts`, `ipcHandlers.ts`, `overlayControllers.ts`, `accountLifecycle.ts`, `accountUtils.ts`, and `dndRegistry.ts` | `Done (Verified)` | `desktop/src/main/{index,windowFactory,ipcHandlers,overlayControllers,accountLifecycle,accountUtils,dndRegistry}.ts` | `main/index.ts` `2,019 -> 337` lines (`< 500`); strict URL/file `isOwnPage` origin check + `overlay.dispose()` interval cleanup + `test_beta7_upgrades.py` & `78/78` desktop tests green |
| **W2-05** | Split `NotchWindow.tsx` (`1,747` lines) primitives, deck tiles, views & utility hooks into `notch/` (`NotchPrimitives`, `NotchTilesDeck`, `NotchViews`, `useNotchUtilities`) | `Done (Verified)` | `desktop/src/renderer/src/notch/{NotchWindow,NotchPrimitives,NotchTilesDeck,NotchViews,useNotchUtilities}.*` | `NotchWindow.tsx` `1,747 -> 560` lines (`< 650`); reduced-motion & music tint intact |
| **W2-06** | Split `PlannerPage.tsx` (`1,647`), `OnboardingPage.tsx` (`1,375`), `MusicPage.tsx` (`1,230`), `SceneBackdrop.tsx` (`1,042`) into modular section files | `Done (Verified)` | `desktop/src/renderer/src/components/{planner,onboarding,music,scenes}/*` | `PlannerPage` `688`, `OnboardingPage` `442`, `MusicPage` `514`, `SceneBackdrop` `48` (all `<= 688` lines); plus React `lazy` + `Suspense` + `startTransition` code splitting (`main-*.js` cut `1,996.81 kB -> 418.35 kB`) |
| **W2-07** | Add `"type": "module"` cleanly in `desktop/src/package.json` and `desktop/tests/package.json` while keeping `desktop/package.json` CJS for `electron-builder` packaging | `Done (Verified)` | `desktop/{src,tests}/package.json` | Desktop test runner runs clean (`78/78` pass, `0` `MODULE_TYPELESS_PACKAGE_JSON` warnings) and `out/main/index.js` remains valid CJS |

---

## Wave 3 — Web Portal, Real Proof Data, SEO & Billing Readiness (`web/`)

*Goal: Fill real Store/social proof once live, lock down SEO indexing, and verify live production billing & AI routing end-to-end.*

| ID | Task | Status | Target Files | Done When |
|---|---|---|---|---|
| **W3-01** | Verify live Vercel deployment (`getkalki.xyz`) after push: Clerk sign-in, `/pricing`, `/download`, `/upgrade`, `/admin/founders`, `/admin/bugs`, `/sitemap.xml`, `/llms.txt` | `Pending` *(Live Ops)* | Vercel dashboard, `web/` | All live HTTP routes return expected status; no runtime errors in Vercel logs |
| **W3-02** | Verify single paid AI provider keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`) + monthly spend caps (`$20–50/mo`), hosted `KALKI_MODEL_CONFIG_URL` manifest, and Gemini thought-signature handling for tool turns | `Pending` *(Owner + Live)* | `web/lib/cloudAi.ts`, `web/lib/modelConfig.ts`, Vercel env, provider consoles | Live hosted chat + vision + STT succeed under hard spend cap |
| **W3-03** | Execute live Razorpay production webhook & test checkout verification (`₹299` Pro / `₹799` Ultra / INR+USD), confirming automatic 3-day Ultra trial, Founders Circle slot assignment (`1..100`), celebration state, and PDF invoice download | `Pending` *(Owner + Live)* | `web/app/api/billing/razorpay/*`, `web/lib/billing/*`, `web/app/account/` | End-to-end paid purchase verified in Neon + Clerk + `/account` |
| **W3-04** | Populate real Microsoft Store rating (`STORE_RATING`, `STORE_RATING_COUNT`), verified testimonials (`TESTIMONIALS`, max 3), and verified community URLs (`X`, `Instagram`, `YouTube`, `Discord`) — never fabricate numbers | `Pending` *(Owner)* | `web/lib/trustData.ts`, `web/lib/site.ts` | Hero proof strip & footer render live Store rating + social links |
| **W3-05** | Verify Google Search Console & IndexNow submissions (`/sitemap.xml`, all 7 locales `/`, `/hi`, `/es`, `/de`, `/fr`, `/ja`, `/nl`, `/ai-voice-assistant`, `/hindi-voice-assistant`) | `Pending` *(Owner + Live)* | `web/app/sitemap.ts`, `/api/admin/indexnow` | Search Console fetches sitemap cleanly; key landing routes indexed |
| **W3-06** | Run full Lighthouse / Core Web Vitals & cross-viewport visual audit against production (`1440x900`, `1920x906`, `390x844`, reduced-motion enabled) | `Pending` | `web/` | Performance & Accessibility ≥ 90, zero horizontal overflow, hero CTA above fold |

---

## Wave 4 — CI/CD, Security Supply Chain & Installer Verification

*Goal: Green automated CI on GitHub, zero high/moderate dependency advisories, reproducible signed builds, and verified upgrades.*

| ID | Task | Status | Target Files | Done When |
|---|---|---|---|---|
| **W4-01** | Merge `audit/optimize-and-harden` -> `main` once live gates pass, trigger `.github/workflows/ci.yml` (`web`, `python`, `desktop`), and enforce required branch checks | `Pending` *(Live GitHub)* | `.github/workflows/ci.yml` | Green CI badge on `main` across Ubuntu + Windows runners |
| **W4-02** | Resolve Dependabot alert `dependabot/19` (`glob@7.2.3` via `electron-builder` -> `@electron/asar`) via clean lockfile upgrade/override + re-verify `npm audit` and `pip-audit` | `Done (Verified Locally; GH UI clears after merge)` | `desktop/package.json`, `desktop/package-lock.json` | `@electron/asar@^4.3.4`, `glob@^14.0.9`, and `rimraf@^6.1.4` (`app-builder-lib` overrides): `desktop` & `web` `npm audit` = `0` vulnerabilities, `@electron/asar` packed 41 entries, and `npm sbom --sbom-format=cyclonedx` fixed (`ESBOMPROBLEMS` resolved) |
| **W4-03** | Run `.github/workflows/release.yml` on release tag (`v2.4.x`), inspect CycloneDX SBOM & `SHA256SUMS.txt`, and smoke-test draft NSIS EXE, MSI & MSIX installers in Windows Sandbox | `Pending` *(Owner + CI)* | `.github/workflows/release.yml`, `tools/build_sidecar.py`, `microsoft_store/` | Clean sandbox install + sidecar boot + checksum match |
| **W4-04** | Validate N-1 → N auto-update path with `stagingPercentage: 20` in `electron-updater` and confirm `< 1%` update failure in Windows Sandbox | `Pending` *(Owner + CI)* | `desktop/electron-builder.yml`, `desktop/src/main/updater.ts` | Live staged upgrade completes without corrupting user prefs or local DB |
| **W4-05** | Owner account & key security lockdown: FIDO2 hardware key (`~₹2,000`) + 2FA verified across GitHub, Vercel, Clerk, Neon, and Razorpay | `Pending` *(Owner)* | Security consoles | All 5 production accounts hardware-2FA protected |

---

## Wave 5 — Physical Windows 10/11 Hardware Soak & Proof Media

*Goal: Certify everything automated tests cannot cover (physical microphone, Windows APIs, multi-DPI, audio hardware, and authentic video).*

| ID | Task | Status | Target Files | Done When |
|---|---|---|---|---|
| **W5-01** | Clean Windows 11 profile smoke soak (`KALKI_SANDBOX_DATA_DIR`): verify signed-out launch, physical `Mouse 5` hold-to-talk, wake word, `"volume 30"`, `"open Chrome"`, `"set timer 2m"`, SMTC music, and signed-in Cloud chat + Screen Guide | `Pending` *(Hardware)* | Runtime Windows QA | Zero blockers across cold boot, hold-to-talk, and command execution |
| **W5-02** | Listen-test Piper + Windows neural voices across all 8 languages (`en-IN`, `hi-Latn`, `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP`, `nl-NL`) and check Bluetooth headset sleep/resume mic recovery | `Pending` *(Hardware)* | `app/piper_speech.py`, `app/locale_voices.py`, `desktop/src/renderer/src/audio/voiceEngine.ts` | Natural voice clarity across locales; mic recovers after sleep/BT reconnect |
| **W5-03** | High-DPI (`125%`, `150%`) & multi-monitor Notch/Bolt overlay soak: verify `overlayContains` click-through, Notch pull-out drag, fullscreen Cinema Quiet auto-hide, and measure real idle RAM & CPU | `Pending` *(Hardware)* | `desktop/src/main/{overlayHitTest,overlayLifecycle,fullscreen}.ts` | Published idle RAM/CPU benchmarks & glitch-free click-through |
| **W5-04** | Record unedited real proof media: `1x` 30-second hero demo + `3x` 10-second command clips (EN, Hinglish, Music/Notch) + `5` Store screenshots; ship to site & Partner Center | `Pending` *(Media)* | `web/public/reel/`, `microsoft_store/`, Store Partner Center | Real clips live on homepage (`/`) & Microsoft Store (`9P6HJPQZBGFQ`) |

---

## Wave 6 — Campus Beta, Store ASO & Public Growth Launch

*Goal: Reach `50+` active testers, `>= 95%` real-mic command accuracy, `D7 >= 20%`, and run the public monetisation & launch test.*

| ID | Task | Status | Target Files / Channels | Done When |
|---|---|---|---|---|
| **W6-01** | Launch community Discord (`#start-here`, `#bugs`, `#ideas`, `#wins`, `#hinglish-phrases`) and recruit **15 Founding Student Testers** (`Store` installs) | `Pending` *(Community)* | Discord, `web/lib/site.ts` | 15 verified student installs + Discord invite live in footer |
| **W6-02** | Collect telemetry + `/admin/bugs` reports, expand real-mic Hinglish/EN corpus beyond `1,000` test phrasings, and ship weekly *"You asked, we shipped"* patches | `Pending` | `app/command_*.py`, `tests/test_command_harness_1000.py`, `/admin/bugs` | Real-mic offline command success `>= 95%` |
| **W6-03** | Expand beta to **50 students** across partner campuses + `r/developersIndia` tester thread; measure `WAU` and `D7` retention | `Pending` *(Community)* | Discord, Neon telemetry | `>= 30 WAU` and `D7 >= 20%` verified |
| **W6-04** | Finalize Microsoft Store ASO listing (*"KALKI – Voice Assistant for Windows"*, screenshots, 30s video) and evaluate **OV code-signing cert (`~$219/yr`) vs Store-only (`$0`)** | `Pending` *(Owner)* | `marketing/store/LISTING.md`, Partner Center | Store conversion baseline recorded |
| **W6-05** | Run 30-day content & creator sprint (`3 Shorts/Reels/wk`, `10` Hinglish creator demo kits with Pro keys, weekly SEO pages) and run **Pro pricing test (`₹199/mo` / `$4.99/mo` + 50% student discount)** while keeping existing payers grandfathered | `Pending` *(Growth)* | `marketing/`, `docs/GROWTH_AND_POSITIONING_PLAYBOOK.md`, `web/lib/billing/` | `>= 3` creator videos published & paid conversion rate measured |
| **W6-06** | Execute public launch (**Reddit** `r/Windows11`/`r/desktops`, **LinkedIn** build story, **Product Hunt**), evaluate **Paddle** (`5% + $0.50`) for international taxes, and run **Day-90 Go/Pivot/Portfolio KPI Review** (`1,000` installs, `D30 >= 10%`, `2–3%` paid, cost/DAU `<= $0.01`, crash-free `>= 99.5%`) | `Pending` *(Launch)* | Launch channels, billing decision | Written Day-90 decision recorded |
