# KALKI Project Audit & Before-vs-After Comparison (`d960fe2` -> `v2.4.2` + Marketplace)

**Audit Date:** 2026-12-14  
**Scope:** End-to-end engineering, security, feature, UX, build, and packaging audit comparing baseline `d960fe2` (`main`) against current `v2.4.2` (`audit/optimize-and-harden` + Marketplace release candidate).

---

## 1. Quantitative Comparison (`d960fe2` vs Current `v2.4.2`)

| Dimension | Baseline (`d960fe2` on `main`) | Current (`v2.4.2` + Marketplace) | Delta / Verified Change |
| --- | --- | --- | --- |
| **Core Server Monolith (`app/server.py`)** | `4,284` lines | `2,039` lines | **-52.4%** (`-2,245` lines extracted into `local_commands.py`, `lifecycle.py`, `memory_hooks.py`, `chat_engine.py`) |
| **Electron Main Entry (`desktop/src/main/index.ts`)** | `2,019` lines | `367` lines | **-81.8%** (split into `windowFactory.ts`, `ipcHandlers.ts`, `overlayControllers.ts`, `accountLifecycle.ts`, `accountUtils.ts`, `dndRegistry.ts`) |
| **Settings UI (`desktop/src/renderer/src/pages/Settings.tsx`)** | `2,275` lines | `433` lines | **-81.0%** (modular `components/settings/*.tsx` tabs) |
| **System & Security UI (`SystemPage.tsx`)** | `1,997` lines | `569` lines | **-71.5%** (modular `components/system/*.tsx` panels) |
| **Dynamic Notch Overlay (`NotchWindow.tsx`)** | `1,747` lines | `566` lines | **-67.6%** (split into `notch/NotchPrimitives`, `NotchTilesDeck`, `NotchViews`, `useNotchUtilities`) |
| **Codebase Module Footprint** | `app/`: `128` Python files | `app/`: `132` Python files (`40,604` lines) · `desktop/src/`: `128` TS/TSX (`35,187` lines) · `web/`: `192` TS/TSX (`19,995` lines) | Modular single-responsibility layout across all 3 workspaces |
| **`shell=True` / bare `except:` hits in `app/`** | Legacy broad handlers | **`0`** suspicious hits (`Select-String` verified) | Full elimination of silent bare exceptions & unsafe shell execution |
| **Python Automated Tests** | Legacy baseline | **`1,215` collected (`pytest -q`: exit 0, 1 skipped)** + `ruff check` + `version_check.py` | Clean pass including `1000/1000` NLU command harness, host-exec security & SSRF regression suites |
| **Desktop Automated Tests** | Pre-Marketplace suite | **`79/79` passing (`tsc --noEmit` + `node --test`)** | Added collectible Marketplace pet unlock, roster slot, and refund revocation coverage |
| **Web Typecheck, Lint, Tests & Production Build** | Pre-Marketplace web | **`76/76` tests pass (`64` core + `12` react-server)** · `eslint` `0` errors · `next build` **`80/80` routes** | Added `/marketplace` + `/api/marketplace/*` + Razorpay one-time order tests |

---

## 2. Capability & Architecture Improvements

### A. First-Party Themes & Pets Marketplace (`web/` + `desktop/`) — **New**
- **Web Storefront (`/marketplace`):** Searchable, filterable storefront (`All Packs`, `Themes`, `Desktop Pets`, `Outfits`, `Bundles`) with live interactive theme previews, animated pet previews, Pro (`20% off`) & Ultra (`35% off`) member discounts, server-locked INR/USD geo pricing (`requestGeo`), Starter Free 1-click claim, and Razorpay One-Time Order Checkout (`web/lib/marketplace.ts`, `web/components/marketplace/MarketplaceClient.tsx`).
- **Backend Order & Entitlement Pipeline (`web/app/api/marketplace/*`, `web/lib/marketplaceDb.ts`):**
  - `GET /api/marketplace/catalog` — public catalog resolved with geo currency, member discounts, and account ownership status.
  - `POST /api/marketplace/checkout` & `POST /api/marketplace/verify` — free-item instant claim or server-verified Razorpay order creation + HMAC-SHA256 signature verification (`order_id|payment_id`).
  - `POST /api/marketplace/webhook/razorpay` — idempotent event processing for `order.paid` / `payment.captured` and automatic entitlement revocation on `refund.processed` / `payment.refunded`.
  - `GET /api/marketplace/entitlements` & `GET /api/marketplace/items/[id]/download` — signed declarative pack downloads (`.kalkitheme.json` matching the full 21-token schema, `.kalkipet.json`, `.kalkioutfit.json`, `.kalkibundle.json`) gated strictly by active Clerk + Neon entitlement.
  - `/api/desktop/me` — mirrors active `ownedMarketplaceIds` directly to Electron on launch/focus refresh.
  - `/account` & `/account/invoices` — surface permanent Owned Marketplace Library cards (with 1-click `kalki://install-pack` install links & JSON export) and Marketplace Order ledger rows.
