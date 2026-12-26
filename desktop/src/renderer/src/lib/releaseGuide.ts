import type { Prefs, TalkKey } from './bridge'
import type { SettingsTab } from '../components/settings/settingsData'
import type { Page } from '../components/Shell'

export type Highlight = {
  title: string
  hint: string
  icon: 'themes' | 'bolt' | 'voice' | 'language' | 'persona' | 'notch' | 'copilot' | 'account' | 'privacy' | 'music'
} & ({ page: 'settings'; tab: SettingsTab } | { page: Exclude<Page, 'settings'>; tab?: never })

// One entry per release. Order is display order. Actions are internal destinations only.
export const releases: Record<string, readonly Highlight[]> = {
  '2.5.0': [
    { icon: 'themes', title: 'Glacier Glass', hint: 'Try the new default or switch to Last Light.', page: 'settings', tab: 'themes' },
    { icon: 'bolt', title: 'Meet Bolt', hint: 'Dress up Bolt and try dragging your companion.', page: 'settings', tab: 'companion' },
    { icon: 'language', title: 'App language and voice', hint: 'Choose from seven languages plus Hinglish.', page: 'settings', tab: 'general' },
    { icon: 'persona', title: 'Personality', hint: 'Compare Buddy, Savage and Calm replies.', page: 'settings', tab: 'ai' },
    { icon: 'voice', title: 'Natural voice', hint: 'Preview a voice or choose offline speech.', page: 'settings', tab: 'voice' },
    { icon: 'copilot', title: 'Live Copilot', hint: 'Open Home to try Live if your plan includes it.', page: 'home' },
    { icon: 'notch', title: 'Notch', hint: 'Choose when the notch appears.', page: 'settings', tab: 'companion' },
    { icon: 'music', title: 'Music', hint: 'Try playback controls and synced lyrics.', page: 'music' },
    { icon: 'privacy', title: 'Privacy', hint: 'Review what stays on this PC.', page: 'settings', tab: 'privacy' },
    { icon: 'account', title: 'Your plan', hint: 'Check your benefits and trial status.', page: 'plan' },
  ],
}

export function shouldShowRelease(prefs: Pick<Prefs, 'onboarded' | 'seenReleases'> | null, version: string) {
  return Boolean(version && prefs?.onboarded && !prefs.seenReleases?.includes(version))
}

export function releaseContent(version: string, saved?: { version: string; notes: string } | null) {
  return {
    cards: Object.hasOwn(releases, version) ? releases[version] : [],
    notes: saved?.version === version ? saved.notes.trim() : '',
  }
}

export const sameKey = (a?: TalkKey | null, b?: TalkKey | null) =>
  !!a && !!b && a.kind === b.kind && a.code === b.code

export function needsShortcut(p: Pick<Prefs, 'talkKey' | 'copilotKey' | 'hotkeyAvailable'>) {
  return p.hotkeyAvailable !== false && (!p.talkKey || !p.copilotKey || sameKey(p.talkKey, p.copilotKey))
}
