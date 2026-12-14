# KALKI Themes & Pets Marketplace — Product & Technical Blueprint

> **Status:** **Phase 1 & Phase 2 Core Implemented (`v2.4.2`)** — First-party Marketplace storefront (`/marketplace`), Neon + Clerk entitlement sync (`/api/marketplace/*`, `/api/desktop/me`), Razorpay one-time checkout + refund revocation webhook, 21-token `.kalkitheme.json` packs, collectible `.kalkipet.json` species (`Kibo`, `Nova`, `Kuro`, `Draco`), `.kalkioutfit.json` wardrobes, bundles, and `kalki://install-pack` desktop integration are **live and test-verified**. Phases 3–4 (third-party creator portal + `@kalki/pack` CLI) remain planned.

---

## 1. Product Vision & Monetization Model

KALKI currently bundles tiered appearances (`desktop/src/shared/theme.ts`) and desktop companions (`desktop/src/shared/pets.ts`) inside subscription tiers (`free`, `pro`, `ultra` via `web/lib/billing/core.ts` and `desktop/src/shared/entitlement.ts`). The Marketplace decouples **collectible customization** from **AI/cloud compute subscriptions**, giving users permanent ownership of themes, animated live scenes, desktop pets, and pet outfits.

### Purchase Models
1. **À La Carte Items:**
   - **Themes (`.kalkitheme`)**: Surface token palettes, paired accents, optional typography/glass preset, and optional static SVG/CSS backdrop. Priced ₹79–₹199 INR ($1.99–$3.99 USD).
   - **Desktop Pets (`.kalkipet`)**: Custom companion species, vector/sprite/rigged animation states (`idle`, `wave`, `dance`, `sleep`, `rage`, `smirk`, `dash`, `watch-movie`), custom sound cues, and default outfit. Priced ₹149–₹399 INR ($2.99–$6.99 USD).
   - **Cosmetic Accessory & Outfit Packs**: New `HOODIE_COLORS`, hats, visors, glasses, and seasonal props extending `PetOutfit` in `desktop/src/shared/pets.ts`. Priced ₹49–₹99 INR ($0.99–$1.99 USD).
2. **Curated Bundles & Seasonal Drops:**
   - Theme + Matching Pet + Live Scene bundles (e.g., *Cyberpunk Studio Pack*, *Cozy Rainy Desk Pack*, *Festive Diwali / Winter Drops*) at 25–35% bundle discount.
3. **Subscription Synergy (Pro / Ultra Perks):**
   - Subscription plans (`pro`, `ultra`) retain their included catalog, plus receive an automatic **20% (Pro) / 35% (Ultra) member discount** on Marketplace purchases and early access to limited-edition drops.
   - **Ownership Rule:** Purchased Marketplace items belong to the user's account **permanently**, even if a `pro`/`ultra` subscription later lapses to `free` (unlike subscription-only items which revert cleanly via `effectivePalette` / `petsForPlan`).

---

## 2. Signed Package Formats & Declarative Schemas

To preserve KALKI's desktop security posture, **Marketplace packages MUST remain 100% declarative data + validated static media — zero executable JS, zero Python code, and zero arbitrary raw `<script>` / `<style>` injection.**

### 2.1 `.kalkitheme` Package Format (JSON or ZIP Archive)
For pure token themes, a single `.kalkitheme.json` manifest suffices; for themes with custom wallpaper/backdrop art, a `.kalkitheme` ZIP archive (`<= 5 MB` uncompressed) contains `manifest.json` + sanitized `backdrop.svg` or `backdrop.webp`:

