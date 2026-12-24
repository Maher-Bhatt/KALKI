import { finish } from './finish.ts'
import { normalizePlan } from './entitlement.ts'
/**
 * Shared Desktop Marketplace Live Theme & Pet catalog used by the in-app Wallpaper-Engine
 * Theme Workshop (`Settings > Appearance`) and offline/pre-deploy manifest installer.
 * Parity with web/lib/marketplace.ts is verified by web/tests/marketplace.test.ts.
 */
import type { CustomThemeManifest, LivePresetId, LiveThemeSpec, ThemePolarity, ThemeTokens } from './theme.ts'

function hexToRgbTuple(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '18, 18, 28'
  const n = parseInt(m[1], 16)
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`
}

function darkTokens(
  voidHex: string, baseHex: string, raisedHex: string, panelHex: string,
  filHex: string, onFilHex: string, accent2Hex: string,
): ThemeTokens {
  const aRgb = hexToRgbTuple(filHex)
  const bRgb = hexToRgbTuple(baseHex)
  return {
    void: voidHex, inset: voidHex, base: baseHex, raised: raisedHex,
    overlay: panelHex, float: raisedHex, panel: panelHex, panel2: raisedHex,
    line: `rgba(${aRgb}, 0.22)`, ls: `rgba(${aRgb}, 0.11)`, lst: `rgba(${aRgb}, 0.38)`,
    text: '#f8fafc', t2: '#dbe4f0', mut: '#9aa5b8', faint: '#69758a',
    fil: filHex, onFil: onFilHex, accent2: accent2Hex,
    ok: '#34d399', warn: '#fbbf24', dng: '#fb7185',
    glassBg: `rgba(${bRgb}, 0.84)`,
  }
}

function lightTokens(
  voidHex: string, baseHex: string, raisedHex: string, panelHex: string,
  textHex: string, filHex: string, accent2Hex: string,
): ThemeTokens {
  const tRgb = hexToRgbTuple(textHex)
  const fRgb = hexToRgbTuple(filHex)
  return {
    void: voidHex, inset: voidHex, base: baseHex, raised: raisedHex,
    overlay: '#ffffff', float: '#ffffff', panel: panelHex, panel2: voidHex,
    line: `rgba(${tRgb}, 0.15)`, ls: `rgba(${tRgb}, 0.08)`, lst: `rgba(${fRgb}, 0.34)`,
    text: textHex, t2: '#3b4252', mut: '#646d80', faint: '#949db0',
    fil: filHex, onFil: '#ffffff', accent2: accent2Hex,
    ok: '#15803d', warn: '#b45309', dng: '#dc2626',
    glassBg: 'rgba(255, 255, 255, 0.84)',
  }
}

export type WorkshopCategory =
  | 'Pokemon-Style'
  | 'Superhero HUD'
  | 'Gaming'
  | 'Sci-Fi & Cyber'
  | 'Anime & Nature'
  | 'Minimal Light'

export interface DesktopMarketplaceTheme {
  id: string
  kind: 'theme'
  name: string
  subtitle: string
  category: WorkshopCategory
  polarity: ThemePolarity
  priceInr: number
  priceUsd: number
  badge?: string
  tokens: ThemeTokens
  live: LiveThemeSpec
  tags: string[]
}

interface Seed {
  id: string
  name: string
  subtitle: string
  category: WorkshopCategory
  polarity: ThemePolarity
  priceInr: number
  priceUsd: number
  badge?: string
  preset: LivePresetId
  v: string; b: string; r: string; p: string; txt?: string
  fil: string; onFil: string; a2: string; pt?: string; gr?: string; scan?: boolean
}

const SEEDS: readonly Seed[] = [
  // Original 4 hand-crafted (adapted cleanly)
  { id: 'paper-ink-minimal', name: 'Paper & Ink Editorial', subtitle: 'Crisp Japanese stationery light pack', category: 'Minimal Light', polarity: 'light', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'golden', v: '#ebe5d8', b: '#f6f3ec', r: '#fbf9f4', p: '#f2ede2', txt: '#1c1917', fil: '#c83e2b', onFil: '#ffffff', a2: '#ea580c' },
  { id: 'cyberpunk-gold-pack', name: 'Cyberpunk Gold Edition', subtitle: 'Night-city obsidian + electric amber', category: 'Gaming', polarity: 'dark', priceInr: 149, priceUsd: 2.99, badge: 'Popular', preset: 'cyber-hud', v: '#050508', b: '#08080c', r: '#151622', p: '#11121c', fil: '#f59e0b', onFil: '#09090b', a2: '#fb7185', pt: '#fbbf24', gr: '#f59e0b', scan: true },
  { id: 'solar-flare-pro', name: 'Solar Flare Obsidian', subtitle: 'Molten tangerine + basalt elevation', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 199, priceUsd: 3.99, preset: 'volcano', v: '#070403', b: '#0b0706', r: '#1d130e', p: '#160e0a', fil: '#ff6b2b', onFil: '#090504', a2: '#f59e0b', pt: '#fb923c' },
  { id: 'kyoto-blossom-glass', name: 'Kyoto Blossom Glass', subtitle: 'Soft sakura silk + slate ink', category: 'Anime & Nature', polarity: 'light', priceInr: 199, priceUsd: 3.99, preset: 'sakura', v: '#f4e6ec', b: '#fdf7f9', r: '#ffffff', p: '#faeef3', txt: '#27141d', fil: '#db2777', onFil: '#ffffff', a2: '#f43f5e', pt: '#f472b6' },

  // Free Starter Drops
  { id: 'matrix-digital-rain', name: 'Matrix Code Rain', subtitle: 'Cascading phosphor emerald terminal streams', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'matrix', v: '#030a05', b: '#051108', r: '#0a1d10', p: '#07160c', fil: '#22c55e', onFil: '#021206', a2: '#4ade80', scan: true },
  { id: 'campfire-milky-way', name: 'Campfire Starlight', subtitle: 'Night sky stars with rising warm embers', category: 'Anime & Nature', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'campfire', v: '#0a0712', b: '#110c1c', r: '#1d152b', p: '#161022', fil: '#f59e42', onFil: '#1b0d02', a2: '#fde047', pt: '#fb923c' },
  { id: 'kanto-pokedex-red', name: 'Kanto Dex Tactical', subtitle: 'Classic scarlet pocket-scanner HUD with radar grid', category: 'Pokemon-Style', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'tactical-reticle', v: '#130609', b: '#1d090e', r: '#2e1017', p: '#240c12', fil: '#ef4444', onFil: '#ffffff', a2: '#38bdf8', pt: '#67e8f9', scan: true },
  { id: 'sky-blossom-breeze', name: 'Sky Blossom Breeze', subtitle: 'Crisp morning sky light glass with soft sakura drift', category: 'Minimal Light', polarity: 'light', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'sakura', v: '#eef4fb', b: '#f6f9fe', r: '#ffffff', p: '#edf3fc', txt: '#172033', fil: '#2563eb', onFil: '#ffffff', a2: '#ec4899', pt: '#f472b6' },
  { id: 'nordic-aurora-fjords', name: 'Nordic Aurora Fjords', subtitle: 'Shifting teal aurora waves over arctic slate', category: 'Anime & Nature', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'aurora', v: '#041118', b: '#071b24', r: '#0e2b38', p: '#0a222d', fil: '#2dd4bf', onFil: '#021815', a2: '#38bdf8', pt: '#5eead4' },
  { id: 'pookie-pastel-hearts', name: 'Pookie Pastel Sky', subtitle: 'Candy pink daylight glass with drifting sparkles', category: 'Anime & Nature', polarity: 'light', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'pookie', v: '#fdeef5', b: '#fff6fa', r: '#ffffff', p: '#fbeaf2', txt: '#341427', fil: '#ec4899', onFil: '#ffffff', a2: '#f59e0b', pt: '#f472b6' },
  { id: 'volt-glitch-terminal', name: 'Volt Glitch Lab', subtitle: 'High-voltage cyber grid with lime telemetry pulses', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'cyber-hud', v: '#08090c', b: '#0f1116', r: '#181c24', p: '#13161d', fil: '#bef264', onFil: '#0d1404', a2: '#38bdf8', scan: true },

  // Pokémon-Style
  { id: 'spark-volt-chu', name: 'Spark Volt Thunder', subtitle: 'Electric yellow lightning storm + crimson cheek sparks', category: 'Pokemon-Style', polarity: 'dark', priceInr: 79, priceUsd: 1.49, badge: 'Popular', preset: 'lightning-storm', v: '#0d0b04', b: '#171407', r: '#26200b', p: '#1f1a09', fil: '#facc15', onFil: '#161102', a2: '#ef4444', pt: '#fde047' },
  { id: 'char-ember-wyrm', name: 'Flame Wing Wyrm', subtitle: 'Volcanic dragonfire embers over charred basalt', category: 'Pokemon-Style', polarity: 'dark', priceInr: 149, priceUsd: 2.99, badge: 'Popular', preset: 'ember-dragon', v: '#100603', b: '#1b0b05', r: '#2b1209', p: '#230e07', fil: '#f97316', onFil: '#1a0702', a2: '#38bdf8', pt: '#fb923c' },
  { id: 'shadow-gengar-mist', name: 'Shadow Grin Phantom', subtitle: 'Ultraviolet ghost wisps with neon ruby eyes', category: 'Pokemon-Style', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'ghost-phantom', v: '#0a0514', b: '#140926', r: '#21103d', p: '#1a0c31', fil: '#a855f7', onFil: '#ffffff', a2: '#f43f5e', pt: '#c084fc' },
  { id: 'aura-lucario-pulse', name: 'Aura Martial Pulse', subtitle: 'Cobalt chakra shockwaves + steel guardian chrome', category: 'Pokemon-Style', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'aura-pulse', v: '#050b16', b: '#091428', r: '#112242', p: '#0d1a34', fil: '#3b82f6', onFil: '#ffffff', a2: '#22d3ee', pt: '#60a5fa' },
  { id: 'hydro-surge-turtle', name: 'Hydro Tide Surge', subtitle: 'Azure oceanic currents with golden shell highlights', category: 'Pokemon-Style', polarity: 'dark', priceInr: 99, priceUsd: 1.99, preset: 'ocean', v: '#04101c', b: '#071c30', r: '#0d2b47', p: '#09233b', fil: '#38bdf8', onFil: '#031524', a2: '#fbbf24', pt: '#7dd3fc' },
  { id: 'terastal-prism-crystal', name: 'Terastal Crystal Prism', subtitle: 'Holographic crystal facets + multi-spectrum glow', category: 'Pokemon-Style', polarity: 'dark', priceInr: 199, priceUsd: 3.99, badge: 'Limited Collector', preset: 'star-warp', v: '#090717', b: '#120d2b', r: '#1c1542', p: '#171036', fil: '#e879f9', onFil: '#190521', a2: '#22d3ee', pt: '#f0abfc' },
  { id: 'lunar-umbreon-gold', name: 'Lunar Ring Eclipse', subtitle: 'Jet velvet darkness lit by glowing golden moon rings', category: 'Pokemon-Style', polarity: 'dark', priceInr: 179, priceUsd: 3.49, preset: 'aura-pulse', v: '#070709', b: '#0e0f13', r: '#181a21', p: '#13151b', fil: '#fbbf24', onFil: '#171002', a2: '#ef4444', pt: '#fde047' },
  { id: 'psychic-mew-cosmos', name: 'Cosmic Psychic Nova', subtitle: 'Iridescent rose nebula with orbiting psionic dust', category: 'Pokemon-Style', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'space', v: '#120816', b: '#1c0d24', r: '#2b1636', p: '#23112d', fil: '#f472b6', onFil: '#220515', a2: '#38bdf8', pt: '#f9a8d4' },
  { id: 'viridian-leaf-grove', name: 'Viridian Leaf Grove', subtitle: 'Sun-dappled emerald canopy in crisp organic daylight', category: 'Pokemon-Style', polarity: 'light', priceInr: 79, priceUsd: 1.49, preset: 'golden', v: '#eaf5ee', b: '#f4fbf6', r: '#ffffff', p: '#e7f4eb', txt: '#0f291a', fil: '#16a34a', onFil: '#ffffff', a2: '#f59e0b', pt: '#22c55e' },

  // Superhero HUD
  { id: 'mk85-arc-hud', name: 'Sentinel MK-85 Arc HUD', subtitle: 'Animated chest-turbine reactor + hot-rod gold HUD', category: 'Superhero HUD', polarity: 'dark', priceInr: 199, priceUsd: 3.99, badge: 'Limited Collector', preset: 'arc-reactor', v: '#110506', b: '#1c090b', r: '#2c1013', p: '#220c0e', fil: '#facc15', onFil: '#1c1202', a2: '#38bdf8', pt: '#67e8f9', scan: true },
  { id: 'arachnid-brooklyn-web', name: 'Arachnid Brooklyn Neon', subtitle: 'Pulse spider-web matrix + comic magenta-cyan halftone', category: 'Superhero HUD', polarity: 'dark', priceInr: 149, priceUsd: 2.99, badge: 'Popular', preset: 'spider-web', v: '#0b0714', b: '#130c22', r: '#1f1536', p: '#18102b', fil: '#f43f5e', onFil: '#ffffff', a2: '#22d3ee', pt: '#fb7185', gr: '#38bdf8' },
  { id: 'vibranium-panther-hud', name: 'Vibranium Kinetic Violet', subtitle: 'Absorbed purple kinetic pulse waves + obsidian stealth', category: 'Superhero HUD', polarity: 'dark', priceInr: 199, priceUsd: 3.99, preset: 'aura-pulse', v: '#07050c', b: '#0e0a17', r: '#181226', p: '#130d1e', fil: '#a855f7', onFil: '#ffffff', a2: '#c084fc', pt: '#d8b4fe' },
  { id: 'mystic-sanctum-mandala', name: 'Sanctum Mystic Mandala', subtitle: 'Rotating golden eldritch seals + astral emerald glow', category: 'Superhero HUD', polarity: 'dark', priceInr: 199, priceUsd: 3.99, preset: 'mystic-mandala', v: '#0e0805', b: '#170e09', r: '#261810', p: '#1e130c', fil: '#f59e0b', onFil: '#1c0f02', a2: '#34d399', pt: '#fbbf24' },
  { id: 'asgard-bifrost-storm', name: 'Asgard Bifrost Storm', subtitle: 'Thunder-forged skyfire arcs over silvered Odin slate', category: 'Superhero HUD', polarity: 'dark', priceInr: 179, priceUsd: 3.49, preset: 'lightning-storm', v: '#070c14', b: '#0e1726', r: '#17263d', p: '#121e31', fil: '#38bdf8', onFil: '#031524', a2: '#fbbf24', pt: '#7dd3fc' },
  { id: 'gotham-noir-spotlight', name: 'Noir Detective Spotlight', subtitle: 'Rainy midnight metropolis + stark amber searchlight', category: 'Superhero HUD', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'rain', v: '#07080a', b: '#0f1116', r: '#191c24', p: '#14161c', fil: '#eab308', onFil: '#120f02', a2: '#94a3b8', pt: '#cbd5e1' },
  { id: 'merc-katana-crimson', name: 'Merc Katana Crimson', subtitle: 'Sharp comic red stealth UI with tactical crosshairs', category: 'Superhero HUD', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'tactical-reticle', v: '#0c0506', b: '#16090b', r: '#241013', p: '#1d0c0f', fil: '#dc2626', onFil: '#ffffff', a2: '#f8fafc', pt: '#fb7185', scan: true },
  { id: 'gamma-reactor-smash', name: 'Gamma Core Surge', subtitle: 'Radioactive emerald waves over deep obsidian slate', category: 'Superhero HUD', polarity: 'dark', priceInr: 99, priceUsd: 1.99, preset: 'plasma-wave', v: '#050d07', b: '#09170d', r: '#122918', p: '#0d1f12', fil: '#22c55e', onFil: '#031708', a2: '#a855f7', pt: '#4ade80' },
  { id: 'infinity-cosmic-gauntlet', name: 'Infinity Cosmic Vault', subtitle: 'Six-stone celestial spectrum + forged sovereign gold', category: 'Superhero HUD', polarity: 'dark', priceInr: 249, priceUsd: 4.99, badge: 'Limited Collector', preset: 'mystic-mandala', v: '#0c0806', b: '#150f0a', r: '#241911', p: '#1c130d', fil: '#fbbf24', onFil: '#1c1002', a2: '#a855f7', pt: '#38bdf8' },
  { id: 'quantum-cryo-realm', name: 'Quantum Sub-Atomic', subtitle: 'Sub-atomic hyperspace warp + teal-crimson energy', category: 'Superhero HUD', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'star-warp', v: '#060b14', b: '#0b1424', r: '#14223b', p: '#0f1a2e', fil: '#22d3ee', onFil: '#02181c', a2: '#ef4444', pt: '#67e8f9' },

  // Gaming & Esports
  { id: 'valorant-radiant-pulse', name: 'Radiant Tactical HUD', subtitle: 'Esports coral-red crosshair radar over matte navy', category: 'Gaming', polarity: 'dark', priceInr: 149, priceUsd: 2.99, badge: 'Popular', preset: 'tactical-reticle', v: '#0a0e17', b: '#0f1923', r: '#182635', p: '#13202d', fil: '#ff4655', onFil: '#ffffff', a2: '#22d3ee', pt: '#ff4655', scan: true },
  { id: 'elden-golden-erdtree', name: 'Golden Order Erdtree', subtitle: 'Luminous ancient gold grace embers over tarnish stone', category: 'Gaming', polarity: 'dark', priceInr: 199, priceUsd: 3.99, badge: 'Popular', preset: 'golden', v: '#0d0b07', b: '#17130c', r: '#251f13', p: '#1d180f', fil: '#eab308', onFil: '#161002', a2: '#fb923c', pt: '#fde047' },
  { id: 'outrun-synthwave-1984', name: 'Outrun Synthwave 1984', subtitle: 'Retro striped horizon sun + endless magenta grid', category: 'Gaming', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'synthwave', v: '#0d041a', b: '#16072b', r: '#230d42', p: '#1b0934', fil: '#ff4fd8', onFil: '#190215', a2: '#22d3ee', gr: '#c026d3' },
  { id: 'hollow-abyssal-knight', name: 'Hollow Cavern Void', subtitle: 'Pale bone silver glow amidst drifting cavern soul wisps', category: 'Gaming', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'ghost-phantom', v: '#06080c', b: '#0c1018', r: '#161c28', p: '#10151f', fil: '#e2e8f0', onFil: '#090d14', a2: '#7dd3fc', pt: '#bae6fd' },
  { id: 'miami-vice-palms', name: 'Vice Neon Sunset', subtitle: 'Tropical pastel magenta & turquoise arcade sunset', category: 'Gaming', polarity: 'dark', priceInr: 99, priceUsd: 1.99, preset: 'synthwave', v: '#12081c', b: '#1c0e2b', r: '#2b1642', p: '#221134', fil: '#2dd4bf', onFil: '#031a17', a2: '#fb7185', gr: '#f472b6' },
  { id: 'tactical-recon-ops', name: 'Recon Night Vision', subtitle: 'NVG phosphor green scope grid + military matte black', category: 'Gaming', polarity: 'dark', priceInr: 99, priceUsd: 1.99, preset: 'cyber-hud', v: '#040805', b: '#09110b', r: '#122115', p: '#0d180f', fil: '#4ade80', onFil: '#031709', a2: '#facc15', gr: '#22c55e', scan: true },
  { id: 'mecha-unit01-berserk', name: 'Unit-01 Mecha Berserk', subtitle: 'Evangelion-style bio-violet armor + toxic acid lime', category: 'Gaming', polarity: 'dark', priceInr: 179, priceUsd: 3.49, preset: 'arc-reactor', v: '#0d0617', b: '#170b29', r: '#241240', p: '#1c0d31', fil: '#a3e635', onFil: '#0d1702', a2: '#f97316', pt: '#bef264', scan: true },
  { id: 'voxel-overworld-day', name: 'Voxel Overworld Daylight', subtitle: 'Crisp sky-blue sandbox daylight with floating emerald blocks', category: 'Gaming', polarity: 'light', priceInr: 79, priceUsd: 1.49, preset: 'voxel-world', v: '#e6f2ea', b: '#f2faf4', r: '#ffffff', p: '#e8f5ec', txt: '#112817', fil: '#16a34a', onFil: '#ffffff', a2: '#0284c7', pt: '#4ade80', gr: '#22c55e' },
  { id: 'hyrule-sacred-triforce', name: 'Sacred Kingdom Emerald', subtitle: 'Ancient forest moss + royal triforce gold runes', category: 'Gaming', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'mystic-mandala', v: '#06110b', b: '#0b1e14', r: '#133020', p: '#0e2519', fil: '#facc15', onFil: '#171102', a2: '#34d399', pt: '#fde047' },
  { id: 'bonfire-cinder-souls', name: 'Bonfire Cinder Ash', subtitle: 'Dark ash stone + smoldering sword bonfire sparks', category: 'Gaming', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'ember-dragon', v: '#0c0908', b: '#14100e', r: '#211a17', p: '#1a1412', fil: '#fb923c', onFil: '#1a0902', a2: '#facc15', pt: '#fdba74' },
  { id: 'apex-racing-telemetry', name: 'Apex Telemetry HUD', subtitle: 'Carbon weave slate + papaya racing orange & cyan', category: 'Gaming', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'cyber-hud', v: '#090b0f', b: '#11151c', r: '#1a202b', p: '#141922', fil: '#ff6b1a', onFil: '#ffffff', a2: '#38bdf8', gr: '#38bdf8' },
  { id: 'arcade-16bit-neon', name: 'Arcade 16-Bit Neon', subtitle: 'Blocky pixel pop colors + synth grid energy', category: 'Gaming', polarity: 'dark', priceInr: 79, priceUsd: 1.49, preset: 'voxel-world', v: '#09081a', b: '#11102e', r: '#1c1a47', p: '#151438', fil: '#f43f5e', onFil: '#ffffff', a2: '#facc15', pt: '#38bdf8', gr: '#6366f1' },
  { id: 'hyperspace-starfighter', name: 'Hyperspace Starfighter', subtitle: 'Cockpit star-warp streaks + orbital HUD orange', category: 'Gaming', polarity: 'dark', priceInr: 179, priceUsd: 3.49, preset: 'star-warp', v: '#05070e', b: '#0a0e1c', r: '#131b33', p: '#0e1426', fil: '#fb923c', onFil: '#1c0b02', a2: '#60a5fa', pt: '#e2e8f0' },

  // Sci-Fi & Cyber + Workstation
  { id: 'redteam-zeroday-hud', name: 'Zero-Day Red Team', subtitle: 'Security ops crimson HUD + live scanning reticle', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 179, priceUsd: 3.49, preset: 'cyber-hud', v: '#0a0406', b: '#13070b', r: '#200d13', p: '#190a0f', fil: '#f43f5e', onFil: '#ffffff', a2: '#fb923c', gr: '#e11d48', scan: true },
  { id: 'black-opal-quantum', name: 'Black Opal Quantum', subtitle: 'Obsidian gemstone depth + iridescent cyan-violet glow', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 199, priceUsd: 3.99, preset: 'plasma-wave', v: '#05070c', b: '#0a0f1a', r: '#141d2e', p: '#0e1522', fil: '#2dd4bf', onFil: '#021815', a2: '#a78bfa', pt: '#5eead4' },
  { id: 'obsidian-core-oled', name: 'Obsidian Pure OLED', subtitle: 'Near-zero pixel burn black + subtle amber wave', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 49, priceUsd: 0.99, preset: 'plasma-wave', v: '#030304', b: '#07080a', r: '#111318', p: '#0b0d11', fil: '#f0a24f', onFil: '#1a1008', a2: '#818cf8' },
  { id: 'arctic-cryo-lab', name: 'Arctic Cryo Lab', subtitle: 'Clean daylight cryo studio with frosted snow shimmer', category: 'Minimal Light', polarity: 'light', priceInr: 129, priceUsd: 2.49, preset: 'blizzard', v: '#e6f0f8', b: '#f2f8fd', r: '#ffffff', p: '#e9f3fb', txt: '#0f1e2e', fil: '#0284c7', onFil: '#ffffff', a2: '#6366f1', pt: '#7dd3fc' },
  { id: 'dark-matter-singularity', name: 'Dark Matter Singularity', subtitle: 'Deep event horizon accretion glow + indigo warp', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'space', v: '#04030c', b: '#09071a', r: '#130f30', p: '#0d0a24', fil: '#818cf8', onFil: '#ffffff', a2: '#e879f9', pt: '#a78bfa' },
  { id: 'plasma-core-overdrive', name: 'Plasma Core Overdrive', subtitle: 'Turbine fusion core pulsing in electric cyan & magenta', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 199, priceUsd: 3.99, preset: 'arc-reactor', v: '#080614', b: '#100c26', r: '#1b1440', p: '#151032', fil: '#06b6d4', onFil: '#02181c', a2: '#ec4899', pt: '#22d3ee' },
  { id: 'neural-mesh-indigo', name: 'Neural Mesh Indigo', subtitle: 'Interconnected indigo grid + soft AI telemetry pulse', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 79, priceUsd: 1.49, preset: 'cyber-hud', v: '#080a14', b: '#0e1222', r: '#171e36', p: '#12172b', fil: '#6366f1', onFil: '#ffffff', a2: '#38bdf8', gr: '#6366f1' },
  { id: 'void-eclipse-zero', name: 'Void Eclipse Zero', subtitle: 'Minimal monochrome slate with soft silver horizon', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 49, priceUsd: 0.99, preset: 'aurora', v: '#090a0c', b: '#101215', r: '#191c21', p: '#14171b', fil: '#cbd5e1', onFil: '#090a0c', a2: '#64748b', pt: '#94a3b8' },
  { id: 'holo-glass-studio', name: 'Holo Glass Studio', subtitle: 'Frosted teal-violet iridescent studio aesthetic', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 99, priceUsd: 1.99, preset: 'plasma-wave', v: '#060e16', b: '#0b1926', r: '#13293d', p: '#0e2030', fil: '#38bdf8', onFil: '#031524', a2: '#c084fc' },

  // Anime, Nature & Light
  { id: 'bioluminescent-abyss', name: 'Bioluminescent Trench', subtitle: 'Deep ocean darkness lit by drifting turquoise plankton', category: 'Anime & Nature', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'ocean', v: '#020b12', b: '#051624', r: '#0b273d', p: '#071e30', fil: '#14b8a6', onFil: '#021815', a2: '#38bdf8', pt: '#2dd4bf' },
  { id: 'fuji-sunset-warmth', name: 'Fuji Dusk Silhouette', subtitle: 'Warm crimson twilight fading into violet mountain air', category: 'Anime & Nature', polarity: 'dark', priceInr: 129, priceUsd: 2.49, preset: 'golden', v: '#140914', b: '#210e1f', r: '#331730', p: '#281126', fil: '#fb7185', onFil: '#ffffff', a2: '#fbbf24', pt: '#fbbf24' },
  { id: 'matcha-latte-desk', name: 'Matcha Daylight Desk', subtitle: 'Cream oat-milk canvas + serene Japanese green tea focus', category: 'Minimal Light', polarity: 'light', priceInr: 99, priceUsd: 1.99, preset: 'golden', v: '#edf2e6', b: '#f7faf2', r: '#ffffff', p: '#eff5e8', txt: '#1c2817', fil: '#4d7c0f', onFil: '#ffffff', a2: '#b45309', pt: '#84cc16' },
  { id: 'warm-parchment-ink', name: 'Parchment Manuscript', subtitle: 'Antique warm cream folio with copper nib accents', category: 'Minimal Light', polarity: 'light', priceInr: 79, priceUsd: 1.49, preset: 'golden', v: '#efe5cc', b: '#fdf6e3', r: '#fffdf4', p: '#f5ebd4', txt: '#261d12', fil: '#b45309', onFil: '#ffffff', a2: '#2563eb', pt: '#d97706' },
  { id: 'rosewater-editorial-light', name: 'Rosewater Silk Light', subtitle: 'Soft blush porcelain + drifting sakura petals', category: 'Minimal Light', polarity: 'light', priceInr: 129, priceUsd: 2.49, preset: 'sakura', v: '#f7e8ec', b: '#fdf4f6', r: '#ffffff', p: '#f9edf0', txt: '#2c131d', fil: '#be123c', onFil: '#ffffff', a2: '#f43f5e', pt: '#fb7185' },
  { id: 'glacier-ice-daylight', name: 'Glacier Crystal Light', subtitle: 'Bright alpine snowlight with arctic indigo highlights', category: 'Minimal Light', polarity: 'light', priceInr: 99, priceUsd: 1.99, preset: 'blizzard', v: '#ebf1f8', b: '#f6f9fd', r: '#ffffff', p: '#eef3fa', txt: '#101829', fil: '#4338ca', onFil: '#ffffff', a2: '#0284c7', pt: '#93c5fd' },
  { id: 'tokyo-rain-midnight', name: 'Shibuya Midnight Rain', subtitle: 'Neon-lit rainy alley reflections + slate glass', category: 'Anime & Nature', polarity: 'dark', priceInr: 99, priceUsd: 1.99, preset: 'rain', v: '#060b14', b: '#0b1424', r: '#14223a', p: '#0f1a2d', fil: '#38bdf8', onFil: '#031524', a2: '#f59e0b', pt: '#7dd3fc' },
  { id: 'swiss-clean-daylight', name: 'Swiss Pure Daylight', subtitle: 'Ultraclean architectural white with vermilion dot accent', category: 'Minimal Light', polarity: 'light', priceInr: 49, priceUsd: 0.99, preset: 'voxel-world', v: '#ececef', b: '#fafafa', r: '#ffffff', p: '#f3f3f6', txt: '#0f1115', fil: '#dc2626', onFil: '#ffffff', a2: '#2563eb', pt: '#94a3b8', gr: '#cbd5e1' },
  { id: 'espresso-amber-study', name: 'Espresso Ember Study', subtitle: 'Roasted dark cocoa surfaces with warm brass fireflies', category: 'Anime & Nature', polarity: 'dark', priceInr: 49, priceUsd: 0.99, preset: 'golden', v: '#0e0805', b: '#170e09', r: '#261810', p: '#1e130c', fil: '#d97706', onFil: '#ffffff', a2: '#fde047', pt: '#f59e0b' },
  { id: 'obsidian-lavender-moon', name: 'Lavender Crescent Night', subtitle: 'Soothing midnight lavender with soft drifting orbs', category: 'Anime & Nature', polarity: 'dark', priceInr: 79, priceUsd: 1.49, preset: 'ghost-phantom', v: '#0b0914', b: '#141024', r: '#201a38', p: '#19142e', fil: '#c4b5fd', onFil: '#150e29', a2: '#f472b6', pt: '#a78bfa' },
  { id: 'nordic-copper-storm', name: 'Copper Blizzard Night', subtitle: 'Cool charcoal snowstorm warmed by copper highlights', category: 'Anime & Nature', polarity: 'dark', priceInr: 49, priceUsd: 0.99, preset: 'blizzard', v: '#090d12', b: '#101720', r: '#192432', p: '#141d28', fil: '#f97316', onFil: '#1a0902', a2: '#7dd3fc', pt: '#e2e8f0' },
  { id: 'cherry-velvet-blossom', name: 'Midnight Cherry Blossom', subtitle: 'Velvet midnight wine + glowing sakura petal fall', category: 'Anime & Nature', polarity: 'dark', priceInr: 149, priceUsd: 2.99, preset: 'sakura', v: '#11050c', b: '#1c0914', r: '#2d1020', p: '#230c19', fil: '#fb7185', onFil: '#24040e', a2: '#f472b6', pt: '#f9a8d4' },
  { id: 'cyber-jade-overwatch', name: 'Cyber Jade Protocol', subtitle: 'Futuristic medical-tech jade & pure carbon white', category: 'Sci-Fi & Cyber', polarity: 'dark', priceInr: 49, priceUsd: 0.99, preset: 'cyber-hud', v: '#050d0c', b: '#0a1715', r: '#132926', p: '#0e1f1c', fil: '#10b981', onFil: '#021810', a2: '#38bdf8', gr: '#34d399' },
  { id: 'monsoon-local', name: 'Monsoon Local', subtitle: 'Rain along the railway viaduct', category: 'Anime & Nature', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'rain', v: '#081426', b: '#102038', r: '#102038', p: '#081426', fil: '#ffc279', onFil: '#101010', a2: '#45c6ce' },
  { id: 'salt-lake', name: 'Salt Lake', subtitle: 'A flock of birds above a rose horizon', category: 'Anime & Nature', polarity: 'light', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'golden', v: '#f6dec7', b: '#fff3e0', r: '#fff3e0', p: '#f6dec7', fil: '#bd4a30', onFil: '#101010', a2: '#815397' },
  { id: 'jellyfish-radio', name: 'Jellyfish Radio', subtitle: 'Luminous bells drifting through deep water', category: 'Anime & Nature', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'ocean', v: '#020d25', b: '#07152e', r: '#07152e', p: '#020d25', fil: '#67ffe1', onFil: '#101010', a2: '#b681ff' },
  { id: 'lunar-platform', name: 'Lunar Platform', subtitle: 'A crescent station with a passing capsule', category: 'Anime & Nature', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'space', v: '#100e21', b: '#1b1631', r: '#1b1631', p: '#100e21', fil: '#e6d1ff', onFil: '#101010', a2: '#fc8669' },
  { id: 'kite-festival', name: 'Kite Festival', subtitle: 'Bright paper kites above a terracotta skyline', category: 'Anime & Nature', polarity: 'light', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'sakura', v: '#fee5ba', b: '#fff5e2', r: '#fff5e2', p: '#fee5ba', fil: '#ae2945', onFil: '#101010', a2: '#087d82' },
  { id: 'saffron-dunes', name: 'Saffron Dunes', subtitle: 'A low sun over wind-carved sand', category: 'Anime & Nature', polarity: 'dark', priceInr: 0, priceUsd: 0, badge: 'Starter Free', preset: 'campfire', v: '#220f22', b: '#25121e', r: '#25121e', p: '#220f22', fil: '#ffb858', onFil: '#101010', a2: '#e56462' },
]

export const DESKTOP_MARKETPLACE_THEMES: readonly DesktopMarketplaceTheme[] = SEEDS.map((s) => {
  const raw =
    s.polarity === 'light'
      ? lightTokens(s.v, s.b, s.r, s.p, s.txt || '#18181b', s.fil, s.a2)
      : darkTokens(s.v, s.b, s.r, s.p, s.fil, s.onFil, s.a2)
  const tokens = finish(s.id,raw,s.polarity)
  return {
    id: s.id,
    kind: 'theme',
    name: s.name,
    subtitle: s.subtitle,
    category: s.category,
    polarity: s.polarity,
    priceInr: s.priceInr,
    priceUsd: s.priceUsd,
    ...(s.badge ? { badge: s.badge } : {}),
    tokens,
    tags: ['Live', s.polarity === 'light' ? 'Light' : 'Dark', s.category],
    live: {
      preset: s.preset,
      edition: s.id,
      bgTop: s.v,
      bgBottom: s.b,
      glowA: s.fil,
      glowB: s.a2,
      particleColor: s.pt || s.fil,
      ...(s.gr ? { gridColor: s.gr } : {}),
      speed: s.polarity === 'light' ? 0.52 : s.scan ? 0.84 : 0.68,
      scanlines: Boolean(s.scan),
    },
  }
})

export function buildLocalMarketplaceThemeManifest(id: string): CustomThemeManifest | null {
  const item = DESKTOP_MARKETPLACE_THEMES.find((t) => t.id === id.trim().toLowerCase())
  if (!item) return null
  return {
    schemaVersion: 1,
    appMinVersion: '2.4.2',
    id: item.id,
    marketplaceId: item.id,
    name: item.name,
    blurb: item.subtitle,
    author: 'KALKI Workshop',
    tier: 'free',
    polarity: item.polarity,
    tokens: item.tokens,
    live: item.live,
  }
}

// Store artwork ships with the client. Remote manifests select a known local pack,
// never the rendered colours, wallpaper, tier or executable content.
export function resolvePack(
  input: CustomThemeManifest,
  owned: readonly string[],
  plan: unknown = 'free',
): CustomThemeManifest | null {
  const pack = DESKTOP_MARKETPLACE_THEMES.find((item) => item.id === input.id)
  if (!pack) return input.marketplaceId ? null : input
  const hasAccess = pack.priceInr <= 0 || owned.includes(pack.id) || normalizePlan(plan) === 'ultra'
  if (input.marketplaceId !== pack.id || !hasAccess) return null
  return buildLocalMarketplaceThemeManifest(pack.id)
}