- **Desktop Integration (`desktop/src/`):**
  - `desktop/src/shared/pets.ts` & `desktop/src/renderer/src/pet/Bolt.tsx` — collectible species (`Kibo`, `Nova`, `Kuro`, `Draco`) and collectible hoodie styles (`founder-gold`, `neon-violet`, `holo-cyan`, `phantom-rose`) unlock cleanly across any subscription tier when owned, get dedicated SVG ears/crests/tails, and revert safely to `bolt` on refund revocation.
  - `desktop/src/main/themes.ts` & `desktop/src/main/index.ts` — handle `kalki://install-pack?id=...&kind=...` deep links, enforce 21-token theme & signature validation, automatically reconcile entitlements on sign-in/refresh, and purge refunded files.

### B. Core Assistant, Voice, Hardware, Analytics & UI Upgrades (`v2.4.2`)
- **Voice & Emotion Restoration (`app/tts_service.py`, `desktop/src/renderer/src/audio/voiceEngine.ts`):** Restored `edge-tts` neural synthesis (`TTS_PROVIDER="edge"`), `TTS_EMOTIONS` tuning, all 7 voices unlocked across locales/plans, uncapped Savage Mode & TTS playback lengths.
- **Hardware Reliability:** Hardened WinRT/COM initialization (`CoInitializeEx` guards), DDC/CI & WMI display controls, and system telemetry stability.
- **Home vs Chat Split & Cybersecurity Toolkit:** Separated Home dashboard from focused Chat in `Shell.tsx` / `Home.tsx`, expanded `CyberToolkitPanel.tsx`, and locked down unauthenticated/abusive offensive paths (`/api/cyber/revshell` returns HTTP `403`, `/api/system/exec` requires signed approval token).
- **Automated Screen Time & App Analytics:** Auto-enabled `SCREEN_TIME_ENABLED=True` and upgraded `AnalyticsPage.tsx` without requiring manual opt-in friction.
- **15 Built-in Curated Themes (`/themes`):** 5 Free, 5 Pro, and 5 Ultra dark+light surface systems synced via `kalki://install-theme`.

---

## 3. Distribution & Packaging Verification
- **Single-Version Alignment (`tests/version_check.py`):** `app/version.py` (`2.4.2`), `desktop/package.json` (`2.4.2`), `microsoft_store/AppxManifest.xml` (`2.4.2.0` verified identity `MaherBhatt.Kalki`), and `app/build_tools/file_version_info.txt` match cleanly.
- **Desktop Binaries:** Frozen PyInstaller sidecar (`KALKI_Server.exe`) + Electron Vite bundle + NSIS Installer (`KALKI-2.4.2-win-x64.exe`), MSI (`KALKI-2.4.2-win-x64.msi`), and Microsoft Store MSIX (`microsoft_store/output/KALKI.msix`) validated locally via `makeappx.exe` & `validate.ps1`.
- **Remaining Owner / Live Ops Gates (external consoles):** Partner Center upload/certification of `KALKI.msix`, Vercel production env checks (`RAZORPAY_*`, `KALKI_MARKETPLACE_SIGNING_SECRET`, Neon DB live migration auto-run on first request), and filling verified store ratings/community links in `web/lib/site.ts`.
