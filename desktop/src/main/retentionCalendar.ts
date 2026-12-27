const DAY_MS = 86_400_000

export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function weekStart(now: Date): string {
  const utcMidnight = Date.parse(utcDay(now))
  return utcDay(new Date(utcMidnight - ((now.getUTCDay() + 6) % 7) * DAY_MS))
}

export function retentionEvent(firstDay: string | undefined, today: string) {
  if (!firstDay) return undefined
  const elapsed = (Date.parse(today) - Date.parse(firstDay)) / DAY_MS
  if (elapsed === 1) return 'retention_d1'
  if (elapsed === 7) return 'retention_d7'
  if (elapsed === 30) return 'retention_d30'
  return undefined
}
