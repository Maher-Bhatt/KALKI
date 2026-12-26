/**
 * Localized copy, constants, speech matchers, DotMatrix meter, and queued
 * settings saver for the OnboardingPage workflow.
 */
import { useEffect, useState } from 'react'
import { Coffee, Flame, HeartHandshake } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { LANGUAGES, type Stage } from './onboardingCopy'

export {
  ABOUT_STAGES,
  getObCopy,
  LANGUAGES,
  MEET_STAGES,
  OB_COPY,
  type ObCopy,
  type Stage,
} from './onboardingCopy'

export function extractSpokenName(raw: string): string {
  let s = raw.trim().replace(/[.!?।。,"']+$/g, '')
  s = s.replace(/^(?:hi|hello|hey|yo|namaste|hola|salut|hallo|my name is|call me|i'm|i am|it's|this is|mera naam|main|me llamo|soy|je m'appelle|ich bin|ich heiße|watashi wa)\s+/i, '').trim()
  s = s.replace(/^(?:just|you can call me|sirf)\s+/i, '').trim()
  s = s.replace(/\s+(?:hai|hoon|desu)$/i, '').trim()
  return s.slice(0, 60)
}

import afterglow from '../scenes/landscapes/afterglow.png'
import type { SetupLook } from '../../../../shared/theme'

export const LOOKS: Array<{ id: SetupLook; label: string; hint: string; preview: string }> = [
  { id: 'glacier-glass', label: 'Glacier Glass', hint: 'Default', preview: 'linear-gradient(125deg,#dfe5ee 20%,#f7f9fc 20% 55%,#c5dbf9 55% 78%,#3478f6 78%)' },
  { id: 'last-light', label: 'Last Light', hint: 'Free', preview: 'url("' + afterglow + '") center 54% / cover' },
  { id: 'dark', label: 'Dark', hint: 'Warm near-black', preview: 'linear-gradient(135deg, #0c0a09 0 55%, #1a1613 55% 100%)' },
  { id: 'light', label: 'Light', hint: 'Warm porcelain', preview: 'linear-gradient(135deg, #faf6f0 0 55%, #ffffff 55% 100%)' },
  { id: 'system', label: 'System', hint: 'Follow Windows', preview: 'linear-gradient(135deg, #0c0a09 0 50%, #faf6f0 50% 100%)' },
]

export function matchSpokenLanguage(low: string): { code: string; label: string } {
  const norm = low.normalize('NFD').replace(/[̀-ͯ]/g, '')
  const pick = (code: string) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]
  if (norm.includes('hinglish') || norm.includes('hindi english')) return pick('hi-Latn')
  if (norm.includes('hindi') || low.includes('हिन्दी') || low.includes('हिंदी')) return pick('hi-IN')
  if (norm.includes('spanish') || norm.includes('espanol') || norm.includes('es-es')) return pick('es-ES')
  if (norm.includes('french') || norm.includes('francais') || norm.includes('fr-fr')) return pick('fr-FR')
  if (norm.includes('german') || norm.includes('deutsch') || norm.includes('de-de')) return pick('de-DE')
  if (norm.includes('japanese') || norm.includes('nihongo') || low.includes('日本語') || norm.includes('ja-jp')) return pick('ja-JP')
  if (norm.includes('dutch') || norm.includes('nederlands') || norm.includes('nl-nl')) return pick('nl-NL')
  return pick('en-IN')
}

export const SOURCES = ['YouTube', 'GitHub', 'X / Twitter', 'Discord', 'A friend', 'Somewhere else']

export const WORK_MODES = [
  { id: 'dev', label: 'Coding & building' },
  { id: 'study', label: 'Studying & research' },
  { id: 'work', label: 'Work & daily tasks' },
  { id: 'all', label: 'A bit of everything' },
]

export const PERSONAS: Array<{ id: 'buddy' | 'savage' | 'calm'; label: string; desc: string; icon: typeof HeartHandshake; cue: string }> = [
  { id: 'buddy', label: 'Buddy', desc: 'Warm, encouraging and sharp in your language.', icon: HeartHandshake, cue: 'happy' },
  { id: 'savage', label: 'Savage', desc: 'Badass Pro Max — ruthless wit, fearless swagger, zero fluff.', icon: Flame, cue: 'annoyed' },
  { id: 'calm', label: 'Calm', desc: 'Quiet, grounded and straight to the point.', icon: Coffee, cue: 'idle' },
]

export function DotMatrix({ level }: { level: number }) {
  const cols = 18
  const rows = 5
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => p + 0.35), 75)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="flex h-24 items-center justify-center gap-2" aria-hidden="true">
      {Array.from({ length: cols }, (_, c) => {
        const distCenter = 1 - Math.abs(c - (cols - 1) / 2) / ((cols - 1) / 2)
        const wave = 0.4 + 0.6 * Math.abs(Math.sin(c * 0.65 + phase))
        const energy = Math.min(1, 0.12 + level * 1.4 * distCenter * wave)
        const activeRows = Math.max(1, Math.round(energy * rows))
        return (
          <div key={c} className="flex flex-col items-center justify-center gap-1.5">
            {Array.from({ length: rows }, (__, r) => {
              const centerDist = Math.abs(r - (rows - 1) / 2)
              const lit = centerDist <= (activeRows - 1) / 2
              return (
                <span
                  key={r}
                  className={`size-1.5 rounded-full transition-all duration-75 ${
                    lit ? 'bg-fil shadow-[0_0_8px_rgba(239,227,207,0.35)]' : 'bg-line'
                  }`}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

// Answers are saved by KALKI's local engine. On the first start after installing, Windows checks
// the engine's files and it can take a minute to come up, so onboarding never waits for it or
// shows an error: answers given before then are queued here (outside the page, so finishing
// onboarding early doesn't lose them) and saved as soon as the engine answers.
let queuedSettings: Record<string, unknown> | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null
let flushing: Promise<boolean> | null = null

export function flushQueuedSettings(): Promise<boolean> {
  if (flushing) return flushing
  if (!queuedSettings) return Promise.resolve(true)
  flushing = drain().finally(() => { flushing = null })
  return flushing
}

async function drain(): Promise<boolean> {
  while (queuedSettings) {
    const patch = queuedSettings
    queuedSettings = null
    const r = await kalki().post<{ ok?: boolean }>('/api/settings/save', patch).catch(() => null)
    if (!r?.ok || r.data?.ok === false) {
      queuedSettings = { ...patch, ...(queuedSettings ?? {}) }
      if (!r || r.status === 0) {
        if (!flushTimer) flushTimer = setTimeout(() => { flushTimer = null; void flushQueuedSettings() }, 2000)
        return false
      }
      return false
    }
  }
  return true
}

export async function saveSettings(patch: Record<string, unknown>): Promise<boolean> {
  queuedSettings = { ...(queuedSettings ?? {}), ...patch }
  // Keep setup responsive while the service starts. Finish checks the queue.
  const saved = await flushQueuedSettings()
  return saved || flushTimer !== null
}
