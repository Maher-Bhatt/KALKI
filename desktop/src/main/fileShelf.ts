/**
 * The notch file shelf: drop files on the notch to park them, then drag them out into any app.
 *
 * Only paths, in memory, for this run; nothing is copied or uploaded. Dragging out is allowed
 * only for a path that is on the shelf, so a page can't use it to drag arbitrary files.
 */
import { app, nativeImage, shell, type WebContents } from 'electron'
import { existsSync, statSync } from 'node:fs'

import { mergeShelf, type PathInfo, type ShelfItem } from './shelfLogic'

export type { ShelfItem }

let items: ShelfItem[] = []

export function shelfItems(): ShelfItem[] {
  return items
}

function statPath(path: string): PathInfo | null {
  try {
    const st = statSync(path)
    return { size: st.isFile() ? st.size : 0, isDir: st.isDirectory() }
  } catch {
    return null // missing or unreadable
  }
}

/** Add dropped paths (newest first). Bad, missing or duplicate paths are ignored. */
export function addToShelf(paths: unknown): ShelfItem[] {
  items = mergeShelf(items, paths, statPath)
  return items
}

export function removeFromShelf(path: unknown): ShelfItem[] {
  items = items.filter((i) => i.path !== path)
  return items
}

export function clearShelf(): ShelfItem[] {
  items = []
  return items
}

const onShelf = (path: unknown): ShelfItem | undefined => items.find((i) => i.path === path)

/** Start a native drag of a shelved file out of the notch window. */
export async function dragFromShelf(sender: WebContents, path: unknown): Promise<boolean> {
  const item = onShelf(path)
  if (!item || !existsSync(item.path)) return false
  let icon = nativeImage.createEmpty()
  try {
    icon = await app.getFileIcon(item.path, { size: 'normal' })
  } catch { /* fall back to an empty drag image */ }
  sender.startDrag({ file: item.path, icon })
  return true
}

/** Show a shelved file in Explorer. */
export function revealShelfItem(path: unknown): boolean {
  const item = onShelf(path)
  if (!item) return false
  shell.showItemInFolder(item.path)
  return true
}
