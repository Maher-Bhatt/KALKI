/**
 * KALKI Marketplace domain catalog, pricing, bundle expansion, manifest builders,
 * and cryptographic verification helpers. Pure (no server-only, DB, or Clerk imports)
 * so both Next.js runtime and `node --test` unit tests import it directly.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Currency, Plan } from "./billing/core.ts";
import type { WebThemeTokens } from "./themes.ts";

export type MarketplaceKind = "theme" | "pet" | "outfit" | "bundle";
export type MarketplaceBadge = "Starter Free" | "Popular" | "Limited Collector" | "Best Value";

export type ThemeTokens = WebThemeTokens;

export interface PetSpec {
  id: string;
  name: string;
  blurb: string;
  fur: string;
  shade: string;
  belly: string;
  inner: string;
  limb: string;
  eye: string;
  earStyle?: "antenna" | "shiba" | "dragon" | "leaf" | "visor";
  crestColor?: string;
}

export interface OutfitSpec {
  hoodies: Array<{
    id: string;
    name: string;
    main: string;
    shade: string;
    trim: string;
  }>;
  defaultAccessory?: {
    hoodie?: string;
    hat?: "none" | "cap" | "beanie" | "headphones" | "crown";
    glasses?: "none" | "shades" | "round" | "visor";
    watch?: boolean;
  };
}

export interface MarketplaceItem {
  id: string;
  kind: MarketplaceKind;
  name: string;
  subtitle: string;
  description: string;
  creator: string;
  version: string;
  badge?: MarketplaceBadge;
  priceInr: number;
  priceUsd: number;
  previewGradient: string;
  previewAccent: string;
  tags: string[];
  /** For themes */
  themePolarity?: "dark" | "light";
  themeTokens?: ThemeTokens;
  /** For collectible pets */
  petSpec?: PetSpec;
  /** For outfit packs */
  outfitSpec?: OutfitSpec;
  /** For bundles */
  includesSkuIds?: string[];
}

export const MEMBER_DISCOUNT: Record<Plan, number> = {
  free: 0,
  pro: 0.2,
  ultra: 0.35,
};

