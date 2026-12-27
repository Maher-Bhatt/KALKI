import type { ChromeLocale } from "./types.ts";

export interface TrustCopy {
  proofStrip: {
    storeLabel: string;
    storeFallback: string;
    storeRatingTemplate: string;
    githubLabel: string;
    githubStarsTemplate: string;
    githubFallback: string;
    usersFallback: string;
  };
  testimonials: {
    eyebrow: string;
    titleStart: string;
    titleAccent: string;
    intro: string;
  };
  maker: {
    eyebrow: string;
    badge: string;
    titleStart: string;
    titleAccent: string;
    intro: string;
    cta: string;
    petAlt: string;
    principles: readonly { title: string; text: string }[];
  };
  comparison: {
    eyebrow: string;
    titleStart: string;
    titleAccent: string;
    intro: string;
    colFeature: string;
    colKalki: string;
    colCopilot: string;
    colGeneric: string;
    note: string;
    rows: readonly { feature: string; kalki: string; copilot: string; generic: string }[];
  };
  pricingPerks: {
    trialBadge: string;
    trialText: string;
    foundersBadge: string;
    foundersText: string;
  };
}

export const TRUST_COPY: Record<ChromeLocale, TrustCopy> = {
  en: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "Listing live · Signed MSIX",
      storeRatingTemplate: "{score} ★ ({count} ratings)",
      githubLabel: "GitHub",
      githubStarsTemplate: "★ {count} on GitHub",
      githubFallback: "Releases · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 & 11 · Free plan available",
    },
    testimonials: {
      eyebrow: "Early users",
      titleStart: "From real ",
      titleAccent: "Windows desks.",
      intro: "Notes shared directly by KALKI users.",
    },
    maker: {
      eyebrow: "Maker story",
      badge: "Made in India by Maher Hardik Bhatt",
      titleStart: "Built independently. ",
      titleAccent: "Nothing hidden.",
      intro:
        "KALKI is crafted in Gujarat, India for people who want their Windows PC to respond to a single keypress without handing everything to the cloud.",
      cta: "Read the maker story",
      petAlt: "Bolt desktop companion waving hello",
      principles: [
        {
          title: "Offline PC commands",
          text: "Everyday PC commands—volume, apps, media, timers, Focus, and power—run locally on your machine.",
        },
        {
          title: "Nothing hidden",
          text: "Every action and screen capture is logged in Activities, and you can inspect or delete memories anytime.",
        },
        {
          title: "Fair plans",
          text: "Local PC features work on the Free plan; Pro and Ultra raise daily cloud AI limits and unlock extra pets and scenes.",
        },
      ],
    },
    comparison: {
      eyebrow: "Honest comparison",
      titleStart: "How KALKI ",
      titleAccent: "stacks up.",
      intro: "Where KALKI differs from Microsoft Copilot and generic voice assistants on Windows 10 and 11 (v2.5.0).",
      colFeature: "Capability",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "Generic voice assistant",
      note: "Comparison reflects verified v2.5.0 capabilities on Windows 10/11.",
      rows: [
        {
          feature: "Offline PC commands",
          kalki: "Built-in (volume, apps, media, timers, power)",
          copilot: "Cloud-centred · Actions in preview",
          generic: "Mostly cloud-only",
        },
        {
          feature: "Top-screen Notch",
          kalki: "Included (music, lyrics, timer, file shelf)",
          copilot: "No",
          generic: "No",
        },
        {
          feature: "Desktop pets & live scenes",
          kalki: "6 pets & 12 scenes (Bolt + Campfire free)",
          copilot: "No",
          generic: "No",
        },
        {
          feature: "Local control & audit log",
          kalki: "Local commands + Activities audit log",
          copilot: "Cloud account workflow",
          generic: "Varies by provider",
        },
        {
          feature: "Hindi & Hinglish commands",
          kalki: "Native support (hi-IN & Hinglish)",
          copilot: "General chat; limited PC commands",
          generic: "English-first",
        },
        {
          feature: "Pricing (India / Global)",
          kalki: "Free plan · Pro ₹299/mo ($6.99)",
          copilot: "Free · Pro ₹1,999/mo ($20)",
          generic: "$0–$20/mo",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "3-Day Ultra Trial",
      trialText: "Every new account starts with 3 full days of KALKI Ultra unlocked free — no card required.",
      foundersBadge: "Founders Circle · First 100 Paid Users",
      foundersText: "The first 100 paid subscribers unlock a private 1-on-1 online meet with founder Maher Bhatt.",
    },
  },
  hi: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "लाइव लिस्टिंग · साइन्ड MSIX",
      storeRatingTemplate: "{score} ★ ({count} रेटिंग)",
      githubLabel: "GitHub",
      githubStarsTemplate: "GitHub पर ★ {count}",
      githubFallback: "रिलीज़ · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 और 11 · निःशुल्क प्लान उपलब्ध",
    },
    testimonials: {
      eyebrow: "प्रारंभिक उपयोगकर्ता",
      titleStart: "असली ",
      titleAccent: "Windows उपयोगकर्ताओं से।",
      intro: "KALKI उपयोगकर्ताओं द्वारा साझा किए गए अनुभव।",
    },
    maker: {
      eyebrow: "निर्माता की कहानी",
      badge: "भारत में Maher Hardik Bhatt द्वारा निर्मित",
      titleStart: "स्वतंत्र रूप से निर्मित। ",
      titleAccent: "कुछ भी छिपा नहीं।",
      intro:
        "KALKI को गुजरात, भारत में उन लोगों के लिए बनाया गया है जो चाहते हैं कि उनका Windows PC एक बटन दबाते ही काम करे — बिना हर चीज़ क्लाउड पर भेजे।",
      cta: "पूरी कहानी पढ़ें",
      petAlt: "हाथ हिलाकर अभिवादन करता Bolt डेस्कटॉप साथी",
      principles: [
        {
          title: "ऑफ़लाइन PC कमांड",
          text: "रोज़मर्रा के PC कमांड—वॉल्यूम, ऐप्स, म्यूज़िक, टाइमर और पावर—सीधे आपके कंप्यूटर पर चलते हैं।",
        },
        {
          title: "कुछ भी छिपा नहीं",
          text: "हर क्रिया और स्क्रीन कैप्चर Activities में दर्ज होता है; आप किसी भी मेमोरी को देख या हटा सकते हैं।",
        },
        {
          title: "निष्पक्ष प्लान",
          text: "लोकल PC फ़ीचर्स निःशुल्क प्लान में मिलते हैं; Pro और Ultra दैनिक क्लाउड AI सीमा और अतिरिक्त पेट्स/सीन जोड़ते हैं।",
        },
      ],
    },
    comparison: {
      eyebrow: "ईमानदार तुलना",
      titleStart: "KALKI की ",
      titleAccent: "तुलनात्मक झलक।",
      intro: "Windows 10 और 11 पर Microsoft Copilot और सामान्य वॉइस असिस्टेंट के मुकाबले KALKI (v2.5.0) कहाँ अलग है।",
      colFeature: "क्षमता",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "सामान्य वॉइस असिस्टेंट",
      note: "यह तुलना Windows 10/11 पर सत्यापित v2.5.0 क्षमताओं पर आधारित है।",
      rows: [
        {
          feature: "ऑफ़लाइन PC कमांड",
          kalki: "बिल्ट-इन (वॉल्यूम, ऐप्स, मीडिया, टाइमर, पावर)",
          copilot: "क्लाउड-केंद्रित · Actions प्रीव्यू में",
          generic: "अधिकतर क्लाउड पर निर्भर",
        },
        {
          feature: "ऊपरी स्क्रीन नॉच",
          kalki: "शामिल (म्यूज़िक, लिरिक्स, टाइमर, फ़ाइल शेल्फ़)",
          copilot: "नहीं",
          generic: "नहीं",
        },
        {
          feature: "डेस्कटॉप पेट्स और लाइव सीन",
          kalki: "6 पेट्स और 12 सीन (Bolt + Campfire मुफ़्त)",
          copilot: "नहीं",
          generic: "नहीं",
        },
        {
          feature: "लोकल-फ़र्स्ट PC कंट्रोल",
          kalki: "ऑफ़लाइन कमांड + Activities लॉग",
          copilot: "क्लाउड अकाउंट आधारित",
          generic: "प्रदाता पर निर्भर",
        },
        {
          feature: "हिन्दी और हिंग्लिश कमांड",
          kalki: "नेटिव सपोर्ट (हिन्दी और हिंग्लिश)",
          copilot: "सामान्य चैट; सीमित PC कमांड",
          generic: "अधिकतर अंग्रेज़ी-प्रधान",
        },
        {
          feature: "कीमत (भारत / वैश्विक)",
          kalki: "निःशुल्क प्लान · Pro ₹299/माह ($6.99)",
          copilot: "मुफ़्त · Pro ₹1,999/माह ($20)",
          generic: "$0–$20/माह",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "3-दिन का Ultra ट्रायल",
      trialText: "हर नए अकाउंट को शुरू से ही 3 दिनों के लिए पूरा KALKI Ultra मुफ़्त मिलता है — बिना किसी कार्ड के।",
      foundersBadge: "Founders Circle · पहले 100 पेड यूज़र्स",
      foundersText: "पहले 100 पेड सब्सक्राइबर्स को संस्थापक Maher Bhatt के साथ 1-on-1 ऑनलाइन मीट का विशेष अवसर मिलता है।",
    },
  },
  es: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "Publicado · MSIX firmado",
      storeRatingTemplate: "{score} ★ ({count} valoraciones)",
      githubLabel: "GitHub",
      githubStarsTemplate: "★ {count} en GitHub",
      githubFallback: "Lanzamientos · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 y 11 · Plan gratuito disponible",
    },
    testimonials: {
      eyebrow: "Primeros usuarios",
      titleStart: "Desde escritorios ",
      titleAccent: "Windows reales.",
      intro: "Comentarios compartidos directamente por usuarios de KALKI.",
    },
    maker: {
      eyebrow: "Historia del creador",
      badge: "Hecho en India por Maher Hardik Bhatt",
      titleStart: "Creado de forma independiente. ",
      titleAccent: "Sin nada oculto.",
      intro:
        "KALKI nace en Gujarat, India, para quienes quieren que su PC Windows responda a una tecla sin enviar todo a la nube.",
      cta: "Leer la historia completa",
      petAlt: "Bolt, el compañero de escritorio, saludando",
      principles: [
        {
          title: "Comandos del PC sin conexión",
          text: "Los comandos diarios del PC—volumen, apps, música, temporizadores y energía—se ejecutan localmente.",
        },
        {
          title: "Nada oculto",
          text: "Cada acción y captura se registra en Actividades, y puedes revisar o borrar tus recuerdos cuando quieras.",
        },
        {
          title: "Planes justos",
          text: "Las funciones locales están incluidas en el plan gratuito; Pro y Ultra amplían los límites en la nube y desbloquean mascotas y escenas.",
        },
      ],
    },
    comparison: {
      eyebrow: "Comparación honesta",
      titleStart: "Cómo se compara ",
      titleAccent: "KALKI.",
      intro: "En qué se diferencia KALKI (v2.5.0) de Microsoft Copilot y de un asistente de voz genérico en Windows 10 y 11.",
      colFeature: "Capacidad",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "Asistente genérico",
      note: "Comparativa basada en funciones verificadas de v2.5.0 en Windows 10/11.",
      rows: [
        {
          feature: "Comandos sin conexión",
          kalki: "Integrados (volumen, apps, música, energía)",
          copilot: "Basado en la nube · Actions en vista previa",
          generic: "Casi todo en la nube",
        },
        {
          feature: "Notch superior en Windows",
          kalki: "Incluido (música, letras, temporizador, archivos)",
          copilot: "No",
          generic: "No",
        },
        {
          feature: "Mascotas y escenas animadas",
          kalki: "6 mascotas y 12 escenas (Bolt + Campfire gratis)",
          copilot: "No",
          generic: "No",
        },
        {
          feature: "Control local y registro",
          kalki: "Comandos locales + registro en Actividades",
          copilot: "Flujo centrado en la nube",
          generic: "Varía según proveedor",
        },
        {
          feature: "Hindi y Hinglish nativos",
          kalki: "Soporte nativo (hi-IN y Hinglish)",
          copilot: "Chat general; control local limitado",
          generic: "Prioridad al inglés",
        },
        {
          feature: "Precio (India / Global)",
          kalki: "Plan gratuito · Pro ₹299/mes ($6.99)",
          copilot: "Gratis · Pro ₹1,999/mes ($20)",
          generic: "$0–$20/mes",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "Prueba Ultra de 3 días",
      trialText: "Cada cuenta nueva comienza con 3 días completos de KALKI Ultra gratis, sin tarjeta.",
      foundersBadge: "Founders Circle · Primeros 100 miembros de pago",
      foundersText: "Los primeros 100 suscriptores de pago obtienen una reunión online 1 a 1 con el fundador Maher Bhatt.",
    },
  },
  de: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "Live-Eintrag · Signiertes MSIX",
      storeRatingTemplate: "{score} ★ ({count} Bewertungen)",
      githubLabel: "GitHub",
      githubStarsTemplate: "★ {count} auf GitHub",
      githubFallback: "Releases · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 & 11 · Gratis-Tarif verfügbar",
    },
    testimonials: {
      eyebrow: "Erste Nutzer",
      titleStart: "Von echten ",
      titleAccent: "Windows-Desktops.",
      intro: "Rückmeldungen direkt von KALKI-Nutzern.",
    },
    maker: {
      eyebrow: "Über den Entwickler",
      badge: "Entwickelt in Indien von Maher Hardik Bhatt",
      titleStart: "Unabhängig entwickelt. ",
      titleAccent: "Nichts versteckt.",
      intro:
        "KALKI entsteht in Gujarat, Indien – für alle, deren Windows-PC auf einen Tastendruck reagieren soll, ohne alles in die Cloud zu schicken.",
      cta: "Mehr über KALKI lesen",
      petAlt: "Desktop-Begleiter Bolt winkt freundlich",
      principles: [
        {
          title: "Offline-PC-Befehle",
          text: "Alltagsbefehle für Lautstärke, Apps, Musik, Timer und Energie laufen direkt lokal auf deinem PC.",
        },
        {
          title: "Nichts versteckt",
          text: "Jede Aktion und Bildschirmaufnahme wird in Aktivitäten protokolliert; Erinnerungen lassen sich jederzeit löschen.",
        },
        {
          title: "Faire Tarife",
          text: "Lokale PC-Funktionen sind im Gratis-Tarif enthalten; Pro und Ultra erhöhen Cloud-Limits sowie Pets und Szenen.",
        },
      ],
    },
    comparison: {
      eyebrow: "Ehrlicher Vergleich",
      titleStart: "So schneidet ",
      titleAccent: "KALKI ab.",
      intro: "Was KALKI (v2.5.0) von Microsoft Copilot und allgemeinen Sprachassistenten unter Windows 10 & 11 unterscheidet.",
      colFeature: "Funktion",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "Standard-Assistent",
      note: "Alle Angaben basieren auf geprüften Funktionen von v2.5.0 unter Windows 10/11.",
      rows: [
        {
          feature: "Offline-PC-Befehle",
          kalki: "Integriert (Lautstärke, Apps, Medien, Timer)",
          copilot: "Cloud-basiert · Actions nur in Vorschau",
          generic: "Meist nur online",
        },
        {
          feature: "Windows-Notch oben",
          kalki: "Inklusive (Musik, Lyrics, Timer, Dateiablage)",
          copilot: "Nein",
          generic: "Nein",
        },
        {
          feature: "Desktop-Pets & Live-Szenen",
          kalki: "6 Pets & 12 Szenen (Bolt + Campfire gratis)",
          copilot: "Nein",
          generic: "Nein",
        },
        {
          feature: "Lokale Steuerung & Protokoll",
          kalki: "Lokale Befehle + Aktivitäten-Log",
          copilot: "Cloud-Konto im Mittelpunkt",
          generic: "Je nach Anbieter",
        },
        {
          feature: "Hindi & Hinglish per Sprache",
          kalki: "Nativ unterstützt (hi-IN & Hinglish)",
          copilot: "Allgemeiner Chat; wenig PC-Steuerung",
          generic: "Fokus auf Englisch",
        },
        {
          feature: "Preis (Indien / Global)",
          kalki: "Gratis-Tarif · Pro ₹299/Monat ($6.99)",
          copilot: "Kostenlos · Pro ₹1.999/Monat ($20)",
          generic: "$0–$20/Monat",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "3 Tage Ultra-Testphase",
      trialText: "Jedes neue Konto startet automatisch mit 3 vollen Tagen KALKI Ultra kostenlos — ohne Karte.",
      foundersBadge: "Founders Circle · Erste 100 zahlende Nutzer",
      foundersText: "Die ersten 100 zahlenden Mitglieder erhalten ein persönliches 1-zu-1 Online-Meet mit Gründer Maher Bhatt.",
    },
  },
  fr: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "Fiche en ligne · MSIX signé",
      storeRatingTemplate: "{score} ★ ({count} avis)",
      githubLabel: "GitHub",
      githubStarsTemplate: "★ {count} sur GitHub",
      githubFallback: "Versions · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 & 11 · Offre gratuite disponible",
    },
    testimonials: {
      eyebrow: "Premiers utilisateurs",
      titleStart: "Depuis de vrais ",
      titleAccent: "bureaux Windows.",
      intro: "Retours partagés directement par les utilisateurs de KALKI.",
    },
    maker: {
      eyebrow: "L’histoire du créateur",
      badge: "Conçu en Inde par Maher Hardik Bhatt",
      titleStart: "Développé en indépendant. ",
      titleAccent: "Rien de caché.",
      intro:
        "KALKI est conçu au Gujarat, en Inde, pour celles et ceux qui veulent un PC Windows réactif d’une seule touche sans tout envoyer dans le cloud.",
      cta: "Lire l’histoire",
      petAlt: "Bolt le compagnon de bureau qui fait signe",
      principles: [
        {
          title: "Commandes PC hors connexion",
          text: "Les commandes du quotidien—volume, apps, musique, minuteurs, alimentation—tournent localement sur votre PC.",
        },
        {
          title: "Rien de caché",
          text: "Chaque action et capture est consignée dans Activités, et vous pouvez supprimer vos souvenirs à tout moment.",
        },
        {
          title: "Offres justes",
          text: "Les fonctions locales sont incluses dans l’offre gratuite ; Pro et Ultra augmentent les quotas cloud et ajoutent compagnons et scènes.",
        },
      ],
    },
    comparison: {
      eyebrow: "Comparatif honnête",
      titleStart: "Comment KALKI ",
      titleAccent: "se positionne.",
      intro: "Les différences concrètes entre KALKI (v2.5.0), Microsoft Copilot et un assistant vocal classique sous Windows 10 et 11.",
      colFeature: "Capacité",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "Assistant vocal générique",
      note: "Comparatif basé sur les capacités vérifiées de la v2.5.0 sous Windows 10/11.",
      rows: [
        {
          feature: "Commandes PC hors ligne",
          kalki: "Intégrées (volume, apps, média, minuteurs)",
          copilot: "Centré sur le cloud · Actions en aperçu",
          generic: "Principalement dans le cloud",
        },
        {
          feature: "Encoche Windows en haut",
          kalki: "Incluse (musique, paroles, minuteur, fichiers)",
          copilot: "Non",
          generic: "Non",
        },
        {
          feature: "Compagnons et scènes animées",
          kalki: "6 compagnons et 12 scènes (Bolt + Campfire gratuits)",
          copilot: "Non",
          generic: "Non",
        },
        {
          feature: "Contrôle local et journal",
          kalki: "Commandes locales + journal Activités",
          copilot: "Flux axé sur le compte cloud",
          generic: "Variable selon l’éditeur",
        },
        {
          feature: "Hindi et Hinglish natifs",
          kalki: "Prise en charge native (hi-IN et Hinglish)",
          copilot: "Chat général ; commandes PC limitées",
          generic: "Axé sur l’anglais",
        },
        {
          feature: "Tarif (Inde / Monde)",
          kalki: "Offre gratuite · Pro ₹299/mois ($6.99)",
          copilot: "Gratuit · Pro ₹1 999/mois ($20)",
          generic: "$0–$20/mois",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "Essai Ultra de 3 jours",
      trialText: "Chaque nouveau compte démarre avec 3 jours complets de KALKI Ultra offerts — sans carte requise.",
      foundersBadge: "Founders Circle · 100 premiers abonnés",
      foundersText: "Les 100 premiers abonnés payants débloquent une rencontre en ligne 1-à-1 avec le fondateur Maher Bhatt.",
    },
  },
  ja: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "公開中 · 署名済み MSIX",
      storeRatingTemplate: "{score} ★ ({count} 件の評価)",
      githubLabel: "GitHub",
      githubStarsTemplate: "GitHub で ★ {count}",
      githubFallback: "リリース · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 / 11 · 無料プランあり",
    },
    testimonials: {
      eyebrow: "初期ユーザー",
      titleStart: "実際の ",
      titleAccent: "Windows 環境から。",
      intro: "KALKI を利用しているユーザーから寄せられた声。",
    },
    maker: {
      eyebrow: "開発者について",
      badge: "インドで Maher Hardik Bhatt が開発",
      titleStart: "個人開発。 ",
      titleAccent: "すべてを透明に。",
      intro:
        "KALKI は、すべてをクラウドに送らずにキーひとつで Windows PC を操作したい人のために、インド・グジャラートで開発されています。",
      cta: "開発ストーリーを読む",
      petAlt: "手を振るデスクトップペット Bolt",
      principles: [
        {
          title: "オフラインの PC 操作",
          text: "音量、アプリ起動、音楽、タイマー、電源などの日常操作は PC 上でローカル実行されます。",
        },
        {
          title: "透明な記録",
          text: "実行された操作や画面キャプチャは Activities に記録され、記憶はいつでも削除できます。",
        },
        {
          title: "明快なプラン",
          text: "ローカルの PC 操作は無料プランで利用でき、Pro / Ultra はクラウド AI 上限と追加ペット・シーンを拡張します。",
        },
      ],
    },
    comparison: {
      eyebrow: "率直な比較",
      titleStart: "KALKI の ",
      titleAccent: "比較表。",
      intro: "Windows 10 / 11 上での KALKI (v2.5.0)、Microsoft Copilot、一般的な音声アシスタントの違い。",
      colFeature: "機能",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "一般的な音声アシスタント",
      note: "Windows 10 / 11 における v2.5.0 の実装内容に基づいています。",
      rows: [
        {
          feature: "オフライン PC 操作",
          kalki: "標準対応（音量・アプリ・再生・電源）",
          copilot: "クラウド中心・Actions はプレビュー",
          generic: "ほぼクラウド依存",
        },
        {
          feature: "画面上部のノッチ UI",
          kalki: "搭載（音楽・歌詞・タイマー・ファイル棚）",
          copilot: "なし",
          generic: "なし",
        },
        {
          feature: "デスクトップペットとシーン",
          kalki: "ペット6体・シーン12種（Bolt 等は無料）",
          copilot: "なし",
          generic: "なし",
        },
        {
          feature: "ローカル制御と監査ログ",
          kalki: "ローカルコマンド + Activities ログ",
          copilot: "クラウドアカウント連携中心",
          generic: "提供元に依存",
        },
        {
          feature: "ヒンディー語・ヒングリッシュ対応",
          kalki: "ネイティブ対応（hi-IN / Hinglish）",
          copilot: "汎用チャット中心・PC 操作は限定的",
          generic: "英語中心",
        },
        {
          feature: "料金（インド / グローバル）",
          kalki: "無料プラン · Pro ₹299/月 ($6.99)",
          copilot: "無料 · Pro ₹1,999/月 ($20)",
          generic: "$0〜$20/月",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "3日間の Ultra トライアル",
      trialText: "すべての新規アカウントは、クレジットカード不要で3日間の KALKI Ultra フル体験から始まります。",
      foundersBadge: "Founders Circle · 先着100名の有料メンバー",
      foundersText: "先着100名の有料プラン登録者には、創業者 Maher Bhatt との1対1オンライン面談が開放されます。",
    },
  },
  nl: {
    proofStrip: {
      storeLabel: "Microsoft Store",
      storeFallback: "Live vermelding · Ondertekende MSIX",
      storeRatingTemplate: "{score} ★ ({count} beoordelingen)",
      githubLabel: "GitHub",
      githubStarsTemplate: "★ {count} op GitHub",
      githubFallback: "Releases · Maher-Bhatt/kalki-releases",
      usersFallback: "Windows 10 & 11 · Gratis pakket beschikbaar",
    },
    testimonials: {
      eyebrow: "Eerste gebruikers",
      titleStart: "Van echte ",
      titleAccent: "Windows-bureaus.",
      intro: "Ervaringen die rechtstreeks door KALKI-gebruikers zijn gedeeld.",
    },
    maker: {
      eyebrow: "Verhaal van de maker",
      badge: "Gemaakt in India door Maher Hardik Bhatt",
      titleStart: "Onafhankelijk gebouwd. ",
      titleAccent: "Niets verborgen.",
      intro:
        "KALKI wordt gebouwd in Gujarat, India voor mensen die willen dat hun Windows-pc met één toets reageert zonder alles naar de cloud te sturen.",
      cta: "Lees het volledige verhaal",
      petAlt: "Desktop-metgezel Bolt die zwaait",
      principles: [
        {
          title: "Offline-pc-opdrachten",
          text: "Dagelijkse pc-opdrachten—volume, apps, muziek, timers en energie—draaien lokaal op je eigen computer.",
        },
        {
          title: "Niets verborgen",
          text: "Elke actie en schermopname staat in Activiteiten, en je kunt herinneringen altijd bekijken of wissen.",
        },
        {
          title: "Eerlijke pakketten",
          text: "Lokale pc-functies zitten in het gratis pakket; Pro en Ultra verhogen cloudlimieten en ontgrendelen extra huisdieren en scènes.",
        },
      ],
    },
    comparison: {
      eyebrow: "Eerlijke vergelijking",
      titleStart: "Hoe KALKI ",
      titleAccent: "zich verhoudt.",
      intro: "Waar KALKI (v2.5.0) verschilt van Microsoft Copilot en een algemene spraakassistent op Windows 10 en 11.",
      colFeature: "Mogelijkheid",
      colKalki: "KALKI (v2.5.0)",
      colCopilot: "Microsoft Copilot",
      colGeneric: "Algemene spraakassistent",
      note: "Vergelijking gebaseerd op geverifieerde functies in v2.5.0 voor Windows 10/11.",
      rows: [
        {
          feature: "Offline pc-opdrachten",
          kalki: "Ingebouwd (volume, apps, media, timers)",
          copilot: "Cloudgericht · Actions in preview",
          generic: "Meestal afhankelijk van cloud",
        },
        {
          feature: "Windows-notch bovenaan",
          kalki: "Inbegrepen (muziek, songtekst, timer, plank)",
          copilot: "Nee",
          generic: "Nee",
        },
        {
          feature: "Desktop-huisdieren & scènes",
          kalki: "6 huisdieren & 12 scènes (Bolt + Campfire gratis)",
          copilot: "Nee",
          generic: "Nee",
        },
        {
          feature: "Lokale bediening & logboek",
          kalki: "Lokale opdrachten + Activiteitenlog",
          copilot: "Cloudaccount staat centraal",
          generic: "Verschilt per aanbieder",
        },
        {
          feature: "Hindi & Hinglish via spraak",
          kalki: "Native ondersteuning (hi-IN & Hinglish)",
          copilot: "Algemene chat; beperkte pc-bediening",
          generic: "Vooral Engels",
        },
        {
          feature: "Prijs (India / Wereldwijd)",
          kalki: "Gratis pakket · Pro ₹299/mnd ($6.99)",
          copilot: "Gratis · Pro ₹1.999/mnd ($20)",
          generic: "$0–$20/mnd",
        },
      ],
    },
    pricingPerks: {
      trialBadge: "3 dagen Ultra-proefperiode",
      trialText: "Elk nieuw account begint automatisch met 3 volle dagen KALKI Ultra gratis — zonder betaalkaart.",
      foundersBadge: "Founders Circle · Eerste 100 betalende leden",
      foundersText: "De eerste 100 betalende abonnees krijgen een persoonlijk 1-op-1 online gesprek met oprichter Maher Bhatt.",
    },
  },
};
