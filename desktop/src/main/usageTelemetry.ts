import { app } from 'electron'
import { ACCOUNT_URL } from './account'
import { prefs, updatePrefs } from './prefs'
import { retentionEvent, utcDay, weekStart } from './retentionCalendar'

type RetentionSignal = 'retention_start' | 'retention_d1' | 'retention_d7' | 'retention_d30' | 'active_weekly'

type Event =
  | { event: 'app_installed' | 'first_launch' | 'talk_key_set' | 'first_cloud_answer' | 'daily_active' | 'crash' | RetentionSignal }
  | { event: 'first_command_success'; category: 'chat' | 'voice' }
  | { event: 'command_failed'; category: 'chat' | 'voice'; errorCode: 'stt_failed' | 'turn_failed' }

const inFlight = new Set<string>()
let consent = new AbortController()
let retryAt = 0

export function cancelUsageReports(): void {
  consent.abort()
  consent = new AbortController()
  inFlight.clear()
  retryAt = 0
}

export async function reportUsage(event: Event): Promise<void> {
  const options = prefs()
  // Keep development runs out of the same funnel as packaged installs.
  if (options.usageTelemetry !== true || !app.isPackaged || Date.now() < retryAt) return
  const repeatable = event.event === 'command_failed' || event.event === 'crash'
  const now = new Date()
  const mark = event.event === 'daily_active' || event.event === 'retention_start'
    ? utcDay(now)
    : event.event === 'active_weekly' ? weekStart(now) : 'recorded'
  const previous = options.usageTelemetryMarks?.[event.event]
  const alreadyReported = event.event === 'retention_start' ? Boolean(previous) : previous === mark
  if (!repeatable && (inFlight.has(event.event) || alreadyReported)) return
  const body = 'errorCode' in event ? { event: event.event, category: event.category, errorCode: event.errorCode }
    : 'category' in event ? { event: event.event, category: event.category } : { event: event.event }
  const session = consent.signal
  if (!repeatable) inFlight.add(event.event)
  try {
    const response = await fetch(`${ACCOUNT_URL}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.any([session, AbortSignal.timeout(4000)]),
      body: JSON.stringify(body),
    })
    if (!session.aborted && response.status === 429) {
      // All event types share one server bucket. Resume only on a new user action.
      const seconds = Number(response.headers.get('Retry-After'))
      const delay = Number.isSafeInteger(seconds) && seconds > 0 ? Math.min(seconds, 60) : 60
      retryAt = Math.max(retryAt, Date.now() + delay * 1000)
    }
    if (session.aborted || !response.ok || repeatable) {
      await response.body?.cancel()
      return
    }
    const result = await response.json()
    if (result && typeof result === 'object' && 'recorded' in result && result.recorded === true && !session.aborted && prefs().usageTelemetry === true) {
      updatePrefs({ usageTelemetryMarks: { ...prefs().usageTelemetryMarks, [event.event]: mark } })
    }
  } catch {
    // Analytics can never interrupt a command or app launch.
  } finally {
    if (!session.aborted && !repeatable) inFlight.delete(event.event)
  }
}

export function reportDesktopActive(): void {
  void reportUsage({ event: 'app_installed' })
  void reportUsage({ event: 'first_launch' })
  void reportUsage({ event: 'daily_active' })
  void reportUsage({ event: 'active_weekly' })
  const firstDay = prefs().usageTelemetryMarks?.retention_start
  if (!firstDay) {
    void reportUsage({ event: 'retention_start' })
    return
  }
  const event = retentionEvent(firstDay, utcDay())
  if (event) void reportUsage({ event })
}

export function reportTurn(category: 'chat' | 'voice', source: unknown, commandFailed = false): void {
  reportDesktopActive()
  if (commandFailed) void reportUsage({ event: 'command_failed', category, errorCode: 'turn_failed' })
  else if (source === 'local') void reportUsage({ event: 'first_command_success', category })
  else if (source === 'ai') void reportUsage({ event: 'first_cloud_answer' })
}
