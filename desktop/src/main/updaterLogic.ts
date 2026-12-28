/**
 * Pure helpers for the updater (main/updater.ts), kept free of Electron so they're tested
 * (tests/updaterLogic.test.ts).
 */

/** electron-updater's releaseNotes (HTML string, or one entry per version) as plain text lines. */
export function notesToText(notes: unknown, max = 1200): string {
  let raw = ''
  if (typeof notes === 'string') raw = notes
  else if (Array.isArray(notes)) {
    raw = notes
      .map((n) => (n && typeof n === 'object' && typeof (n as { note?: unknown }).note === 'string' ? (n as { note: string }).note : ''))
      .filter(Boolean)
      .join('\n')
  }
  const text = raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*(p|div|h[1-6]|ul|ol)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text
}

/** A short, human reason for an update failure (the raw message goes to the log only). */
export function friendlyUpdateError(message: string): string {
  const m = String(message || '')
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|net::ERR_|getaddrinfo|socket hang up|network/i.test(m)) {
    return "Couldn't reach the update server. KALKI will try again later."
  }
  if (/\b40[34]\b|rate limit/i.test(m)) return 'The update server is busy. KALKI will try again later.'
  if (/sha512|checksum|signature|not signed|publisherName/i.test(m)) {
    return "The download didn't pass KALKI's safety check, so it wasn't installed. It will retry."
  }
  if (/ENOSPC|disk|space/i.test(m)) return 'Not enough disk space to download the update.'
  if (/EPERM|EACCES|permission/i.test(m)) return "Windows blocked the update. Try again, or reinstall from getkalki.xyz."
  return "The update didn't finish. KALKI will try again later."
}

/** Compare dotted versions (2.10.0 > 2.9.3); a prerelease sorts before its release. */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => {
    const [core, ...suffix] = String(v || '0').trim().replace(/^v/i, '').split('+', 1)[0].split('-')
    const pre = suffix.join('-')
    return { nums: core.split('.').map((n) => Number.parseInt(n, 10) || 0), pre }
  }
  const x = split(a), y = split(b)
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0)
    if (d) return Math.sign(d)
  }
  if (x.pre === y.pre) return 0
  if (!x.pre) return 1
  if (!y.pre) return -1
  const left = x.pre.split('.'), right = y.pre.split('.')
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const a = left[i], b = right[i]
    if (a === b) continue
    const an = /^\d+$/.test(a), bn = /^\d+$/.test(b)
    if (an !== bn) return an ? -1 : 1
    if (an && a.length !== b.length) return Math.sign(a.length - b.length)
    return a < b ? -1 : 1
  }
  return Math.sign(left.length - right.length)
}

/** The saved "what's new" applies when this run is the version that was downloaded. */
export function whatsNewFor(saved: unknown, running: string): { version: string; notes: string } | null {
  if (!saved || typeof saved !== 'object') return null
  const s = saved as { version?: unknown; notes?: unknown; seen?: unknown }
  if (typeof s.version !== 'string' || s.seen === true) return null
  if (compareVersions(s.version, running) !== 0) return null
  return { version: s.version, notes: typeof s.notes === 'string' ? s.notes : '' }
}

/** Require the official generic feed; validate publisherName when present on signed builds. */
export function trustedUpdateConfig(config: unknown): boolean {
  if (!config || typeof config !== 'object') return false
  const { publisherName, provider, url } = config as Record<string, unknown>
  if (provider !== 'generic' || url !== 'https://www.getkalki.xyz/updates') return false
  if (publisherName === undefined) return true
  const names = Array.isArray(publisherName) ? publisherName : [publisherName]
  return names.length > 0 && names.every(n => typeof n === 'string' && n.trim().length > 0)
}
