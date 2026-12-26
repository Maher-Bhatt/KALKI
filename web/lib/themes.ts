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

import { builtins } from './workshop.generated.ts'
export const WEB_THEMES: readonly WebThemeItem[] = builtins

export const FREE_PALETTE_COUNT = WEB_THEMES.filter(theme => theme.tier === "free").length;

export const THEMES_BY_ID = new Map(WEB_THEMES.map((t) => [t.id, t]));

const TIER_RANK: Record<SitePlan, number> = { free: 0, pro: 1, ultra: 2 };

export function planAllowsTheme(plan: SitePlan, requiredTier: SitePlan): boolean {
  return TIER_RANK[plan] >= TIER_RANK[requiredTier];
}
