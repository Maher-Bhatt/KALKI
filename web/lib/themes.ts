import type { SitePlan } from "./site.ts";

export type ThemePolarity = "dark" | "light";

export interface WebThemeTokens {
  void: string;
  inset: string;
  base: string;
  raised: string;
  overlay: string;
  float: string;
  panel: string;
  panel2: string;
  line: string;
  ls: string;
  lst: string;
  text: string;
  t2: string;
  mut: string;
  faint: string;
  fil: string;
  onFil: string;
  accent2: string;
  ok: string;
  warn: string;
  dng: string;
  glassBg?: string;
}

export interface WebThemeItem {
  id: string;
  name: string;
  tier: SitePlan;
  polarity: ThemePolarity;
  blurb: string;
  swatch: [string, string, string];
  tokens: WebThemeTokens;
}

export const WEB_THEMES: readonly WebThemeItem[] = [
  {
    id: "obsidian-core", name: "Obsidian Core", tier: "free", polarity: "dark", swatch: ["#0b0c0e", "#16191f", "#f0a24f"],
    blurb: "Linear-inspired obsidian surfaces, hairline borders and warm amber focus.",
    tokens: {
      void: "#0b0c0e", inset: "#08090b", base: "#0b0c0e", raised: "#16191f",
      overlay: "#1d2129", float: "#252a35", panel: "#111317", panel2: "#15181e",
      line: "rgba(255, 255, 255, 0.10)", ls: "rgba(255, 255, 255, 0.06)", lst: "rgba(255, 255, 255, 0.18)",
      text: "#f7f8f8", t2: "#d5d8de", mut: "#8a8f98", faint: "#626771",
      fil: "#f0a24f", onFil: "#1a1008", accent2: "#5e6ad2",
      ok: "#4ef8a7", warn: "#ffcc47", dng: "#f84e4e", glassBg: "rgba(11, 12, 14, 0.88)",
    },
  },
  {
    id: "alabaster-daylight", name: "Alabaster Daylight", tier: "free", polarity: "light", swatch: ["#fafafa", "#ffffff", "#b8651a"],
    blurb: "Crisp porcelain daylight surfaces with warm copper accent and calm hierarchy.",
    tokens: {
      void: "#f4f4f5", inset: "#ececef", base: "#fafafa", raised: "#ffffff",
      overlay: "#f4f4f6", float: "#e8e8ec", panel: "#ffffff", panel2: "#f7f7f9",
      line: "rgba(15, 23, 42, 0.09)", ls: "rgba(15, 23, 42, 0.055)", lst: "rgba(15, 23, 42, 0.18)",
      text: "#0f1115", t2: "#343841", mut: "#646b77", faint: "#969da8",
      fil: "#b8651a", onFil: "#ffffff", accent2: "#3478f6",
      ok: "#16a34a", warn: "#d97706", dng: "#dc2626", glassBg: "rgba(250, 250, 250, 0.92)",
    },
  },
  {
    id: "nordic-slate", name: "Nordic Slate", tier: "free", polarity: "dark", swatch: ["#1e222e", "#2a3040", "#88c0d0"],
    blurb: "Cool Scandinavian slate layers with arctic frost cyan highlights.",
    tokens: {
      void: "#1c202b", inset: "#171a24", base: "#1e222e", raised: "#2a3040",
      overlay: "#323a4d", float: "#3b455b", panel: "#232836", panel2: "#272d3c",
      line: "rgba(216, 222, 233, 0.12)", ls: "rgba(216, 222, 233, 0.07)", lst: "rgba(216, 222, 233, 0.22)",
      text: "#eceff4", t2: "#d8dee9", mut: "#949cbb", faint: "#6d7591",
      fil: "#88c0d0", onFil: "#0b1820", accent2: "#81a1c1",
      ok: "#a3be8c", warn: "#ebcb8b", dng: "#bf616a", glassBg: "rgba(28, 32, 43, 0.88)",
    },
  },
  {
    id: "warm-parchment", name: "Warm Parchment", tier: "free", polarity: "light", swatch: ["#f5ecd4", "#fffbeb", "#a34d14"],
    blurb: "Editorial warm paper canvas tuned for low-glare reading and writing.",
    tokens: {
      void: "#efe5cc", inset: "#e7dac0", base: "#fdf6e3", raised: "#fffbeb",
      overlay: "#f4ebd4", float: "#eae0c6", panel: "#fffdf4", panel2: "#f7efdb",
      line: "rgba(31, 31, 31, 0.11)", ls: "rgba(31, 31, 31, 0.065)", lst: "rgba(31, 31, 31, 0.21)",
      text: "#1f1f1f", t2: "#433d30", mut: "#6c664b", faint: "#978f73",
      fil: "#a34d14", onFil: "#ffffff", accent2: "#268bd2",
      ok: "#14710a", warn: "#b58900", dng: "#cb3a2a", glassBg: "rgba(253, 246, 227, 0.94)",
    },
  },
  {
    id: "mocha-studio", name: "Mocha Studio", tier: "free", polarity: "dark", swatch: ["#11111b", "#1e1e2e", "#cba6f7"],
    blurb: "Catppuccin-inspired midnight cocoa depth paired with soft mauve & peach.",
    tokens: {
      void: "#11111b", inset: "#0d0d15", base: "#11111b", raised: "#242538",
      overlay: "#313244", float: "#3d3f54", panel: "#181825", panel2: "#1e1e2e",
      line: "rgba(205, 214, 244, 0.11)", ls: "rgba(205, 214, 244, 0.06)", lst: "rgba(205, 214, 244, 0.20)",
      text: "#cdd6f4", t2: "#bac2de", mut: "#9399b2", faint: "#6c7086",
      fil: "#cba6f7", onFil: "#150f22", accent2: "#fab387",
      ok: "#a6e3a1", warn: "#f9e2af", dng: "#f38ba8", glassBg: "rgba(17, 17, 27, 0.90)",
    },
  },
  {
    id: "vampire-neon", name: "Vampire Neon", tier: "pro", polarity: "dark", swatch: ["#1e2029", "#282a36", "#bd93f9"],
    blurb: "Classic Dracula nocturnal contrast with electric violet and neon pink.",
    tokens: {
      void: "#181a22", inset: "#13151c", base: "#1e2029", raised: "#282a36",
      overlay: "#343746", float: "#44475a", panel: "#21232e", panel2: "#252734",
      line: "rgba(189, 147, 249, 0.18)", ls: "rgba(189, 147, 249, 0.09)", lst: "rgba(255, 121, 198, 0.28)",
      text: "#f8f8f2", t2: "#dcdce6", mut: "#8d9bc8", faint: "#6272a4",
      fil: "#bd93f9", onFil: "#160d24", accent2: "#ff79c6",
      ok: "#50fa7b", warn: "#f1fa8c", dng: "#ff5555", glassBg: "rgba(24, 26, 34, 0.90)",
    },
  },
  {
    id: "abyssal-cyan", name: "Abyssal Cyan", tier: "pro", polarity: "dark", swatch: ["#040b24", "#0b1d4d", "#00e2ff"],
    blurb: "Deep oceanic glass canvas illuminated by bioluminescent cyan rays.",
    tokens: {
      void: "#03081c", inset: "#020614", base: "#040b24", raised: "#0b1d4d",
      overlay: "#112863", float: "#18357d", panel: "#07143a", panel2: "#091944",
      line: "rgba(0, 226, 255, 0.20)", ls: "rgba(0, 226, 255, 0.08)", lst: "rgba(0, 226, 255, 0.34)",
      text: "#ffffff", t2: "#cfeaff", mut: "#8eb8e0", faint: "#567ea8",
      fil: "#00e2ff", onFil: "#021520", accent2: "#6ab7fb",
      ok: "#63ba89", warn: "#feff7f", dng: "#f84141", glassBg: "rgba(4, 11, 36, 0.88)",
    },
  },
  {
    id: "solarized-amber", name: "Solarized Amber", tier: "pro", polarity: "light", swatch: ["#fdf6e3", "#eee8d5", "#b58900"],
    blurb: "CIELAB-calibrated Solarized light canvas with golden ochre and teal balance.",
    tokens: {
      void: "#ebe4cf", inset: "#e2dac3", base: "#fdf6e3", raised: "#f6efd9",
      overlay: "#eee8d5", float: "#e3dcc5", panel: "#fbf4e1", panel2: "#f2ead4",
      line: "rgba(88, 110, 117, 0.16)", ls: "rgba(88, 110, 117, 0.09)", lst: "rgba(181, 137, 0, 0.30)",
      text: "#073642", t2: "#3c565e", mut: "#586e75", faint: "#839496",
      fil: "#b58900", onFil: "#ffffff", accent2: "#2aa198",
      ok: "#859900", warn: "#cb4b16", dng: "#dc322f", glassBg: "rgba(253, 246, 227, 0.94)",
    },
  },
  {
    id: "glacier-glass", name: "Glacier Glass", tier: "pro", polarity: "light", swatch: ["#e5e9f0", "#f7f9fc", "#3478f6"],
    blurb: "Frosted Scandinavian daylight glass with glacial steel borders and cobalt ink.",
    tokens: {
      void: "#dfe5ee", inset: "#d5dce7", base: "#e5e9f0", raised: "#f7f9fc",
      overlay: "#eceff4", float: "#ffffff", panel: "#f3f6fa", panel2: "#e9eef5",
      line: "rgba(78, 85, 104, 0.14)", ls: "rgba(78, 85, 104, 0.08)", lst: "rgba(52, 120, 246, 0.28)",
      text: "#222732", t2: "#3b4252", mut: "#5b6376", faint: "#8790a3",
      fil: "#3478f6", onFil: "#ffffff", accent2: "#6680a9",
      ok: "#1f8f54", warn: "#c7771a", dng: "#bf616a", glassBg: "rgba(236, 239, 244, 0.90)",
    },
  },
  {
    id: "ember-forge", name: "Ember Forge", tier: "pro", polarity: "dark", swatch: ["#180b08", "#311711", "#ff6b17"],
    blurb: "Volcanic charcoal and glowing magma orange built for high-energy sessions.",
    tokens: {
      void: "#140906", inset: "#0e0604", base: "#180b08", raised: "#311711",
      overlay: "#3d1c14", float: "#4c2319", panel: "#24110c", panel2: "#2a140f",
      line: "rgba(255, 140, 90, 0.18)", ls: "rgba(255, 140, 90, 0.08)", lst: "rgba(255, 107, 23, 0.32)",
      text: "#fff4ef", t2: "#f0d8ce", mut: "#be988a", faint: "#8e685b",
      fil: "#ff6b17", onFil: "#1a0a03", accent2: "#f88d4e",
      ok: "#4ef8a7", warn: "#ffcc47", dng: "#f84e4e", glassBg: "rgba(24, 11, 8, 0.90)",
    },
  },
  {
    id: "linear-indigo-glass", name: "Linear Indigo Glass", tier: "ultra", polarity: "dark", swatch: ["#060714", "#0f1228", "#767af2"],
    blurb: "Ultra-crisp obsidian indigo glass with precision hairlines and iris glow.",
    tokens: {
      void: "#050611", inset: "#03040b", base: "#060714", raised: "#11142c",
      overlay: "#181d3d", float: "#21274f", panel: "#0b0e20", panel2: "#0f1228",
      line: "rgba(242, 242, 242, 0.12)", ls: "rgba(242, 242, 242, 0.06)", lst: "rgba(118, 122, 242, 0.36)",
      text: "#f5f6ff", t2: "#d5d8f0", mut: "#8d92b8", faint: "#62678f",
      fil: "#767af2", onFil: "#ffffff", accent2: "#a78bfa",
      ok: "#4ef8a7", warn: "#ffcc47", dng: "#f84e4e", glassBg: "rgba(8, 10, 29, 0.86)",
    },
  },
  {
    id: "black-opal-horizon", name: "Black Opal Horizon", tier: "ultra", polarity: "dark", swatch: ["#000010", "#071642", "#ae0dff"],
    blurb: "Pure midnight OLED obsidian with ultraviolet and aqua prism edges.",
    tokens: {
      void: "#00000d", inset: "#000007", base: "#000015", raised: "#081845",
      overlay: "#0d225c", float: "#142d73", panel: "#040b29", panel2: "#071238",
      line: "rgba(255, 255, 255, 0.15)", ls: "rgba(255, 255, 255, 0.07)", lst: "rgba(0, 250, 255, 0.35)",
      text: "#ffffff", t2: "#dde6ff", mut: "#90a4d6", faint: "#5c72ad",
      fil: "#ae0dff", onFil: "#ffffff", accent2: "#00faff",
      ok: "#23f893", warn: "#feff7f", dng: "#ff3b5c", glassBg: "rgba(0, 0, 21, 0.90)",
    },
  },
  {
    id: "alpenglow-dusk", name: "Alpenglow Dusk", tier: "ultra", polarity: "dark", swatch: ["#0c1628", "#261c2c", "#ff7c43"],
    blurb: "Twilight navy-to-plum atmosphere lit by warm coral horizon peaks.",
    tokens: {
      void: "#0a1221", inset: "#070d18", base: "#0c1628", raised: "#241b2b",
      overlay: "#312136", float: "#3f2842", panel: "#141d31", panel2: "#1d1c2e",
      line: "rgba(238, 238, 238, 0.13)", ls: "rgba(238, 238, 238, 0.07)", lst: "rgba(255, 124, 67, 0.34)",
      text: "#f5f2f7", t2: "#dcd6e2", mut: "#a89eb4", faint: "#766b85",
      fil: "#ff7c43", onFil: "#1b0b04", accent2: "#9d75ff",
      ok: "#23f893", warn: "#ffc839", dng: "#ff4757", glassBg: "rgba(12, 22, 40, 0.88)",
    },
  },
  {
    id: "rosewater-editorial", name: "Rosewater Editorial", tier: "ultra", polarity: "light", swatch: ["#f7f3f0", "#fcf9f7", "#8839ef"],
    blurb: "Warm silk daylight surfaces with delicate rosewater tints and iris ink.",
    tokens: {
      void: "#ece4df", inset: "#e4dad4", base: "#f7f3f0", raised: "#fcf9f7",
      overlay: "#f1e9e5", float: "#ffffff", panel: "#ffffff", panel2: "#f5efec",
      line: "rgba(59, 52, 56, 0.11)", ls: "rgba(59, 52, 56, 0.06)", lst: "rgba(136, 57, 239, 0.28)",
      text: "#3b3438", t2: "#544a50", mut: "#7a6e72", faint: "#a6989d",
      fil: "#8839ef", onFil: "#ffffff", accent2: "#be185d",
      ok: "#2d8a4e", warn: "#c97a16", dng: "#d20f39", glassBg: "rgba(247, 243, 240, 0.94)",
    },
  },
  {
    id: "phosphor-matrix", name: "Phosphor Matrix", tier: "ultra", polarity: "dark", swatch: ["#040b08", "#0e2018", "#23f893"],
    blurb: "Precision emerald carbon terminal aesthetic with crisp phosphor mint.",
    tokens: {
      void: "#030906", inset: "#020604", base: "#050c09", raised: "#0e2018",
      overlay: "#142c21", float: "#1b382b", panel: "#091510", panel2: "#0c1b15",
      line: "rgba(35, 248, 147, 0.18)", ls: "rgba(35, 248, 147, 0.08)", lst: "rgba(35, 248, 147, 0.34)",
      text: "#e6fff3", t2: "#c0ebd7", mut: "#7fa895", faint: "#527a68",
      fil: "#23f893", onFil: "#02170d", accent2: "#00e2ff",
      ok: "#50fa7b", warn: "#f1fa8c", dng: "#ff5555", glassBg: "rgba(5, 12, 9, 0.90)",
    },
  },
] as const;

export const THEMES_BY_ID = new Map(WEB_THEMES.map((t) => [t.id, t]));

const TIER_RANK: Record<SitePlan, number> = { free: 0, pro: 1, ultra: 2 };

export function planAllowsTheme(plan: SitePlan, requiredTier: SitePlan): boolean {
  return TIER_RANK[plan] >= TIER_RANK[requiredTier];
}
