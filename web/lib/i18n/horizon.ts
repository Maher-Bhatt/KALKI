import type { SiteLocale } from "../localeDetect.ts";

type HorizonCopy = {
  daily: string; notch: string; label: string; first: string; second: string; accent: string; description: string;
  watch: string; close: string; play: string; pause: string; offline: string;
  cloud: string; localExample: string; cloudExample: string;
};

export const horizon = {
  en: {
    daily: "Beyond the notch", notch: "One notch. Three things to try.",
    label: "Voice assistant for Windows", first: "Talk to your PC.", second: "It actually", accent: "listens.",
    description: "Open apps, control music and start a focus timer by voice. KALKI sits in a small notch at the top of your screen.",
    watch: "Watch demo", close: "Close video", play: "Play animation", pause: "Pause animation",
    offline: "Offline", cloud: "Optional cloud AI", localExample: "Open Calculator or change the volume, even without Wi-Fi.",
    cloudExample: "Ask a question or get help with what’s on screen. Daily plan limits apply.",
  },
  hi: {
    daily: "नॉच के अलावा", notch: "एक नॉच में तीन कंट्रोल।",
    label: "Windows के लिए वॉइस असिस्टेंट", first: "अपने PC से बोलें।", second: "वो आपकी", accent: "सुनेगा।",
    description: "बोलकर ऐप खोलें, गाना बदलें या फ़ोकस टाइमर चलाएँ। KALKI स्क्रीन के ऊपर एक छोटे से नॉच में रहता है।",
    watch: "डेमो देखें", close: "वीडियो बंद करें", play: "ऐनिमेशन चलाएँ", pause: "ऐनिमेशन रोकें",
    offline: "ऑफ़लाइन", cloud: "वैकल्पिक क्लाउड AI", localExample: "बिना इंटरनेट के कैलकुलेटर खोलें या आवाज़ कम करें।",
    cloudExample: "सवाल पूछें या स्क्रीन पर दिख रही चीज़ों के बारे में मदद लें। प्लान की रोज़ाना सीमा लागू होती है।",
  },
  es: {
    daily: "Más allá de la muesca", notch: "Una muesca, tres controles.",
    label: "Asistente de voz para Windows", first: "Habla con tu PC.", second: "Te", accent: "escucha.",
    description: "Abre aplicaciones, controla la música e inicia un temporizador por voz. KALKI vive en una pequeña muesca en la parte superior de tu pantalla.",
    watch: "Ver demo", close: "Cerrar vídeo", play: "Animar escena", pause: "Pausar animación",
    offline: "Sin conexión", cloud: "IA en la nube opcional", localExample: "Abre la calculadora o ajusta el volumen sin wifi.",
    cloudExample: "Haz preguntas o pide ayuda con lo que ves en pantalla. Se aplican los límites diarios de tu plan.",
  },
  de: {
    daily: "Mehr als die Notch", notch: "Eine Leiste, drei Funktionen.",
    label: "Sprachassistent für Windows", first: "Sprich mit dem PC.", second: "Er hört", accent: "zu.",
    description: "Öffne Apps, steuere Musik und starte einen Fokus-Timer per Stimme. KALKI sitzt in einer kleinen Leiste am oberen Bildschirmrand.",
    watch: "Demo ansehen", close: "Video schließen", play: "Animation starten", pause: "Animation anhalten",
    offline: "Offline", cloud: "Optionale Cloud-KI", localExample: "Öffne den Rechner oder ändere die Lautstärke ohne WLAN.",
    cloudExample: "Stell Fragen oder hol dir Hilfe zum Bildschirminhalt. Es gelten die Tageslimits deines Tarifs.",
  },
  fr: {
    daily: "Au-delà de l’encoche", notch: "Une encoche, trois commandes.",
    label: "Assistant vocal pour Windows", first: "Parlez à votre PC.", second: "Il vous", accent: "écoute.",
    description: "Ouvrez une appli, changez de morceau ou lancez un minuteur à la voix. KALKI se loge dans une petite encoche en haut de l’écran.",
    watch: "Voir la démo", close: "Fermer la vidéo", play: "Lancer l’animation", pause: "Mettre l’animation en pause",
    offline: "Hors ligne", cloud: "IA en ligne facultative", localExample: "Ouvrez la calculatrice ou réglez le volume sans Wi-Fi.",
    cloudExample: "Posez une question ou demandez de l’aide sur le contenu de l’écran. Les limites quotidiennes de votre offre s’appliquent.",
  },
  ja: {
    daily: "ノッチのほかにも", notch: "ノッチで試せる3つの操作。",
    label: "Windows 用音声アシスタント", first: "PC に話しかける。", second: "声で", accent: "動き出す。",
    description: "アプリの起動も、音楽の操作も、集中タイマーの開始も声ひとつ。KALKI は画面上部の小さなノッチに収まります。",
    watch: "デモを見る", close: "動画を閉じる", play: "アニメーションを再生", pause: "アニメーションを一時停止",
    offline: "オフライン", cloud: "任意のクラウド AI", localExample: "ネットにつながっていなくても、電卓を開いたり音量を変えたりできます。",
    cloudExample: "質問したり、画面の内容について相談したりできます。プランごとに 1 日の上限があります。",
  },
  nl: {
    daily: "Meer dan de notch", notch: "Eén notch, drie functies.",
    label: "Spraakassistent voor Windows", first: "Praat met je pc.", second: "Hij", accent: "luistert.",
    description: "Open apps, bedien muziek en start een focustimer met je stem. KALKI zit in een kleine inkeping bovenaan je scherm.",
    watch: "Bekijk demo", close: "Video sluiten", play: "Animatie starten", pause: "Animatie pauzeren",
    offline: "Offline", cloud: "Optionele cloud-AI", localExample: "Open de rekenmachine of pas het volume aan zonder wifi.",
    cloudExample: "Stel een vraag of vraag hulp bij wat er op je scherm staat. De daglimiet van je abonnement geldt.",
  },
} as const satisfies Record<SiteLocale, HorizonCopy>;
