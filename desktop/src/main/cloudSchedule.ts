// Only successful display reads can be shared, and only within one account snapshot.
export function coalescePlanReads<K extends object, V extends { ok: boolean }>(
  read: () => Promise<V>, now: () => number = Date.now,
) {
  const snapshots = new WeakMap<K, { pending: Promise<V>; until: number }>()
  return (account: K) => {
    const previous = snapshots.get(account)
    if (previous && previous.until > now()) return previous.pending
    const entry = { pending: read(), until: Infinity }
    snapshots.set(account, entry)
    entry.pending.then(result => {
      // Cover startup bursts without persisting usage or caching failed responses.
      entry.until = result.ok ? now() + 5_000 : 0
    }, () => { snapshots.delete(account) })
    return entry.pending
  }
}

export const activeInterval = 5 * 60_000

export function syncDelay(quietPasses: number): number {
  if (quietPasses <= 1) return activeInterval
  if (quietPasses === 2) return 15 * 60_000
  return 30 * 60_000
}
