import { Bell, Bot, KeyRound, Mic, Palette, Shield, ShieldAlert, Sliders, UserCircle2 } from 'lucide-react'

export type Values = Record<string, unknown>
export type SettingsTab = 'general' | 'themes' | 'voice' | 'ai' | 'companion' | 'alerts' | 'privacy' | 'account' | 'labs'

export interface VoiceCatalogItem {
  id: string
  label: string
  accent: string
  tier: 'free' | 'pro'
  locked: boolean
  desc?: string
}

export const DEFAULT_VOICE_CATALOG: VoiceCatalogItem[] = [
  { id: 'en-US-AndrewNeural', label: 'Andrew', accent: 'US Warm', tier: 'free', locked: false },
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava', accent: 'US Expressive', tier: 'free', locked: false },
  { id: 'en-US-BrianMultilingualNeural', label: 'Brian', accent: 'Multilingual Deep', tier: 'free', locked: false },
  { id: 'en-US-EmmaMultilingualNeural', label: 'Emma', accent: 'Multilingual Clear', tier: 'free', locked: false },
  { id: 'en-US-AriaNeural', label: 'Aria', accent: 'US Lively', tier: 'free', locked: false },
  { id: 'en-IN-NeerjaNeural', label: 'Neerja', accent: 'IN Natural', tier: 'free', locked: false },
  { id: 'en-US-SteffanNeural', label: 'Steffan', accent: 'US Studio', tier: 'free', locked: false },
]

export const TABS: Array<[SettingsTab, string, typeof Sliders, string]> = [
  ['general', 'General', Sliders, 'Profile, language & morning flow'],
  ['themes', 'Themes', Palette, 'Palettes, live scenes & wallpapers'],
  ['voice', 'Voice', Mic, 'Talk key, wake word, voices'],
  ['ai', 'AI & Providers', KeyRound, 'Models and your own keys'],
  ['companion', 'Companion', Bot, 'Pets, notch, focus'],
  ['alerts', 'Alerts', Bell, 'Mail, sites, reminders'],
  ['privacy', 'Privacy', Shield, 'Data, sync, Shield'],
  ['account', 'Account', UserCircle2, 'Plan, sign-in, updates'],
  ['labs', 'Labs', ShieldAlert, 'Optional tools and integrations'],
]

export const BRIEFING_SECTIONS: Array<[string, string]> = [
  ['calendar', 'Calendar'],
  ['reminders', 'Reminders'],
  ['tasks', 'Tasks'],
  ['mail', 'Mail'],
  ['sites', 'Watched Sites'],
  ['screen_time', 'Screen Time'],
  ['weather', 'Weather'],
]

export const ALERT_ROWS: Array<[string, string, string]> = [
  ['REMINDER', 'Reminders', 'Chime or speak when a scheduled reminder triggers'],
  ['CALENDAR', 'Calendar events', '15-minute heads-up before upcoming meetings'],
  ['EMAIL', 'Email & VIP mail', 'Alerts for VIP senders and urgent inbox messages'],
  ['APPROVAL', 'Action approvals', 'Notice when KALKI asks you to approve an action'],
  ['SECURITY', 'Security alerts', 'Process, link, or threat warnings from local protection'],
  ['SYSTEM', 'System health', 'High CPU, RAM, battery, or low disk warnings'],
  ['FOCUS', 'Focus & Pomodoro', 'Session start, break transitions, and distraction nudges'],
  ['WATCHDOG', 'Watched sites', 'Alerts when a monitored website changes or goes down'],
]

/** Integration tokens people add themselves. AI runs on KALKI Cloud: there are no AI keys to add. */
export const AI_SECRET_ROWS: Array<[string, string, string]> = [
  ['GITHUB_TOKEN', 'GitHub token', 'Personal access token for repo & notification tools'],
]

export type LanguageVoice = { id: string; label: string; gender: 'm' | 'f'; note: string; native: boolean }

/** One English (pick the accent with the voice below) and no separate Hinglish: English understands Hinglish. */
export const LANGUAGES = [
  ['en-IN', 'English'],
  ['hi-Latn', 'Hinglish'],
  ['hi-IN', 'Hindi (हिन्दी)'],
  ['es-ES', 'Spanish (Español)'],
  ['fr-FR', 'French (Français)'],
  ['de-DE', 'German (Deutsch)'],
  ['ja-JP', 'Japanese (日本語)'],
  ['nl-NL', 'Dutch (Nederlands)'],
]

export const TEST_VOICE_LINES: Record<string, Record<string, string>> = {
  'hi-Latn': {
    savage: 'Mic aur speaker dono tight hain bhai — ab seedha kaam bata, scene set kar dete hain.',
    buddy: 'Awaz bilkul clear aa rahi hai — bolo, aaj kya todna hai?',
    calm: 'Audio check clear hai. Jab bolo tab shuru karte hain.',
  },
  'hi-IN': {
    savage: 'आवाज़ पूरी तरह दमदार और साफ़ है — अब फालतू बात छोड़ो और असली काम बताओ।',
    buddy: 'कल्कि की आवाज़ बिल्कुल साफ़ आ रही है — बताइए आज क्या करना है?',
    calm: 'आवाज़ साफ़ और स्थिर है। जब आप तैयार हों तब शुरू करें।',
  },
  'es-ES': {
    savage: 'Audio al cien y con carácter — suelta lo que haga falta que hoy rompemos récords.',
    buddy: 'Prueba de voz de KALKI lista y clara — ¿qué hacemos hoy?',
    calm: 'Audio comprobado con claridad. Listo cuando quieras.',
  },
  'fr-FR': {
    savage: 'Son nickel et niveau max — balance ton vrai problème qu’on règle ça vite.',
    buddy: 'Test audio KALKI parfait — on attaque quoi maintenant ?',
    calm: 'Test vocal clair et posé. Prêt quand tu veux.',
  },
  'de-DE': {
    savage: 'Audio sitzt glasklar — genug geredet, gib mir jetzt die harte Aufgabe.',
    buddy: 'KALKI Soundcheck glasklar — womit legen wir los?',
    calm: 'Sprachausgabe klar und ruhig. Bereit, wenn du es bist.',
  },
  'ja-JP': {
    savage: '音声チェック完了、キレも抜群だ。さあ、本気のタスクを持ってきな。',
    buddy: 'KALKIの音声チェック完了、バッチリ聞こえてるよ！',
    calm: '音声チェック完了です。落ち着いていつでもどうぞ。',
  },
  'nl-NL': {
    savage: 'Geluid staat strak en helder — klaar met testen, geef me nu iets echt lastigs.',
    buddy: 'KALKI stemtest geslaagd — kraakhelder en klaar wanneer jij dat bent!',
    calm: 'Spraaktest compleet. Rustig, helder en klaar om te beginnen.',
  },
  default: {
    savage: 'Audio check locked and loaded — quit stalling and hand me something worth my CPU.',
    buddy: 'KALKI audio check — loud, warm, and ready whenever you are.',
    calm: 'KALKI voice check complete. Clear and steady.',
  },
}

export const STYLE_PRESETS = ['professional', 'casual', 'friendly', 'playful', 'technical', 'minimal'] as const
export const MODEL_ROUTE_OPTIONS = ['auto', 'fast', 'smart', 'local'] as const
