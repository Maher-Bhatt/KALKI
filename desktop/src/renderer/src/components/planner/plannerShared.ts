/**
 * Shared types, briefing section metadata, and time formatting helpers for PlannerPage.
 */
export type PlannerTab = 'today' | 'notes' | 'tasks' | 'reminders'

export interface NoteItem { id: number; text: string; tags: string[]; ts: number; date: string }
export interface TaskItem { id: number; text: string; done: boolean; created?: string; dueAt?: string; priority?: string; category?: string }
export interface ReminderItem { id: number; text: string; due: string; due_ts?: number; repeat?: string }
export interface CalEvent { id: string; summary: string; when: string; location?: string }

export interface BriefingSection {
  id: string
  title: string
  status: 'ok' | 'empty' | 'unavailable' | 'failed' | 'timeout' | string
  text: string
  items?: Array<{ title?: string; when?: string; from?: string; important?: boolean; up?: boolean; cert_days?: number | null }>
}

export interface BriefingPayload {
  sections?: BriefingSection[]
  text?: string
  generatedAt?: string
  seconds?: number
}

export interface FocusSessionRecord {
  id: number
  label: string
  minutes: number
  startedAt: number
  endedAt: number | null
  completed: boolean
  focusedMinutes: number | null
}

export interface FocusHistoryPayload {
  ok?: boolean
  sessions?: FocusSessionRecord[]
  todayMinutes?: number
  periodMinutes?: number
  completed?: number
  stopped?: number
  days?: number
}

export const BRIEFING_SECTION_META: Array<{ id: string; title: string; setupHint: string }> = [
  { id: 'weather', title: 'Weather', setupHint: 'Turn on PC location or set coordinates in Settings > Briefing.' },
  { id: 'calendar', title: 'Calendar', setupHint: 'Connect Google Calendar or sync an .ics feed.' },
  { id: 'tasks', title: 'Tasks', setupHint: 'Enable Tasks in Settings > Briefing.' },
  { id: 'reminders', title: 'Reminders', setupHint: 'Enable Reminders in Settings > Briefing.' },
  { id: 'mail', title: 'Mail', setupHint: 'Connect Email in Integrations and enable Mail in Briefing.' },
  { id: 'sites', title: 'Watched sites', setupHint: 'Add watched sites in System & Security > Link Safety.' },
  { id: 'screen_time', title: "Yesterday's screen time", setupHint: 'Enable Screen Time tracking in Analytics.' },
]

export const MEETING_STORAGE_KEY = 'kalki_meeting_started_at'
export const MEETING_EVENT = 'kalki:meeting-changed'

export function readMeetingStartedAt(): number | null {
  try {
    const raw = sessionStorage.getItem(MEETING_STORAGE_KEY)
    const val = raw ? Number(raw) : 0
    return Number.isFinite(val) && val > 0 ? val : null
  } catch {
    return null
  }
}

export function writeMeetingStartedAt(ts: number | null): void {
  try {
    if (ts && ts > 0) sessionStorage.setItem(MEETING_STORAGE_KEY, String(ts))
    else sessionStorage.removeItem(MEETING_STORAGE_KEY)
    window.dispatchEvent(new CustomEvent(MEETING_EVENT))
  } catch {
    /* ignore storage unavailable */
  }
}

export function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`
}

export function formatElapsed(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export function formatSessionWhen(tsSec: number): string {
  const d = new Date(tsSec * 1000)
  const now = new Date()
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return `Today ${timeStr}`
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`
}

export function formatMinutesFromNow(mins: number): string {
  const d = new Date(Date.now() + mins * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