```json
{
  "schemaVersion": 1,
  "kind": "theme",
  "id": "creator-cyber-lotus",
  "version": "1.0.0",
  "appMinVersion": "2.4.2",
  "name": "Cyber Lotus",
  "creator": { "id": "usr_...", "handle": "studio-k" },
  "polarity": "dark",
  "tokens": {
    "void": "#090812",
    "inset": "#07060e",
    "base": "#0c0a18",
    "raised": "#171429",
    "overlay": "#211d38",
    "float": "#2a2547",
    "panel": "#100e1e",
    "panel2": "#141126",
    "line": "#2b2547",
    "ls": "rgba(220, 210, 255, 0.06)",
    "lst": "rgba(220, 210, 255, 0.18)",
    "text": "#f4f1ff",
    "t2": "#d5cef0",
    "mut": "#9e94bf",
    "faint": "#706691",
    "fil": "#ff6fb5",
    "onFil": "#260516",
    "accent2": "#5eead4",
    "ok": "#34d399",
    "warn": "#fbbf24",
    "dng": "#fb7185"
  },
  "assets": {
    "backdrop": "backdrop.webp",
    "backdropSha256": "..."
  },
  "entitlement": {
    "sku": "theme_cyber_lotus",
    "license": "single-user",
    "userId": "user_2abc...",
    "issuedAt": 1797240000000
  },
  "signature": {
    "alg": "Ed25519",
    "keyId": "kalki-mkt-2026-01",
    "sig": "<base64-ed25519-signature-over-canonical-json>"
  }
}
```

### 2.2 `.kalkipet` Package Format (Signed ZIP Archive, `<= 15 MB`)
Builds on the pose and outfit contracts in `desktop/src/renderer/src/pet/Bolt.tsx`, `Mascot.tsx`, and `desktop/src/shared/pets.ts`:

- `manifest.json`:
  - `schemaVersion: 1`, `kind: "pet"`, `id`, `name`, `species`, `version`, `appMinVersion`
  - `rig`: `"vector-layers"` (SVG parts mapped to KALKI pose state machine) or `"sprite-atlas"` (validated PNG/WebP sprite sheet with explicit frame coordinates)
  - `poses`: explicit map for `idle`, `enter`, `wave`, `happy`, `dance`, `sleep`, `wake`, `annoyed`, `rage`, `smirk`, `dash`, `point`, `watch-movie`
  - `paletteDefaults`: `fur`, `shade`, `belly`, `inner`, `limb`, `eye`
  - `sfx`: optional short WAV/OGG cues (`<= 256 KB` each, validated PCM/Vorbis headers)
  - `entitlement` + `signature` (Ed25519 over `manifest.json` canonical payload + SHA-256 hashes of all bundled files)

---

## 3. Web & Backend Technical Architecture (`web/`)

### 3.1 Database Schema (Neon Postgres via `web/lib/db.ts`)
Extend `web/lib/db.ts` (`getNeonDb` / `requireNeonDb`) with dedicated Marketplace tables:

1. **`marketplace_items`**:
   - `id TEXT PRIMARY KEY` (slug, e.g., `cyber-lotus`), `sku TEXT UNIQUE NOT NULL`
   - `kind TEXT NOT NULL CHECK (kind IN ('theme', 'pet', 'outfit', 'bundle'))`
   - `title TEXT NOT NULL`, `description TEXT`, `creator_id TEXT REFERENCES creator_profiles(id)`
   - `price_inr INTEGER NOT NULL`, `price_usd_cents INTEGER NOT NULL`
   - `bundle_item_ids JSONB` (for bundles), `latest_version TEXT NOT NULL`, `package_url TEXT NOT NULL`, `package_sha256 TEXT NOT NULL`
   - `status TEXT NOT NULL CHECK (status IN ('draft', 'in_review', 'published', 'suspended'))`
   - `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`
2. **`marketplace_orders`**:
   - `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL`, `provider TEXT NOT NULL CHECK (provider IN ('razorpay', 'stripe', 'gift'))`
   - `provider_order_id TEXT`, `provider_payment_id TEXT UNIQUE`, `currency TEXT NOT NULL`, `amount_minor INTEGER NOT NULL`, `discount_minor INTEGER DEFAULT 0`
   - `status TEXT NOT NULL CHECK (status IN ('created', 'paid', 'refunded', 'disputed', 'failed'))`
   - `created_at TIMESTAMPTZ`
3. **`marketplace_entitlements`**:
   - `id TEXT PRIMARY KEY`, `user_id TEXT NOT NULL`, `item_id TEXT NOT NULL REFERENCES marketplace_items(id)`, `order_id TEXT REFERENCES marketplace_orders(id)`
   - `status TEXT NOT NULL CHECK (status IN ('active', 'revoked', 'refunded'))`
   - `granted_at TIMESTAMPTZ`, `revoked_at TIMESTAMPTZ`
   - `UNIQUE (user_id, item_id)`