export const MARKETPLACE_CATALOG: readonly MarketplaceItem[] = [
  {
    id: "paper-ink-minimal",
    kind: "theme",
    name: "Paper & Ink Editorial",
    subtitle: "Crisp Japanese stationery light pack",
    description:
      "Tactile warm paper surfaces paired with sumi ink typography and vermilion seal accents. Zero glare for long writing sessions.",
    creator: "KALKI Studio",
    version: "1.0.0",
    badge: "Starter Free",
    priceInr: 0,
    priceUsd: 0,
    previewGradient: "linear-gradient(135deg, #f6f3ec 0%, #ebe5d8 52%, #d8432e 100%)",
    previewAccent: "#c83e2b",
    tags: ["Light", "Minimal", "Typography"],
    themePolarity: "light",
    themeTokens: {
      void: "#ebe5d8",
      inset: "#ede8dd",
      base: "#f6f3ec",
      raised: "#fbf9f4",
      overlay: "#ffffff",
      float: "#ffffff",
      panel: "#f2ede2",
      panel2: "#eae4d7",
      line: "rgba(28, 25, 23, 0.16)",
      ls: "rgba(28, 25, 23, 0.10)",
      lst: "rgba(28, 25, 23, 0.26)",
      text: "#1c1917",
      t2: "#44403c",
      mut: "#78716c",
      faint: "#a8a29e",
      fil: "#c83e2b",
      onFil: "#ffffff",
      accent2: "#ea580c",
      ok: "#15803d",
      warn: "#b45309",
      dng: "#b91c1c",
      glassBg: "rgba(251, 249, 244, 0.88)",
    },
  },
  {
    id: "cyberpunk-gold-pack",
    kind: "theme",
    name: "Cyberpunk Gold Edition",
    subtitle: "Night-city obsidian + electric amber",
    description:
      "Ultra-dense carbon layers with sharp katana-gold highlights, high-legibility code chrome, and amber rim lighting.",
    creator: "KALKI Studio",
    version: "1.0.0",
    badge: "Popular",
    priceInr: 149,
    priceUsd: 2.99,
    previewGradient: "linear-gradient(135deg, #09090d 0%, #171522 50%, #f59e0b 100%)",
    previewAccent: "#f59e0b",
    tags: ["Dark", "Developer", "High Contrast"],
    themePolarity: "dark",
    themeTokens: {
      void: "#050508",
      inset: "#0d0e15",
      base: "#08080c",
      raised: "#151622",
      overlay: "#1d1e2e",
      float: "#25273b",
      panel: "#11121c",
      panel2: "#161724",
      line: "rgba(245, 158, 11, 0.22)",
      ls: "rgba(245, 158, 11, 0.12)",
      lst: "rgba(245, 158, 11, 0.38)",
      text: "#faf7ef",
      t2: "#d6d0c4",
      mut: "#9ca3af",
      faint: "#6b7280",
      fil: "#f59e0b",
      onFil: "#09090b",
      accent2: "#fb7185",
      ok: "#34d399",
      warn: "#fbbf24",
      dng: "#fb7185",
      glassBg: "rgba(21, 22, 34, 0.88)",
    },
  },
  {
    id: "solar-flare-pro",
    kind: "theme",
    name: "Solar Flare Obsidian",
    subtitle: "Molten tangerine + basalt elevation",
    description:
      "Warm pitch surfaces crafted to pair naturally with KALKI's notch and orange-amber signature motion.",
    creator: "KALKI Studio",
    version: "1.0.0",
    priceInr: 199,
    priceUsd: 3.99,
    previewGradient: "linear-gradient(135deg, #0b0706 0%, #24130b 55%, #ff6b2b 100%)",
    previewAccent: "#ff6b2b",
    tags: ["Dark", "Warm", "OLED"],
    themePolarity: "dark",
    themeTokens: {
      void: "#070403",
      inset: "#110a07",
      base: "#0b0706",
      raised: "#1d130e",
      overlay: "#281a13",
      float: "#332219",
      panel: "#160e0a",
      panel2: "#1d130d",
      line: "rgba(255, 140, 82, 0.22)",
      ls: "rgba(255, 140, 82, 0.12)",
      lst: "rgba(255, 140, 82, 0.38)",
      text: "#fff5ee",
      t2: "#e7cfc1",
      mut: "#b08f7e",
      faint: "#7d6052",
      fil: "#ff6b2b",
      onFil: "#090504",
      accent2: "#f59e0b",
      ok: "#4ade80",
      warn: "#facc15",
      dng: "#f87171",
      glassBg: "rgba(29, 19, 14, 0.88)",
    },
  },
  {
    id: "kyoto-blossom-glass",
    kind: "theme",
    name: "Kyoto Blossom Glass",
    subtitle: "Soft sakura silk + slate ink",
    description:
      "Airy porcelain daylight pack with gentle blossom blush cards and deep plum readable typography.",
    creator: "KALKI Studio",
    version: "1.0.0",
    priceInr: 199,
    priceUsd: 3.99,
    previewGradient: "linear-gradient(135deg, #fdf6f8 0%, #fae7ee 52%, #e11d74 100%)",
    previewAccent: "#db2777",
    tags: ["Light", "Aesthetic", "Sakura"],
    themePolarity: "light",
    themeTokens: {
      void: "#f4e6ec",
      inset: "#f7ecf0",
      base: "#fdf7f9",
      raised: "#ffffff",
      overlay: "#fff4f8",
      float: "#ffffff",
      panel: "#faeef3",
      panel2: "#f5e3eb",
      line: "rgba(131, 24, 67, 0.16)",
      ls: "rgba(131, 24, 67, 0.09)",
      lst: "rgba(131, 24, 67, 0.28)",
      text: "#27141d",
      t2: "#583546",
      mut: "#8c6577",
      faint: "#b890a2",
      fil: "#db2777",
      onFil: "#ffffff",
      accent2: "#f43f5e",
      ok: "#15803d",
      warn: "#b45309",
      dng: "#be123c",
      glassBg: "rgba(255, 255, 255, 0.88)",
    },
  },
  {
    id: "pet-spirit-kibo",
    kind: "pet",
    name: "Kibo Sprout",
    subtitle: "Free collectible mint companion",
    description:
      "A gentle botanical sprite with emerald mint cheeks and a glowing leaf crest. Unlocks permanently on your account.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Starter Free",
    priceInr: 0,
    priceUsd: 0,
    previewGradient: "linear-gradient(135deg, #0b241b 0%, #154d38 55%, #5ff0a0 100%)",
    previewAccent: "#5ff0a0",
    tags: ["Pet", "Cute", "Free Drop"],
    petSpec: {
      id: "kibo",
      name: "Kibo",
      blurb: "Mint botanical sprite from Marketplace",
      fur: "#57d996",
      shade: "#38b676",
      belly: "#d7ffea",
      inner: "#20784e",
      limb: "#2b9460",
      eye: "#103b25",
      earStyle: "leaf",
      crestColor: "#9ef8c8",
    },
  },
  {
    id: "pet-astronaut-nova",
    kind: "pet",
    name: "Astro Bot Nova",
    subtitle: "Orbital EVA suit companion",
    description:
      "Deep-space ceramic white chassis with a solar-gold HUD visor and cyan ion thrusters. Permanently stays unlocked across any plan.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Popular",
    priceInr: 249,
    priceUsd: 4.99,
    previewGradient: "linear-gradient(135deg, #0c1324 0%, #1e2d4f 52%, #62f3ff 100%)",
    previewAccent: "#62f3ff",
    tags: ["Pet", "Sci-Fi", "Collectible"],
    petSpec: {
      id: "nova",
      name: "Nova",
      blurb: "Orbital EVA suit bot from Marketplace",
      fur: "#eef4ff",
      shade: "#c9d6ec",
      belly: "#192642",
      inner: "#62f3ff",
      limb: "#9cb0d1",
      eye: "#ffbe3d",
      earStyle: "visor",
      crestColor: "#62f3ff",
    },
  },
  {
    id: "pet-samurai-kuro",
    kind: "pet",
    name: "Kuro Cyber Shiba",
    subtitle: "Night-runner shiba companion",
    description:
      "Midnight indigo cyber-shiba with crimson dojo trim and razor-sharp focus ears. Unlocks permanently in Pet Roster even on Free.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Limited Collector",
    priceInr: 299,
    priceUsd: 5.99,
    previewGradient: "linear-gradient(135deg, #160c1f 0%, #2a173d 55%, #ff4d6d 100%)",
    previewAccent: "#ff4d6d",
    tags: ["Pet", "Cyber", "Collector"],
    petSpec: {
      id: "kuro",
      name: "Kuro",
      blurb: "Night-runner cyber shiba from Marketplace",
      fur: "#2f2c48",
      shade: "#1e1b30",
      belly: "#f3e9dc",
      inner: "#ff4d6d",
      limb: "#221f36",
      eye: "#ff4d6d",
      earStyle: "shiba",
      crestColor: "#f59e0b",
    },
  },
  {
    id: "pet-dragon-draco",
    kind: "pet",
    name: "Draco Byte",
    subtitle: "Pocket jade-gold dragon companion",
    description:
      "Mythic jade scales paired with sun-forged horns and a warm campfire belly glow. Reacts to music, code and Savage mode.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 349,
    priceUsd: 6.99,
    previewGradient: "linear-gradient(135deg, #071e16 0%, #104934 55%, #f59e0b 100%)",
    previewAccent: "#f59e0b",
    tags: ["Pet", "Mythic", "Animated"],
    petSpec: {
      id: "draco",
      name: "Draco",
      blurb: "Jade-gold pocket dragon from Marketplace",
      fur: "#2ca87a",
      shade: "#1d7a57",
      belly: "#ffe3a3",
      inner: "#f59e0b",
      limb: "#186346",
      eye: "#ffe066",
      earStyle: "dragon",
      crestColor: "#f59e0b",
    },
  },
  {
    id: "outfit-founder-hoodie",
    kind: "outfit",
    name: "Founder Gold & Violet Wardrobes",
    subtitle: "2 exclusive hoodie palettes + crown accessory",
    description:
      "Dress any desktop pet in obsidian-gold Founder stitching or ultra-violet fleece, paired with the golden crown & studio shades.",
    creator: "KALKI Wardrobe",
    version: "1.0.0",
    priceInr: 99,
    priceUsd: 1.99,
    previewGradient: "linear-gradient(135deg, #1b1408 0%, #3d2a0c 52%, #ffd34e 100%)",
    previewAccent: "#ffd34e",
    tags: ["Outfit", "Gold", "Accessories"],
    outfitSpec: {
      hoodies: [
        { id: "founder-gold", name: "Founder Gold", main: "#2a200d", shade: "#191206", trim: "#ffd34e" },
        { id: "neon-violet", name: "Neon Violet", main: "#4c1d95", shade: "#2e1065", trim: "#c4b5fd" },
      ],
      defaultAccessory: { hoodie: "founder-gold", hat: "crown", glasses: "round", watch: true },
    },
  },
  {
    id: "outfit-cyber-visor",
    kind: "outfit",
    name: "Phantom Holo & Visor Kit",
    subtitle: "Holo-cyan & phantom-rose jackets + visor",
    description:
      "Street-tech cyberpunk hoodies engineered for late-night debugging sessions, paired with translucent holo visor specs.",
    creator: "KALKI Wardrobe",
    version: "1.0.0",
    priceInr: 129,
    priceUsd: 2.49,
    previewGradient: "linear-gradient(135deg, #071921 0%, #0d3a4a 52%, #22d3ee 100%)",
    previewAccent: "#22d3ee",
    tags: ["Outfit", "Cyberpunk", "Visor"],
    outfitSpec: {
      hoodies: [
        { id: "holo-cyan", name: "Holo Cyan", main: "#0e495c", shade: "#082e3b", trim: "#67e8f9" },
        { id: "phantom-rose", name: "Phantom Rose", main: "#701a3f", shade: "#4a0e28", trim: "#fda4af" },
      ],
      defaultAccessory: { hoodie: "holo-cyan", hat: "headphones", glasses: "visor", watch: true },
    },
  },
  {
    id: "bundle-neon-starter",
    kind: "bundle",
    name: "Neon Night Starter Bundle",
    subtitle: "Cyberpunk Gold + Kuro Shiba + Holo Visor Kit",
    description:
      "Everything you need to transform KALKI into a cyber-noir cockpit. Includes 1 full theme, 1 collectible pet, and 2 street-tech outfits.",
    creator: "KALKI Studio",
    version: "1.0.0",
    badge: "Best Value",
    priceInr: 399,
    priceUsd: 7.99,
    previewGradient: "linear-gradient(135deg, #090910 0%, #2b133d 48%, #f59e0b 100%)",
    previewAccent: "#f59e0b",
    tags: ["Bundle", "Save 30%", "3 Items"],
    includesSkuIds: ["cyberpunk-gold-pack", "pet-samurai-kuro", "outfit-cyber-visor"],
  },
  {
    id: "bundle-zen-collector",
    kind: "bundle",
    name: "Cosmic & Kyoto Collector Vault",
    subtitle: "Kyoto Glass + Astro Nova + Draco Byte + Gold Wardrobe",
    description:
      "Four flagship collectibles bundled at collector pricing. Unlocks permanently across all future versions of KALKI.",
    creator: "KALKI Studio",
    version: "1.0.0",
    badge: "Best Value",
    priceInr: 599,
    priceUsd: 11.99,
    previewGradient: "linear-gradient(135deg, #1b0f21 0%, #0f3b3e 50%, #ff8cb8 100%)",
    previewAccent: "#ff8cb8",
    tags: ["Bundle", "Save 33%", "4 Items"],
    includesSkuIds: ["kyoto-blossom-glass", "pet-astronaut-nova", "pet-dragon-draco", "outfit-founder-hoodie"],
  },
];

