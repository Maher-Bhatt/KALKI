import { useSyncExternalStore } from 'react'

type Pack = Record<string, string>
const packs: Record<string, () => Promise<{ default: Pack }>> = {
  'hi-Latn': () => import('../locales/hi-Latn.json'),
  'hi-IN': () => import('../locales/hi.json'),
  'es-ES': () => import('../locales/es.json'),
  'fr-FR': () => import('../locales/fr.json'),
  'de-DE': () => import('../locales/de.json'),
  'ja-JP': () => import('../locales/ja.json'),
  'nl-NL': () => import('../locales/nl.json'),
}

let current = 'en-IN'
let requested = ''
let dictionary: Pack = {}
const listeners = new Set<() => void>()
const subscribe = (callback: () => void) => {
  listeners.add(callback)
  return () => { listeners.delete(callback) }
}

// One subscription at each window root. Loading another language never
// reloads the window or discards an unfinished conversation or form.
export function useUiLanguage() {
  return useSyncExternalStore(subscribe, () => current)
}

export async function changeUiLanguage(code = 'en-IN') {
  const language = Object.hasOwn(packs, code) ? code : 'en-IN'
  if (language === requested) return
  requested = language
  try {
    const next = language === 'en-IN' ? {} : (await packs[language]()).default
    if (requested !== language) return
    dictionary = next
    current = language
    document.documentElement.lang = language
    for (const update of listeners) update()
  } catch {
    if (requested === language) requested = ''
  }
}

export function uiText(value: string): string {
  if (current === 'en-IN') return value
  const key = value.trim()
  if (!Object.hasOwn(dictionary, key)) return value
  return value.replace(key, () => dictionary[key])
}
