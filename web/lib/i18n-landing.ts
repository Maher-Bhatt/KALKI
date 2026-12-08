export type LocaleCode = "hi" | "es" | "de" | "fr" | "ja" | "nl";

export interface LocalizedPageContent {
  code: LocaleCode;
  nativeName: string;
  englishName: string;
  ogLocale: string;
  homeLabel: string;
  breadcrumbName: string;
  eyebrow: string;
  heroTitleStart: string;
  heroTitleAccent: string;
  heroIntro: string;
  ctaDownload: string;
  ctaPricing: string;
  commandsEyebrow: string;
  commandsTitle: string;
  commandsIntro: string;
  commands: readonly { say: string; result: string }[];
  featuresEyebrow: string;
  featuresTitle: string;
  features: readonly { icon: "mic" | "bolt" | "music" | "chat" | "shield" | "spark"; title: string; text: string }[];
  pricingEyebrow: string;
  pricingTitle: string;
  pricingIntro: string;
  plans: readonly { name: string; price: string; detail: string }[];
  faqEyebrow: string;
  faqTitle: string;
  faqs: readonly { q: string; a: string }[];
  languagesTitle: string;
  ctaTitle: string;
  ctaIntro: string;
}

export const LANGUAGE_LINKS: readonly { href: string; code: string; label: string }[] = [
  { href: "/", code: "en", label: "English" },
  { href: "/hi", code: "hi", label: "हिन्दी" },
  { href: "/es", code: "es", label: "Español" },
  { href: "/de", code: "de", label: "Deutsch" },
  { href: "/fr", code: "fr", label: "Français" },
  { href: "/ja", code: "ja", label: "日本語" },
  { href: "/nl", code: "nl", label: "Nederlands" },
];

