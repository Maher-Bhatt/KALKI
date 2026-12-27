import type { ChromeLocale } from "./types.ts";

type Downloads = {
  heading: string; lead: string; recommended: string; stable: string; choose: string;
  setup: string; windows: string; store: string; available: string; betaGuide: string;
};

export const downloads = {
  en: {
    heading: "Download KALKI", lead: "Choose the stable Windows release or try the public beta for Mac or Linux.",
    recommended: "Recommended", stable: "Stable", choose: "Choose a build", setup: "Windows setup",
    windows: "Windows 10 or 11, 64-bit. Choose EXE for a personal PC or MSI for a managed install.",
    store: "Install on Windows 10 or 11 and get automatic updates from the Microsoft Store.",
    available: "Available for", betaGuide: "Beta installation guides are in English.",
  },
  hi: {
    heading: "KALKI डाउनलोड करें", lead: "अपना प्लेटफ़ॉर्म चुनें। Windows का स्थिर संस्करण और Mac व Linux के बीटा संस्करण उपलब्ध हैं।",
    recommended: "सुझाया गया", stable: "स्थिर", choose: "संस्करण चुनें", setup: "Windows सेटअप",
    windows: "Windows 10 या 11, 64-बिट। अपने पीसी के लिए EXE और प्रबंधित इंस्टॉल के लिए MSI चुनें।",
    store: "Windows 10 या 11 पर इंस्टॉल करें और Microsoft Store से अपने आप अपडेट पाएँ।",
    available: "इनके लिए उपलब्ध", betaGuide: "बीटा इंस्टॉलेशन के निर्देश अंग्रेज़ी में हैं।",
  },
  es: {
    heading: "Descarga KALKI", lead: "Elige tu plataforma. Windows tiene una versión estable y las versiones de Mac y Linux están en beta.",
    recommended: "Recomendado", stable: "Estable", choose: "Elegir versión", setup: "Configuración en Windows",
    windows: "Windows 10 u 11 de 64 bits. Usa EXE en tu PC o MSI para una instalación administrada.",
    store: "Instala en Windows 10 u 11 y recibe actualizaciones automáticas de Microsoft Store.",
    available: "Disponible para", betaGuide: "Las guías de instalación de las versiones beta están en inglés.",
  },
  fr: {
    heading: "Télécharger KALKI", lead: "Choisissez votre plateforme. La version Windows est stable, celles pour Mac et Linux sont en bêta.",
    recommended: "Recommandé", stable: "Stable", choose: "Choisir une version", setup: "Configuration sous Windows",
    windows: "Windows 10 ou 11, 64 bits. Choisissez EXE pour votre PC ou MSI pour une installation gérée.",
    store: "Installez KALKI sur Windows 10 ou 11 avec les mises à jour automatiques du Microsoft Store.",
    available: "Disponible sur", betaGuide: "Les guides d’installation des versions bêta sont en anglais.",
  },
  de: {
    heading: "KALKI herunterladen", lead: "Wähle deine Plattform. Für Windows gibt es eine stabile Version, für Mac und Linux eine Beta.",
    recommended: "Empfohlen", stable: "Stabil", choose: "Version wählen", setup: "Windows einrichten",
    windows: "Windows 10 oder 11 mit 64 Bit. EXE für deinen PC, MSI für verwaltete Installationen.",
    store: "Installiere KALKI für Windows 10 oder 11 mit automatischen Updates aus dem Microsoft Store.",
    available: "Verfügbar für", betaGuide: "Die Installationsanleitungen für die Betaversionen sind auf Englisch.",
  },
  ja: {
    heading: "KALKI をダウンロード", lead: "お使いの環境を選択してください。Windows には安定版、Mac と Linux にはベータ版があります。",
    recommended: "おすすめ", stable: "安定版", choose: "バージョンを選択", setup: "Windows の設定",
    windows: "64 ビット版 Windows 10 または 11 に対応。個人用には EXE、管理環境には MSI を選択します。",
    store: "Windows 10 または 11 にインストールすると、Microsoft Store から自動で更新されます。",
    available: "対応環境", betaGuide: "ベータ版のインストールガイドは英語です。",
  },
  nl: {
    heading: "KALKI downloaden", lead: "Kies je platform. De Windows-versie is stabiel. Voor Mac en Linux is er een bèta.",
    recommended: "Aanbevolen", stable: "Stabiel", choose: "Kies je versie", setup: "Windows instellen",
    windows: "Windows 10 of 11, 64-bits. Kies EXE voor je pc of MSI voor een beheerde installatie.",
    store: "Installeer op Windows 10 of 11 en ontvang automatische updates via de Microsoft Store.",
    available: "Beschikbaar voor", betaGuide: "De installatiegidsen voor de bèta zijn in het Engels.",
  },
} satisfies Record<ChromeLocale, Downloads>;