export function marketplaceItemById(id: string): MarketplaceItem | undefined {
  const clean = id.trim().toLowerCase();
  return MARKETPLACE_CATALOG.find((item) => item.id === clean);
}

/** Expand bundles into every SKU the user is entitled to install. */
export function expandOwnedSkus(ownedIds: Iterable<string>): string[] {
  const result = new Set<string>();
  for (const raw of ownedIds) {
    const id = String(raw || "").trim().toLowerCase();
    if (!id) continue;
    const item = marketplaceItemById(id);
    if (!item) continue;
    result.add(item.id);
    if (item.includesSkuIds) {
      for (const childId of item.includesSkuIds) {
        if (marketplaceItemById(childId)) result.add(childId);
      }
    }
  }
  return Array.from(result);
}

export interface ComputedPrice {
  currency: Currency;
  baseAmount: number;
  finalAmount: number;
  discountPercent: number;
  smallestUnitAmount: number;
  isFree: boolean;
}

export function computeMarketplacePrice(item: MarketplaceItem, currency: Currency, plan: Plan): ComputedPrice {
  const baseAmount = currency === "INR" ? item.priceInr : item.priceUsd;
  if (baseAmount <= 0) {
    return { currency, baseAmount: 0, finalAmount: 0, discountPercent: 0, smallestUnitAmount: 0, isFree: true };
  }
  const discountRate = MEMBER_DISCOUNT[plan] ?? 0;
  const discountPercent = Math.round(discountRate * 100);
  const rawFinal = baseAmount * (1 - discountRate);
  const finalAmount = currency === "INR" ? Math.max(1, Math.round(rawFinal)) : Number(Math.max(0.5, rawFinal).toFixed(2));
  const smallestUnitAmount = currency === "INR" ? Math.round(finalAmount * 100) : Math.round(finalAmount * 100);
  return {
    currency,
    baseAmount,
    finalAmount,
    discountPercent,
    smallestUnitAmount,
    isFree: false,
  };
}