export const LOCALIZED_PAGES: Record<LocaleCode, LocalizedPageContent> = {
  hi: {
    code: "hi",
    nativeName: "हिन्दी",
    englishName: "Hindi",
    ogLocale: "hi_IN",
    homeLabel: "होम",
    breadcrumbName: "हिन्दी AI वॉइस असिस्टेंट",
    eyebrow: "Windows 10 और 11 के लिए AI डेस्कटॉप असिस्टेंट",
    heroTitleStart: "अब आपका Windows PC ",
    heroTitleAccent: "आपकी भाषा समझता है।",
    heroIntro:
      "बटन दबाकर हिन्दी, हिंग्लिश या अंग्रेज़ी में बोलें। वॉल्यूम, ब्राइटनेस, ऐप्स, टाइमर और Spotify/YouTube कंट्रोल बिना किसी API Key के तुरंत काम करते हैं — साथ में स्क्रीन नॉच, डेस्कटॉप पेट्स और Shield सुरक्षा।",
    ctaDownload: "Windows के लिए डाउनलोड करें",
    ctaPricing: "प्लान और कीमत देखें",
    commandsEyebrow: "आवाज़ से कंट्रोल",
    commandsTitle: "बोलें, और तुरंत काम देखें।",
    commandsIntro: "हमेशा माइक ऑन नहीं रहता — जब आप टॉक की दबाएँ, KALKI तभी सुनता है।",
    commands: [
      { say: "“आवाज़ 40 कर दो” / “Awaaz 40 kar do”", result: "PC का वॉल्यूम बिना इंटरनेट के तुरंत सेट होता है" },
      { say: "“Spotify पर Lo-fi चलाओ”", result: "सीधे Spotify या YouTube / Apple Music में गाना चलता है" },
      { say: "“25 मिनट का फोकस टाइमर लगाओ”", result: "ऊपर नॉच में टाइमर और Windows Do Not Disturb चालू होता है" },
      { say: "“क्या यह लिंक सुरक्षित है?”", result: "क्लिक करने से पहले नकली ब्रांड और फ़िशिंग लिंक की जाँच होती है" },
    ],
    featuresEyebrow: "मुख्य सुविधाएँ",
    featuresTitle: "तेज़, निजी और आपके पीसी के लिए बना।",
    features: [
      { icon: "mic", title: "हिन्दी, हिंग्लिश और अंग्रेज़ी वॉइस", text: "होल्ड-टू-टॉक वॉइस और नेचुरल न्यूरल आवाज़ के साथ बोलकर जवाब सुनें।" },
      { icon: "bolt", title: "बिना इंटरनेट ऑफ़लाइन कमांड", text: "वॉल्यूम, ब्राइटनेस, ऐप्स खोलना, पावर कंट्रोल और Undo सब लोकल चलता है।" },
      { icon: "music", title: "टॉप-स्क्रीन नॉच और म्यूज़िक", text: "Spotify, YouTube और Apple Music कंट्रोल, लाइव लिरिक्स, क्लिपबोर्ड और फ़ाइल शेल्फ़।" },
      { icon: "spark", title: "Bolt और 6 डेस्कटॉप पेट्स", text: "गाने की बीट पर नाचते पेट्स और 12 एनिमेटेड सीन (Bolt और Campfire मुफ़्त)।" },
      { icon: "shield", title: "Shield सुरक्षा जाँच", text: "Microsoft Defender स्कैन, वेबसाइट सुरक्षा स्कोर, लिंक गार्ड और क्लिपबोर्ड सुरक्षा।" },
      { icon: "chat", title: "कोई API Key ज़रूरी नहीं", text: "साइन-इन के बाद KALKI Cloud तुरंत काम करता है — रोज़ 40 AI संदेश और 20 वॉइस टर्न मुफ़्त।" },
    ],
    pricingEyebrow: "कीमत",
    pricingTitle: "लोकल फीचर्स हमेशा मुफ़्त।",
    pricingIntro: "भारत में UPI या कार्ड से रुपये में, और विदेश में USD कार्ड से भुगतान उपलब्ध है।",
    plans: [
      { name: "Free", price: "₹0 / हमेशा", detail: "सभी लोकल कमांड, नॉच, Bolt, 40 AI संदेश और 20 वॉइस टर्न/दिन" },
      { name: "Pro", price: "₹299 / माह ($6.99)", detail: "400 AI संदेश, 200 वॉइस टर्न/दिन, 3 पेट्स, 5 सीन और प्रीमियम आवाज़ें" },
      { name: "Ultra", price: "₹799 / माह ($24.99)", detail: "1,500 AI संदेश, 800 वॉइस टर्न/दिन, सभी 6 पेट्स और सभी 12 सीन" },
    ],
    faqEyebrow: "सवाल-जवाब",
    faqTitle: "अक्सर पूछे जाने वाले सवाल",
    faqs: [
      {
        q: "क्या KALKI हिंग्लिश और हिन्दी दोनों समझता है?",
        a: "हाँ। आप अंग्रेज़ी, हिन्दी और हिंग्लिश (जैसे “awaaz kam karo” या “Spotify par gaana bajao”) में स्वाभाविक रूप से बात कर सकते हैं।",
      },
      {
        q: "क्या इस्तेमाल करने के लिए अलग से OpenAI या Gemini API Key चाहिए?",
        a: "नहीं। साइन-इन करते ही बिल्ट-इन KALKI Cloud मिल जाता है, जिसमें रोज़ 40 AI संदेश और 20 वॉइस टर्न मुफ़्त हैं।",
      },
      {
        q: "क्या भारत से UPI द्वारा भुगतान किया जा सकता है?",
        a: "हाँ। भारत में Pro (₹299/माह) और Ultra (₹799/माह) UPI, कार्ड और नेटबैंकिंग से चलते हैं, और भारत के बाहर USD कार्ड स्वीकार हैं।",
      },
    ],
    languagesTitle: "अन्य भाषाओं में देखें",
    ctaTitle: "आज ही अपना Windows डेस्कटॉप अपग्रेड करें।",
    ctaIntro: "Microsoft Store या इंस्टॉलर से Windows 10 और 11 (64-bit) पर मुफ़्त डाउनलोड करें।",
  },

  es: {
    code: "es",
    nativeName: "Español",
    englishName: "Spanish",
    ogLocale: "es_ES",
    homeLabel: "Inicio",
    breadcrumbName: "Asistente de voz IA en español",
    eyebrow: "Asistente de escritorio IA · Windows 10 y 11",
    heroTitleStart: "Tu PC con Windows, ",
    heroTitleAccent: "con voz propia.",
    heroIntro:
      "Mantén pulsada una tecla y habla en español natural. Controla el volumen, aplicaciones, temporizadores, Spotify, YouTube y Apple Music, con un notch superior, mascotas de escritorio y protección Shield.",
    ctaDownload: "Descargar para Windows",
    ctaPricing: "Ver precios (USD)",
    commandsEyebrow: "Control por voz",
    commandsTitle: "Pulsa, habla y listo.",
    commandsIntro: "Sin escucha continua en segundo plano: el micrófono solo se activa mientras mantienes la tecla.",
    commands: [
      { say: "“Pon música lo-fi en Spotify”", result: "Abre y controla Spotify, YouTube o Apple Music con letra sincronizada" },
      { say: "“Enfoque de 25 minutos”", result: "Activa el temporizador en el notch y el modo No molestar de Windows" },
      { say: "“¿Es seguro este enlace?”", result: "Analiza redirecciones, dominios nuevos y suplantaciones antes de hacer clic" },
      { say: "“Sube el volumen a 60”", result: "Control instantáneo y sin conexión del PC, brillo, apps y energía" },
    ],
    featuresEyebrow: "Funciones clave",
    featuresTitle: "Rápido, local y pensado para trabajar.",
    features: [
      { icon: "mic", title: "Voces neurales en español", text: "Habla y escucha respuestas naturales con voces de España, México e inglés." },
      { icon: "bolt", title: "Comandos sin conexión", text: "Volumen, brillo, aplicaciones, temporizadores y energía funcionan en tu propio PC." },
      { icon: "music", title: "Notch interactivo superior", text: "Control de música, historial del portapapeles, estante de archivos y modos rápidos." },
      { icon: "spark", title: "Bolt y 6 mascotas animadas", text: "Compañeros que caminan por la barra de tareas y bailan al ritmo de tu música." },
      { icon: "shield", title: "Seguridad Shield", text: "Escaneo de enlaces sospechosos, auditoría web, guardia del portapapeles y Defender." },
      { icon: "chat", title: "Sin claves API", text: "Empieza gratis con 40 mensajes de IA y 20 turnos de voz al día incluidos." },
    ],
    pricingEyebrow: "Precios globales",
    pricingTitle: "Gratis en tu PC. Más nube si la necesitas.",
    pricingIntro: "Pago seguro internacional en dólares estadounidenses (Visa, Mastercard y American Express).",
    plans: [
      { name: "Free", price: "$0 / siempre", detail: "Funciones locales ilimitadas, notch, Bolt, 40 mensajes IA y 20 turnos de voz al día" },
      { name: "Pro", price: "$6.99 / mes", detail: "400 mensajes IA y 200 turnos de voz al día, 3 mascotas, 5 escenas y todas las voces" },
      { name: "Ultra", price: "$24.99 / mes", detail: "1.500 mensajes IA y 800 turnos de voz al día, las 6 mascotas y 12 escenas animadas" },
    ],
    faqEyebrow: "Preguntas frecuentes",
    faqTitle: "Dudas habituales",
    faqs: [
      {
        q: "¿Necesito mi propia clave API de OpenAI o Gemini?",
        a: "No. KALKI Cloud viene integrado tras iniciar sesión, con una cuota gratuita diaria para consultas y voz.",
      },
      {
        q: "¿El micrófono escucha todo el tiempo?",
        a: "No. KALKI utiliza pulsar-para-hablar: solo graba audio mientras mantienes presionada tu tecla elegida.",
      },
      {
        q: "¿Puedo pagar con tarjeta internacional desde España o Latinoamérica?",
        a: "Sí. Los planes Pro ($6.99/mes) y Ultra ($24.99/mes) aceptan tarjetas internacionales Visa, Mastercard y American Express en USD.",
      },
    ],
    languagesTitle: "Disponible en otros idiomas",
    ctaTitle: "Dale vida a tu escritorio Windows.",
    ctaIntro: "Descarga gratuita para Windows 10 y 11 (64 bits) en Microsoft Store o GitHub.",
  },

  de: {
    code: "de",
    nativeName: "Deutsch",
    englishName: "German",
    ogLocale: "de_DE",
    homeLabel: "Startseite",
    breadcrumbName: "Deutscher KI-Sprachassistent",
    eyebrow: "KI-Desktop-Assistent · Windows 10 & 11",
    heroTitleStart: "Dein Windows-PC, ",
    heroTitleAccent: "endlich lebendig.",
    heroIntro:
      "Taste gedrückt halten und natürlich auf Deutsch sprechen. Steuere Lautstärke, Apps, Fokus-Timer, Spotify, YouTube und Apple Music – mit Desktop-Notch, animierten Pets und Shield-Sicherheit.",
    ctaDownload: "Für Windows herunterladen",
    ctaPricing: "Preise ansehen (USD)",
    commandsEyebrow: "Sprachsteuerung",
    commandsTitle: "Halten. Sprechen. Fertig.",
    commandsIntro: "Kein dauerhaftes Mithören: Das Mikrofon bleibt aus, bis du deine Sprechtaste drückst.",
    commands: [
      { say: "„Spiel Lo-Fi auf Spotify“", result: "Startet Musik direkt in Spotify, YouTube oder Apple Music inkl. Songtexten" },
      { say: "„Fokus für 25 Minuten“", result: "Startet den Timer in der Notch und aktiviert Windows Bitte nicht stören" },
      { say: "„Ist dieser Link sicher?“", result: "Prüft Weiterleitungen, neue Domains und Phishing-Seiten vor dem Klick" },
      { say: "„Lautstärke auf 40“", result: "Sofortige Offline-Steuerung für Audio, Helligkeit, Apps und Energie" },
    ],
    featuresEyebrow: "Funktionen",
    featuresTitle: "Lokal zuerst. Klar strukturiert.",
    features: [
      { icon: "mic", title: "Deutsche Neural-Stimmen", text: "Sprich per Hold-to-Talk und erhalte natürliche Antworten mit deutschen Stimmen." },
      { icon: "bolt", title: "Offline-PC-Steuerung", text: "Systembefehle, Timer, Programme und Power-Aktionen laufen lokal ohne Cloud." },
      { icon: "music", title: "Notch am oberen Bildschirmrand", text: "Musiksteuerung mit Songtexten, Zwischenablage-Verlauf und Datei-Ablage." },
      { icon: "spark", title: "Bolt & 6 Desktop-Pets", text: "Animierte Begleiter auf der Taskleiste und 12 dynamische Hintergrundszenen." },
      { icon: "shield", title: "Shield-Schutz", text: "Link-Prüfung, Website-Sicherheitsscan, Zwischenablage-Wächter und Defender." },
      { icon: "chat", title: "Ohne eigene API-Keys", text: "Sofort startklar mit 40 KI-Nachrichten und 20 Sprachantworten pro Tag gratis." },
    ],
    pricingEyebrow: "Preise",
    pricingTitle: "Lokal kostenlos. Cloud nach Bedarf.",
    pricingIntro: "Weltweite Zahlung in USD per Visa, Mastercard oder American Express.",
    plans: [
      { name: "Free", price: "$0 / dauerhaft", detail: "Alle lokalen Funktionen, Notch, Bolt, 40 KI-Nachrichten & 20 Sprachzüge/Tag" },
      { name: "Pro", price: "$6.99 / Monat", detail: "400 KI-Nachrichten & 200 Sprachzüge/Tag, 3 Pets, 5 Szenen, alle Stimmen" },
      { name: "Ultra", price: "$24.99 / Monat", detail: "1.500 KI-Nachrichten & 800 Sprachzüge/Tag, alle 6 Pets & alle 12 Szenen" },
    ],
    faqEyebrow: "FAQ",
    faqTitle: "Häufige Fragen",
    faqs: [
      {
        q: "Brauche ich einen eigenen OpenAI- oder Gemini-API-Key?",
        a: "Nein. KALKI Cloud ist nach der Anmeldung direkt einsatzbereit – inklusive täglichem Gratis-Kontingent.",
      },
      {
        q: "Hört KALKI ständig im Hintergrund mit?",
        a: "Nein. Standardmäßig nutzt KALKI Hold-to-Talk und nimmt nur auf, solange du deine Taste gedrückt hältst.",
      },
      {
        q: "Wie bezahle ich aus Deutschland, Österreich oder der Schweiz?",
        a: "Pro ($6.99/Monat) und Ultra ($24.99/Monat) werden sicher über Razorpay in USD per Visa, Mastercard oder Amex abgerechnet.",
      },
    ],
    languagesTitle: "Weitere Sprachen",
    ctaTitle: "Hol dir KALKI auf deinen Windows-Desktop.",
    ctaIntro: "Kostenloser Download für Windows 10 & 11 (64-Bit) im Microsoft Store.",
  },

  fr: {
    code: "fr",
    nativeName: "Français",
    englishName: "French",
    ogLocale: "fr_FR",
    homeLabel: "Accueil",
    breadcrumbName: "Assistant vocal IA en français",
    eyebrow: "Assistant IA de bureau · Windows 10 et 11",
    heroTitleStart: "Votre PC Windows, ",
    heroTitleAccent: "à votre écoute.",
    heroIntro:
      "Maintenez une touche et parlez naturellement en français. Contrôlez le volume, vos applications, minuteurs, Spotify, YouTube et Apple Music avec une encoche interactive, des compagnons animés et la protection Shield.",
    ctaDownload: "Télécharger pour Windows",
    ctaPricing: "Voir les tarifs (USD)",
    commandsEyebrow: "Contrôle vocal",
    commandsTitle: "Maintenez. Parlez. C’est fait.",
    commandsIntro: "Aucune écoute permanente : le micro s’active uniquement lorsque vous maintenez votre touche.",
    commands: [
      { say: "« Mets du jazz sur Spotify »", result: "Lance la lecture dans Spotify, YouTube ou Apple Music avec paroles en direct" },
      { say: "« Mode concentration 25 minutes »", result: "Affiche le minuteur dans l’encoche et active Ne pas déranger sous Windows" },
      { say: "« Ce lien est-il sûr ? »", result: "Vérifie redirections, nouveaux domaines et faux sites avant de cliquer" },
      { say: "« Volume à 40 »", result: "Contrôle instantané et hors ligne du son, de la luminosité et des apps" },
    ],
    featuresEyebrow: "Fonctionnalités",
    featuresTitle: "Conçu pour la rapidité et la confidentialité.",
    features: [
      { icon: "mic", title: "Voix neurales en français", text: "Parlez en appuyant sur une touche et écoutez des réponses naturelles en français." },
      { icon: "bolt", title: "Commandes PC hors ligne", text: "Volume, luminosité, lancement d’applications, minuteurs et alimentation en local." },
      { icon: "music", title: "Encoche interactive en haut d’écran", text: "Musique avec paroles synchronisées, historique du presse-papiers et zone de fichiers." },
      { icon: "spark", title: "Bolt et 6 compagnons de bureau", text: "Des mascottes animées au rythme de votre musique et 12 scènes immersives." },
      { icon: "shield", title: "Sécurité Shield", text: "Inspection des liens suspects, scan de sites web, garde du presse-papiers et Defender." },
      { icon: "chat", title: "Aucune clé API requise", text: "KALKI Cloud fonctionne dès la connexion avec 40 messages et 20 requêtes vocales/jour." },
    ],
    pricingEyebrow: "Tarifs",
    pricingTitle: "Gratuit en local. Plus de cloud si besoin.",
    pricingIntro: "Paiement international sécurisé en USD par Visa, Mastercard ou American Express.",
    plans: [
      { name: "Free", price: "$0 / toujours", detail: "Fonctions locales illimitées, encoche, Bolt, 40 messages IA et 20 voix/jour" },
      { name: "Pro", price: "$6.99 / mois", detail: "400 messages IA et 200 voix/jour, 3 compagnons, 5 scènes et toutes les voix" },
      { name: "Ultra", price: "$24.99 / mois", detail: "1 500 messages IA et 800 voix/jour, les 6 compagnons et les 12 scènes" },
    ],
    faqEyebrow: "Questions fréquentes",
    faqTitle: "Vos questions",
    faqs: [
      {
        q: "Faut-il une clé API OpenAI ou Gemini pour utiliser KALKI ?",
        a: "Non. KALKI Cloud est prêt dès votre connexion avec un quota gratuit chaque jour.",
      },
      {
        q: "Le micro écoute-t-il en permanence ?",
        a: "Non. Le mode push-to-talk n’enregistre l’audio que lorsque vous maintenez votre touche dédiée.",
      },
      {
        q: "Quels moyens de paiement sont acceptés hors d’Inde ?",
        a: "Les cartes internationales Visa, Mastercard et American Express en USD, traitées de façon sécurisée par Razorpay.",
      },
    ],
    languagesTitle: "Autres langues disponibles",
    ctaTitle: "Donnez une voix à votre bureau Windows.",
    ctaIntro: "Téléchargement gratuit sur Windows 10 et 11 (64 bits) via le Microsoft Store.",
  },

  ja: {
    code: "ja",
    nativeName: "日本語",
    englishName: "Japanese",
    ogLocale: "ja_JP",
    homeLabel: "ホーム",
    breadcrumbName: "日本語 AI 音声アシスタント",
    eyebrow: "Windows 10 / 11 対応 AI デスクトップアシスタント",
    heroTitleStart: "Windowsデスクトップに、",
    heroTitleAccent: "あなただけの相棒を。",
    heroIntro:
      "キーを押しながら日本語で話すだけ。音量調整、アプリ起動、集中タイマー、Spotify・YouTube・Apple Musicの操作をローカルで即座に実行し、画面上部のノッチ、デスクトップペット、Shieldセキュリティも備えています。",
    ctaDownload: "Windows版をダウンロード",
    ctaPricing: "料金プランを見る (USD)",
    commandsEyebrow: "音声コントロール",
    commandsTitle: "押して、話すだけ。",
    commandsIntro: "常時リスニングは一切なし。トークキーを押している間だけマイクが動作します。",
    commands: [
      { say: "「Spotifyでローファイを流して」", result: "Spotify・YouTube・Apple Musicを直接起動し、ノッチに歌詞を表示" },
      { say: "「25分の集中タイマーを開始」", result: "画面上部ノッチでタイマーを開始し、Windowsの集中モードをオン" },
      { say: "「このリンクは安全？」", result: "クリック前に偽ブランドやフィッシングURLを自動チェック" },
      { say: "「音量を40にして」", result: "インターネット不要で音量・明るさ・アプリ・電源を即座に制御" },
    ],
    featuresEyebrow: "主な機能",
    featuresTitle: "ローカル重視で軽快な操作感。",
    features: [
      { icon: "mic", title: "自然な日本語ニューラル音声", text: "ホールド・トゥ・トークで質問や指示を出し、自然な日本語音声で応答します。" },
      { icon: "bolt", title: "オフラインPC操作", text: "音量・明るさ・アプリ起動・タイマー・電源操作はローカルで完結します。" },
      { icon: "music", title: "画面上部のインタラクティブノッチ", text: "音楽コントロール、同期歌詞、クリップボード履歴、ファイルシェルフを統合。" },
      { icon: "spark", title: "Boltと6種類のペット", text: "音楽に合わせて踊るデスクトップペットと、12種類のライブ背景シーン。" },
      { icon: "shield", title: "Shieldセキュリティ保護", text: "不審なリンク検査、Web診断、クリップボード保護、Defenderスキャン。" },
      { icon: "chat", title: "APIキー設定不要", text: "サインイン後すぐに利用可能。毎日40回のAIチャットと20回の音声応答が無料。" },
    ],
    pricingEyebrow: "料金プラン",
    pricingTitle: "ローカル機能は永久無料。",
    pricingIntro: "国際クレジットカード（Visa / Mastercard / American Express）のUSD決済に対応しています。",
    plans: [
      { name: "Free", price: "$0 / ずっと無料", detail: "全ローカル機能、ノッチ、Bolt、1日40メッセージ・20音声ターン" },
      { name: "Pro", price: "$6.99 / 月", detail: "1日400メッセージ・200音声ターン、ペット3体、5シーン、全プレミアム音声" },
      { name: "Ultra", price: "$24.99 / 月", detail: "1日1,500メッセージ・800音声ターン、全6体のペット＆全12シーン" },
    ],
    faqEyebrow: "よくある質問",
    faqTitle: "FAQ",
    faqs: [
      {
        q: "OpenAIやGeminiのAPIキーを自分で用意する必要がありますか？",
        a: "いいえ。サインインするだけで内蔵のKALKI Cloudが使え、毎日の無料枠も付いています。",
      },
      {
        q: "マイクは常に録音状態になりますか？",
        a: "いいえ。選択したキーを押している間だけ音声を取得するホールド・トゥ・トーク方式です。",
      },
      {
        q: "日本から支払うことはできますか？",
        a: "はい。Pro（月額$6.99）およびUltra（月額$24.99）はVisa・Mastercard・American ExpressのUSD決済に対応しています。",
      },
    ],
    languagesTitle: "他の言語で表示",
    ctaTitle: "Windowsデスクトップをもっとスマートに。",
    ctaIntro: "Microsoft StoreまたはインストーラーからWindows 10 / 11 (64-bit) 向けに無料入手できます。",
  },

  nl: {
    code: "nl",
    nativeName: "Nederlands",
    englishName: "Dutch",
    ogLocale: "nl_NL",
    homeLabel: "Home",
    breadcrumbName: "Nederlandse AI-spraakassistent",
    eyebrow: "AI-desktopassistent · Windows 10 & 11",
    heroTitleStart: "Je Windows-pc, ",
    heroTitleAccent: "met een eigen stem.",
    heroIntro:
      "Houd een toets ingedrukt en spreek in natuurlijk Nederlands. Bedien volume, apps, focustimers, Spotify, YouTube en Apple Music — inclusief een desktop-notch, bewegende huisdieren en Shield-beveiliging.",
    ctaDownload: "Download voor Windows",
    ctaPricing: "Bekijk prijzen (USD)",
    commandsEyebrow: "Spraakbediening",
    commandsTitle: "Vasthouden. Spreken. Klaar.",
    commandsIntro: "Geen continue microfoonopname: KALKI luistert alleen zolang je de spraaktoets inhoudt.",
    commands: [
      { say: "“Speel lo-fi op Spotify”", result: "Opent Spotify, YouTube of Apple Music met live songteksten in de notch" },
      { say: "“Focus voor 25 minuten”", result: "Start een focustimer bovenaan het scherm en zet Niet storen aan" },
      { say: "“Is deze link veilig?”", result: "Controleert omleidingen, nieuwe domeinen en phishing voordat je klikt" },
      { say: "“Zet volume op 40”", result: "Directe offline bediening voor geluid, helderheid, apps en energie" },
    ],
    featuresEyebrow: "Functies",
    featuresTitle: "Lokaal waar mogelijk. Snel in de cloud.",
    features: [
      { icon: "mic", title: "Nederlandse & Vlaamse stemmen", text: "Spreek via hold-to-talk en hoor vloeiende antwoorden met natuurlijke stemmen." },
      { icon: "bolt", title: "Offline Windows-opdrachten", text: "Volume, helderheid, applicaties, timers en energiebeheer werken lokaal." },
      { icon: "music", title: "Interactieve notch bovenaan", text: "Muziekbediening, klembordgeschiedenis, bestandsplank en snelle schakelaars." },
      { icon: "spark", title: "Bolt & 6 desktop-huisdieren", text: "Digitale metgezellen op je taakbalk en 12 sfeervolle geanimeerde scènes." },
      { icon: "shield", title: "Shield-beveiliging", text: "Linkcontrole, websitescan, klembordbescherming en Windows Defender-scans." },
      { icon: "chat", title: "Geen API-sleutels nodig", text: "Direct klaar na inloggen met dagelijks 40 AI-berichten en 20 spraakbeurten gratis." },
    ],
    pricingEyebrow: "Prijzen",
    pricingTitle: "Lokaal altijd gratis. Extra cloud wanneer je wilt.",
    pricingIntro: "Veilige internationale betaling in USD met Visa, Mastercard of American Express.",
    plans: [
      { name: "Free", price: "$0 / altijd", detail: "Alle lokale functies, notch, Bolt, 40 AI-berichten & 20 spraakbeurten/dag" },
      { name: "Pro", price: "$6.99 / maand", detail: "400 AI-berichten & 200 spraakbeurten/dag, 3 huisdieren, 5 scènes, alle stemmen" },
      { name: "Ultra", price: "$24.99 / maand", detail: "1.500 AI-berichten & 800 spraakbeurten/dag, alle 6 huisdieren & 12 scènes" },
    ],
    faqEyebrow: "Veelgestelde vragen",
    faqTitle: "FAQ",
    faqs: [
      {
        q: "Heb ik een eigen OpenAI- of Gemini-API-sleutel nodig?",
        a: "Nee. KALKI Cloud werkt direct na het inloggen en biedt dagelijks een gratis limiet.",
      },
      {
        q: "Luistert de microfoon continu mee op de achtergrond?",
        a: "Nee. KALKI gebruikt standaard hold-to-talk en neemt alleen op terwijl je jouw toets ingedrukt houdt.",
      },
      {
        q: "Welke betaalmethoden werken vanuit Nederland en België?",
        a: "Pro ($6.99/maand) en Ultra ($24.99/maand) accepteren internationale Visa-, Mastercard- en American Express-kaarten in USD via Razorpay.",
      },
    ],
    languagesTitle: "Bekijk in andere talen",
    ctaTitle: "Haal meer uit je Windows-bureaublad.",
    ctaIntro: "Gratis te downloaden voor Windows 10 en 11 (64-bit) via de Microsoft Store.",
  },
};
