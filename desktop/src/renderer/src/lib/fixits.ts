/**
 * "Fix it" buttons for KALKI's own failure messages.
 *
 * When a reply says something couldn't be done (no AI key, calendar not connected, mic busy,
 * offline...), the chat and the notch show one button under it that goes straight to the fix.
 * Only KALKI's replies are matched, and only by the wording KALKI itself uses for failures, so a
 * normal answer that happens to mention "Bluetooth" doesn't grow a button.
 */

export type FixAction =
  | { kind: 'route'; route: string } // a page in the main window (see ROUTE_MAP in main.tsx)
  | { kind: 'windows'; page: WindowsSettingsPage } // a Windows Settings page
  | { kind: 'retry' } // send the same request again

export type WindowsSettingsPage = 'bluetooth' | 'display' | 'sound' | 'privacy-microphone' | 'network-status'

export interface Fix {
  label: string
  action: FixAction
}

/** Words that mark a reply as a failure; a fix is only offered when one of these is present. */
const FAILED = /\b(used today'?s|limit reached|couldn'?t|could not|can'?t|cannot|unable|isn'?t|aren'?t|not (?:configured|connected|set|available|found|reachable)|no (?:ai|api key|provider|internet|connection|bluetooth radio|active)|failed|missing|disabled|unavailable|offline|blocked|busy|denied|requires|need(?:s)? (?:a|an|to))\b/i

const RULES: Array<{ test: RegExp; fix: Fix }> = [
  // A turned-off skill is fixed by turning it on, whatever it's for.
  { test: /\bskill\b.*\bdisabled\b/i, fix: { label: 'Turn the skill on', action: { kind: 'route', route: 'settings' } } },
  { test: /\bused today'?s\b|\blimit reached\b/i, fix: { label: 'See plans', action: { kind: 'route', route: 'plan' } } },
  { test: /\b(api key|ai provider|no ai could answer|free groq|gemini api key|openai api key|anthropic api key|kalki cloud)\b/i, fix: { label: 'Open account', action: { kind: 'route', route: 'plan' } } },
  { test: /\b(calendar|google oauth|ical|\.ics)\b/i, fix: { label: 'Connect calendar', action: { kind: 'route', route: 'integrations' } } },
  { test: /\b(spotify)\b/i, fix: { label: 'Connect Spotify', action: { kind: 'route', route: 'integrations' } } },
  { test: /\b(e-?mail|imap|gmail)\b/i, fix: { label: 'Set up email', action: { kind: 'route', route: 'integrations' } } },
  { test: /\b(microphone|mic)\b/i, fix: { label: 'Microphone settings', action: { kind: 'windows', page: 'privacy-microphone' } } },
  { test: /\bbluetooth\b/i, fix: { label: 'Bluetooth settings', action: { kind: 'windows', page: 'bluetooth' } } },
  { test: /\b(brightness|ddc\/?ci|display)\b/i, fix: { label: 'Display settings', action: { kind: 'windows', page: 'display' } } },
  { test: /\b(speaker|audio endpoint|volume)\b/i, fix: { label: 'Sound settings', action: { kind: 'windows', page: 'sound' } } },
  { test: /\b(offline|network|internet|connection|timed out|unreachable|reach)\b/i, fix: { label: 'Try again', action: { kind: 'retry' } } },
]

/** The fix for a KALKI reply, or null when it isn't a failure we know how to help with. */
export function fixFor(reply: string | null | undefined): Fix | null {
  const text = String(reply || '').slice(0, 600)
  if (!text || !FAILED.test(text)) return null
  for (const rule of RULES) if (rule.test.test(text)) return rule.fix
  return null
}
