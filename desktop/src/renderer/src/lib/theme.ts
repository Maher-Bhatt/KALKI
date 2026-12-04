/** Accent colour presets and the code that applies the chosen one to a window. */

export const ACCENTS: Array<{ id: string; name: string; hex: string }> = [
  { id: '', name: 'Golden hour', hex: '#f0a24f' },
  { id: '#f97316', name: 'Ember', hex: '#f97316' },
  { id: '#e8927c', name: 'Rose gold', hex: '#e8927c' },
  { id: '#d9b26f', name: 'Champagne', hex: '#d9b26f' },
  { id: '#8fc7a0', name: 'Sage', hex: '#8fc7a0' },
  { id: '#a995e6', name: 'Dusk', hex: '#a995e6' },
  { id: '#6fb3d9', name: 'Sea', hex: '#6fb3d9' },
]

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Darken a colour for the light theme so text and fills keep enough contrast. */
function shade([r, g, b]: [number, number, number], f: number): [number, number, number] {
  return [Math.round(r * f), Math.round(g * f), Math.round(b * f)]
}

/** Apply an accent (#rrggbb) to this window; '' restores the stylesheet's golden-hour default. */
export function applyAccent(accent: string | undefined, theme: 'dark' | 'light' = 'dark'): void {
  const root = document.documentElement.style
  const rgb = accent ? hexToRgb(accent) : null
  if (!rgb) {
    for (const v of ['--color-accent', '--color-fil', '--accent-rgb']) root.removeProperty(v)
    return
  }
  const [r, g, b] = theme === 'light' ? shade(rgb, 0.72) : rgb
  root.setProperty('--color-accent', `rgb(${r} ${g} ${b})`)
  root.setProperty('--color-fil', `rgb(${r} ${g} ${b})`)
  root.setProperty('--accent-rgb', `${r} ${g} ${b}`)
}
