import type { SiteLocale } from "../localeDetect.ts";

type HorizonCopy = {
  daily: string; notch: string; label: string; first: string; second: string; accent: string; description: string;
  liveTitle: string; liveText: string; downloads: string;
  watch: string; close: string; play: string; pause: string; offline: string;
  cloud: string; localExample: string; cloudExample: string;
};

export const horizon = {
  en: {
    daily: "Beyond the notch", notch: "One notch. Three things to try.",
    label: "Voice assistant for Windows", first: "Talk to your PC.", second: "It actually", accent: "listens.",
    description: "KALKI is an AI voice assistant for Windows 10 and 11. Open apps offline, control music and start a focus timer from your desktop notch.",
    liveTitle: "Ask about what’s on screen.",
    liveText: "Choose when to share your screen with Live Copilot. Ask for the next step, pause a guided action or take over with your mouse. Requires internet and Pro or Ultra.",
    downloads: "GitHub installer downloads",
    watch: "Watch animated tour", close: "Close video", play: "Play animation", pause: "Pause animation",
    offline: "Offline", cloud: "Optional cloud AI", localExample: "Open Calculator or change the volume, even without Wi-Fi.",
    cloudExample: "Ask a question or get help with what’s on screen. Daily plan limits apply.",
  },
  hi: {
    daily: "नॉच के अलावा", notch: "एक नॉच में तीन कंट्रोल।",
    label: "Windows के लिए वॉइस असिस्टेंट", first: "अपने PC से बोलें।", second: "वो आपकी", accent: "सुनेगा।",
    description: "बोलकर ऐप खोलें, गाना बदलें या फ़ोकस टाइमर चलाएँ। KALKI स्क्रीन के ऊपर एक छोटे से नॉच में रहता है।",
    liveTitle: "स्क्रीन पर जो दिख रहा है, उसके बारे में पूछें।",
    liveText: "Live Copilot के साथ स्क्रीन कब शेयर करनी है, आप तय करें। अगला कदम पूछें, काम रोकें या माउस से खुद नियंत्रण लें। इंटरनेट और Pro या Ultra ज़रूरी हैं।",
    downloads: "GitHub से इंस्टॉलर डाउनलोड",
    watch: "ऐनिमेटेड टूर देखें", close: "वीडियो बंद करें", play: "ऐनिमेशन चलाएँ", pause: "ऐनिमेशन रोकें",
    offline: "ऑफ़लाइन", cloud: "वैकल्पिक क्लाउड AI", localExample: "बिना इंटरनेट के कैलकुलेटर खोलें या आवाज़ कम करें।",
    cloudExample: "सवाल पूछें या स्क्रीन पर दिख रही चीज़ों के बारे में मदद लें। प्लान की रोज़ाना सीमा लागू होती है।",
  },
  es: {
    daily: "Más allá de la muesca", notch: "Una muesca, tres controles.",
    label: "Asistente de voz para Windows", first: "Habla con tu PC.", second: "Te", accent: "escucha.",
    description: "Abre aplicaciones, controla la música e inicia un temporizador por voz. KALKI vive en una pequeña muesca en la parte superior de tu pantalla.",
    liveTitle: "Pregunta sobre lo que ves.",
    liveText: "Elige cuándo compartir la pantalla con Live Copilot. Pregunta por el siguiente paso, pausa una acción guiada o toma el control con el ratón. Requiere internet y Pro o Ultra.",
    downloads: "descargas del instalador en GitHub",
    watch: "Ver recorrido animado", close: "Cerrar vídeo", play: "Animar escena", pause: "Pausar animación",
    offline: "Sin conexión", cloud: "IA en la nube opcional", localExample: "Abre la calculadora o ajusta el volumen sin wifi.",
    cloudExample: "Haz preguntas o pide ayuda con lo que ves en pantalla. Se aplican los límites diarios de tu plan.",
  },
  de: {
    daily: "Mehr als die Notch", notch: "Eine Leiste, drei Funktionen.",
    label: "Sprachassistent für Windows", first: "Sprich mit dem PC.", second: "Er hört", accent: "zu.",
    description: "Öffne Apps, steuere Musik und starte einen Fokus-Timer per Stimme. KALKI sitzt in einer kleinen Leiste am oberen Bildschirmrand.",
    liveTitle: "Frag nach, was du siehst.",
    liveText: "Du entscheidest, wann du deinen Bildschirm mit Live Copilot teilst. Frag nach dem nächsten Schritt, pausiere eine Aktion oder übernimm mit der Maus. Erfordert Internet und Pro oder Ultra.",
    downloads: "Installer-Downloads auf GitHub",
    watch: "Animation ansehen", close: "Video schließen", play: "Animation starten", pause: "Animation anhalten",
    offline: "Offline", cloud: "Optionale Cloud-KI", localExample: "Öffne den Rechner oder ändere die Lautstärke ohne WLAN.",
    cloudExample: "Stell Fragen oder hol dir Hilfe zum Bildschirminhalt. Es gelten die Tageslimits deines Tarifs.",
  },
  fr: {
    daily: "Au-delà de l’encoche", notch: "Une encoche, trois commandes.",
    label: "Assistant vocal pour Windows", first: "Parlez à votre PC.", second: "Il vous", accent: "écoute.",
    description: "Ouvrez une appli, changez de morceau ou lancez un minuteur à la voix. KALKI se loge dans une petite encoche en haut de l’écran.",
    liveTitle: "Une question sur votre écran ?",
    liveText: "Choisissez quand partager votre écran avec Live Copilot. Demandez la prochaine étape, interrompez une action ou reprenez la main avec la souris. Internet et un forfait Pro ou Ultra sont requis.",
    downloads: "téléchargements de l’installeur sur GitHub",
    watch: "Voir la visite animée", close: "Fermer la vidéo", play: "Lancer l’animation", pause: "Mettre l’animation en pause",
    offline: "Hors ligne", cloud: "IA en ligne facultative", localExample: "Ouvrez la calculatrice ou réglez le volume sans Wi-Fi.",
    cloudExample: "Posez une question ou demandez de l’aide sur le contenu de l’écran. Les limites quotidiennes de votre offre s’appliquent.",
  },
  ja: {
    daily: "ノッチのほかにも", notch: "ノッチで試せる3つの操作。",
    label: "Windows 用音声アシスタント", first: "PC に話しかける。", second: "声で", accent: "動き出す。",
    description: "アプリの起動も、音楽の操作も、集中タイマーの開始も声ひとつ。KALKI は画面上部の小さなノッチに収まります。",
    liveTitle: "画面を見ながら質問。",
    liveText: "Live Copilot に画面を共有するタイミングは自分で決められます。次の手順を聞いたり、操作を一時停止してマウスで引き継いだりできます。インターネット接続と Pro または Ultra が必要です。",
    downloads: "件のインストーラーのダウンロード（GitHub）",
    watch: "アニメで紹介を見る", close: "動画を閉じる", play: "アニメーションを再生", pause: "アニメーションを一時停止",
    offline: "オフライン", cloud: "任意のクラウド AI", localExample: "ネットにつながっていなくても、電卓を開いたり音量を変えたりできます。",
    cloudExample: "質問したり、画面の内容について相談したりできます。プランごとに 1 日の上限があります。",
  },
  nl: {
    daily: "Meer dan de notch", notch: "Eén notch, drie functies.",
    label: "Spraakassistent voor Windows", first: "Praat met je pc.", second: "Hij", accent: "luistert.",
    description: "Open apps, bedien muziek en start een focustimer met je stem. KALKI zit in een kleine inkeping bovenaan je scherm.",
    liveTitle: "Vraag naar wat je ziet.",
    liveText: "Kies wanneer je je scherm deelt met Live Copilot. Vraag naar de volgende stap, pauzeer een actie of neem het over met je muis. Internet en Pro of Ultra zijn vereist.",
    downloads: "downloads van het installatiebestand op GitHub",
    watch: "Bekijk de animatie", close: "Video sluiten", play: "Animatie starten", pause: "Animatie pauzeren",
    offline: "Offline", cloud: "Optionele cloud-AI", localExample: "Open de rekenmachine of pas het volume aan zonder wifi.",
    cloudExample: "Stel een vraag of vraag hulp bij wat er op je scherm staat. De daglimiet van je abonnement geldt.",
  },
} as const satisfies Record<SiteLocale, HorizonCopy>;