export function marketplaceInstallUri(item: Pick<MarketplaceItem, "id" | "kind">): string {
  return `kalki://install-pack?id=${encodeURIComponent(item.id)}&kind=${encodeURIComponent(item.kind)}`;
}

export function marketplaceFilename(item: Pick<MarketplaceItem, "id" | "kind">): string {
  const ext =
    item.kind === "theme"
      ? "kalkitheme.json"
      : item.kind === "pet"
        ? "kalkipet.json"
        : item.kind === "outfit"
          ? "kalkioutfit.json"
          : "kalkibundle.json";
  return `${item.id}.${ext}`;
}

export function buildMarketplacePackage(item: MarketplaceItem, ownerUserId: string | null): Record<string, unknown> {
  const issuedAt = new Date().toISOString();
  let unsigned: Record<string, unknown>;

  if (item.kind === "theme" && item.themeTokens && item.themePolarity) {
    unsigned = {
      schemaVersion: 1,
      schema: "kalki.theme.v1",
      marketplaceId: item.id,
      kind: "theme",
      id: item.id,
      name: item.name,
      blurb: item.subtitle,
      author: item.creator,
      polarity: item.themePolarity,
      tier: "free",
      appMinVersion: "2.4.2",
      issuedAt,
      ownerId: ownerUserId || "public",
      tokens: item.themeTokens,
    };
  } else if (item.kind === "pet" && item.petSpec) {
    unsigned = {
      schemaVersion: 1,
      schema: "kalki.pet.v1",
      marketplaceId: item.id,
      kind: "pet",
      id: item.id,
      name: item.name,
      blurb: item.subtitle,
      author: item.creator,
      appMinVersion: "2.4.2",
      issuedAt,
      ownerId: ownerUserId || "public",
      species: item.petSpec,
    };
  } else if (item.kind === "outfit" && item.outfitSpec) {
    unsigned = {
      schemaVersion: 1,
      schema: "kalki.outfit.v1",
      marketplaceId: item.id,
      kind: "outfit",
      id: item.id,
      name: item.name,
      blurb: item.subtitle,
      author: item.creator,
      appMinVersion: "2.4.2",
      issuedAt,
      ownerId: ownerUserId || "public",
      hoodies: item.outfitSpec.hoodies,
      defaultAccessory: item.outfitSpec.defaultAccessory ?? {},
    };
  } else {
    const childPacks = (item.includesSkuIds ?? [])
      .map((childId) => marketplaceItemById(childId))
      .filter((c): c is MarketplaceItem => Boolean(c))
      .map((child) => buildMarketplacePackage(child, ownerUserId));
    unsigned = {
      schemaVersion: 1,
      schema: "kalki.bundle.v1",
      marketplaceId: item.id,
      kind: "bundle",
      id: item.id,
      name: item.name,
      blurb: item.subtitle,
      author: item.creator,
      appMinVersion: "2.4.2",
      issuedAt,
      ownerId: ownerUserId || "public",
      items: childPacks,
    };
  }

  const secret = (process.env.KALKI_MARKETPLACE_SIGNING_SECRET || process.env.KALKI_THEME_SIGNING_SECRET)?.trim();
  if (!secret) return unsigned;
  const signature = createHmac("sha256", secret).update(JSON.stringify(unsigned)).digest("hex");
  return { ...unsigned, signature };
}

/** Razorpay Order checkout signature = HMAC-SHA256(orderId|paymentId, keySecret). */
export function verifyRazorpayOrderSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature.trim())) return false;
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest();
  const given = Buffer.from(signature.trim(), "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
