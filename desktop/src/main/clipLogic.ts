/** Clipboard history rules, free of Electron so they can be unit tested. */
export interface ClipEntry { id: string; text: string; at: number }

export const CLIP_MAX = 10
export const CLIP_TEXT_MAX = 2000

/** Put one copied text at the front: trimmed, capped, no duplicates, at most CLIP_MAX kept. */
export function pushClip(list: ClipEntry[], text: string, now = Date.now()): ClipEntry[] {
  const clean = text.replace(/\r\n/g, '\n').trim()
  if (!clean) return list
  const cut = clean.slice(0, CLIP_TEXT_MAX)
  const rest = list.filter((e) => e.text !== cut)
  return [{ id: `c${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: cut, at: now }, ...rest].slice(0, CLIP_MAX)
}