4. **`creator_profiles`**:
   - `id TEXT PRIMARY KEY`, `clerk_user_id TEXT UNIQUE NOT NULL`, `display_name TEXT NOT NULL`, `handle TEXT UNIQUE NOT NULL`
   - `payout_account_ref TEXT`, `status TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'suspended'))`

### 3.2 Checkout & Billing Integration
- **India (INR) & Initial Launch:** Reuse `web/lib/billing/razorpay.ts` pattern using **Razorpay One-Time Orders** (`orders.create` + HMAC signature verify + webhook idempotency via `web/lib/billing/ledger.ts`), rather than recurring subscriptions.
- **Global (USD/EUR) Expansion:** Add Stripe Checkout (`PaymentIntent` / webhook verification) routed by `currencyForRequest` in `web/lib/billing/core.ts` when non-INR currency is resolved.
- **Clerk `privateMetadata` Summary Cache:** Keep a lightweight `kalkiOwnedSkus: string[]` mirror in Clerk `privateMetadata` (updated atomically alongside `marketplace_entitlements`) so `/api/desktop/me` (`web/app/api/desktop/me/route.ts`) returns owned packs with zero extra round-trips on desktop startup.

### 3.3 Backend API Contracts (`web/app/api/marketplace/...` — Planned)
- `GET /api/marketplace/catalog`: Public paginated listing (`?kind=theme|pet|bundle&sort=popular|new&q=...`), prices in geo-resolved currency (`INR`/`USD`), creator info, and preview thumbnails.
- `GET /api/marketplace/entitlements`: Authenticated (`desktopUser` or Clerk `auth()`), returns active `ownedItems[]` + revoked `revokedItemIds[]` for desktop sync.
- `POST /api/marketplace/checkout`: Authenticated + `refuseCrossSite`, creates Razorpay Order (or Stripe Checkout session) with server-locked price and subscriber discount from `planOf(userId)`.
- `POST /api/marketplace/webhook/{razorpay,stripe}`: Verifies webhook signature, marks order `paid`, inserts `marketplace_entitlements`, updates Clerk summary, and issues receipt PDF (`web/lib/billing/receipt.ts`).
- `GET /api/marketplace/items/[id]/download`: Authenticated (`desktopUser` or Clerk `auth()`), verifies active entitlement in `marketplace_entitlements`, mints a short-lived signed manifest/package (embedding `userId` + `issuedAt` + Ed25519 signature), and streams or redirects via signed object-storage URL.

---

## 4. Desktop Sync, Caching & Sandboxed Validation (`desktop/`)

### 4.1 Deep-Link & Background Entitlement Sync
- Extend `desktop/src/main/account.ts` (`PROTOCOL = 'kalki'`) and `desktop/src/main/themes.ts` into a unified `desktop/src/main/marketplace.ts` (Planned):
  - **One-Click Install:** Browser button triggers `kalki://install-pack?id=<itemId>&kind=<theme|pet|bundle>`, handled in `index.ts` `second-instance` / `handleDeepLink`.
  - **Background Sync:** On `initAccount()` and `refreshAccount()` (`desktop/src/main/account.ts`), reconcile local `userData/marketplace/` against `GET /api/marketplace/entitlements`:
    - Newly purchased items from web show up as `"Ready to install"` (or auto-download in background).
    - Items with `status: 'refunded' | 'revoked'` are immediately deactivated from `prefs` (`palette`, `activePet`, `pets`) and purged from local cache.
  - **Offline Grace:** Valid Ed25519-signed packages stored in `userData/marketplace/<kind>/<id>/` continue working offline while the local `account.bin` DPAPI session is valid.

