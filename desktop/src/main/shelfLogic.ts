/** Pure rules for the notch file shelf (no Electron), so they can be unit tested. */
import { basename, isAbsolute, normalize } from 'node:path'

export interface ShelfItem { path: string; name: string; size: number; isDir: boolean; at: number }

export const SHELF_MAX = 12

export interface PathInfo { size: number; isDir: boolean }

/**
 * Merge dropped paths into the shelf, newest first. Anything that isn't an absolute path to
 * something that exists (statFn returns null) is ignored; a file dropped again moves to the top.
 */
export function mergeShelf(items: ShelfItem[], paths: unknown, statFn: (p: string) => PathInfo | null, now = Date.now()): ShelfItem[] {
  if (!Array.isArray(paths)) return items
  const fresh: ShelfItem[] = []
  for (const raw of paths.slice(0, SHELF_MAX)) {
    if (typeof raw !== 'string' || !raw || raw.length > 1024 || raw.includes('\0') || !isAbsolute(raw)) continue
    const path = normalize(raw)
    if (fresh.some((f) => f.path === path)) continue
    const info = statFn(path)
    if (!info) continue
    fresh.push({ path, name: basename(path) || path, size: info.size, isDir: info.isDir, at: now })
  }
  return [...fresh, ...items.filter((i) => !fresh.some((f) => f.path === i.path))].slice(0, SHELF_MAX)
}
