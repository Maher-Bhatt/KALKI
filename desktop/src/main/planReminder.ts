/**
 * Shows the plan reminders from planReminderLogic.ts as Windows notifications. Checked when the
 * account is (re)loaded and every few hours; what was shown is kept in plan-reminders.json so a
 * restart doesn't repeat it.
 */
import { app, Notification, shell } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ACCOUNT_URL, type AccountState } from './account'
import { cleanBillingInfo, dueReminder, pruneShown } from './planReminderLogic'

const file = (): string => join(app.getPath('userData'), 'plan-reminders.json')
const CHECK_EVERY_MS = 3 * 3_600_000

function loadShown(): string[] {
  try {
    if (!existsSync(file())) return []
    const v = JSON.parse(readFileSync(file(), 'utf8')) as unknown
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}

let latest: AccountState | null = null
let timer: ReturnType<typeof setInterval> | null = null

function check(): void {
  const s = latest
  if (!s || s.phase !== 'signedIn' || s.offline) return
  const billing = cleanBillingInfo((s.user as unknown as { billing?: unknown }).billing)
  const shown = loadShown()
  const due = dueReminder(billing, Date.now(), new Set(shown))
  if (!due) return
  try {
    writeFileSync(file(), JSON.stringify(pruneShown([...shown, due.key], Date.now())))
  } catch {
    return // If it can't be remembered, don't show it: better silent than repeating.
  }
  if (!Notification.isSupported()) return
  const n = new Notification({ title: due.title, body: due.body })
  n.on('click', () => { void shell.openExternal(`${ACCOUNT_URL}/account/billing`) })
  n.show()
}

/** Feed every account change in; starts the periodic check on first use. */
export function planReminderOnAccount(s: AccountState): void {
  latest = s
  // Let the app finish starting before a notification appears.
  setTimeout(check, 20_000)
  if (!timer) {
    timer = setInterval(check, CHECK_EVERY_MS)
    timer.unref?.()
  }
}