### 4.2 Sandboxed Asset Validation Pipeline (Desktop + Server)
Before any `.kalkitheme` or `.kalkipet` is accepted on upload or loaded in Electron:
1. **Archive Safety:** Reject symlinks, `..` path traversal, >50 files, zip-bombs (`uncompressed <= 15 MB`), and non-allowlisted extensions (allow only `.json`, `.svg`, `.png`, `.webp`, `.wav`, `.ogg`).
2. **Signature & Schema Verification:** Verify Ed25519 signature against pinned public key (`kalki-mkt-2026-01`) + verify SHA-256 of every referenced asset + validate strict JSON schema.
3. **SVG Sanitization:** Strip `<script>`, `onload`/`onclick` event attributes, `<foreignObject>`, external `xlink:href="http..."`, and `@import` rules using a strict XML/SVG allowlist parser before writing to `userData/marketplace/`.
4. **Token & Contrast Guardrails:** Validate every color in `tokens` against strict hex/rgba regex (`^#[0-9a-fA-F]{6,8}$` or `^rgba?\(...\)$`), never allowing raw CSS strings (`url(...)`, `expression(...)`, `;`). Enforce minimum WCAG contrast check between `text`/`base` and `onFil`/`fil` so no theme can render the Settings UI unreadable.
5. **Renderer Isolation:** Serve local pet/backdrop assets via a dedicated read-only Electron custom protocol (`kalki-asset://marketplace/<kind>/<id>/<file>`) scoped strictly inside `userData/marketplace/` with `Content-Security-Policy` disabling scripts on loaded SVG/images.

---

## 5. Creator Pipeline, Submission & Moderation

1. **Creator CLI / Validator (`kalki-pack-cli` — Planned):**
   - `npx @kalki/pack init theme|pet` scaffolds `manifest.json` + preview harness.
   - `npx @kalki/pack validate` runs schema, WCAG contrast, SVG sanitizer, frame-rate/size budget, and visual preview checks locally before submission.
2. **Submission & Automated Pre-Screening:**
   - Creators upload via `/creator/submit` (`web/`). Server runs isolated sandbox validation, strips metadata, generates preview renders, and holds package in `status = 'in_review'`.
3. **Human Review Queue (`web/app/admin/`):**
   - Extending existing admin tools (`web/app/admin/AdminNav.tsx`), reviewers inspect live theme/pet previews, copyright/IP declarations, and age-appropriateness before clicking **Approve & Sign** (which signs with the offline/HSM Ed25519 release key and sets `status = 'published'`).
4. **Revenue Share & Payouts:**
   - Standard **70% Creator / 30% KALKI** split net of payment processor fees (Razorpay ~2% / Stripe ~2.9%+30¢), with monthly payout threshold (₹2,000 / $50) and tax/KYC verification (Razorpay Route / Stripe Connect).

---

## 6. Licensing, Refunds & Edge-Case Rules

- **Multi-PC Entitlement:** One license covers up to **5 active Windows devices** signed into the same KALKI Clerk account.
- **Refund Policy:** 14-day refund window via `/account/billing` (`web/app/account/billing/page.tsx`) if usage/abuse limits aren't tripped; issuing a refund flips `marketplace_entitlements.status` to `'refunded'`, triggers `kalki://` / next-poll revocation in `desktop/src/main/marketplace.ts`, and cleanly falls back to `obsidian-core` / `bolt` without losing user notes, memories, or pet names.
- **Pet Slot Cap Interaction:** Owning Marketplace pets adds **unlocked species** to `PET_SPECIES` in `PetRoster.tsx`; purchased pets do **not** lock behind `pro`/`ultra` plan gates (`petsForPlan` grants owned Marketplace species regardless of subscription tier, while keeping total active simultaneous desktop slot = 1).

---

## 7. Phased Rollout Roadmap

| Phase | Milestone | Scope |
| --- | --- | --- |
| **Phase 1** | **First-Party Storefront & Signed Packs** | Ship `/marketplace` on `getkalki.xyz`, Neon `marketplace_*` tables, Razorpay one-time checkout, Ed25519 pack signing, and `desktop/src/main/marketplace.ts` for first-party Themes & Pet Packs (0 third-party uploads yet). |
| **Phase 2** | **Bundles, Gifting & Member Discounts** | Add multi-item bundles, Pro/Ultra automatic discounts, gift codes / redeemable vouchers, and unified `kalki-asset://` protocol for animated `.kalkipet` packs. |
| **Phase 3** | **Curated Creator Beta** | Invite 10–20 vetted theme & pixel/vector artists using `@kalki/pack` CLI, `/creator` dashboard, admin review queue, and automated payout ledger. |
| **Phase 4** | **Open Community Marketplace** | Open self-serve creator onboarding with KYC, automated security & WCAG CI gates, ratings/reviews, and Stripe global multi-currency payouts. |
