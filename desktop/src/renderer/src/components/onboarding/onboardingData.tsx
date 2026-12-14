/**
 * Localized copy, constants, speech matchers, DotMatrix meter, and queued
 * settings saver for the OnboardingPage workflow.
 */
import { useEffect, useState } from 'react'
import { Coffee, Flame, HeartHandshake } from 'lucide-react'
import { kalki } from '@/lib/bridge'

export function extractSpokenName(raw: string): string {
  let s = raw.trim().replace(/[.!?।。,"']+$/g, '')
  s = s.replace(/^(?:hi|hello|hey|yo|namaste|hola|salut|hallo|my name is|call me|i'm|i am|it's|this is|mera naam|main|me llamo|soy|je m'appelle|ich bin|ich heiße|watashi wa)\s+/i, '').trim()
  s = s.replace(/^(?:just|you can call me|sirf)\s+/i, '').trim()
  s = s.replace(/\s+(?:hai|hoon|desu)$/i, '').trim()
  return s.slice(0, 60)
}

export type Stage =
  | 'name'
  | 'lang'
  | 'source'
  | 'focus'
  | 'look'
  | 'personality'
  | 'talk'
  | 'notch'
  | 'try'

export const LOOKS: Array<{ id: 'dark' | 'light' | 'system'; label: string; hint: string; preview: string }> = [
  { id: 'dark', label: 'Dark', hint: 'Warm near-black', preview: 'linear-gradient(135deg, #0c0a09 0 55%, #1a1613 55% 100%)' },
  { id: 'light', label: 'Light', hint: 'Warm porcelain', preview: 'linear-gradient(135deg, #faf6f0 0 55%, #ffffff 55% 100%)' },
  { id: 'system', label: 'System', hint: 'Follow Windows', preview: 'linear-gradient(135deg, #0c0a09 0 50%, #faf6f0 50% 100%)' },
]

export const ABOUT_STAGES: Stage[] = ['name', 'lang', 'source', 'focus', 'look']
export const MEET_STAGES: Stage[] = ['personality', 'talk', 'notch']

export const LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-Latn', label: 'Hinglish' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'es-ES', label: 'Español' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'ja-JP', label: '日本語 (Japanese)' },
  { code: 'nl-NL', label: 'Nederlands (Dutch)' },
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

export interface ObCopy {
  back: string
  skip: string
  cont: string
  finish: string
  voiceBtn: string
  voiceListen: string
  voiceWait: string
  sourceTitle: string
  focusGreet: (first: string) => string
  focusSub: string
  personalityTitle: string
  talkTitle: string
  talkSub: string
  notchTitle: string
  trySample: string
  personaSample: Record<'buddy' | 'savage' | 'calm', string>
  lines: (first: string, talkLabel: string) => Record<Stage, string>
}

export const OB_COPY: Record<string, ObCopy> = {
  en: {
    back: 'Back', skip: 'Skip', cont: 'Continue', finish: 'Finish setup',
    voiceBtn: 'Or answer by voice', voiceListen: 'Listening… click when done', voiceWait: 'Understanding your answer…',
    sourceTitle: 'How did you find KALKI?',
    focusGreet: (f) => `Yo ${f}, I'm KALKI`,
    focusSub: 'What do you mostly use your PC for?',
    personalityTitle: 'How should I talk to you?',
    talkTitle: "How you'll talk to me",
    talkSub: 'Keep your talk key pressed while you speak, then release. KALKI listens over any app, even full-screen games.',
    notchTitle: 'Want quick controls at the top of your screen?',
    trySample: "“What time is it and what's on my day?”",
    personaSample: {
      buddy: 'Buddy mode locked in — always in your corner.',
      savage: 'Savage mode active. Zero filters, lethal efficiency — now let us move.',
      calm: 'Calm mode set. Clean, steady, no noise.',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: 'How did you find out about KALKI?',
      focus: `Hey ${first}. What do you mostly use your PC for?`,
      look: 'Light, dark, or follow Windows? Pick how I should look.',
      personality: 'Pick how I should talk to you.',
      talk: 'Pick your talk button. Hold it anywhere, say what you need, and let go.',
      notch: 'Want quick controls tucked at the top of your screen? Look up.',
      try: `All set, ${first}! Try holding ${talkLabel} and asking me something.`,
    }),
  },
  'hi-Latn': {
    back: 'Peeche', skip: 'Skip', cont: 'Aage chalo', finish: 'Setup poora karo',
    voiceBtn: 'Ya bol ke jawab do', voiceListen: 'Sun raha hoon… bolne ke baad click karo', voiceWait: 'Samajh raha hoon…',
    sourceTitle: 'KALKI ke baare mein kaise pata chala?',
    focusGreet: (f) => `Yo ${f}, main KALKI hoon`,
    focusSub: 'PC pe zyada tar kya karte ho?',
    personalityTitle: 'Mera style aur attitude chuno',
    talkTitle: 'Baat karne ka button set karo',
    talkSub: 'Button daba ke rakho, bol ke chhod do. Har app mein chalega.',
    notchTitle: 'Screen ke upar quick control notch chahiye?',
    trySample: '“Abhi time kya hua hai aur aaj ka plan kya hai?”',
    personaSample: {
      buddy: 'Buddy mode set hai bhai — har scene mein tere saath hoon.',
      savage: 'Savage mode on hai bhai. Zero filter, full swag — ab scene tight karte hain.',
      calm: 'Calm mode set. Shaant aur seedha kaam.',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `Badhiya ${first}! KALKI ke baare mein kahan se pata chala?`,
      focus: `Sun ${first}, tu apna PC zyada tar kis cheez ke liye use karta hai?`,
      look: 'Light, dark ya Windows jaisa? Bata main kaisa dikhun.',
      personality: 'Chun le mera vibe — chill, loyal ya full Savage?',
      talk: 'Apna talk button set kar. Kisi bhi app mein dabake bol aur chhod de.',
      notch: 'Screen ke top par quick control bar chahiye? Upar dekh.',
      try: `Sab set hai ${first}! Ab ${talkLabel} dabake kuch pooch ke dekh!`,
    }),
  },
  'hi-IN': {
    back: 'पीछे', skip: 'छोड़ें', cont: 'आगे बढ़ें', finish: 'सेटअप पूरा करें',
    voiceBtn: 'या बोलकर जवाब दें', voiceListen: 'सुन रहा हूँ… बोलने के बाद क्लिक करें', voiceWait: 'समझ रहा हूँ…',
    sourceTitle: 'आपको KALKI के बारे में कहाँ से पता चला?',
    focusGreet: (f) => `नमस्ते ${f}, मैं KALKI हूँ`,
    focusSub: 'आप अपने कंप्यूटर का उपयोग मुख्य रूप से किस लिए करते हैं?',
    personalityTitle: 'मेरा अंदाज़ चुनें',
    talkTitle: 'मुझसे बात करने का बटन चुनें',
    talkSub: 'बटन दबाकर रखें, बोलें और छोड़ दें। किसी भी ऐप में काम करेगा।',
    notchTitle: 'क्या स्क्रीन के ऊपर क्विक कंट्रोल बार चाहिए?',
    trySample: '“अभी समय क्या हुआ है और आज मेरे क्या काम हैं?”',
    personaSample: {
      buddy: 'बडी मोड तैयार है — मैं हमेशा आपके साथ हूँ।',
      savage: 'सैवेज मोड चालू है। बिना किसी लाग-लपेट के, पूरी तेज़ी से काम होगा।',
      calm: 'शांत मोड सेट है। सीधा और सटीक साथ।',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `बढ़िया ${first}। आपको कल्कि के बारे में कहाँ से पता चला?`,
      focus: `${first}, आप अपने पीसी पर ज़्यादातर क्या काम करते हैं?`,
      look: 'लाइट, डार्क या Windows के जैसा? चुनिए मैं कैसा दिखूँ।',
      personality: 'चुनिए मैं आपसे किस अंदाज़ में बात करूँ।',
      talk: 'अपना टॉक बटन चुनिए। कहीं भी दबाकर बोलें और छोड़ दें।',
      notch: 'स्क्रीन के ऊपर क्विक कंट्रोल बार चाहिए? ऊपर देखिए।',
      try: `सब तैयार है ${first}! अब ${talkLabel} दबाकर कुछ पूछकर देखिए।`,
    }),
  },
  'es-ES': {
    back: 'Atrás', skip: 'Saltar', cont: 'Continuar', finish: 'Finalizar',
    voiceBtn: 'O responde hablando', voiceListen: 'Escuchando… haz clic al terminar', voiceWait: 'Procesando tu voz…',
    sourceTitle: '¿Cómo conociste KALKI?',
    focusGreet: (f) => `Qué tal ${f}, soy KALKI`,
    focusSub: '¿Para qué usas más tu PC?',
    personalityTitle: '¿Cómo quieres que te hable?',
    talkTitle: 'Cómo vas a hablarme',
    talkSub: 'Deja pulsada tu tecla mientras hablas y suéltala al terminar. KALKI escucha sobre cualquier app, incluso juegos a pantalla completa.',
    notchTitle: '¿Quieres controles rápidos arriba en tu pantalla?',
    trySample: '“¿Qué hora es y qué tengo pendiente hoy?”',
    personaSample: {
      buddy: 'Modo colega activado — siempre contigo.',
      savage: 'Modo salvaje activado. Cero filtros y directo al grano.',
      calm: 'Modo tranquilo listo. Claro y directo.',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `Perfecto ${first}. ¿Cómo descubriste KALKI?`,
      focus: `Oye ${first}, ¿para qué usas más tu ordenador?`,
      look: '¿Claro, oscuro o como Windows? Elige cómo me veo.',
      personality: 'Elige cómo quieres que te hable.',
      talk: 'Elige tu botón de voz. Mantén pulsado, habla y suelta.',
      notch: '¿Quieres controles rápidos arriba en pantalla? Mira arriba.',
      try: `¡Listo, ${first}! Prueba mantener ${talkLabel} y pregúntame algo.`,
    }),
  },
  'fr-FR': {
    back: 'Retour', skip: 'Passer', cont: 'Continuer', finish: 'Terminer',
    voiceBtn: 'Ou répondre à la voix', voiceListen: 'J’écoute… clique quand tu as fini', voiceWait: 'Analyse en cours…',
    sourceTitle: 'Comment as-tu découvert KALKI ?',
    focusGreet: (f) => `Salut ${f}, moi c'est KALKI`,
    focusSub: 'Tu utilises surtout ton PC pour quoi ?',
    personalityTitle: 'Comment veux-tu que je te parle ?',
    talkTitle: 'Comment tu vas me parler',
    talkSub: 'Garde ta touche enfoncée pendant que tu parles, puis relâche. KALKI écoute par-dessus n’importe quelle app, même un jeu en plein écran.',
    notchTitle: 'Des raccourcis rapides en haut de ton écran ?',
    trySample: '« Quelle heure est-il et quel est mon programme ? »',
    personaSample: {
      buddy: 'Mode pote activé — toujours là pour toi.',
      savage: 'Mode sans filtre activé. Du répondant et zéro blabla inutile.',
      calm: 'Mode calme prêt. Clair et posé.',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `Top ${first}. Comment as-tu entendu parler de KALKI ?`,
      focus: `Dis ${first}, tu fais quoi le plus souvent sur ton PC ?`,
      look: 'Clair, sombre ou comme Windows ? Choisis mon apparence.',
      personality: 'Choisis le ton que je dois adopter.',
      talk: 'Choisis ton bouton micro. Maintiens, parle et relâche.',
      notch: 'Tu veux une barre rapide en haut de l’écran ? Regarde en haut.',
      try: `Tout est prêt ${first} ! Maintiens ${talkLabel} et pose-moi une question.`,
    }),
  },
  'de-DE': {
    back: 'Zurück', skip: 'Überspringen', cont: 'Weiter', finish: 'Fertigstellen',
    voiceBtn: 'Oder per Sprache antworten', voiceListen: 'Höre zu… zum Stoppen klicken', voiceWait: 'Verstehe deine Antwort…',
    sourceTitle: 'Wie bist du auf KALKI gestoßen?',
    focusGreet: (f) => `Hey ${f}, ich bin KALKI`,
    focusSub: 'Wofür nutzt du deinen PC meistens?',
    personalityTitle: 'Wie soll ich mit dir reden?',
    talkTitle: 'Wie du mit mir sprichst',
    talkSub: 'Halte deine Sprechtaste beim Reden gedrückt und lass sie danach los. KALKI hört über jeder App zu, sogar in Vollbildspielen.',
    notchTitle: 'Schnelle Steuerung oben am Bildschirm?',
    trySample: '„Wie spät ist es und was steht heute an?“',
    personaSample: {
      buddy: 'Buddy-Modus aktiv — immer auf deiner Seite.',
      savage: 'Savage-Modus scharfgeschaltet. Direkt, bissig und ohne Ausreden.',
      calm: 'Ruhiger Modus aktiv. Klar und auf den Punkt.',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `Alles klar ${first}. Wie hast du KALKI gefunden?`,
      focus: `Hey ${first}, wofür nutzt du deinen PC hauptsächlich?`,
      look: 'Hell, dunkel oder wie Windows? Such aus, wie ich aussehe.',
      personality: 'Such aus, wie ich mit dir reden soll.',
      talk: 'Wähle deine Sprechtaste. Gedrückt halten, sprechen, loslassen.',
      notch: 'Willst du Schnellzugriffe oben am Bildschirmrand? Schau nach oben.',
      try: `Fertig, ${first}! Halt ${talkLabel} gedrückt und frag mich etwas.`,
    }),
  },
  'ja-JP': {
    back: '戻る', skip: 'スキップ', cont: '次へ', finish: '設定を完了',
    voiceBtn: '音声で答える', voiceListen: '聞き取り中…終わったらクリック', voiceWait: '音声を解析中…',
    sourceTitle: 'KALKIをどこで知りましたか？',
    focusGreet: (f) => `やあ ${f}、KALKIだよ`,
    focusSub: '普段PCはどんな用途で使っていますか？',
    personalityTitle: '性格を選ぶ',
    talkTitle: '話し方の設定',
    talkSub: 'ボタンを押しながら話して、離すだけ。どのアプリからでも使えます。',
    notchTitle: '画面上部にクイックバーを表示しますか？',
    trySample: '「今何時？あと今日の予定を教えて」',
    personaSample: {
      buddy: 'バディモード設定完了、いつでも味方だよ。',
      savage: 'サベージモード起動。容赦なし・最速で片付けるぞ。',
      calm: 'カームモード設定完了。静かにサポートします。',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `よろしく、${first}。KALKIはどこで知りましたか？`,
      focus: `${first}、普段パソコンではどんな作業が多い？`,
      look: 'ライト、ダーク、それともWindowsに合わせる？見た目を選んでね。',
      personality: 'どんなトーンで話すか選んでね。',
      talk: 'トークボタンを決めよう。押しっぱなしで話して離すだけ。',
      notch: '画面の上にクイック操作バーを置く？上を見てみて。',
      try: `準備完了、${first}！${talkLabel}を押したまま何か話しかけてみて。`,
    }),
  },
  'nl-NL': {
    back: 'Terug', skip: 'Overslaan', cont: 'Doorgaan', finish: 'Setup voltooien',
    voiceBtn: 'Of antwoord met je stem', voiceListen: 'Aan het luisteren… klik als je klaar bent', voiceWait: 'Je antwoord begrijpen…',
    sourceTitle: 'Hoe heb je KALKI gevonden?',
    focusGreet: (f) => `Hoi ${f}, ik ben KALKI`,
    focusSub: 'Waar gebruik je je pc meestal voor?',
    personalityTitle: 'Hoe wil je dat ik praat?',
    talkTitle: 'Hoe je tegen me praat',
    talkSub: 'Houd je spreektoets ingedrukt terwijl je praat en laat los. KALKI luistert over elke app heen, zelfs games op volledig scherm.',
    notchTitle: 'Wil je snelle bediening boven aan je scherm?',
    trySample: '“Hoe laat is het en wat staat er vandaag op mijn planning?”',
    personaSample: {
      buddy: 'Buddy-modus actief — altijd aan jouw kant.',
      savage: 'Savage-modus actief. Geen filters, direct raak — laten we aan de slag gaan.',
      calm: 'Kalm-modus ingesteld. Helder, rustig en zonder gedoe.',
    },
    lines: (first, talkLabel) => ({
      name: "Hi, I'm KALKI. What should I call you?",
      lang: `Nice to meet you, ${first}. What language should I use?`,
      source: `Fijn je te ontmoeten, ${first}. Hoe heb je over KALKI gehoord?`,
      focus: `Hé ${first}, waarvoor gebruik je je pc meestal?`,
      look: 'Licht, donker of zoals Windows? Kies hoe ik eruitzie.',
      personality: 'Kies hoe ik met je moet praten.',
      talk: 'Kies je spreekknop. Overal ingedrukt houden, zeggen wat je nodig hebt en loslaten.',
      notch: 'Wil je snelle bediening boven aan je scherm? Kijk maar omhoog.',
      try: `Helemaal klaar, ${first}! Houd ${talkLabel} ingedrukt en vraag me iets.`,
    }),
  },
}

export function getObCopy(code: string): ObCopy {
  if (code in OB_COPY) return OB_COPY[code]
  return OB_COPY.en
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
let flushing = false

export async function flushQueuedSettings(): Promise<void> {
  if (flushing || !queuedSettings) return
  flushing = true
  try {
    while (queuedSettings) {
      const patch = queuedSettings
      queuedSettings = null
      const r = await kalki().post('/api/settings/save', patch)
      if (!r.ok && r.status === 0) {
        queuedSettings = { ...patch, ...(queuedSettings ?? {}) } // not up yet: try again shortly
        if (!flushTimer) flushTimer = setTimeout(() => { flushTimer = null; void flushQueuedSettings() }, 2000)
        break
      }
    }
  } finally {
    flushing = false
  }
}

export async function saveSettings(patch: Record<string, unknown>): Promise<boolean> {
  if (!queuedSettings) {
    const r = await kalki().post('/api/settings/save', patch)
    if (r.ok) return true
    if (r.status !== 0) return false // the engine answered and refused: a real error
  }
  queuedSettings = { ...(queuedSettings ?? {}), ...patch }
  void flushQueuedSettings()
  return true
}
