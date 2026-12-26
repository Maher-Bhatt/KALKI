import type { ChromeLocale } from "./types.ts";

export interface VoiceGuideCopy {
  eyebrow: string;
  titleStart: string;
  titleAccent: string;
  intro: string;
  commandsTitle: string;
  commands: readonly { say: string; does: string; badge: string }[];
  specsTitle: string;
  specs: readonly { label: string; value: string }[];
  exploreLabel: string;
  links: {
    voiceAssistant: string;
    windowsNotch: string;
    desktopPets: string;
    themes: string;
    download: string;
    pricing: string;
    features: string;
    about: string;
  };
}

export const VOICE_GUIDE: Record<ChromeLocale, VoiceGuideCopy> = {
  en: {
    eyebrow: "Commands & specs",
    titleStart: "Hold any key. ",
    titleAccent: "Control Windows fast.",
    intro:
      "KALKI · English, Hindi, Spanish, French, German, Japanese and Dutch, plus Hinglish. Offline controls and available voices vary by language. Cloud answers need internet.",
    commandsTitle: "Example voice commands you can speak right away",
    commands: [
      { say: "“Volume 40” or “awaaz 40 kar do”", does: "Changes Windows audio immediately on your PC without waiting for the cloud.", badge: "Offline" },
      { say: "“Play late night lo-fi on Spotify”", does: "Launches or controls Spotify, YouTube or Apple Music and mirrors lyrics in the notch.", badge: "Media" },
      { say: "“Set a timer for 10 minutes”", does: "Starts a countdown inside the top notch and plays focus alerts with Windows Do Not Disturb.", badge: "Focus" },
      { say: "“What’s on my screen?”", does: "Captures your active screen once (Pro/Ultra) and logs every check in Activities.", badge: "Cloud" },
    ],
    specsTitle: "System requirements & release channels",
    specs: [
      { label: "Operating System", value: "Windows 10 (22H2+) or Windows 11 · 64-bit" },
      { label: "Disk & Audio", value: "~1 GB free space · Microphone & speakers/headset" },
      { label: "Microsoft Store", value: "Listing live · Signed MSIX with Store updates" },
      { label: "GitHub Direct", value: "v2.5.0 published (.exe / .msi · unsigned)" },
    ],
    exploreLabel: "Explore KALKI for Windows",
    links: {
      voiceAssistant: "AI Voice Assistant",
      windowsNotch: "Windows Notch",
      desktopPets: "Desktop Pets",
      themes: "15 Free Palettes",
      download: "Download for Windows",
      pricing: "Compare Free, Pro & Ultra",
      features: "All Windows Features",
      about: "About Maher Hardik Bhatt",
    },
  },
  hi: {
    eyebrow: "कमांड और सिस्टम",
    titleStart: "कोई भी बटन दबाएँ। ",
    titleAccent: "Windows को तुरंत चलाएँ।",
    intro:
      "KALKI · अंग्रेज़ी, हिन्दी, स्पैनिश, फ़्रेंच, जर्मन, जापानी, डच और हिंग्लिश। ऑफ़लाइन कमांड और आवाज़ें भाषा के अनुसार बदलती हैं। क्लाउड से जवाब के लिए इंटरनेट चाहिए।",
    commandsTitle: "बोलकर आज़माएँ — उदाहरण वॉइस कमांड",
    commands: [
      { say: "“Volume 40” या “आवाज़ 40 कर दो”", does: "इंटरनेट के बिना आपके PC पर सीधे वॉल्यूम और ब्राइटनेस बदलता है।", badge: "ऑफ़लाइन" },
      { say: "“Play lo-fi on Spotify”", does: "Spotify, YouTube या Apple Music चलाता है और नॉच में लिरिक्स दिखाता है।", badge: "म्यूज़िक" },
      { say: "“10 मिनट का टाइमर लगाओ”", does: "ऊपरी नॉच में लाइव काउंटडाउन चलाता है और फ़ोकस मोड (DND) चालू करता है।", badge: "फ़ोकस" },
      { say: "“मेरी स्क्रीन पर क्या है?”", does: "सक्रिय स्क्रीन का विश्लेषण करता है (Pro/Ultra) और हर जाँच Activities में दर्ज करता है।", badge: "क्लाउड" },
    ],
    specsTitle: "सिस्टम आवश्यकताएँ और डाउनलोड चैनल",
    specs: [
      { label: "ऑपरेटिंग सिस्टम", value: "Windows 10 (22H2+) या Windows 11 · 64-bit" },
      { label: "स्टोरेज और ऑडियो", value: "~1 GB खाली स्थान · माइक्रोफ़ोन और स्पीकर/हेडसेट" },
      { label: "Microsoft Store", value: "लाइव लिस्टिंग · साइन्ड MSIX और Store अपडेट" },
      { label: "GitHub रिलीज़", value: "v2.5.0 प्रकाशित (.exe / .msi · बिना डिजिटल साइन)" },
    ],
    exploreLabel: "KALKI के सभी पेज देखें",
    links: {
      voiceAssistant: "AI वॉइस असिस्टेंट",
      windowsNotch: "Windows नॉच",
      desktopPets: "डेस्कटॉप पेट्स",
      themes: "15 मुफ़्त पैलेट",
      download: "Windows के लिए डाउनलोड करें",
      pricing: "Free, Pro और Ultra की तुलना",
      features: "सभी Windows फ़ीचर्स",
      about: "निर्माता के बारे में",
    },
  },
  es: {
    eyebrow: "Comandos y requisitos",
    titleStart: "Pulsa una tecla. ",
    titleAccent: "Controla Windows al instante.",
    intro:
      "KALKI · Inglés, hindi, español, francés, alemán, japonés y neerlandés, además de hinglish. Los comandos sin conexión y las voces varían según el idioma. Las respuestas en la nube requieren internet.",
    commandsTitle: "Ejemplos de comandos de voz listos para usar",
    commands: [
      { say: "«Volumen al 40» / «Open Calculator»", does: "Ajusta audio, brillo o abre programas en tu PC al instante sin internet.", badge: "Sin conexión" },
      { say: "«Pon lo-fi en Spotify»", does: "Controla Spotify, YouTube o Apple Music y muestra letras sincronizadas en el notch.", badge: "Música" },
      { say: "«Temporizador de 10 minutos»", does: "Inicia la cuenta atrás en el notch superior junto con No molestar en Windows.", badge: "Enfoque" },
      { say: "«¿Qué hay en mi pantalla?»", does: "Analiza la ventana activa (Pro/Ultra) y registra cada captura en Actividades.", badge: "Nube" },
    ],
    specsTitle: "Requisitos del sistema y descargas",
    specs: [
      { label: "Sistema operativo", value: "Windows 10 (22H2+) o Windows 11 · 64 bits" },
      { label: "Espacio y audio", value: "~1 GB libre · Micrófono y altavoces o auriculares" },
      { label: "Microsoft Store", value: "Disponible · Paquete MSIX firmado" },
      { label: "GitHub Releases", value: "v2.5.0 publicado (.exe / .msi sin firma)" },
    ],
    exploreLabel: "Explorar páginas de KALKI",
    links: {
      voiceAssistant: "Asistente de voz IA",
      windowsNotch: "Notch para Windows",
      desktopPets: "Mascotas de escritorio",
      themes: "15 paletas gratis",
      download: "Descargar para Windows",
      pricing: "Comparar Free, Pro y Ultra",
      features: "Todas las funciones",
      about: "Sobre el creador",
    },
  },
  de: {
    eyebrow: "Befehle & System",
    titleStart: "Taste halten. ",
    titleAccent: "Windows direkt steuern.",
    intro:
      "KALKI · Englisch, Hindi, Spanisch, Französisch, Deutsch, Japanisch und Niederländisch sowie Hinglish. Offline-Befehle und Stimmen variieren je nach Sprache. Cloud-Antworten erfordern Internet.",
    commandsTitle: "Beispiel-Sprachbefehle für deinen PC",
    commands: [
      { say: "„Volume 40“ / „Open Calculator“", does: "Steuert Lautstärke, Helligkeit und Apps direkt lokal auf dem Rechner.", badge: "Offline" },
      { say: "„Play lo-fi on Spotify“", does: "Startet Musik auf Spotify, YouTube oder Apple Music samt Songtext in der Notch.", badge: "Musik" },
      { say: "„Set a timer for 10 minutes“", does: "Zeigt den Countdown oben in der Notch und aktiviert Fokus-Nicht-Stören.", badge: "Fokus" },
      { say: "„What’s on my screen?“", does: "Liest den aktiven Bildschirm einmalig (Pro/Ultra) und protokolliert es lokal.", badge: "Cloud" },
    ],
    specsTitle: "Systemanforderungen & Downloads",
    specs: [
      { label: "Betriebssystem", value: "Windows 10 (22H2+) oder Windows 11 · 64-Bit" },
      { label: "Speicher & Audio", value: "~1 GB frei · Mikrofon & Lautsprecher/Headset" },
      { label: "Microsoft Store", value: "Live-Eintrag · Signiertes MSIX-Paket" },
      { label: "GitHub-Release", value: "v2.5.0 veröffentlicht (.exe / .msi unsigniert)" },
    ],
    exploreLabel: "Mehr über KALKI entdecken",
    links: {
      voiceAssistant: "KI-Sprachassistent",
      windowsNotch: "Windows-Notch",
      desktopPets: "Desktop-Pets",
      themes: "15 Gratis-Paletten",
      download: "Für Windows herunterladen",
      pricing: "Free, Pro & Ultra vergleichen",
      features: "Alle Funktionen",
      about: "Über Maher Hardik Bhatt",
    },
  },
  fr: {
    eyebrow: "Commandes & système",
    titleStart: "Maintenez une touche. ",
    titleAccent: "Pilotez Windows vite.",
    intro:
      "KALKI · Anglais, hindi, espagnol, français, allemand, japonais et néerlandais, ainsi que le hinglish. Les commandes hors ligne et les voix varient selon la langue. Les réponses du cloud nécessitent Internet.",
    commandsTitle: "Exemples de commandes vocales sur votre PC",
    commands: [
      { say: "« Volume 40 » / « Open Calculator »", does: "Règle le son, la luminosité ou ouvre vos apps localement sans internet.", badge: "Hors ligne" },
      { say: "« Play lo-fi on Spotify »", does: "Lance Spotify, YouTube ou Apple Music et affiche les paroles dans l’encoche.", badge: "Musique" },
      { say: "« Set a timer for 10 minutes »", does: "Lance un minuteur visible dans l’encoche avec Ne pas déranger sous Windows.", badge: "Concentration" },
      { say: "« What’s on my screen? »", does: "Analyse l’écran actif à la demande (Pro/Ultra) avec journalisation locale.", badge: "Cloud" },
    ],
    specsTitle: "Configuration requise et téléchargements",
    specs: [
      { label: "Système d’exploitation", value: "Windows 10 (22H2+) ou Windows 11 · 64 bits" },
      { label: "Disque & audio", value: "~1 Go libre · Microphone et haut-parleurs/casque" },
      { label: "Microsoft Store", value: "En ligne · MSIX signé par le Store" },
      { label: "GitHub Releases", value: "v2.5.0 publié (.exe / .msi non signés)" },
    ],
    exploreLabel: "Explorer KALKI pour Windows",
    links: {
      voiceAssistant: "Assistant vocal IA",
      windowsNotch: "Encoche Windows",
      desktopPets: "Compagnons de bureau",
      themes: "15 palettes gratuites",
      download: "Télécharger pour Windows",
      pricing: "Comparer Free, Pro et Ultra",
      features: "Toutes les fonctions",
      about: "À propos du créateur",
    },
  },
  ja: {
    eyebrow: "コマンドと動作環境",
    titleStart: "キーを押して話すだけ。",
    titleAccent: "Windows を素早く操作。",
    intro:
      "KALKI · 英語、ヒンディー語、スペイン語、フランス語、ドイツ語、日本語、オランダ語、ヒングリッシュ。オフライン操作と音声は言語によって異なります。クラウドの回答にはインターネット接続が必要です。",
    commandsTitle: "すぐに試せる音声コマンドの例",
    commands: [
      { say: "「Volume 40」/「Open Calculator」", does: "インターネット接続なしで、PC の音量・明るさ・アプリ起動を即座に実行します。", badge: "オフライン" },
      { say: "「Play lo-fi on Spotify」", does: "Spotify・YouTube・Apple Music を指定して再生し、ノッチに歌詞を表示します。", badge: "音楽" },
      { say: "「Set a timer for 10 minutes」", does: "ノッチ内でカウントダウンを表示し、集中モード（応答不可）を切り替えます。", badge: "集中" },
      { say: "「What’s on my screen?」", does: "開いている画面内容を 1 回解析し（Pro/Ultra）、履歴を Activities に記録します。", badge: "クラウド" },
    ],
    specsTitle: "動作環境と配布チャネル",
    specs: [
      { label: "対応 OS", value: "Windows 10 (22H2+) / Windows 11 · 64-bit" },
      { label: "容量・音声", value: "約 1 GB の空き容量 · マイクおよびスピーカー/ヘッドセット" },
      { label: "Microsoft Store", value: "公開中 · Store 署名済み MSIX（自動更新）" },
      { label: "GitHub リリース", value: "v2.5.0 公開済み（.exe / .msi · 未署名）" },
    ],
    exploreLabel: "KALKI の詳細ページ",
    links: {
      voiceAssistant: "AI 音声アシスタント",
      windowsNotch: "Windows ノッチ",
      desktopPets: "デスクトップペット",
      themes: "15 種類の無料配色",
      download: "Windows 版をダウンロード",
      pricing: "Free / Pro / Ultra を比較",
      features: "全機能一覧",
      about: "開発者について",
    },
  },
  nl: {
    eyebrow: "Opdrachten & systeem",
    titleStart: "Houd een toets in. ",
    titleAccent: "Bedien Windows direct.",
    intro:
      "KALKI · Engels, Hindi, Spaans, Frans, Duits, Japans en Nederlands, plus Hinglish. Offline opdrachten en stemmen verschillen per taal. Voor antwoorden uit de cloud is internet nodig.",
    commandsTitle: "Voorbeelden van spraakopdrachten",
    commands: [
      { say: "“Volume 40” of “Open Calculator”", does: "Past volume, helderheid of apps direct lokaal op je pc aan zonder internet.", badge: "Offline" },
      { say: "“Play lo-fi on Spotify”", does: "Opent Spotify, YouTube of Apple Music en toont songteksten in de notch.", badge: "Muziek" },
      { say: "“Set a timer for 10 minutes”", does: "Start een aftelling boven in je scherm met Windows Niet storen.", badge: "Focus" },
      { say: "“What’s on my screen?”", does: "Analyseert eenmalig het actieve scherm (Pro/Ultra) en legt elk verzoek lokaal vast.", badge: "Cloud" },
    ],
    specsTitle: "Systeemvereisten & downloads",
    specs: [
      { label: "Besturingssysteem", value: "Windows 10 (22H2+) of Windows 11 · 64-bits" },
      { label: "Ruimte & audio", value: "~1 GB vrije ruimte · Microfoon en luidsprekers/headset" },
      { label: "Microsoft Store", value: "Live vermelding · Ondertekende MSIX met Store-updates" },
      { label: "GitHub Releases", value: "v2.5.0 gepubliceerd (.exe / .msi niet ondertekend)" },
    ],
    exploreLabel: "Ontdek KALKI voor Windows",
    links: {
      voiceAssistant: "AI-spraakassistent",
      windowsNotch: "Windows-notch",
      desktopPets: "Desktop-huisdieren",
      themes: "15 gratis paletten",
      download: "Download voor Windows",
      pricing: "Vergelijk Free, Pro & Ultra",
      features: "Alle functies",
      about: "Over Maher Hardik Bhatt",
    },
  },
};
