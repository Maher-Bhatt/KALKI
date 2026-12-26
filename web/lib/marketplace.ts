/**
 * KALKI Marketplace domain catalog, pricing, bundle expansion, manifest builders,
 * and cryptographic verification helpers. Pure (no server-only, DB, or Clerk imports)
 * so both Next.js runtime and `node --test` unit tests import it directly.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Currency, Plan } from "./billing/core.ts";
import { darkThemeTokens, GENERATED_THEME_SEEDS, lightThemeTokens, type CompactThemeSeed } from "./marketplaceCatalogData.ts";
import type { WebThemeTokens } from "./themes.ts";

export type MarketplaceKind = "theme" | "pet" | "outfit" | "bundle";
export type MarketplaceBadge = "Starter Free" | "Popular" | "Limited Collector" | "Best Value";

export type ThemeTokens = WebThemeTokens;

export type LivePresetId =
  | "campfire" | "pookie" | "synthwave" | "rain" | "golden" | "aurora"
  | "space" | "sakura" | "ocean" | "matrix" | "volcano" | "blizzard"
  | "cyber-hud" | "tactical-reticle" | "arc-reactor" | "spider-web"
  | "mystic-mandala" | "lightning-storm" | "ember-dragon" | "ghost-phantom"
  | "aura-pulse" | "voxel-world" | "plasma-wave" | "star-warp";

export interface LiveThemeSpec {
  edition?: string
  preset: LivePresetId;
  bgTop: string;
  bgBottom: string;
  glowA: string;
  glowB: string;
  particleColor: string;
  gridColor?: string;
  speed?: number;
  scanlines?: boolean;
}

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
  bodyStyle?: "robot" | "chibi" | "drake" | "ghost" | "mecha";
  earStyle?:
    | "antenna" | "shiba" | "dragon" | "leaf" | "visor"
    | "volt-ears" | "flame-horn" | "shell-crest" | "ghost-spikes" | "aura-ears"
    | "psychic-ears" | "iron-helm" | "spider-mask" | "panther-ears" | "mystic-halo"
    | "viking-wings" | "oni-horns" | "voxel-cube" | "knight-horns" | "kitsune-ears"
    | "crown-crest" | "cat-hood";
  tailStyle?: "none" | "volt" | "flame" | "drake" | "ghost" | "aura" | "fluffy" | "cable" | "leaf";
  chestCore?: "led" | "arc" | "spider" | "volt" | "mystic" | "emerald" | "matrix" | "triforce" | "none";
  crestColor?: string;
  cheekColor?: string;
  auraColor?: string;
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
  preview?: {
    scene?: { preset: LivePresetId; top: string; bottom: string; edition?: string };
    petId?: string;
    garments?: { name: string; main: string; trim: string }[];
  };
  /** For themes */
  themePolarity?: "dark" | "light";
  themeTokens?: ThemeTokens;
  liveSpec?: LiveThemeSpec;
  /** For collectible pets */
  petSpec?: PetSpec;
  /** For outfit packs */
  outfitSpec?: OutfitSpec;
  /** For bundles */
  includesSkuIds?: string[];
}

function buildThemeItemFromSeed(seed: CompactThemeSeed): MarketplaceItem {
  const tokens =
    seed.polarity === "light"
      ? lightThemeTokens(
          seed.voidHex,
          seed.baseHex,
          seed.raisedHex,
          seed.panelHex,
          seed.textHex || "#18181b",
          seed.filHex,
          seed.accent2Hex,
        )
      : darkThemeTokens(
          seed.voidHex,
          seed.baseHex,
          seed.raisedHex,
          seed.panelHex,
          seed.filHex,
          seed.onFilHex,
          seed.accent2Hex,
        );

  return {
    id: seed.id,
    kind: "theme",
    name: seed.name,
    subtitle: seed.subtitle,
    description: seed.description,
    creator: "KALKI Workshop",
    version: "1.0.0",
    ...(seed.badge ? { badge: seed.badge } : {}),
    priceInr: seed.priceInr,
    priceUsd: seed.priceUsd,
    previewGradient: `linear-gradient(135deg, ${seed.voidHex} 0%, ${seed.raisedHex} 54%, ${seed.filHex} 100%)`,
    previewAccent: seed.filHex,
    tags: ["Live", seed.polarity === "light" ? "Light" : "Dark", seed.category],
    themePolarity: seed.polarity,
    themeTokens: tokens,
    liveSpec: {
      preset: seed.preset,
      bgTop: seed.voidHex,
      bgBottom: seed.baseHex,
      glowA: seed.filHex,
      glowB: seed.accent2Hex,
      particleColor: seed.particleHex || seed.filHex,
      ...(seed.gridHex ? { gridColor: seed.gridHex } : {}),
      speed: 1,
      scanlines: Boolean(seed.scanlines),
    },
  };
}

