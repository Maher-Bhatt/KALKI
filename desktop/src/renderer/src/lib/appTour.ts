/**
 * The full app tour: one stop per part of KALKI, in the order a new user needs them. Each stop
 * opens its page, puts a short line in the notch, and KALKI says it out loud (the pet strikes a
 * pose to match). Kept as data so the order, length and copy are tested (tests/appTour.test.ts).
 */
import type { Page } from '../components/Shell'

export interface TourStop {
  page: Page
  title: string
  /** What the card shows: what this page is for, and one thing to try. */
  body: string
  /** What KALKI says (short; the card has the detail). */
  say: string
  /** The notch pill's line (fits in one pill, under 60 characters). */
  pill: string
  /** The pet's pose for this stop. */
  pose: 'wave' | 'happy' | 'listen' | 'think' | 'smirk' | 'point' | 'head-bob' | 'inspect' | 'celebrate'
  /** A command to try, shown as a chip. */
  tryIt?: string
}

export const TOUR: TourStop[] = [
  {
    page: 'home', title: 'Home', pose: 'wave',
    body: 'Your day at a glance: focus timer, the next things on your calendar, and whether KALKI Cloud is online.',
    say: "Hi, I'm KALKI. Let me show you around. This is Home, your day at a glance.",
    pill: 'Home: your day at a glance',
  },
  {
    page: 'chat', title: 'Chat', pose: 'listen',
    body: 'Type or hold your talk key and speak. Ask anything, or give a command: play music, open apps, set reminders, scan a website.',
    say: 'Chat is where you talk to me. Type, or hold your talk key and just speak.',
    pill: 'Chat: type, or hold your talk key',
    tryIt: 'play lo-fi beats on YouTube',
  },
  {
    page: 'planner', title: 'Planner', pose: 'think',
    body: 'Schedule, notes, checklist and reminders in one place. Connect your calendar and KALKI warns you before meetings.',
    say: 'The Planner keeps your schedule, notes and reminders. Just tell me what to remember.',
    pill: 'Planner: schedule, notes, reminders',
    tryIt: 'remind me at 6 pm to call mom',
  },
  {
    page: 'memory', title: 'Memory', pose: 'happy',
    body: 'Facts and preferences KALKI keeps about you, encrypted on this PC. Edit or delete any of them.',
    say: 'Memory is what I know about you. It stays encrypted on this PC, and you can edit or delete any of it.',
    pill: 'Memory: encrypted, on this PC',
    tryIt: 'remember that I like rainy-day playlists',
  },
  {
    page: 'music', title: 'Music', pose: 'head-bob',
    body: "KALKI's own player, plus YouTube, Spotify and Apple Music by voice. Name the app and KALKI uses it.",
    say: 'Music. Say play, then a song, and name YouTube, Spotify or Apple Music if you want a particular one.',
    pill: 'Music: YouTube, Spotify, Apple Music',
    tryIt: 'play Blinding Lights on Spotify',
  },
  {
    page: 'routines', title: 'Routines', pose: 'think',
    body: 'Chain apps, playlists, focus sessions, delays and messages into one command or a schedule.',
    say: 'Routines turn a few steps into one command, like a morning routine.',
    pill: 'Routines: many steps, one command',
  },
  {
    page: 'integrations', title: 'Integrations', pose: 'point',
    body: 'Connect Spotify, your calendar, email and chat apps so KALKI can act on them for you.',
    say: 'Connect your apps here so I can act on them for you.',
    pill: 'Integrations: connect your apps',
  },
  {
    page: 'designs', title: 'Designs Studio', pose: 'smirk',
    body: 'Generate images, put text on preset canvases and export PNGs.',
    say: 'Designs Studio makes images and posts. Describe it, and I draw it.',
    pill: 'Designs: make images and posts',
  },
  {
    page: 'system', title: 'System & Security', pose: 'inspect',
    body: 'Check a link before you open it, scan a website you own for security holes, and watch your PC\'s health.',
    say: 'System and Security. Check a link before you click it, or scan your own website for holes.',
    pill: 'Security: link check and site scan',
    tryIt: 'scan example.com',
  },
  {
    page: 'alerts', title: 'Alerts', pose: 'listen',
    body: 'Protection warnings, urgent emails, resource spikes and reminders that fired, in one list.',
    say: 'Alerts collects every warning in one place, so nothing slips by.',
    pill: 'Alerts: every warning in one list',
  },
  {
    page: 'plan', title: 'Your plan', pose: 'happy',
    body: 'Free covers everything on your PC. Pro and Ultra add more cloud AI and voice, more pets, every theme and scene.',
    say: 'Your plan lives here. Everything on your PC is free; Pro and Ultra add more cloud AI, pets and scenes.',
    pill: 'Plan: what you have, what you can add',
  },
  {
    page: 'settings', title: 'Settings', pose: 'celebrate',
    body: 'Voice, language, mood (try Savage), your talk key, the notch, the pet and themes. You can replay this tour here.',
    say: "Last stop, Settings. Change my voice, my language and my mood. Try Savage if you're brave. That's the tour!",
    pill: 'Settings: voice, mood, talk key',
  },
]

/** The stop index clamped to the tour (so Back on the first stop and Next on the last are safe). */
export function clampStop(i: number): number {
  return Math.max(0, Math.min(TOUR.length - 1, Math.trunc(Number.isFinite(i) ? i : 0)))
}

/** The app tour is offered once: after onboarding and the notch tour, until finished or skipped. */
export function shouldOfferTour(p: { onboarded?: boolean; tourDone?: boolean; appTourDone?: boolean } | null | undefined): boolean {
  return !!p && !!p.onboarded && !!p.tourDone && !p.appTourDone
}
