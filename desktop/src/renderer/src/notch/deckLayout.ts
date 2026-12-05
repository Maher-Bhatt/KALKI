/**
 * Packs the notch deck tiles into 12-column rows with no holes, and sizes the panel to fit.
 *
 * Tiles keep their order. A tile that doesn't fit the current row starts a new one, but a
 * later, smaller tile may still fill an earlier gap. Then each row's tiles grow to use the
 * whole row, so there's never empty space beside or under a tile.
 */

export const DECK_COLS = 12

export const TILE_SPANS: Record<string, number> = {
  music: 6,
  shortcuts: 6,
  modes: 4,
  screen: 4,
  clipboard: 4,
  shelf: 4,
  toggles: 4,
  pc: 4,
}

export const spanOf = (id: string): number => TILE_SPANS[id] ?? 3

export interface PlacedTile { id: string; span: number }

export function packDeck(tiles: string[]): PlacedTile[][] {
  const rows: Array<{ used: number; items: PlacedTile[] }> = []
  for (const id of tiles) {
    const span = Math.min(DECK_COLS, spanOf(id))
    const row = rows.find((r) => r.used + span <= DECK_COLS)
    if (row) { row.items.push({ id, span }); row.used += span } else rows.push({ used: span, items: [{ id, span }] })
  }
  // Stretch: share each row's spare columns out, widest tiles first, so the row is full.
  return rows.map(({ used, items }) => {
    let spare = DECK_COLS - used
    const out = items.map((t) => ({ ...t }))
    const order = [...out].sort((a, b) => b.span - a.span)
    for (let i = 0; spare > 0; i = (i + 1) % order.length) { order[i].span += 1; spare -= 1 }
    return out
  })
}

/** Row height: roomy with two rows, tighter once a third is needed. */
export const deckRowHeight = (rows: number): number => (rows <= 2 ? 84 : 70)

export const DECK_GAP = 6
/** Panel padding (10 + 10) plus the header row (24) and its margin (8). */
export const DECK_CHROME = 52

export function deckHeight(tiles: string[], maxHeight: number): number {
  const rows = Math.max(1, packDeck(tiles).length)
  return Math.min(maxHeight, DECK_CHROME + rows * deckRowHeight(rows) + (rows - 1) * DECK_GAP)
}