export const MEMBER_DISCOUNT: Record<Plan, number> = {
  free: 0,
  pro: 0.2,
  ultra: 0.35,
};

const listings: readonly MarketplaceItem[] = [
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
    tags: ["Live", "Light", "Minimal Light"],
    themePolarity: "light",
    liveSpec: {
      preset: "golden",
      bgTop: "#ebe5d8",
      bgBottom: "#f6f3ec",
      glowA: "#c83e2b",
      glowB: "#ea580c",
      particleColor: "#c83e2b",
      speed: 0.85,
      scanlines: false,
    },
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
    tags: ["Live", "Dark", "Gaming"],
    themePolarity: "dark",
    liveSpec: {
      preset: "cyber-hud",
      bgTop: "#050508",
      bgBottom: "#0b0c14",
      glowA: "#f59e0b",
      glowB: "#fb7185",
      particleColor: "#fbbf24",
      gridColor: "#f59e0b",
      speed: 1,
      scanlines: true,
    },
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
    tags: ["Live", "Dark", "Sci-Fi & Cyber"],
    themePolarity: "dark",
    liveSpec: {
      preset: "volcano",
      bgTop: "#070403",
      bgBottom: "#140b08",
      glowA: "#ff6b2b",
      glowB: "#f59e0b",
      particleColor: "#fb923c",
      speed: 1,
      scanlines: false,
    },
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
    tags: ["Live", "Light", "Anime & Nature"],
    themePolarity: "light",
    liveSpec: {
      preset: "sakura",
      bgTop: "#f4e6ec",
      bgBottom: "#fdf7f9",
      glowA: "#db2777",
      glowB: "#f43f5e",
      particleColor: "#f472b6",
      speed: 0.9,
      scanlines: false,
    },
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
  ...GENERATED_THEME_SEEDS.map(buildThemeItemFromSeed),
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
    tags: ["Pet", "Pokemon-Style", "Starter Free"],
    petSpec: {
      id: "kibo", name: "Kibo", blurb: "Mint botanical sprite from Marketplace",
      fur: "#57d996", shade: "#38b676", belly: "#d7ffea", inner: "#20784e", limb: "#2b9460", eye: "#103b25",
      bodyStyle: "chibi", earStyle: "leaf", tailStyle: "leaf", chestCore: "emerald", crestColor: "#9ef8c8", cheekColor: "#22c55e",
    },
  },
  {
    id: "pet-volt-pika",
    kind: "pet",
    name: "Voltchu Spark",
    subtitle: "Electric pocket mouse with zigzag lightning tail",
    description: "Zippy golden pocket companion with crimson thunder cheeks and a reactive zigzag lightning tail.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Popular",
    priceInr: 99,
    priceUsd: 1.99,
    previewGradient: "linear-gradient(135deg, #1b1605 0%, #3d310a 54%, #facc15 100%)",
    previewAccent: "#facc15",
    tags: ["Pet", "Pokemon-Style", "Animated"],
    petSpec: {
      id: "pika", name: "Voltchu", blurb: "Electric pocket mouse companion",
      fur: "#facc15", shade: "#eab308", belly: "#fef9c3", inner: "#b45309", limb: "#eab308", eye: "#18181b",
      bodyStyle: "chibi", earStyle: "volt-ears", tailStyle: "volt", chestCore: "volt", crestColor: "#18181b", cheekColor: "#ef4444", auraColor: "#fde047",
    },
  },
  {
    id: "pet-ember-ignis",
    kind: "pet",
    name: "Ignis Flare Wyrm",
    subtitle: "Blazing fire drake with burning ember tail",
    description: "Fierce miniature flame wyrm with molten horns and a crackling golden tail flame.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Popular",
    priceInr: 149,
    priceUsd: 2.99,
    previewGradient: "linear-gradient(135deg, #1c0904 0%, #4d1908 54%, #f97316 100%)",
    previewAccent: "#f97316",
    tags: ["Pet", "Pokemon-Style", "Fire"],
    petSpec: {
      id: "ignis", name: "Ignis Wyrm", blurb: "Blazing pocket fire-drake",
      fur: "#ea580c", shade: "#c2410c", belly: "#fde68a", inner: "#fef08a", limb: "#c2410c", eye: "#0f172a",
      bodyStyle: "drake", earStyle: "flame-horn", tailStyle: "flame", chestCore: "volt", crestColor: "#fb923c", auraColor: "#f97316",
    },
  },
  {
    id: "pet-aqua-tide",
    kind: "pet",
    name: "Tide Shell Buddy",
    subtitle: "Cerulean water turtle sprite with cool swirl crest",
    description: "Laid-back azure hydro companion that keeps cool under heavy compiles.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 99,
    priceUsd: 1.99,
    previewGradient: "linear-gradient(135deg, #071928 0%, #0e3d62 54%, #38bdf8 100%)",
    previewAccent: "#38bdf8",
    tags: ["Pet", "Pokemon-Style", "Cute"],
    petSpec: {
      id: "squirt", name: "Tide Shell", blurb: "Cool cerulean water sprite",
      fur: "#38bdf8", shade: "#0284c7", belly: "#fef3c7", inner: "#b45309", limb: "#0ea5e9", eye: "#0f172a",
      bodyStyle: "chibi", earStyle: "shell-crest", tailStyle: "fluffy", chestCore: "none", crestColor: "#fbbf24", cheekColor: "#7dd3fc", auraColor: "#38bdf8",
    },
  },
  {
    id: "pet-shadow-grin",
    kind: "pet",
    name: "Shadow Grin Spirit",
    subtitle: "Mischievous ultraviolet ghost phantom",
    description: "Plum ghost sprite with spiked shadow crown and glowing neon ruby eyes.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 149,
    priceUsd: 2.99,
    previewGradient: "linear-gradient(135deg, #130726 0%, #2d1157 54%, #a855f7 100%)",
    previewAccent: "#a855f7",
    tags: ["Pet", "Pokemon-Style", "Ghost"],
    petSpec: {
      id: "gloom", name: "Shadow Grin", blurb: "Ultraviolet shadow spirit",
      fur: "#4c1d95", shade: "#2e1065", belly: "#581c87", inner: "#f43f5e", limb: "#3b0764", eye: "#ff2e63",
      bodyStyle: "ghost", earStyle: "ghost-spikes", tailStyle: "ghost", chestCore: "none", crestColor: "#a855f7", auraColor: "#c084fc",
    },
  },
  {
    id: "pet-aura-lu",
    kind: "pet",
    name: "Aura Steel Jackal",
    subtitle: "Martial cobalt jackal with pulsing chakra waves",
    description: "Disciplined aura fighter channeling focused cyan energy for deep work blocks.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Limited Collector",
    priceInr: 179,
    priceUsd: 3.49,
    previewGradient: "linear-gradient(135deg, #071026 0%, #102a63 54%, #3b82f6 100%)",
    previewAccent: "#60a5fa",
    tags: ["Pet", "Pokemon-Style", "Collector"],
    petSpec: {
      id: "aura", name: "Aura Jackal", blurb: "Cobalt martial aura companion",
      fur: "#2563eb", shade: "#1e3a8a", belly: "#e2e8f0", inner: "#0f172a", limb: "#1e293b", eye: "#ef4444",
      bodyStyle: "chibi", earStyle: "aura-ears", tailStyle: "aura", chestCore: "emerald", crestColor: "#60a5fa", auraColor: "#3b82f6",
    },
  },
  {
    id: "pet-psi-mew",
    kind: "pet",
    name: "Psi Nova Sprite",
    subtitle: "Cosmic pink psychic sprite",
    description: "Floaty pastel rose psychic companion with starry sky eyes.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 129,
    priceUsd: 2.49,
    previewGradient: "linear-gradient(135deg, #210a1a 0%, #4d193d 54%, #f472b6 100%)",
    previewAccent: "#f472b6",
    tags: ["Pet", "Pokemon-Style", "Mythic"],
    petSpec: {
      id: "psy", name: "Psi Nova", blurb: "Cosmic rose psychic companion",
      fur: "#f9a8d4", shade: "#f472b6", belly: "#fdf2f8", inner: "#be185d", limb: "#f472b6", eye: "#38bdf8",
      bodyStyle: "ghost", earStyle: "psychic-ears", tailStyle: "fluffy", chestCore: "mystic", crestColor: "#f9a8d4", auraColor: "#f472b6",
    },
  },
  {
    id: "pet-iron-mk85",
    kind: "pet",
    name: "MK-85 Arc Sentinel",
    subtitle: "Crimson-gold superhero armor bot with Arc Reactor",
    description: "Armored flight companion powered by a glowing triangular cyan Arc Reactor chest core.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    badge: "Limited Collector",
    priceInr: 199,
    priceUsd: 3.99,
    previewGradient: "linear-gradient(135deg, #1b0507 0%, #521015 52%, #facc15 100%)",
    previewAccent: "#facc15",
    tags: ["Pet", "Superhero HUD", "Sci-Fi"],
    petSpec: {
      id: "stark", name: "MK-85 Sentinel", blurb: "Crimson-gold Arc Sentinel bot",
      fur: "#b91c1c", shade: "#7f1d1d", belly: "#111827", inner: "#facc15", limb: "#991b1b", eye: "#67e8f9",
      bodyStyle: "robot", earStyle: "iron-helm", tailStyle: "none", chestCore: "arc", crestColor: "#facc15", auraColor: "#38bdf8",
    },
  },
  {
    id: "pet-web-peter",
    kind: "pet",
    name: "Arachnid Web Bot",
    subtitle: "Scarlet & cobalt web-hero sprite",
    description: "Agile wall-crawling buddy sporting geometric white mask lenses and chest spider emblem.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    badge: "Popular",
    priceInr: 179,
    priceUsd: 3.49,
    previewGradient: "linear-gradient(135deg, #14081c 0%, #520d1a 52%, #ef4444 100%)",
    previewAccent: "#ef4444",
    tags: ["Pet", "Superhero HUD", "Animated"],
    petSpec: {
      id: "spidey", name: "Arachnid Pulse", blurb: "Scarlet web-hero companion",
      fur: "#dc2626", shade: "#991b1b", belly: "#1d4ed8", inner: "#111827", limb: "#1e3a8a", eye: "#ffffff",
      bodyStyle: "chibi", earStyle: "spider-mask", tailStyle: "cable", chestCore: "spider", crestColor: "#111827", auraColor: "#ef4444",
    },
  },
  {
    id: "pet-wakanda-panther",
    kind: "pet",
    name: "Vibranium Claw Cub",
    subtitle: "Stealth obsidian panther with purple kinetic glow",
    description: "Sleek jet panther channeling stored ultraviolet Vibranium energy lines.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    priceInr: 199,
    priceUsd: 3.99,
    previewGradient: "linear-gradient(135deg, #09070f 0%, #24163b 54%, #a855f7 100%)",
    previewAccent: "#a855f7",
    tags: ["Pet", "Superhero HUD", "Stealth"],
    petSpec: {
      id: "panther", name: "Vibranium Claw", blurb: "Obsidian Vibranium panther",
      fur: "#18181b", shade: "#09090b", belly: "#27272a", inner: "#a855f7", limb: "#18181b", eye: "#e9d5ff",
      bodyStyle: "chibi", earStyle: "panther-ears", tailStyle: "fluffy", chestCore: "mystic", crestColor: "#c084fc", auraColor: "#a855f7",
    },
  },
  {
    id: "pet-mystic-sorcerer",
    kind: "pet",
    name: "Sanctum Mystic Owl",
    subtitle: "Supreme mage sprite with spinning mandala halo",
    description: "Levitating mystic companion orbited by golden eldritch seals and time-stone emerald eyes.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    priceInr: 179,
    priceUsd: 3.49,
    previewGradient: "linear-gradient(135deg, #1b0b07 0%, #3d1616 52%, #fbbf24 100%)",
    previewAccent: "#fbbf24",
    tags: ["Pet", "Superhero HUD", "Mystic"],
    petSpec: {
      id: "mystic", name: "Sanctum Mage", blurb: "Eldritch mandala sorcerer companion",
      fur: "#7f1d1d", shade: "#450a0a", belly: "#1e3a8a", inner: "#fbbf24", limb: "#991b1b", eye: "#4ade80",
      bodyStyle: "ghost", earStyle: "mystic-halo", tailStyle: "aura", chestCore: "mystic", crestColor: "#fbbf24", auraColor: "#f59e0b",
    },
  },
  {
    id: "pet-thunder-odinson",
    kind: "pet",
    name: "Stormbreaker Cub",
    subtitle: "Winged Asgard helm companion with lightning tail",
    description: "Fearless sky-forged thunder buddy gleaming with forged silver helm wings.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    priceInr: 199,
    priceUsd: 3.99,
    previewGradient: "linear-gradient(135deg, #0b1322 0%, #1d3557 54%, #38bdf8 100%)",
    previewAccent: "#38bdf8",
    tags: ["Pet", "Superhero HUD", "Thunder"],
    petSpec: {
      id: "thor", name: "Stormbreaker", blurb: "Winged Asgard thunder cub",
      fur: "#475569", shade: "#1e293b", belly: "#b91c1c", inner: "#cbd5e1", limb: "#334155", eye: "#7dd3fc",
      bodyStyle: "chibi", earStyle: "viking-wings", tailStyle: "volt", chestCore: "volt", crestColor: "#e2e8f0", auraColor: "#38bdf8",
    },
  },
  {
    id: "pet-gamma-titan",
    kind: "pet",
    name: "Gamma Reactor Titan",
    subtitle: "Neon emerald powerhouse companion",
    description: "Unstoppable emerald powerhouse channeling bright gamma crystal energy.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    priceInr: 129,
    priceUsd: 2.49,
    previewGradient: "linear-gradient(135deg, #06180c 0%, #104521 54%, #22c55e 100%)",
    previewAccent: "#22c55e",
    tags: ["Pet", "Superhero HUD", "Power"],
    petSpec: {
      id: "hulk", name: "Gamma Titan", blurb: "Emerald powerhouse companion",
      fur: "#22c55e", shade: "#15803d", belly: "#bbf7d0", inner: "#4c1d95", limb: "#16a34a", eye: "#14532d",
      bodyStyle: "chibi", earStyle: "oni-horns", tailStyle: "none", chestCore: "emerald", crestColor: "#86efac", auraColor: "#22c55e",
    },
  },
  {
    id: "pet-katana-merc",
    kind: "pet",
    name: "Katana Crimson Merc",
    subtitle: "Savagely funny crimson antihero buddy",
    description: "Fourth-wall-breaking crimson tactical buddy built for Savage mode roasts.",
    creator: "KALKI Armory Lab",
    version: "1.0.0",
    priceInr: 149,
    priceUsd: 2.99,
    previewGradient: "linear-gradient(135deg, #170507 0%, #4d0d15 54%, #e11d48 100%)",
    previewAccent: "#e11d48",
    tags: ["Pet", "Superhero HUD", "Savage"],
    petSpec: {
      id: "merc", name: "Katana Merc", blurb: "Crimson antihero companion",
      fur: "#b91c1c", shade: "#7f1d1d", belly: "#18181b", inner: "#18181b", limb: "#27272a", eye: "#ffffff",
      bodyStyle: "chibi", earStyle: "cat-hood", tailStyle: "none", chestCore: "none", crestColor: "#e11d48", auraColor: "#f43f5e",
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
      id: "nova", name: "Nova", blurb: "Orbital EVA suit bot from Marketplace",
      fur: "#eef4ff", shade: "#c9d6ec", belly: "#192642", inner: "#62f3ff", limb: "#9cb0d1", eye: "#ffbe3d",
      bodyStyle: "robot", earStyle: "visor", tailStyle: "none", chestCore: "led", crestColor: "#62f3ff",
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
    tags: ["Pet", "Gaming", "Collector"],
    petSpec: {
      id: "kuro", name: "Kuro", blurb: "Night-runner cyber shiba from Marketplace",
      fur: "#2f2c48", shade: "#1e1b30", belly: "#f3e9dc", inner: "#ff4d6d", limb: "#221f36", eye: "#ff4d6d",
      bodyStyle: "chibi", earStyle: "shiba", tailStyle: "fluffy", chestCore: "matrix", crestColor: "#f59e0b",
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
    tags: ["Pet", "Gaming", "Mythic"],
    petSpec: {
      id: "draco", name: "Draco", blurb: "Jade-gold pocket dragon from Marketplace",
      fur: "#2ca87a", shade: "#1d7a57", belly: "#ffe3a3", inner: "#f59e0b", limb: "#186346", eye: "#ffe066",
      bodyStyle: "drake", earStyle: "dragon", tailStyle: "drake", chestCore: "triforce", crestColor: "#f59e0b",
    },
  },
  {
    id: "pet-hollow-vessel",
    kind: "pet",
    name: "Hollow Cavern Vessel",
    subtitle: "Horned pale bug-knight wrapped in shadow",
    description: "Silent pale masked explorer watching over your code from dark cavern ledges.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 149,
    priceUsd: 2.99,
    previewGradient: "linear-gradient(135deg, #080b10 0%, #1c2432 54%, #cbd5e1 100%)",
    previewAccent: "#e2e8f0",
    tags: ["Pet", "Gaming", "Indie"],
    petSpec: {
      id: "knight", name: "Hollow Vessel", blurb: "Pale horned cavern knight",
      fur: "#f8fafc", shade: "#cbd5e1", belly: "#1e293b", inner: "#0f172a", limb: "#090d16", eye: "#020617",
      bodyStyle: "chibi", earStyle: "knight-horns", tailStyle: "ghost", chestCore: "none", crestColor: "#f8fafc", auraColor: "#94a3b8",
    },
  },
  {
    id: "pet-voxel-creeper",
    kind: "pet",
    name: "Voxel Block Bot",
    subtitle: "Free block-crafted emerald cube companion",
    description: "Minimalist emerald-block desktop buddy forged for sandbox builders.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Starter Free",
    priceInr: 0,
    priceUsd: 0,
    previewGradient: "linear-gradient(135deg, #071b0d 0%, #124520 54%, #4ade80 100%)",
    previewAccent: "#4ade80",
    tags: ["Pet", "Gaming", "Starter Free"],
    petSpec: {
      id: "vox", name: "Voxel Bot", blurb: "Block-crafted emerald companion",
      fur: "#16a34a", shade: "#15803d", belly: "#052e16", inner: "#86efac", limb: "#166534", eye: "#bbf7d0",
      bodyStyle: "robot", earStyle: "voxel-cube", tailStyle: "none", chestCore: "matrix", crestColor: "#4ade80",
    },
  },
  {
    id: "pet-mecha-unit01",
    kind: "pet",
    name: "Unit-01 Mecha Bot",
    subtitle: "Violet bio-mecha companion with neon lime horn",
    description: "Sharp cyber-violet mecha desktop droid glowing with acid-lime core telemetry.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    badge: "Limited Collector",
    priceInr: 199,
    priceUsd: 3.99,
    previewGradient: "linear-gradient(135deg, #160926 0%, #3b1366 54%, #a3e635 100%)",
    previewAccent: "#a3e635",
    tags: ["Pet", "Gaming", "Mecha"],
    petSpec: {
      id: "eva", name: "Unit-01 Mecha", blurb: "Violet bio-mecha companion",
      fur: "#5b21b6", shade: "#3b0764", belly: "#111827", inner: "#a3e635", limb: "#4c1d95", eye: "#bef264",
      bodyStyle: "robot", earStyle: "oni-horns", tailStyle: "cable", chestCore: "arc", crestColor: "#a3e635", auraColor: "#a855f7",
    },
  },
  {
    id: "pet-valor-agent",
    kind: "pet",
    name: "Radiant Kitsune",
    subtitle: "Esports tactical kitsune with crimson visor",
    description: "Precision tactical fox companion cheering you through late-night ranked clutches.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 129,
    priceUsd: 2.49,
    previewGradient: "linear-gradient(135deg, #0b111c 0%, #1c283d 54%, #ff4655 100%)",
    previewAccent: "#ff4655",
    tags: ["Pet", "Gaming", "Esports"],
    petSpec: {
      id: "valor", name: "Radiant Kitsune", blurb: "Tactical esports kitsune",
      fur: "#1e293b", shade: "#0f172a", belly: "#f1f5f9", inner: "#f43f5e", limb: "#334155", eye: "#fb7185",
      bodyStyle: "chibi", earStyle: "kitsune-ears", tailStyle: "aura", chestCore: "led", crestColor: "#fb7185", auraColor: "#f43f5e",
    },
  },
  {
    id: "pet-king-slime",
    kind: "pet",
    name: "Crown Gel Slime",
    subtitle: "Cute royal blue RPG boss slime with gold crown",
    description: "Budget collector buddy: bouncy sapphire jelly wearing a shiny miniature king crown.",
    creator: "KALKI Creature Lab",
    version: "1.0.0",
    priceInr: 49,
    priceUsd: 0.99,
    previewGradient: "linear-gradient(135deg, #061829 0%, #0d3b66 54%, #38bdf8 100%)",
    previewAccent: "#38bdf8",
    tags: ["Pet", "Gaming", "Cute"],
    petSpec: {
      id: "slime", name: "Crown Slime", blurb: "Royal azure RPG slime with gold crown",
      fur: "#0ea5e9", shade: "#0369a1", belly: "#bae6fd", inner: "#facc15", limb: "#0284c7", eye: "#0f172a",
      bodyStyle: "chibi", earStyle: "crown-crest", tailStyle: "none", chestCore: "none", crestColor: "#facc15", cheekColor: "#7dd3fc", auraColor: "#38bdf8",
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
  {
    id: "bundle-pocket-monsters",
    kind: "bundle",
    name: "Pocket Monster Live Vault",
    subtitle: "Voltchu + Ignis Wyrm + Spark Volt + Flame Wing Themes",
    description:
      "Collector pack bundling our electric & fire pocket buddies alongside animated Lightning Storm and Ember Dragon live themes.",
    creator: "KALKI Studio",
    version: "1.0.0",
    badge: "Best Value",
    priceInr: 349,
    priceUsd: 6.99,
    previewGradient: "linear-gradient(135deg, #1a0b04 0%, #3d2807 52%, #facc15 100%)",
    previewAccent: "#facc15",
    tags: ["Bundle", "Pokemon-Style", "Save 35%"],
    includesSkuIds: ["spark-volt-chu", "char-ember-wyrm", "pet-volt-pika", "pet-ember-ignis"],
  },
  {
    id: "bundle-hero-hud-arsenal",
    kind: "bundle",
    name: "Superhero HUD Armory",
    subtitle: "MK-85 + Arachnid Bots + Arc HUD & Sanctum Mandala Themes",
    description:
      "Complete superhero workstation arsenal with animated Arc Reactor & Mystic Mandala shaders plus Sentinel MK-85 & Arachnid Pulse companions.",
    creator: "KALKI Armory",
    version: "1.0.0",
    badge: "Best Value",
    priceInr: 449,
    priceUsd: 8.99,
    previewGradient: "linear-gradient(135deg, #1b0507 0%, #3b0d17 52%, #facc15 100%)",
    previewAccent: "#facc15",
    tags: ["Bundle", "Superhero HUD", "Save 38%"],
    includesSkuIds: ["mk85-arc-hud", "arachnid-brooklyn-web", "mystic-sanctum-mandala", "pet-iron-mk85", "pet-web-peter"],
  },
  {
    id: "bundle-esports-mega",
    kind: "bundle",
    name: "Esports & Gaming Studio Pack",
    subtitle: "Radiant HUD + Erdtree + Outrun 1984 + Hollow + Radiant Kitsune",
    description:
      "Transform KALKI for gaming & streaming with 4 top-rated animated gaming shaders plus the Radiant Kitsune esports pet.",
    creator: "KALKI Studio",
    version: "1.0.0",
    badge: "Best Value",
    priceInr: 499,
    priceUsd: 9.99,
    previewGradient: "linear-gradient(135deg, #090e1a 0%, #2a0d38 52%, #ff4655 100%)",
    previewAccent: "#ff4655",
    tags: ["Bundle", "Gaming", "Save 36%"],
    includesSkuIds: ["valorant-radiant-pulse", "elden-golden-erdtree", "outrun-synthwave-1984", "hollow-abyssal-knight", "pet-valor-agent"],
  },
];

import { packs, additions } from './workshop.generated.ts'
const artwork = new Map(packs.map(pack=>[pack.id,pack]))
export const MARKETPLACE_CATALOG: readonly MarketplaceItem[] = [...listings,...additions].map(item=>{
  const pack=artwork.get(item.id)
  if (!pack || item.kind !== 'theme') return item
  return {...item,version:'2.0.0', themeTokens:pack.tokens,liveSpec:pack.live,
    themePolarity:pack.polarity,previewAccent:pack.tokens.fil,
    previewGradient:'linear-gradient(135deg,'+pack.live.bgTop+','+pack.live.bgBottom+')'}
})

/** Only these fields may cross the public API or a Server Component boundary. */
export function publicListing(item: MarketplaceItem) {
  const { id, kind, name, subtitle, description, creator, version, badge, priceInr, priceUsd,
    previewGradient, previewAccent, tags, themePolarity, includesSkuIds } = item;
  const live = item.liveSpec;
  return { id, kind, name, subtitle, description, creator, version, badge, priceInr, priceUsd,
    previewGradient, previewAccent, tags, themePolarity, includesSkuIds,
    preview: {
      scene: live && { preset: live.preset, top: live.bgTop, bottom: live.bgBottom, edition: live.edition },
      petId: item.petSpec?.id,
      garments: item.outfitSpec?.hoodies.map(({ name, main, trim }) => ({ name, main, trim })),
    },
  };
}

/** Temporary access is never stored as a purchase or expanded into a bundle. */
export function includedWithUltra(item: Pick<MarketplaceItem, "kind" | "priceInr" | "priceUsd">, plan: Plan) {
  return plan === "ultra" && item.kind === "theme" && (item.priceInr > 0 || item.priceUsd > 0);
}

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

export function hasMarketplaceThemeAccess(item: Pick<MarketplaceItem, "id" | "kind" | "priceInr" | "priceUsd">, plan: Plan, ownedSet: ReadonlySet<string>): boolean {
  if (ownedSet.has(item.id)) return true;
  if (item.priceInr <= 0 && item.priceUsd <= 0) return true;
  return includedWithUltra(item, plan);
}

export function computeMarketplacePrice(item: MarketplaceItem, currency: Currency, plan: Plan): ComputedPrice {
  const baseAmount = currency === "INR" ? item.priceInr : item.priceUsd;
  if (baseAmount <= 0) {
    return { currency, baseAmount: 0, finalAmount: 0, discountPercent: 0, smallestUnitAmount: 0, isFree: true };
  }
  if (includedWithUltra(item, plan)) {
    return { currency, baseAmount, finalAmount: 0, discountPercent: 100, smallestUnitAmount: 0, isFree: true };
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
      ...(item.liveSpec ? { live: item.liveSpec } : {}),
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

  // Older deployments use a server root. Derive a separate package key.
  const configured = process.env.KALKI_MARKETPLACE_SIGNING_SECRET || process.env.KALKI_THEME_SIGNING_SECRET;
  const root = process.env.KALKI_DESKTOP_SECRET?.trim();
  const secret = configured ? configured.trim() : root && root.length >= 32
    ? createHmac("sha256", root).update("kalki/marketplace/package/v1").digest()
    : undefined;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("Marketplace signing unavailable");
    return unsigned;
  }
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
