/** KALKI's three personas. Keep in step with app/persona.py. */

export const PERSONAS = [
  ['buddy', 'Buddy', 'Warm, encouraging and on your side. Celebrates your wins.'],
  ['savage', 'Savage', 'Blunt, witty and free to swear. Roasts you back in your own language. The AI service still applies its own rules.'],
  ['calm', 'Calm', 'Laid-back and low-key. Says what matters and nothing more.'],
];

/** The persona in use, as the server decides it: an older Savage mode still counts. */
export function currentPersona(values) {
  return PERSONAS.some(([id]) => id === values.PERSONA) ? values.PERSONA : (values.ROAST_MODE ? 'savage' : 'buddy');
}
