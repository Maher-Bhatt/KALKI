import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixFor } from '../src/renderer/src/lib/fixits.ts'

// Real failure wording from the sidecar (server.py, routes_calendar.py, api_app.py).
test("KALKI's own failure messages get the right fix", () => {
  const cases: Array<[string, string]> = [
    ['I could not reach an AI provider (no API key set). Check the connection and API key in Settings, then try again.', 'Open account'],
    ["Google OAuth keys aren't configured yet. Paste a free iCal (.ics) feed link above to sync without API keys.", 'Connect calendar'],
    ['Display brightness unavailable (monitor may have DDC/CI disabled in its OSD).', 'Display settings'],
    ['No Bluetooth radio found on this PC.', 'Bluetooth settings'],
    ['No active Windows speaker endpoint found.', 'Sound settings'],
    ['Unable to reach the active AI provider right now. Check your network or API key in Settings.', 'Open account'],
    ["The microphone is busy in another app, so I can't listen.", 'Microphone settings'],
    ['That request timed out. The connection looks offline.', 'Try again'],
    ['Error: The spotify skill is currently disabled. Ask the user to enable it.', 'Turn the skill on'],
    ['Spotify is not connected yet.', 'Connect Spotify'],
    ["You've used today's 40 free messages. Upgrade to Pro for more, or it resets at midnight UTC.", 'See plans'],
  ]
  for (const [text, label] of cases) assert.equal(fixFor(text)?.label, label, text)
})

test('ordinary answers get no button', () => {
  for (const text of [
    'Bluetooth lets your headphones connect without wires.',
    'Your calendar has two meetings today.',
    'Volume set to 40 percent.',
    'Brightness set to 70%.',
    '',
    null,
  ]) assert.equal(fixFor(text), null, String(text))
})
